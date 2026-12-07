import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/app/lib/db";
import { getAuthUser } from "@/app/lib/auth-helpers";
import { CONTACT_TOPICS, type ContactTopic } from "@/app/lib/contact";

const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000; // 15 minutes
const RATE_LIMIT_MAX = 5;

const ipBuckets = new Map<string, number[]>();

function getClientIp(req: NextRequest): string {
  const xff = req.headers.get("x-forwarded-for");
  if (xff) {
    const first = xff.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}

function isRateLimited(ip: string): boolean {
  const now = Date.now();
  const cutoff = now - RATE_LIMIT_WINDOW_MS;

  // Periodic cleanup to keep memory bounded
  if (ipBuckets.size > 1000) {
    for (const [key, timestamps] of ipBuckets.entries()) {
      const fresh = timestamps.filter((t) => t > cutoff);
      if (fresh.length === 0) {
        ipBuckets.delete(key);
      } else {
        ipBuckets.set(key, fresh);
      }
    }
  }

  const existing = (ipBuckets.get(ip) || []).filter((t) => t > cutoff);
  if (existing.length >= RATE_LIMIT_MAX) {
    ipBuckets.set(ip, existing);
    return true;
  }

  existing.push(now);
  ipBuckets.set(ip, existing);
  return false;
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function sendTelegramNotification(payload: {
  id: string;
  topic: string;
  name: string;
  email: string;
  jobId: string | null;
  message: string;
}): Promise<void> {
  const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
  const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
  if (!token || !chatId) return;

  const lines = [
    "[FastCaption Support]",
    `Topic: ${payload.topic}`,
    `From: ${payload.name} <${payload.email}>`,
    ...(payload.jobId ? [`Job ID: ${payload.jobId}`] : []),
    `Ticket: ${payload.id}`,
    "",
    payload.message.slice(0, 1200),
  ];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    await fetch(`https://api.telegram.org/bot${token}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        chat_id: chatId,
        text: lines.join("\n"),
      }),
      signal: controller.signal,
    });
  } catch {
    // Non-blocking: never fail contact submission if Telegram alert fails
  } finally {
    clearTimeout(timer);
  }
}

export async function POST(req: NextRequest) {
  const ip = getClientIp(req);
  if (isRateLimited(ip)) {
    return NextResponse.json(
      { error: "Too many messages sent. Please wait 15 minutes and try again." },
      { status: 429 }
    );
  }

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Invalid request payload." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  // Honeypot field: bots filling `website` get a silent 200 OK without DB writes
  if (typeof body.website === "string" && body.website.trim().length > 0) {
    return NextResponse.json({ ok: true, id: "accepted" });
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const topicRaw = typeof body.topic === "string" ? body.topic.trim().toLowerCase() : "";
  const jobIdRaw = typeof body.jobId === "string" ? body.jobId.trim() : "";
  const message = typeof body.message === "string" ? body.message.trim() : "";

  if (name.length < 1 || name.length > 100) {
    return NextResponse.json(
      { error: "Name must be between 1 and 100 characters." },
      { status: 400 }
    );
  }

  if (!email || email.length > 200 || !EMAIL_REGEX.test(email)) {
    return NextResponse.json(
      { error: "Please enter a valid email address." },
      { status: 400 }
    );
  }

  if (!CONTACT_TOPICS.includes(topicRaw as ContactTopic)) {
    return NextResponse.json(
      { error: "Please select a valid support topic." },
      { status: 400 }
    );
  }

  if (jobIdRaw.length > 64) {
    return NextResponse.json(
      { error: "Job ID must be 64 characters or fewer." },
      { status: 400 }
    );
  }

  if (message.length < 10 || message.length > 3000) {
    return NextResponse.json(
      { error: "Message must be between 10 and 3,000 characters." },
      { status: 400 }
    );
  }

  const authUser = await getAuthUser().catch(() => null);
  const jobId = jobIdRaw || null;

  const created = await prisma.supportMessage.create({
    data: {
      userId: authUser?.id ?? null,
      name,
      email,
      topic: topicRaw as ContactTopic,
      jobId,
      message,
      status: "open",
    },
    select: {
      id: true,
    },
  });

  // Fire-and-forget Telegram alert if configured
  void sendTelegramNotification({
    id: created.id,
    topic: topicRaw,
    name,
    email,
    jobId,
    message,
  });

  return NextResponse.json({ ok: true, id: created.id });
}

import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/app/lib/auth-helpers";
import { prisma } from "@/app/lib/db";
import { hashApiKey } from "@/app/lib/security";

export async function GET() {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const apiKeys = await prisma.apiKey.findMany({
      where: { userId: user.id },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        key: true,
        createdAt: true,
        lastUsed: true,
      },
    });

    const maskedKeys = apiKeys.map((k) => ({
      id: k.id,
      name: k.name,
      key: k.key.startsWith("sha256:")
        ? `fc-••••••${k.id.slice(-4)}`
        : k.key.length > 12
          ? `${k.key.substring(0, 6)}...${k.key.substring(k.key.length - 4)}`
          : "fc-hidden",
      createdAt: k.createdAt,
      lastUsed: k.lastUsed,
      fullKey: null,
    }));

    return NextResponse.json({ apiKeys: maskedKeys });
  } catch (error) {
    console.error("[api-keys] GET Error:", error);
    return NextResponse.json({ error: "Failed to fetch API keys" }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const rawName = typeof body?.name === "string" ? body.name.trim() : "";
    const cleanName = rawName.slice(0, 50) || "Default Key";

    const rawKey = `fc-${crypto.randomBytes(24).toString("hex")}`;
    const hashedKey = hashApiKey(rawKey);

    const created = await prisma.$transaction(
      async (tx) => {
        const count = await tx.apiKey.count({ where: { userId: user.id } });
        if (count >= 5) {
          return null;
        }
        return tx.apiKey.create({
          data: {
            key: hashedKey,
            name: cleanName,
            userId: user.id,
          },
        });
      },
      { isolationLevel: "Serializable" }
    );

    if (!created) {
      return NextResponse.json(
        { error: "You can only have up to 5 API keys." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      apiKey: {
        id: created.id,
        name: created.name,
        key: rawKey, // Returned once on creation; only SHA-256 hash is stored
        createdAt: created.createdAt,
        lastUsed: created.lastUsed,
      },
    });
  } catch (error) {
    console.error("[api-keys] POST Error:", error);
    return NextResponse.json({ error: "Failed to create API key" }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await request.json().catch(() => ({}));
    const id = typeof body?.id === "string" ? body.id.trim() : "";
    if (!id) {
      return NextResponse.json({ error: "Missing key ID" }, { status: 400 });
    }

    await prisma.apiKey.deleteMany({
      where: {
        id,
        userId: user.id,
      },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error("[api-keys] DELETE Error:", error);
    return NextResponse.json({ error: "Failed to delete API key" }, { status: 500 });
  }
}

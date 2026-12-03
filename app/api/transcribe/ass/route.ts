import { NextRequest, NextResponse } from "next/server";
import { getAuthUser } from "@/app/lib/auth-helpers";
import { prisma } from "@/app/lib/db";
import { generateAss } from "@/app/lib/worker";
import {
  safeContentDisposition,
  sanitizeAssString,
  validateAssColor,
} from "@/app/lib/security";

const MAX_JSON_BYTES = 5 * 1024 * 1024;
const MAX_SEGMENTS = 10000;
const VALID_MODES = new Set(["pause", "word", "smart"]);
const VALID_ORIENTATIONS = new Set(["portrait", "landscape"]);

function clampInt(val: unknown, min: number, max: number): number | undefined {
  if (val === null || val === undefined || val === "") return undefined;
  const n = typeof val === "number" ? val : parseInt(String(val), 10);
  if (!Number.isFinite(n)) return undefined;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function parseBool(val: unknown): boolean | undefined {
  if (val === null || val === undefined || val === "") return undefined;
  if (typeof val === "boolean") return val;
  if (val === "true" || val === "1") return true;
  if (val === "false" || val === "0") return false;
  return undefined;
}

/**
 * POST /api/transcribe/ass
 * Convert transcript JSON to ASS subtitle (free, CPU-only + optional Gemini pause split).
 */
export async function POST(request: NextRequest) {
  const user = await getAuthUser();
  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const contentType = request.headers.get("content-type") || "";
    let jsonContent: string;
    let assMode: "pause" | "word" | "smart" = "pause";
    let orientation: "portrait" | "landscape" = "portrait";
    let language = "th";
    let maxChars: number | undefined;
    let fileName = "subtitle";

    let fontName: string | undefined;
    let fontSize: number | undefined;
    let primaryColor: string | undefined;
    let outlineColor: string | undefined;
    let backColor: string | undefined;
    let outlineWidth: number | undefined;
    let shadowDepth: number | undefined;
    let bold: boolean | undefined;
    let italic: boolean | undefined;
    let alignment: number | undefined;
    let marginV: number | undefined;

    const extractFontParams = (get: (k: string) => unknown) => {
      const rawFont = get("fontName");
      if (typeof rawFont === "string" && rawFont.trim()) {
        fontName = sanitizeAssString(rawFont, "Arial", 64);
      }
      fontSize = clampInt(get("fontSize"), 16, 160);
      const pColor = get("primaryColor");
      if (typeof pColor === "string") primaryColor = validateAssColor(pColor, "&H00FFFFFF");
      const oColor = get("outlineColor");
      if (typeof oColor === "string") outlineColor = validateAssColor(oColor, "&H00111111");
      const bColor = get("backColor");
      if (typeof bColor === "string") backColor = validateAssColor(bColor, "&H90000000");
      outlineWidth = clampInt(get("outlineWidth"), 0, 12);
      shadowDepth = clampInt(get("shadowDepth"), 0, 10);
      bold = parseBool(get("bold"));
      italic = parseBool(get("italic"));
      alignment = clampInt(get("alignment"), 1, 9);
      marginV = clampInt(get("marginV"), 0, 600);
    };

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const jsonFile = formData.get("jsonFile") as File | null;
      const rawMode = (formData.get("assMode") as string) || "pause";
      const rawOrient = (formData.get("orientation") as string) || "portrait";
      assMode = VALID_MODES.has(rawMode) ? (rawMode as typeof assMode) : "pause";
      orientation = VALID_ORIENTATIONS.has(rawOrient)
        ? (rawOrient as typeof orientation)
        : "portrait";
      language = sanitizeAssString((formData.get("language") as string) || "th", "th", 12);
      maxChars = clampInt(formData.get("maxChars"), 6, 80);
      extractFontParams((k) => formData.get(k));

      if (!jsonFile) {
        const jobId = formData.get("jobId") as string;
        if (!jobId) {
          return NextResponse.json(
            { error: "No JSON file or jobId provided" },
            { status: 400 }
          );
        }
        const job = await prisma.job.findFirst({
          where: { id: jobId, userId: user.id, status: "done" },
        });
        if (!job?.resultJson) {
          return NextResponse.json(
            { error: "Job result not available" },
            { status: 404 }
          );
        }
        jsonContent = job.resultJson;
        fileName = job.fileName.replace(/\.[^.]+$/, "");
      } else {
        if (jsonFile.size > MAX_JSON_BYTES) {
          return NextResponse.json(
            { error: "JSON file exceeds 5MB limit" },
            { status: 400 }
          );
        }
        const buffer = await jsonFile.arrayBuffer();
        jsonContent = new TextDecoder("utf-8").decode(buffer);
        fileName = jsonFile.name.replace(/\.json$/i, "");
      }
    } else {
      const rawBodyText = await request.text();
      if (Buffer.byteLength(rawBodyText, "utf8") > MAX_JSON_BYTES) {
        return NextResponse.json(
          { error: "Request body exceeds 5MB limit" },
          { status: 400 }
        );
      }
      const body = JSON.parse(rawBodyText);
      const { jobId } = body;
      const rawMode = body.assMode || "pause";
      const rawOrient = body.orientation || "portrait";
      assMode = VALID_MODES.has(rawMode) ? rawMode : "pause";
      orientation = VALID_ORIENTATIONS.has(rawOrient) ? rawOrient : "portrait";
      language = sanitizeAssString(body.language || "th", "th", 12);
      maxChars = clampInt(body.maxChars, 6, 80);
      extractFontParams((k) => body[k] ?? null);

      if (!jobId) {
        return NextResponse.json({ error: "jobId required" }, { status: 400 });
      }

      const job = await prisma.job.findFirst({
        where: { id: jobId, userId: user.id, status: "done" },
      });
      if (!job?.resultJson) {
        return NextResponse.json(
          { error: "Job result not available" },
          { status: 404 }
        );
      }
      jsonContent = job.resultJson;
      fileName = job.fileName.replace(/\.[^.]+$/, "");
    }

    let parsed: { segments?: unknown[] };
    try {
      parsed = JSON.parse(jsonContent);
    } catch {
      return NextResponse.json({ error: "Invalid JSON file" }, { status: 400 });
    }
    if (!Array.isArray(parsed?.segments)) {
      return NextResponse.json(
        { error: "Invalid JSON: missing 'segments' array" },
        { status: 400 }
      );
    }
    if (parsed.segments.length > MAX_SEGMENTS) {
      return NextResponse.json(
        { error: `Too many segments (max ${MAX_SEGMENTS})` },
        { status: 400 }
      );
    }

    const result = await generateAss(jsonContent, {
      mode: assMode,
      orientation,
      language,
      maxChars,
      fontName,
      fontSize,
      primaryColor,
      outlineColor,
      backColor,
      outlineWidth,
      shadowDepth,
      bold,
      italic,
      alignment,
      marginV,
    });

    if (!result.success || !result.content) {
      return NextResponse.json(
        { error: result.error || "ASS generation failed" },
        { status: 500 }
      );
    }

    return new NextResponse(result.content, {
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Content-Disposition": safeContentDisposition(fileName, "ass"),
      },
    });
  } catch (error) {
    console.error("ASS generation error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

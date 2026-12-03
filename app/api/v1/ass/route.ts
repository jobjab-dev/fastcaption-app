import { NextRequest, NextResponse } from "next/server";
import { generateAss } from "@/app/lib/worker";
import { authenticateApiKey, sanitizeAssString } from "@/app/lib/security";

const MAX_JSON_BYTES = 5 * 1024 * 1024;
const MAX_SEGMENTS = 10000;
const VALID_MODES = new Set(["pause", "word", "smart"]);
const VALID_ORIENTATIONS = new Set(["portrait", "landscape"]);

/**
 * POST /api/v1/ass
 * Convert Whisper JSON to ASS subtitle via API key.
 */
export async function POST(request: NextRequest) {
  try {
    const apiKey = await authenticateApiKey(request);
    if (!apiKey) {
      return NextResponse.json({ error: "Invalid or missing API Key" }, { status: 401 });
    }

    const contentType = request.headers.get("content-type") || "";
    let jsonContent: string;
    let assMode: "pause" | "word" | "smart" = "smart";
    let orientation: "portrait" | "landscape" = "portrait";
    let language = "th";
    let maxChars = 24;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const jsonFile = formData.get("jsonFile") as File | null;
      const rawMode = (formData.get("assMode") as string) || "smart";
      const rawOrient = (formData.get("orientation") as string) || "portrait";
      assMode = VALID_MODES.has(rawMode) ? (rawMode as typeof assMode) : "smart";
      orientation = VALID_ORIENTATIONS.has(rawOrient)
        ? (rawOrient as typeof orientation)
        : "portrait";
      language = sanitizeAssString((formData.get("language") as string) || "th", "th", 12);
      const parsedMax = parseInt((formData.get("maxChars") as string) || "24", 10);
      if (Number.isFinite(parsedMax)) {
        maxChars = Math.max(6, Math.min(80, parsedMax));
      }

      if (!jsonFile) {
        return NextResponse.json(
          { error: "Missing 'jsonFile' in form data" },
          { status: 400 }
        );
      }
      if (jsonFile.size > MAX_JSON_BYTES) {
        return NextResponse.json(
          { error: "JSON file exceeds 5MB limit" },
          { status: 400 }
        );
      }

      const buffer = await jsonFile.arrayBuffer();
      jsonContent = new TextDecoder("utf-8").decode(buffer);
    } else {
      const rawText = await request.text();
      if (Buffer.byteLength(rawText, "utf8") > MAX_JSON_BYTES) {
        return NextResponse.json(
          { error: "Request body exceeds 5MB limit" },
          { status: 400 }
        );
      }
      const body = JSON.parse(rawText);
      if (!body.json) {
        return NextResponse.json(
          { error: "'json' field required in body" },
          { status: 400 }
        );
      }
      jsonContent =
        typeof body.json === "string" ? body.json : JSON.stringify(body.json);
      const rawMode = body.assMode || "smart";
      const rawOrient = body.orientation || "portrait";
      assMode = VALID_MODES.has(rawMode) ? rawMode : "smart";
      orientation = VALID_ORIENTATIONS.has(rawOrient) ? rawOrient : "portrait";
      language = sanitizeAssString(body.language || "th", "th", 12);
      if (body.maxChars) {
        const parsedMax = parseInt(String(body.maxChars), 10);
        if (Number.isFinite(parsedMax)) {
          maxChars = Math.max(6, Math.min(80, parsedMax));
        }
      }
    }

    let parsed: { segments?: unknown[] };
    try {
      parsed = JSON.parse(jsonContent);
    } catch {
      return NextResponse.json({ error: "Invalid JSON" }, { status: 400 });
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
    });

    if (!result.success || !result.content) {
      return NextResponse.json(
        { error: result.error || "ASS generation failed" },
        { status: 500 }
      );
    }

    return NextResponse.json({
      success: true,
      ass: result.content,
      captionCount: result.captions || 0,
    });
  } catch (error) {
    console.error("[api/v1/ass] Internal error:", error);
    return NextResponse.json({ error: "Internal server error" }, { status: 500 });
  }
}

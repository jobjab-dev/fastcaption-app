import { createSupabaseBrowserClient } from "@/app/lib/supabase/client";
import {
  needsConversion,
  convertToMp3,
  formatFileSize,
  measureAudioDuration,
} from "@/app/lib/ffmpeg-convert";
import type { AsrModelId } from "@/app/lib/asr-models";
import type { CaptionItem, CaptionStyle, CaptionWord, JobSummary } from "./types";
import { resolveCaptionWords } from "./video-export";

function makeCapId(idx?: number): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `cap_${Date.now()}_${idx ?? Math.random().toString(36).slice(2, 9)}`;
}

export function formatTimecode(sec: number): string {
  const safe = Math.max(0, Number.isFinite(sec) ? sec : 0);
  const totalCs = Math.round(safe * 100);
  const mins = Math.floor(totalCs / 6000);
  const secs = Math.floor((totalCs % 6000) / 100);
  const cs = totalCs % 100;
  return `${mins}:${String(secs).padStart(2, "0")}.${String(cs).padStart(2, "0")}`;
}

export function parseTimecode(raw: string): number | null {
  const trimmed = raw.trim().replace(",", ".");
  if (!trimmed) return null;
  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const n = parseFloat(trimmed);
    return Number.isFinite(n) && n >= 0 ? n : null;
  }
  const parts = trimmed.split(":");
  if (parts.length === 2) {
    const m = parseFloat(parts[0]);
    const s = parseFloat(parts[1]);
    if (Number.isFinite(m) && Number.isFinite(s) && m >= 0 && s >= 0) {
      return m * 60 + s;
    }
  }
  if (parts.length === 3) {
    const h = parseFloat(parts[0]);
    const m = parseFloat(parts[1]);
    const s = parseFloat(parts[2]);
    if (Number.isFinite(h) && Number.isFinite(m) && Number.isFinite(s) && h >= 0 && m >= 0 && s >= 0) {
      return h * 3600 + m * 60 + s;
    }
  }
  return null;
}

export function formatSrtTime(sec: number): string {
  const totalMs = Math.max(0, Math.round(sec * 1000));
  const h = Math.floor(totalMs / 3600000);
  const m = Math.floor((totalMs % 3600000) / 60000);
  const s = Math.floor((totalMs % 60000) / 1000);
  const ms = totalMs % 1000;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
}

export function formatVttTime(sec: number): string {
  return formatSrtTime(sec).replace(",", ".");
}

export function hexToAssColor(hex: string, alphaByte = "00"): string {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return "&H00FFFFFF";
  const r = clean.slice(0, 2);
  const g = clean.slice(2, 4);
  const b = clean.slice(4, 6);
  return `&H${alphaByte}${b}${g}${r}`.toUpperCase();
}

export function parseSrt(content: string): CaptionItem[] {
  const blocks = content.replace(/\r\n/g, "\n").trim().split(/\n\s*\n/);
  const out: CaptionItem[] = [];
  for (let i = 0; i < blocks.length; i++) {
    const lines = blocks[i].split("\n").map((l) => l.trimEnd());
    const timeLineIdx = lines.findIndex((l) => l.includes("-->"));
    if (timeLineIdx < 0) continue;
    const [rawStart, rawEnd] = lines[timeLineIdx].split("-->").map((s) => s.trim());
    const start = parseTimecode(rawStart);
    const end = parseTimecode(rawEnd?.split(/\s+/)[0] || "");
    if (start === null || end === null) continue;
    const text = lines
      .slice(timeLineIdx + 1)
      .join(" ")
      .replace(/<[^>]+>/g, "")
      .trim();
    if (text) {
      out.push({ id: makeCapId(i), start, end: Math.max(start + 0.05, end), text });
    }
  }
  return out;
}

export function parseVtt(content: string): CaptionItem[] {
  const stripped = content.replace(/^WEBVTT[^\n]*\n+/i, "");
  return parseSrt(stripped);
}

export function parseAss(content: string): CaptionItem[] {
  const lines = content.replace(/\r\n/g, "\n").split("\n");
  const out: CaptionItem[] = [];
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (!line.startsWith("Dialogue:")) continue;
    const body = line.slice("Dialogue:".length).trim();
    const parts = body.split(",");
    if (parts.length < 10) continue;
    const start = parseTimecode(parts[1]);
    const end = parseTimecode(parts[2]);
    if (start === null || end === null) continue;
    const rawText = parts.slice(9).join(",");
    const text = rawText
      .replace(/\{[^}]*\}/g, "")
      .replace(/\\N/gi, " ")
      .replace(/\\n/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (text) {
      out.push({ id: makeCapId(i), start, end: Math.max(start + 0.05, end), text });
    }
  }
  return out;
}

export function parseWhisperJson(content: string): CaptionItem[] {
  const parsed = JSON.parse(content) as {
    segments?: Array<{
      start: number;
      end: number;
      text?: string;
      words?: CaptionWord[];
    }>;
  };
  if (!Array.isArray(parsed?.segments)) return [];
  return parsed.segments
    .map((s, i) => ({
      id: makeCapId(i),
      start: Number(s.start) || 0,
      end: Math.max((Number(s.start) || 0) + 0.05, Number(s.end) || 0),
      text: (s.text || "").trim(),
      words: Array.isArray(s.words) ? s.words : undefined,
    }))
    .filter((c) => c.text.length > 0);
}

export function toSrt(caps: CaptionItem[]): string {
  return caps
    .map(
      (c, i) =>
        `${i + 1}\n${formatSrtTime(c.start)} --> ${formatSrtTime(c.end)}\n${c.text.trim()}\n`
    )
    .join("\n");
}

export function toVtt(caps: CaptionItem[]): string {
  const body = caps
    .map(
      (c, i) =>
        `${i + 1}\n${formatVttTime(c.start)} --> ${formatVttTime(c.end)}\n${c.text.trim()}\n`
    )
    .join("\n");
  return `WEBVTT\n\n${body}`;
}

export function toTxt(caps: CaptionItem[]): string {
  return caps.map((c) => c.text.trim()).filter(Boolean).join("\n");
}

export function toWhisperJson(caps: CaptionItem[]): string {
  return JSON.stringify(
    {
      segments: caps.map((c) => ({
        start: Math.round(c.start * 1000) / 1000,
        end: Math.round(c.end * 1000) / 1000,
        text: c.text.trim(),
        ...(c.words?.length ? { words: c.words } : {}),
      })),
    },
    null,
    2
  );
}

/** Expand phrase captions into individual 1-word caption items preserving word timestamps. */
export function expandCaptionsToOneWord(caps: CaptionItem[]): CaptionItem[] {
  const out: CaptionItem[] = [];
  let idx = 0;
  for (const cap of caps) {
    const words = resolveCaptionWords(cap);
    if (!words.length) continue;
    for (const w of words) {
      const text = w.word.trim();
      if (!text) continue;
      const start = Math.max(0, Math.round(w.start * 1000) / 1000);
      const end = Math.max(
        Math.round((start + 0.05) * 1000) / 1000,
        Math.round(w.end * 1000) / 1000
      );
      out.push({
        id: makeCapId(idx++),
        start,
        end,
        text,
        words: [{ word: text, start, end }],
      });
    }
  }
  return out;
}

/** Secure upload -> transcribe -> load captions from completed job. */
export async function transcribeVideoSecure(
  uploadFile: File,
  language: string,
  onStatus: (msg: string) => void,
  opts?: {
    model?: AsrModelId;
    aiProofread?: boolean;
    durationSec?: number;
  }
): Promise<{ jobId: string; captions: CaptionItem[] }> {
  const measuredDuration =
    opts?.durationSec && opts.durationSec > 0
      ? opts.durationSec
      : await measureAudioDuration(uploadFile);

  let fileToUpload = uploadFile;
  if (needsConversion(uploadFile)) {
    onStatus(`Extracting speech audio (${formatFileSize(uploadFile.size)})...`);
    try {
      fileToUpload = await convertToMp3(uploadFile, (p) => {
        onStatus(p.message);
      });
    } catch (convErr) {
      const reason = convErr instanceof Error ? convErr.message : String(convErr);
      if (uploadFile.size <= 48 * 1024 * 1024) {
        console.warn("[studio] Audio extraction failed, falling back to direct upload:", reason);
        onStatus("Uploading video directly for transcription...");
        fileToUpload = uploadFile;
      } else {
        throw new Error(`Video audio extraction failed: ${reason}`);
      }
    }
  }

  onStatus("Preparing upload...");
  const upReq = await fetch("/api/upload", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fileName: fileToUpload.name,
      fileSize: fileToUpload.size,
    }),
  });
  const upData = (await upReq.json()) as {
    token?: string;
    storagePath?: string;
    error?: string;
  };
  if (!upReq.ok || !upData.storagePath || !upData.token) {
    throw new Error(upData.error || `Upload init failed (HTTP ${upReq.status})`);
  }

  onStatus("Uploading audio...");
  const supabase = createSupabaseBrowserClient();
  if (!supabase) {
    throw new Error("Supabase is not configured in .env");
  }
  const { error: upErr } = await supabase.storage
    .from("audio-uploads")
    .uploadToSignedUrl(upData.storagePath, upData.token, fileToUpload, {
      contentType: fileToUpload.type || "audio/mpeg",
    });
  if (upErr) throw new Error(`Upload failed: ${upErr.message}`);

  onStatus("Transcribing with AI...");
  const res = await fetch("/api/transcribe", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      storagePath: upData.storagePath,
      fileName: fileToUpload.name,
      fileType: fileToUpload.type || "audio/mpeg",
      language,
      mode: "transcribe",
      timestampMode: "word",
      model: opts?.model || "whisper-replicate",
      aiProofread: Boolean(opts?.aiProofread),
      clientDurationSec: measuredDuration ?? undefined,
    }),
  });

  const data = (await res.json()) as {
    jobId?: string;
    status?: string;
    error?: string;
  };
  if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);
  if (data.status === "failed") {
    throw new Error(data.error || "Transcription failed");
  }

  const jobId = data.jobId;
  if (!jobId) throw new Error("Missing jobId");

  // /api/transcribe runs synchronously and returns status === "done"
  if (data.status !== "done") {
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 3000));
      const jr = await fetch(`/api/jobs/${jobId}`);
      const jd = (await jr.json()) as { status?: string; errorMessage?: string };
      if (jd.status === "done") break;
      if (jd.status === "failed") {
        throw new Error(jd.errorMessage || "Transcription failed");
      }
      onStatus(`Transcribing... (${(i + 1) * 3}s)`);
    }
  }

  const fullRes = await fetch(`/api/jobs/${jobId}`, { method: "POST" });
  if (!fullRes.ok) throw new Error("Failed to fetch transcription result");
  const fullText = await fullRes.text();
  const captions = parseWhisperJson(fullText);
  if (!captions.length) throw new Error("No speech segments detected");
  return { jobId, captions };
}

/** Generate styled ASS from current editor captions */
export async function exportAssFromCaptions(
  caps: CaptionItem[],
  opts: {
    assMode: "pause" | "word" | "smart";
    orient: "portrait" | "landscape";
    lang: string;
    maxChars: number;
    style: CaptionStyle;
  }
): Promise<Blob> {
  const { assMode, orient, lang, maxChars, style } = opts;
  const jsonBlob = new File([toWhisperJson(caps)], "captions.json", {
    type: "application/json",
  });
  const alignment =
    style.position === "top" ? 8 : style.position === "middle" ? 5 : 2;
  const bgAlphaByte = Math.round((1 - Math.max(0, Math.min(1, style.bgOpacity))) * 255)
    .toString(16)
    .padStart(2, "0")
    .toUpperCase();

  const fd = new FormData();
  fd.append("jsonFile", jsonBlob);
  fd.append("assMode", assMode);
  fd.append("orientation", orient);
  fd.append("language", lang);
  fd.append("maxChars", String(maxChars));
  fd.append("fontName", style.fontName);
  fd.append("fontSize", String(style.fontSize));
  fd.append("primaryColor", hexToAssColor(style.color));
  fd.append("outlineColor", hexToAssColor(style.outlineColor));
  fd.append("backColor", hexToAssColor(style.bgColor, bgAlphaByte));
  fd.append("outlineWidth", String(style.outlineWidth));
  fd.append("shadowDepth", String(style.shadowDepth));
  fd.append("bold", style.bold ? "true" : "false");
  fd.append("italic", style.italic ? "true" : "false");
  fd.append("alignment", String(alignment));
  fd.append("marginV", String(style.marginV));

  const res = await fetch("/api/transcribe/ass", { method: "POST", body: fd });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "ASS generation failed" }));
    throw new Error(err.error || "ASS generation failed");
  }
  return res.blob();
}

export async function fetchUserJobs(): Promise<JobSummary[]> {
  const res = await fetch("/api/history");
  if (!res.ok) return [];
  const data = (await res.json()) as { jobs?: JobSummary[] };
  return (data.jobs || []).filter((j) => j.status === "done");
}

export async function loadJobCaptions(jobId: string): Promise<{
  fileName: string;
  language: string;
  captions: CaptionItem[];
}> {
  const [metaRes, jsonRes] = await Promise.all([
    fetch(`/api/jobs/${jobId}`),
    fetch(`/api/jobs/${jobId}`, { method: "POST" }),
  ]);
  if (!metaRes.ok || !jsonRes.ok) {
    throw new Error("Unable to load job");
  }
  const meta = (await metaRes.json()) as { fileName?: string; language?: string };
  const rawJson = await jsonRes.text();
  return {
    fileName: meta.fileName || "job",
    language: meta.language || "th",
    captions: parseWhisperJson(rawJson),
  };
}

export async function saveJobCaptions(
  jobId: string,
  caps: CaptionItem[]
): Promise<void> {
  const res = await fetch(`/api/jobs/${jobId}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      segments: caps.map((c) => ({
        start: c.start,
        end: c.end,
        text: c.text,
        ...(c.words?.length ? { words: c.words } : {}),
      })),
    }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: "Save failed" }));
    throw new Error(err.error || "Failed to save captions");
  }
}

import Replicate from "replicate";
import { generateAssContent } from "./ass-generator";

// Fallback: Public model — incredibly-fast-whisper (word-level timestamps)
const WHISPER_FALLBACK = "vaibhavs10/incredibly-fast-whisper:3ab86df6c8f54c11309d4d1f930ac292bad43ace52d10c80d87eb258b3c9f79c" as const;

/** Get Replicate client */
function getReplicate(): Replicate {
  if (!process.env.REPLICATE_API_TOKEN) {
    throw new Error("REPLICATE_API_TOKEN is not set");
  }
  return new Replicate({ auth: process.env.REPLICATE_API_TOKEN });
}

/** Estimate audio duration from file size (serverless fallback, no ffprobe) */
export function estimateAudioDuration(fileSize: number, mimeType: string): number {
  const bitrateMap: Record<string, number> = {
    "audio/mpeg": 128 * 1024 / 8,
    "audio/mp4": 128 * 1024 / 8,
    "audio/wav": 176400,
    "audio/flac": 44100,
    "audio/ogg": 128 * 1024 / 8,
    "audio/webm": 128 * 1024 / 8,
  };
  const videoTypes = ["video/mp4", "video/webm", "video/quicktime", "video/x-matroska"];
  const isVideo = videoTypes.some(t => mimeType.startsWith(t.split("/")[0]));
  const effectiveSize = isVideo ? fileSize * 0.1 : fileSize;
  const bytesPerSec = bitrateMap[mimeType] || 16 * 1024;
  return Math.max(effectiveSize / bytesPerSec, 1);
}

interface TranscriptionOptions {
  language: string;
  timestampMode?: "chunk" | "word";
  durationHint?: number;
  abortSignal?: AbortSignal;
}

interface TranscriptionResult {
  success: boolean;
  resultJson?: string;
  error?: string;
  segments?: number;
  replicateRunTime?: number;
  modelUsed?: string;
  durationFromModel?: number;
}

/** Check if error is a rate limit (429) and extract retry delay */
function getRateLimitDelay(error: unknown): number | null {
  if (error instanceof Error) {
    const msg = error.message;
    if (msg.includes("429") || msg.toLowerCase().includes("too many requests") || msg.toLowerCase().includes("rate limit")) {
      const match = msg.match(/retry_after["\s:]+(\d+)/i) || msg.match(/resets in ~(\d+)s/i);
      const delay = match ? parseInt(match[1], 10) : 8;
      return Math.max(delay, 3);
    }
  }
  return null;
}

/** Sleep for N milliseconds */
function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** Run transcription with a URL input (Supabase Storage signed URL or data URI).
 *  Returns JSON result as a string for storage in DB.
 */
export async function runTranscription(
  audioUrl: string,
  options: TranscriptionOptions
): Promise<TranscriptionResult> {
  console.log(`[replicate] Using model: ${WHISPER_FALLBACK}`);

  const MAX_RETRIES = 3;
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      const result = await runWithFallbackModel(audioUrl, options);
      return result;
    } catch (fallbackError) {
      lastError = fallbackError;
      const retryDelay = getRateLimitDelay(fallbackError);
      if (retryDelay && attempt < MAX_RETRIES) {
        console.warn(`[replicate] ⚠️ Rate limited (429), waiting ${retryDelay}s before retry ${attempt + 1}/${MAX_RETRIES}...`);
        await sleep(retryDelay * 1000);
      } else if (attempt >= MAX_RETRIES) {
        console.error(`[replicate] ❌ Failed after ${MAX_RETRIES} attempts:`, fallbackError);
      } else {
        console.error("[replicate] ❌ Model failed (non-retryable):", fallbackError);
        break;
      }
    }
  }

  return {
    success: false,
    error: `Transcription failed: ${lastError instanceof Error ? lastError.message : "Unknown error"}`,
  };
}

/** Run transcription using public incredibly-fast-whisper model (word-level timestamps) */
async function runWithFallbackModel(
  audioUrl: string,
  options: TranscriptionOptions
): Promise<TranscriptionResult> {
  const replicate = getReplicate();

  console.log(`[replicate-fallback] Starting with incredibly-fast-whisper, lang: ${options.language}`);

  const langMap: Record<string, string> = {
    "th": "thai", "en": "english", "zh": "chinese", "ja": "japanese",
    "ko": "korean", "vi": "vietnamese", "id": "indonesian", "ms": "malay",
    "de": "german", "fr": "french", "es": "spanish", "pt": "portuguese",
    "ru": "russian", "ar": "arabic", "hi": "hindi", "auto": "None",
  };
  const language = langMap[options.language] || "None";

  // Try with descending batch sizes — higher is faster & cheaper (less GPU time), lower avoids OOM
  const batchSizes = [64, 24, 8];

  for (const batchSize of batchSizes) {
    const startTime = Date.now();

    // Force chunk mode for languages without word boundaries (Thai, CJK)
    // Word mode always fails for Thai (Whisper can't predict ending timestamps)
    const charLevelLangs = ["th", "thai", "zh", "chinese", "ja", "japanese", "ko", "korean"];
    const forceChunk = charLevelLangs.some(l => language.toLowerCase().startsWith(l));
    const effectiveTsMode = forceChunk ? "chunk" : (options.timestampMode || "chunk");

    const input: Record<string, unknown> = {
      audio: audioUrl,
      task: "transcribe",
      timestamp: effectiveTsMode,
      batch_size: batchSize,
      language,
    };

    console.log(`[replicate-fallback] Running with timestamp=${effectiveTsMode}, batch_size=${batchSize}, language=${language}`);

    let lastStatus = "";
    let lastLogLength = 0;

    // GPU timeout: max(60s, durationHint * 3) — ป้องกัน GPU ค้างแล้วเสียเงิน
    const durationEst = options.durationHint || 300;
    const gpuTimeoutSec = Math.max(60, durationEst * 3);
    console.log(`[replicate-fallback] ⏱ GPU timeout: ${gpuTimeoutSec}s (audio ~${durationEst}s)`);

    try {
      const output = await replicate.run(
        WHISPER_FALLBACK,
        {
          input,
          wait: { mode: "poll" as const, interval: 2000 },
        },
        (prediction) => {
          const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

          // เช็ค Client disconnect — ถ้า Python script หลุด/timeout ให้ cancel ทันที
          if (options.abortSignal?.aborted) {
            console.error(`[replicate-fallback] ❌ Client disconnected! Canceling prediction...`);
            if (prediction.id) {
              replicate.predictions.cancel(prediction.id).catch(() => {});
            }
            throw new Error("Client aborted request");
          }

          if (prediction.status !== lastStatus) {
            lastStatus = prediction.status;
            const gpuTime = prediction.metrics?.predict_time ? ` (GPU: ${prediction.metrics.predict_time.toFixed(1)}s)` : "";
            console.log(`[replicate-fallback] ⏱ ${elapsed}s — Status: ${prediction.status}${gpuTime}`);
          }
          // Check wall-clock timeout during processing (metrics.predict_time is only populated after completion)
          const elapsedSec = (Date.now() - startTime) / 1000;
          if (elapsedSec > gpuTimeoutSec) {
            console.error(`[replicate-fallback] ❌ Prediction timeout! ${elapsedSec.toFixed(1)}s > ${gpuTimeoutSec}s limit`);
            if (prediction.id) {
              replicate.predictions.cancel(prediction.id).catch(() => {});
            }
            throw new Error(`GPU timeout: ${elapsedSec.toFixed(1)}s exceeded ${gpuTimeoutSec}s limit`);
          }
          if (prediction.logs && prediction.logs.length > lastLogLength) {
            const newLogs = prediction.logs.slice(lastLogLength).trim();
            if (newLogs) {
              const lines = newLogs.split("\n").slice(-2);
              for (const line of lines) {
                if (line.trim()) {
                  console.log(`[replicate-fallback] 📋 ${line.trim()}`);
                }
              }
            }
            lastLogLength = prediction.logs.length;
          }
        }
      ) as Record<string, unknown>;

      const runTime = (Date.now() - startTime) / 1000;
      console.log(`[replicate-fallback] ✅ Completed in ${runTime.toFixed(1)}s (batch_size=${batchSize})`);
      console.log(`[replicate-fallback] Raw output type: ${typeof output}, keys: ${Object.keys(output)}`);

      // Transform output to our internal format
      const result = transformFallbackModelOutput(output);
      const resultJson = JSON.stringify(result, null, 2);

      return {
        success: true,
        resultJson,
        segments: result.segments?.length ?? 0,
        replicateRunTime: runTime,
        modelUsed: "incredibly-fast-whisper (fallback)",
      };
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      const isOOM = errMsg.includes("CUDA out of memory") || errMsg.includes("OOM");

      if (isOOM && batchSize !== batchSizes[batchSizes.length - 1]) {
        console.warn(`[replicate-fallback] ⚠️ OOM with batch_size=${batchSize}, retrying with smaller batch...`);
        continue;
      }
      // Not OOM or last attempt — throw
      throw err;
    }
  }

  // Should never reach here, but just in case
  return { success: false, error: "All batch sizes exhausted" };
}

/** Run forced alignment — transcribe first, then fix wrong words using script text.
 *
 * Strategy: Keep Whisper's timestamps and segment structure 100% intact.
 * Only fix text errors by comparing Whisper output with the provided script
 * and doing find-replace of wrong words/phrases.
 */
export async function runAlignment(
  audioUrl: string,
  scriptText: string,
  options: TranscriptionOptions
): Promise<TranscriptionResult> {
  console.log(`[align] Starting alignment (script: ${scriptText.length} chars)`);

  // Step 1: Get raw transcription from Whisper
  const result = await runTranscription(audioUrl, options);
  if (!result.success || !result.resultJson) return result;

  if (!scriptText.trim()) {
    console.log("[align] No script text provided, returning raw transcription");
    return result;
  }

  try {
    const data = JSON.parse(result.resultJson);
    const segments = data.segments as Array<{
      start: number; end: number; text: string;
      words?: Array<{ word: string; start: number; end: number }>;
    }>;

    if (!segments || segments.length === 0) {
      console.warn("[align] No segments from transcription, skipping alignment");
      return result;
    }

    // Step 2: Build corrections (wrong word → correct word)
    const whisperText = segments.map(s => (s.text || "").trim()).join(" ");
    const corrections = buildTextCorrections(whisperText, scriptText);

    console.log(`[align] Found ${corrections.length} corrections to apply`);

    // Step 3: Apply corrections to each segment's text and sync seg.words
    let totalFixed = 0;
    for (const seg of segments) {
      let text = seg.text || "";
      for (const [wrong, correct] of corrections) {
        if (text.includes(wrong)) {
          text = text.split(wrong).join(correct);
          totalFixed++;
        }
      }
      if (text !== seg.text) {
        seg.text = text;
        // Rebuild seg.words proportionally when text changed so word-level ASS matches aligned script
        const segStart = seg.start || 0;
        const segEnd = Math.max(segStart + 0.1, seg.end || segStart + 0.5);
        const tokens = text.split(/\s+/).filter(Boolean);
        const totalChars = tokens.reduce((s, t) => s + [...t].length, 0);
        const durPerChar = totalChars > 0 ? (segEnd - segStart) / totalChars : 0;
        const rebuiltWords: Array<{ word: string; start: number; end: number }> = [];
        let offset = 0;
        for (const tok of tokens) {
          const isLatin = /^[a-zA-Z0-9\-'.,!?:;"()]+$/.test(tok);
          if (isLatin) {
            const len = [...tok].length;
            rebuiltWords.push({
              word: tok,
              start: Math.round((segStart + offset * durPerChar) * 1000) / 1000,
              end: Math.round((segStart + (offset + len) * durPerChar) * 1000) / 1000,
            });
            offset += len;
          } else {
            const chars = [...tok];
            for (let ci = 0; ci < chars.length; ci++) {
              rebuiltWords.push({
                word: chars[ci],
                start: Math.round((segStart + (offset + ci) * durPerChar) * 1000) / 1000,
                end: Math.round((segStart + (offset + ci + 1) * durPerChar) * 1000) / 1000,
              });
            }
            offset += chars.length;
          }
        }
        seg.words = rebuiltWords;
      }
    }

    console.log(`[align] ✅ Applied ${totalFixed} text fixes across ${segments.length} segments`);

    // Return with corrected text but original timestamps
    const lang = (options.language || "").toLowerCase();
    const correctedOutput: Record<string, unknown> = {
      segments,
      language: data.language || lang,
      scriptText, // Include script text for downstream use
      original_script: scriptText,
      alignment_model: result.modelUsed,
    };

    return {
      ...result,
      resultJson: JSON.stringify(correctedOutput, null, 2),
      segments: segments.length,
    };
  } catch (error) {
    console.error("[align] Alignment failed, returning raw transcription:", error);
    try {
      const data = JSON.parse(result.resultJson);
      data.original_script = scriptText;
      return { ...result, resultJson: JSON.stringify(data, null, 2) };
    } catch { /* ignore */ }
    return result;
  }
}

/**
 * Compare Whisper text with script text and find wrong→correct word pairs.
 *
 * Uses space-tokenized LCS (Longest Common Subsequence) to find differences.
 * Strategy:
 * - If a wrong word doesn't appear in the script at all → safe global replace
 * - If it does appear in the script (ambiguous) → add context for safety
 */
function buildTextCorrections(whisperText: string, scriptText: string): Array<[string, string]> {
  // Tokenize by spaces (works for all languages since Whisper adds spaces)
  const wTokens = whisperText.split(/\s+/).filter(t => t);
  const sTokens = scriptText.split(/\s+/).filter(t => t);

  // Find LCS (Longest Common Subsequence) matching
  const opcodes = diffWords(wTokens, sTokens);
  const corrections: Array<[string, string]> = [];

  for (const [tag, i1, i2, j1, j2] of opcodes) {
    if (tag !== "replace") continue;

    const wrong = wTokens.slice(i1, i2).join(" ");
    const correct = sTokens.slice(j1, j2).join(" ");

    // Skip single-character replacements (too dangerous)
    if (wrong.length < 2 || correct.length < 2) continue;
    // Skip very long replacements (sentence-level shifts)
    if (wrong.length > 40 || correct.length > 40) continue;
    // Skip purely numeric → word conversions (e.g. "10" → "สิบ")
    // Digits are valid Whisper transcription, not errors
    if (/^\d+$/.test(wrong.trim())) continue;

    // Check: does the wrong text exist in the correct script?
    if (!scriptText.includes(wrong)) {
      // Pure Whisper error — safe to replace globally
      corrections.push([wrong, correct]);
    } else {
      // Ambiguous — add surrounding context
      const ctxBefore = wTokens.slice(Math.max(0, i1 - 2), i1).join(" ");
      const ctxAfter = wTokens.slice(i2, Math.min(wTokens.length, i2 + 2)).join(" ");
      const sep = " ";
      const wrongCtx = (ctxBefore ? ctxBefore + sep : "") + wrong + (ctxAfter ? sep + ctxAfter : "");
      const correctCtx = (ctxBefore ? ctxBefore + sep : "") + correct + (ctxAfter ? sep + ctxAfter : "");
      if (wrongCtx !== correctCtx) {
        corrections.push([wrongCtx, correctCtx]);
      }
    }
  }

  return corrections;
}

/**
 * Simple word-level diff — returns opcodes like Python's difflib.SequenceMatcher.
 * Each opcode is [tag, i1, i2, j1, j2] where tag is "equal"|"replace"|"insert"|"delete".
 */
function diffWords(a: string[], b: string[]): Array<["equal" | "replace" | "insert" | "delete", number, number, number, number]> {
  // Build LCS table
  const m = a.length, n = b.length;
  // For very long sequences, use a simpler approach
  if (m * n > 10_000_000) {
    // Fallback: just return the whole thing as one replace
    return [["replace", 0, m, 0, n]];
  }

  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i - 1] === b[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1] + 1;
      } else {
        dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
      }
    }
  }

  // Backtrack to get matching pairs
  const matches: Array<[number, number]> = [];
  let i = m, j = n;
  while (i > 0 && j > 0) {
    if (a[i - 1] === b[j - 1]) {
      matches.unshift([i - 1, j - 1]);
      i--; j--;
    } else if (dp[i - 1][j] >= dp[i][j - 1]) {
      i--;
    } else {
      j--;
    }
  }

  // Convert matches to opcodes
  const opcodes: Array<["equal" | "replace" | "insert" | "delete", number, number, number, number]> = [];
  let ai = 0, bi = 0;

  for (const [mi, mj] of matches) {
    // Gap before this match
    if (ai < mi || bi < mj) {
      if (ai < mi && bi < mj) {
        opcodes.push(["replace", ai, mi, bi, mj]);
      } else if (ai < mi) {
        opcodes.push(["delete", ai, mi, bi, bi]);
      } else {
        opcodes.push(["insert", ai, ai, bi, mj]);
      }
    }
    // The match itself
    opcodes.push(["equal", mi, mi + 1, mj, mj + 1]);
    ai = mi + 1;
    bi = mj + 1;
  }

  // Trailing gap
  if (ai < m || bi < n) {
    if (ai < m && bi < n) {
      opcodes.push(["replace", ai, m, bi, n]);
    } else if (ai < m) {
      opcodes.push(["delete", ai, m, bi, bi]);
    } else {
      opcodes.push(["insert", ai, ai, bi, n]);
    }
  }

  // Merge consecutive equal opcodes
  const merged: typeof opcodes = [];
  for (const op of opcodes) {
    const last = merged[merged.length - 1];
    if (last && last[0] === op[0] && last[0] === "equal" && last[2] === op[1] && last[4] === op[3]) {
      last[2] = op[2];
      last[4] = op[4];
    } else {
      merged.push([...op]);
    }
  }

  return merged;
}

/** Transform custom model output to our internal format */
function transformCustomModelOutput(output: Record<string, unknown>): {
  segments: Array<{
    start: number; end: number; text: string;
    words?: Array<{ start: number; end: number; word: string }>;
  }>;
  language?: string;
} {
  const rawSegments = output.segments as Array<Record<string, unknown>> | undefined;

  if (rawSegments && Array.isArray(rawSegments) && rawSegments.length > 0) {
    const segments = rawSegments.map((seg) => {
      const start = Number(seg.start) || 0;
      const end = Number(seg.end) || 0;
      const text = String(seg.text || "").trim();

      let words: Array<{ start: number; end: number; word: string }> | undefined;
      const rawWords = seg.words as Array<Record<string, unknown>> | undefined;
      if (rawWords && Array.isArray(rawWords)) {
        words = rawWords.map((w) => ({
          word: String(w.word || w.text || ""),
          start: Number(w.start) || 0,
          end: Number(w.end) || 0,
        }));
      }

      return { start, end, text, words };
    });

    const totalWords = segments.reduce((sum, s) => sum + (s.words?.length || 0), 0);
    console.log(`[transform] ${rawSegments.length} segments, ${totalWords} words (custom model)`);

    return {
      segments,
      language: output.detected_language ? String(output.detected_language) : undefined,
    };
  }

  console.warn(`[transform] No segments found in custom model output. Keys: ${Object.keys(output)}`);
  return { segments: [], language: undefined };
}

/** Transform incredibly-fast-whisper chunk output to our internal format. */
function transformFallbackModelOutput(output: Record<string, unknown>): {
  segments: Array<{
    start: number; end: number; text: string;
    words?: Array<{ start: number; end: number; word: string }>;
  }>;
  language?: string;
} {
  const rawChunks = output.chunks as Array<Record<string, unknown>> | undefined;

  if (!rawChunks || !Array.isArray(rawChunks) || rawChunks.length === 0) {
    console.warn(`[transform-fallback] No chunks found. Keys: ${Object.keys(output)}`);
    const rawSegments = output.segments as Array<Record<string, unknown>> | undefined;
    if (rawSegments && Array.isArray(rawSegments) && rawSegments.length > 0) {
      return transformCustomModelOutput(output);
    }
    return { segments: [], language: undefined };
  }

  const segments: Array<{
    start: number; end: number; text: string;
    words: Array<{ start: number; end: number; word: string }>;
  }> = [];

  for (const chunk of rawChunks) {
    const ts = chunk.timestamp as [number, number | null] | undefined;
    if (!ts || !Array.isArray(ts)) continue;
    const start = Number(ts[0]) || 0;
    const text = String(chunk.text || "").trim();
    if (!text) continue;
    // Whisper frequently leaves the final chunk's end timestamp as null; estimate safely
    const rawEnd = ts[1] != null ? Number(ts[1]) : start + Math.max(0.5, [...text].length * 0.08);
    const end = rawEnd > start ? rawEnd : start + Math.max(0.5, [...text].length * 0.08);

    const spacedTokens = text.split(/(\s+)/).filter(t => t.trim().length > 0);
    const totalChars = spacedTokens.reduce((sum, t) => sum + [...t].length, 0);
    const duration = end - start;
    const durPerChar = totalChars > 0 ? duration / totalChars : 0;

    const words: Array<{ word: string; start: number; end: number }> = [];
    let charOffset = 0;

    for (const token of spacedTokens) {
      const isLatin = /^[a-zA-Z0-9\s\-'.,!?:;"()]+$/.test(token);

      if (isLatin) {
        const tokenChars = [...token].length;
        words.push({
          word: token,
          start: Math.round((start + charOffset * durPerChar) * 1000) / 1000,
          end: Math.round((start + (charOffset + tokenChars) * durPerChar) * 1000) / 1000,
        });
        charOffset += tokenChars;
      } else {
        const chars = [...token];
        for (let ci = 0; ci < chars.length; ci++) {
          words.push({
            word: chars[ci],
            start: Math.round((start + (charOffset + ci) * durPerChar) * 1000) / 1000,
            end: Math.round((start + (charOffset + ci + 1) * durPerChar) * 1000) / 1000,
          });
        }
        charOffset += chars.length;
      }
    }

    segments.push({ start, end, text, words });
  }

  const totalChars = segments.reduce((sum, s) => sum + s.words.length, 0);
  console.log(`[transform-fallback] ${segments.length} segments, ${totalChars} chars (chunk mode)`);

  return {
    segments,
    language: output.detected_language ? String(output.detected_language) : undefined,
  };
}

/** Generate ASS content from JSON data string — pure in-memory, no filesystem */
export async function generateAss(
  jsonContent: string,
  options: {
    mode: "pause" | "word" | "smart";
    orientation: "portrait" | "landscape";
    pauseThreshold?: number;
    maxChars?: number;
    language?: string;
    fontName?: string;
    fontSize?: number;
    primaryColor?: string;
    outlineColor?: string;
    backColor?: string;
    outlineWidth?: number;
    shadowDepth?: number;
    bold?: boolean;
    italic?: boolean;
    alignment?: number;
    marginV?: number;
  }
): Promise<{ success: boolean; content?: string; captions?: number; error?: string }> {
  try {
    const data = JSON.parse(jsonContent);

    const mode = options.mode === "word" ? "word" : options.mode === "smart" ? "smart" : "pause";
    const maxChars = options.maxChars || (options.orientation === "portrait" ? 16 : 32);
    const pauseThreshold = options.pauseThreshold || 0.3;

    console.log(`[ass] Generating ASS (TypeScript): mode=${mode}, orientation=${options.orientation}, threshold=${pauseThreshold}, maxChars=${maxChars}`);

    const { content, captionCount } = await generateAssContent(data, {
      mode,
      orientation: options.orientation,
      pauseThreshold,
      maxChars,
      lang: options.language,
      fontName: options.fontName,
      fontSize: options.fontSize,
      primaryColor: options.primaryColor,
      outlineColor: options.outlineColor,
      backColor: options.backColor,
      outlineWidth: options.outlineWidth,
      shadowDepth: options.shadowDepth,
      bold: options.bold,
      italic: options.italic,
      alignment: options.alignment,
      marginV: options.marginV,
    });

    console.log(`[ass] ✅ Generated ${captionCount} captions`);

    return { success: true, content, captions: captionCount };
  } catch (error) {
    console.error("[ass] Generation error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "ASS generation failed",
    };
  }
}

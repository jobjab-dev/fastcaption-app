import Replicate from "replicate";
import { generateAssContent } from "./ass-generator";
import type { AsrModelId } from "./asr-models";
import { getWhisperLanguageName } from "./languages";
import { correctTranscription } from "./gemini-text-corrector";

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
  model?: AsrModelId;
  aiProofread?: boolean;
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

type ReplicateIdentifier = `${string}/${string}` | `${string}/${string}:${string}`;

const REPLICATE_SLUGS = {
  elevenlabsScribeV2: "elevenlabs/scribe-v2",
  whisperTurbo:
    "thomasmol/whisper-diarization:744c4f2bffae674f82e79ed46f9cc54796d4903b3e20e68353e05a93eb10a55c",
  whisperReplicate:
    "vaibhavs10/incredibly-fast-whisper:c6433aab18b7318bbae316495f1a097fc067deef7d59dc2f33e45077ae5956c7",
  whisperX:
    "victor-upmeet/whisperx:655845d6190ef70573c669245f245892cd039df4b880a1e3a65852c09252f5cc",
  gpt4oTranscribe: "openai/gpt-4o-transcribe",
} as const satisfies Record<string, ReplicateIdentifier>;

/** Shared Replicate prediction executor with abort handling, GPU timeout guard, and 429 retries. */
async function runReplicateWithTimeout(
  model: ReplicateIdentifier,
  input: Record<string, unknown>,
  options: TranscriptionOptions,
  tag: string
): Promise<{ output: unknown; runTime: number }> {
  const replicate = getReplicate();
  const MAX_RETRIES = 3;
  let lastError: unknown = null;

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    const startTime = Date.now();
    const durationEst = options.durationHint || 300;
    const gpuTimeoutSec = Math.max(60, durationEst * 3);
    let lastStatus = "";
    let lastLogLength = 0;

    try {
      const output = await replicate.run(
        model,
        {
          input,
          wait: { mode: "poll" as const, interval: 2000 },
        },
        (prediction) => {
          const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);

          if (options.abortSignal?.aborted) {
            if (prediction.id) {
              replicate.predictions.cancel(prediction.id).catch(() => {});
            }
            throw new Error("Client aborted request");
          }

          if (prediction.status !== lastStatus) {
            lastStatus = prediction.status;
            const gpuTime = prediction.metrics?.predict_time
              ? ` (GPU: ${prediction.metrics.predict_time.toFixed(1)}s)`
              : "";
            console.log(`[${tag}] ${elapsed}s — Status: ${prediction.status}${gpuTime}`);
          }

          const elapsedSec = (Date.now() - startTime) / 1000;
          if (elapsedSec > gpuTimeoutSec) {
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
                if (line.trim()) console.log(`[${tag}] ${line.trim()}`);
              }
            }
            lastLogLength = prediction.logs.length;
          }
        }
      );

      return { output, runTime: (Date.now() - startTime) / 1000 };
    } catch (err: unknown) {
      lastError = err;
      const retryDelay = getRateLimitDelay(err);
      if (retryDelay && attempt < MAX_RETRIES) {
        console.warn(`[${tag}] Rate limited (429), waiting ${retryDelay}s before retry ${attempt + 1}/${MAX_RETRIES}...`);
        await sleep(retryDelay * 1000);
        continue;
      }
      throw err;
    }
  }

  throw lastError || new Error(`${tag} failed`);
}

/** Run transcription with a URL input across Replicate ASR models.
 *  Returns JSON result as a string for storage in DB.
 */
export async function runTranscription(
  audioUrl: string,
  options: TranscriptionOptions
): Promise<TranscriptionResult> {
  const modelId: AsrModelId = options.model || "whisper-replicate";
  let result: TranscriptionResult;

  try {
    switch (modelId) {
      case "elevenlabs-scribe-v2":
        result = await runReplicateScribeV2(audioUrl, options);
        break;
      case "whisper-turbo":
        result = await runReplicateWhisperTurbo(audioUrl, options);
        break;
      case "whisperx":
        result = await runReplicateWhisperX(audioUrl, options);
        break;
      case "gpt-4o-transcribe":
        result = await runReplicateOpenAiTranscribe(
          audioUrl,
          options,
          REPLICATE_SLUGS.gpt4oTranscribe,
          "gpt-4o-transcribe"
        );
        break;
      case "whisper-replicate":
      default:
        result = await runReplicateFastWhisper(audioUrl, options);
        break;
    }
  } catch (err) {
    return {
      success: false,
      error: `Transcription failed: ${err instanceof Error ? err.message : "Unknown error"}`,
    };
  }

  if (options.aiProofread && result.success && result.resultJson) {
    try {
      const targetLang = options.language && options.language !== "auto" ? options.language : "en";
      const corrected = await correctTranscription(result.resultJson, targetLang);
      return { ...result, resultJson: corrected };
    } catch (err) {
      console.warn("[worker] Gemini proofread skipped due to error:", err);
    }
  }

  return result;
}

/** Normalize Replicate segment arrays (used by WhisperX & Whisper V3 Turbo) */
function normalizeSegmentArray(
  rawSegments: Array<Record<string, unknown>>,
  languageHint?: string
): Array<{
  start: number;
  end: number;
  text: string;
  words: Array<{ word: string; start: number; end: number }>;
}> {
  const segments: Array<{
    start: number;
    end: number;
    text: string;
    words: Array<{ word: string; start: number; end: number }>;
  }> = [];

  for (const seg of rawSegments) {
    const start = Number(seg.start) || 0;
    const text = String(seg.text || "").trim();
    if (!text) continue;
    const rawEnd = Number(seg.end) || start + Math.max(0.5, [...text].length * 0.08);
    const end = rawEnd > start ? rawEnd : start + 0.5;

    const rawWords = Array.isArray(seg.words) ? (seg.words as Array<Record<string, unknown>>) : [];
    const parsedWords = rawWords
      .map((w) => {
        const word = String(w.word || w.text || "").trim();
        const ws = w.start != null ? Number(w.start) : Number.NaN;
        const we = w.end != null ? Number(w.end) : Number.NaN;
        return { word, start: ws, end: we };
      })
      .filter((w) => w.word.length > 0 && Number.isFinite(w.start) && Number.isFinite(w.end));

    const words =
      parsedWords.length > 0
        ? parsedWords.map((w) => ({
            word: w.word,
            start: w.start,
            end: Math.max(w.start, w.end),
          }))
        : tokenizeSegmentWords(text, start, end, languageHint);

    const hasNoSpaceScript = isNoSpaceScriptToken(text);
    const maxLen = hasNoSpaceScript ? 34 : 42;
    if (words.length > 1 && ([...text].length > maxLen || end - start > 5.0)) {
      segments.push(...groupWordsToSegments(words, languageHint));
    } else {
      segments.push({ start, end, text, words });
    }
  }

  return segments;
}

/** 1. Replicate default: vaibhavs10/incredibly-fast-whisper */
async function runReplicateFastWhisper(
  audioUrl: string,
  options: TranscriptionOptions
): Promise<TranscriptionResult> {
  const language = getWhisperLanguageName(options.language);
  const batchSizes = [64, 24, 8];

  for (const batchSize of batchSizes) {
    const charLevelLangs = ["th", "thai", "zh", "chinese", "ja", "japanese", "ko", "korean", "lo", "lao", "km", "khmer", "my", "myanmar"];
    const forceChunk = charLevelLangs.some(
      (l) => language.toLowerCase().startsWith(l) || options.language.toLowerCase() === l
    );
    const effectiveTsMode = forceChunk ? "chunk" : (options.timestampMode || "chunk");

    try {
      const { output, runTime } = await runReplicateWithTimeout(
        REPLICATE_SLUGS.whisperReplicate,
        {
          audio: audioUrl,
          task: "transcribe",
          timestamp: effectiveTsMode,
          batch_size: batchSize,
          language,
        },
        options,
        "replicate-whisper"
      );

      const result = transformFallbackModelOutput(
        output as Record<string, unknown>,
        options.language,
        effectiveTsMode
      );
      return {
        success: true,
        resultJson: JSON.stringify(result, null, 2),
        segments: result.segments?.length ?? 0,
        replicateRunTime: runTime,
        modelUsed: "whisper-replicate",
      };
    } catch (err: unknown) {
      const errMsg = err instanceof Error ? err.message : String(err);
      const isOOM = errMsg.includes("CUDA out of memory") || errMsg.includes("OOM");
      if (isOOM && batchSize !== batchSizes[batchSizes.length - 1]) {
        console.warn(`[replicate-whisper] OOM with batch_size=${batchSize}, retrying with smaller batch...`);
        continue;
      }
      throw err;
    }
  }

  return { success: false, error: "All batch sizes exhausted" };
}

/** 2. Replicate official: elevenlabs/scribe-v2 */
async function runReplicateScribeV2(
  audioUrl: string,
  options: TranscriptionOptions
): Promise<TranscriptionResult> {
  const languageCode =
    options.language && options.language !== "auto" ? options.language : "auto";

  const { output, runTime } = await runReplicateWithTimeout(
    REPLICATE_SLUGS.elevenlabsScribeV2,
    {
      audio: audioUrl,
      timestamps_granularity: "word",
      language_code: languageCode,
    },
    options,
    "replicate-scribe-v2"
  );

  const data = (output || {}) as {
    language_code?: string;
    text?: string;
    words?: Array<{ text?: string; type?: string; start?: number; end?: number }>;
  };

  const detectedLang = data.language_code || (languageCode === "auto" ? undefined : languageCode);
  const wordTokens = (data.words || [])
    .filter((w) => (w.type === "word" || !w.type) && w.text && w.text.trim().length > 0)
    .map((w) => ({
      word: String(w.text).trim(),
      start: Number(w.start) || 0,
      end: Math.max(Number(w.start) || 0, Number(w.end) || 0),
    }));

  let segments = groupWordsToSegments(wordTokens, detectedLang);
  if (!segments.length && data.text?.trim()) {
    const dur = Math.max(1, options.durationHint || 10);
    segments = groupWordsToSegments(
      tokenizeSegmentWords(data.text.trim(), 0, dur, detectedLang),
      detectedLang
    );
  }

  return {
    success: true,
    resultJson: JSON.stringify({ segments, language: detectedLang }, null, 2),
    segments: segments.length,
    replicateRunTime: runTime,
    modelUsed: "elevenlabs-scribe-v2",
  };
}

/** 3. Replicate: thomasmol/whisper-diarization (Whisper V3 Turbo) */
async function runReplicateWhisperTurbo(
  audioUrl: string,
  options: TranscriptionOptions
): Promise<TranscriptionResult> {
  const input: Record<string, unknown> = { file_url: audioUrl };
  if (options.language && options.language !== "auto") {
    input.language = options.language;
  }

  const { output, runTime } = await runReplicateWithTimeout(
    REPLICATE_SLUGS.whisperTurbo,
    input,
    options,
    "replicate-whisper-turbo"
  );

  const data = (output || {}) as {
    language?: string | null;
    segments?: Array<Record<string, unknown>>;
  };

  const detectedLang = data.language || (options.language !== "auto" ? options.language : undefined);
  const segments = Array.isArray(data.segments)
    ? normalizeSegmentArray(data.segments, detectedLang)
    : [];

  return {
    success: true,
    resultJson: JSON.stringify({ segments, language: detectedLang }, null, 2),
    segments: segments.length,
    replicateRunTime: runTime,
    modelUsed: "whisper-turbo",
  };
}

/** 4. Replicate: victor-upmeet/whisperx (with automatic align_output fallback) */
async function runReplicateWhisperX(
  audioUrl: string,
  options: TranscriptionOptions
): Promise<TranscriptionResult> {
  const buildInput = (alignOutput: boolean): Record<string, unknown> => {
    const inp: Record<string, unknown> = {
      audio_file: audioUrl,
      align_output: alignOutput,
      batch_size: 32,
    };
    if (options.language && options.language !== "auto") {
      inp.language = options.language;
    }
    return inp;
  };

  let res: { output: unknown; runTime: number };
  try {
    res = await runReplicateWithTimeout(
      REPLICATE_SLUGS.whisperX,
      buildInput(true),
      options,
      "replicate-whisperx"
    );
  } catch (err) {
    if (options.abortSignal?.aborted) throw err;
    console.warn("[replicate-whisperx] Retrying with align_output=false:", err);
    res = await runReplicateWithTimeout(
      REPLICATE_SLUGS.whisperX,
      buildInput(false),
      options,
      "replicate-whisperx"
    );
  }

  const data = (res.output || {}) as {
    detected_language?: string;
    segments?: Array<Record<string, unknown>>;
  };

  const detectedLang =
    data.detected_language || (options.language !== "auto" ? options.language : undefined);
  const segments = Array.isArray(data.segments)
    ? normalizeSegmentArray(data.segments, detectedLang)
    : [];

  return {
    success: true,
    resultJson: JSON.stringify({ segments, language: detectedLang }, null, 2),
    segments: segments.length,
    replicateRunTime: res.runTime,
    modelUsed: "whisperx",
  };
}

/** 5. Replicate official: openai/gpt-4o-transcribe */
async function runReplicateOpenAiTranscribe(
  audioUrl: string,
  options: TranscriptionOptions,
  slug: ReplicateIdentifier,
  modelId: "gpt-4o-transcribe"
): Promise<TranscriptionResult> {
  const input: Record<string, unknown> = { audio_file: audioUrl };
  if (options.language && options.language !== "auto") {
    input.language = options.language;
  }

  const { output, runTime } = await runReplicateWithTimeout(
    slug,
    input,
    options,
    `replicate-${modelId}`
  );

  const fullText = (
    Array.isArray(output) ? output.join("") : String(output || "")
  ).trim();

  if (!fullText) {
    return {
      success: true,
      resultJson: JSON.stringify({ segments: [], language: options.language }, null, 2),
      segments: 0,
      replicateRunTime: runTime,
      modelUsed: modelId,
    };
  }

  const totalDur = Math.max(1, options.durationHint || 10);
  const words = tokenizeSegmentWords(fullText, 0, totalDur, options.language);
  const segments = groupWordsToSegments(words, options.language);

  return {
    success: true,
    resultJson: JSON.stringify({ segments, language: options.language }, null, 2),
    segments: segments.length,
    replicateRunTime: runTime,
    modelUsed: modelId,
  };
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

    console.log(`[align] Applied ${totalFixed} text fixes across ${segments.length} segments`);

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

function isNoSpaceScriptToken(s: string): boolean {
  return /[\u0E00-\u0E7F\u0E80-\u0EFF\u1780-\u17FF\u1000-\u109F\u3040-\u30FF\u4E00-\u9FFF]/.test(s);
}

function joinTokensForText(words: Array<{ word: string }>): string {
  let out = "";
  for (let i = 0; i < words.length; i++) {
    const w = words[i].word;
    if (!w) continue;
    if (i > 0) {
      const prev = words[i - 1].word;
      if (!(isNoSpaceScriptToken(prev) && isNoSpaceScriptToken(w))) {
        out += " ";
      }
    }
    out += w;
  }
  return out.trim();
}

function tokenizeSegmentWords(
  text: string,
  start: number,
  end: number,
  languageHint?: string
): Array<{ word: string; start: number; end: number }> {
  const spacedTokens = text.split(/(\s+)/).filter((t) => t.trim().length > 0);
  const segLocale =
    languageHint && languageHint !== "auto" && languageHint !== "None"
      ? languageHint
      : /[\u0E00-\u0E7F]/.test(text)
        ? "th"
        : "en";

  const finalTokens: string[] = [];
  const hasSegmenter = typeof Intl !== "undefined" && "Segmenter" in Intl;
  const segmenter = hasSegmenter
    ? new Intl.Segmenter(segLocale, { granularity: "word" })
    : null;

  for (const tok of spacedTokens) {
    if (!isNoSpaceScriptToken(tok) || !segmenter) {
      finalTokens.push(tok);
      continue;
    }
    const parts = [...segmenter.segment(tok)]
      .map((s) => s.segment.trim())
      .filter(Boolean);
    if (parts.length > 0) {
      finalTokens.push(...parts);
    } else {
      finalTokens.push(tok);
    }
  }

  const totalChars = finalTokens.reduce((sum, t) => sum + [...t].length, 0) || 1;
  const duration = Math.max(0.1, end - start);
  const durPerChar = duration / totalChars;

  const words: Array<{ word: string; start: number; end: number }> = [];
  let charOffset = 0;
  for (const tok of finalTokens) {
    const len = Math.max(1, [...tok].length);
    words.push({
      word: tok,
      start: Math.round((start + charOffset * durPerChar) * 1000) / 1000,
      end: Math.round((start + (charOffset + len) * durPerChar) * 1000) / 1000,
    });
    charOffset += len;
  }
  return words;
}

/**
 * Group native word-level timestamps into balanced subtitle segments.
 * Preserves each word's exact start/end timestamp for karaoke & studio timeline editing.
 */
export function groupWordsToSegments(
  words: Array<{ word: string; start: number; end: number }>,
  language?: string
): Array<{
  start: number;
  end: number;
  text: string;
  words: Array<{ start: number; end: number; word: string }>;
}> {
  if (!words.length) return [];

  const isNonSpaced =
    Boolean(
      language && ["th", "zh", "ja", "ko", "lo", "km", "my"].includes(language.toLowerCase())
    ) || words.some((w) => isNoSpaceScriptToken(w.word));
  const maxWordsPerSeg = isNonSpaced ? 10 : 8;
  const maxCharsPerSeg = isNonSpaced ? 34 : 38;
  const maxSegDurationSec = 4.5;
  const pauseSplitSec = 0.65;

  const segments: Array<{
    start: number;
    end: number;
    text: string;
    words: Array<{ start: number; end: number; word: string }>;
  }> = [];

  let current: Array<{ start: number; end: number; word: string }> = [];
  let charCount = 0;

  const flush = () => {
    if (!current.length) return;
    segments.push({
      start: current[0].start,
      end: Math.max(current[0].start + 0.1, current[current.length - 1].end),
      text: joinTokensForText(current),
      words: current,
    });
    current = [];
    charCount = 0;
  };

  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    if (!w.word.trim()) continue;
    const prev = current[current.length - 1];
    const wordChars = [...w.word].length + (isNonSpaced ? 0 : 1);
    if (
      prev &&
      (w.start - prev.end >= pauseSplitSec ||
        w.end - current[0].start > maxSegDurationSec ||
        (current.length > 0 && charCount + wordChars > maxCharsPerSeg))
    ) {
      flush();
    }

    current.push(w);
    charCount += wordChars;

    const endsSentence = /[.!?。！？]$/.test(w.word.trim());
    if (
      endsSentence ||
      current.length >= maxWordsPerSeg ||
      charCount >= maxCharsPerSeg
    ) {
      flush();
    }
  }

  flush();
  return segments;
}

/** Transform incredibly-fast-whisper chunk output to our internal format. */
export function transformFallbackModelOutput(
  output: Record<string, unknown>,
  languageHint?: string,
  timestampMode?: "chunk" | "word"
): {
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

  const detectedLang = output.detected_language
    ? String(output.detected_language)
    : languageHint;

  const parsedChunks: Array<{ start: number; end: number; text: string }> = [];
  for (const chunk of rawChunks) {
    const ts = chunk.timestamp as [number, number | null] | undefined;
    if (!ts || !Array.isArray(ts)) continue;
    const start = Number(ts[0]) || 0;
    const text = String(chunk.text || "").trim();
    if (!text) continue;
    const rawEnd = ts[1] != null ? Number(ts[1]) : start + Math.max(0.5, [...text].length * 0.08);
    const end = rawEnd > start ? rawEnd : start + Math.max(0.2, [...text].length * 0.08);
    parsedChunks.push({ start, end, text });
  }

  // Detect word-level chunks (from timestamp="word") and group them into readable phrase segments
  // while preserving 100% exact native word timestamps in `segment.words` for karaoke highlighting.
  const singleWordCount = parsedChunks.filter((c) => !/\s/.test(c.text)).length;
  const isWordLevel =
    timestampMode === "word" ||
    (parsedChunks.length > 3 && singleWordCount / parsedChunks.length >= 0.7);

  if (isWordLevel) {
    const wordTokens = parsedChunks.map((c) => ({
      word: c.text,
      start: c.start,
      end: c.end,
    }));
    const grouped = groupWordsToSegments(wordTokens, detectedLang);
    return {
      segments: grouped,
      language: output.detected_language ? String(output.detected_language) : undefined,
    };
  }

  const segments: Array<{
    start: number; end: number; text: string;
    words: Array<{ start: number; end: number; word: string }>;
  }> = [];

  for (const chunk of parsedChunks) {
    const words = tokenizeSegmentWords(chunk.text, chunk.start, chunk.end, detectedLang);
    const hasNoSpace = isNoSpaceScriptToken(chunk.text);
    const maxLen = hasNoSpace ? 34 : 42;
    if (words.length > 1 && ([...chunk.text].length > maxLen || chunk.end - chunk.start > 5.0)) {
      segments.push(...groupWordsToSegments(words, detectedLang));
    } else {
      segments.push({ start: chunk.start, end: chunk.end, text: chunk.text, words });
    }
  }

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

    console.log(`[ass] Generated ${captionCount} captions`);

    return { success: true, content, captions: captionCount };
  } catch (error) {
    console.error("[ass] Generation error:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "ASS generation failed",
    };
  }
}

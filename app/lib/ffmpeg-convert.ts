/**
 * ffmpeg-convert.ts
 * Client-side video/audio -> speech-optimized audio extraction + waveform peaks.
 *
 * Tier 1: ffmpeg.wasm using our unbundled static worker (/ffmpeg/worker.js)
 *         and Blob URLs (jsdelivr primary, unpkg fallback) -> 64kbps mono 16kHz MP3.
 * Tier 2: Browser-native Web Audio API (AudioContext + OfflineAudioContext)
 *         -> 16kHz mono 16-bit PCM WAV (zero CDN/WASM dependency, <= 150MB files).
 * Tier 3: Callers may fall back to direct upload for <= 48MB video files.
 */

import type { FFmpeg } from "@ffmpeg/ffmpeg";

// Singleton ffmpeg instance + load deduplication
let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoaded = false;
let ffmpegLoadPromise: Promise<FFmpeg> | null = null;

const FFMPEG_CORE_CDNS = [
  "https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm",
  "https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm",
];

// Video file extensions that benefit from audio extraction
const VIDEO_EXTENSIONS = new Set([
  ".mp4", ".mkv", ".avi", ".mov", ".webm", ".flv", ".wmv", ".m4v", ".ts",
]);

const MAX_WEBAUDIO_BYTES = 150 * 1024 * 1024;
const MAX_WAVEFORM_BYTES = 120 * 1024 * 1024;

/**
 * Check if a file is a video file that needs audio extraction.
 */
export function needsConversion(file: File): boolean {
  const ext = getExtension(file.name);
  return VIDEO_EXTENSIONS.has(ext);
}

/**
 * Get a human-readable file size.
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Load ffmpeg.wasm using our unbundled /ffmpeg/worker.js and CDN Blob URLs.
 */
async function loadFFmpeg(): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegLoaded) return ffmpegInstance;
  if (ffmpegLoadPromise) return ffmpegLoadPromise;

  ffmpegLoadPromise = (async () => {
    const [{ FFmpeg: FFmpegCtor }, { toBlobURL }] = await Promise.all([
      import("@ffmpeg/ffmpeg"),
      import("@ffmpeg/util"),
    ]);

    const classWorkerURL = new URL("/ffmpeg/worker.js", window.location.origin).href;
    let lastError: unknown = null;

    for (const baseURL of FFMPEG_CORE_CDNS) {
      const ffmpeg = new FFmpegCtor();
      let coreBlobUrl: string | null = null;
      let wasmBlobUrl: string | null = null;
      try {
        [coreBlobUrl, wasmBlobUrl] = await Promise.all([
          toBlobURL(`${baseURL}/ffmpeg-core.js`, "text/javascript"),
          toBlobURL(`${baseURL}/ffmpeg-core.wasm`, "application/wasm"),
        ]);

        await ffmpeg.load({
          classWorkerURL,
          coreURL: coreBlobUrl,
          wasmURL: wasmBlobUrl,
        });

        ffmpegInstance = ffmpeg;
        ffmpegLoaded = true;
        return ffmpeg;
      } catch (err) {
        lastError = err;
        try {
          ffmpeg.terminate();
        } catch {
          // ignore terminate errors
        }
        if (coreBlobUrl) URL.revokeObjectURL(coreBlobUrl);
        if (wasmBlobUrl) URL.revokeObjectURL(wasmBlobUrl);
      }
    }

    throw lastError instanceof Error
      ? lastError
      : new Error(String(lastError || "Failed to load FFmpeg core"));
  })().catch((err) => {
    ffmpegInstance = null;
    ffmpegLoaded = false;
    ffmpegLoadPromise = null;
    throw err;
  });

  return ffmpegLoadPromise;
}

export interface ConvertProgress {
  stage: "loading" | "converting" | "done" | "error";
  progress: number; // 0-100
  message: string;
  outputSize?: number;
}

/**
 * Measure local audio/video duration cleanly in browser metadata without uploading.
 */
export function measureAudioDuration(file: File): Promise<number | null> {
  if (typeof document === "undefined" || typeof URL === "undefined") {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    const isVideo = needsConversion(file) || file.type.startsWith("video/");
    const el = document.createElement(isVideo ? "video" : "audio");
    const objectUrl = URL.createObjectURL(file);
    let settled = false;

    const finish = (val: number | null) => {
      if (settled) return;
      settled = true;
      URL.revokeObjectURL(objectUrl);
      el.removeAttribute("src");
      el.load();
      resolve(val);
    };

    const timer = setTimeout(() => finish(null), 5000);
    el.preload = "metadata";
    el.onloadedmetadata = () => {
      clearTimeout(timer);
      const d = el.duration;
      finish(Number.isFinite(d) && d > 0 ? d : null);
    };
    el.onerror = () => {
      clearTimeout(timer);
      finish(null);
    };
    el.src = objectUrl;
  });
}

/**
 * Encode mono Float32 PCM samples into a 16-bit PCM WAV Blob.
 */
function encodeMonoWav(samples: Float32Array, sampleRate: number): Blob {
  const numSamples = samples.length;
  const dataSize = numSamples * 2;
  const buffer = new ArrayBuffer(44 + dataSize);
  const view = new DataView(buffer);

  const writeStr = (offset: number, str: string) => {
    for (let i = 0; i < str.length; i++) {
      view.setUint8(offset + i, str.charCodeAt(i));
    }
  };

  writeStr(0, "RIFF");
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, "WAVE");
  writeStr(12, "fmt ");
  view.setUint32(16, 16, true); // PCM chunk size
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true); // byte rate
  view.setUint16(32, 2, true); // block align
  view.setUint16(34, 16, true); // bits per sample
  writeStr(36, "data");
  view.setUint32(40, dataSize, true);

  let offset = 44;
  for (let i = 0; i < numSamples; i++) {
    const clamped = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(offset, clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff, true);
    offset += 2;
  }

  return new Blob([buffer], { type: "audio/wav" });
}

/**
 * Tier 2 fallback: extract 16kHz mono 16-bit WAV natively with Web Audio API.
 * Zero CDN or WASM required.
 */
async function extractWavWithWebAudio(
  file: File,
  onProgress?: (p: ConvertProgress) => void
): Promise<File> {
  if (typeof window === "undefined") {
    throw new Error("Web Audio API is unavailable outside the browser");
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx || typeof OfflineAudioContext === "undefined") {
    throw new Error("Browser Web Audio API is unavailable");
  }

  onProgress?.({
    stage: "converting",
    progress: 30,
    message: "Using browser native audio extractor...",
  });

  const arrayBuffer = await file.arrayBuffer();
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const targetRate = 16000;
    const frameCount = Math.max(1, Math.ceil(decoded.duration * targetRate));

    onProgress?.({
      stage: "converting",
      progress: 65,
      message: "Resampling speech audio (16kHz mono)...",
    });

    const offline = new OfflineAudioContext(1, frameCount, targetRate);
    const source = offline.createBufferSource();
    source.buffer = decoded;
    source.connect(offline.destination);
    source.start(0);

    const rendered = await offline.startRendering();
    const wavBlob = encodeMonoWav(rendered.getChannelData(0), targetRate);
    const wavFile = new File(
      [wavBlob],
      file.name.replace(/\.[^.]+$/, ".wav"),
      { type: "audio/wav" }
    );

    onProgress?.({
      stage: "done",
      progress: 100,
      message: `Audio ready (${formatFileSize(file.size)} -> ${formatFileSize(wavFile.size)})`,
      outputSize: wavFile.size,
    });

    return wavFile;
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * Tier 1: extract speech-optimized MP3 (64kbps mono 16kHz) via ffmpeg.wasm.
 */
async function extractMp3WithFFmpeg(
  file: File,
  onProgress?: (p: ConvertProgress) => void
): Promise<File> {
  let ffmpeg: FFmpeg | null = null;
  let mountedDir: string | null = null;
  let wroteInputName: string | null = null;
  const outputName = `output_${Date.now()}.mp3`;
  const recentLogs: string[] = [];

  const logHandler = ({ message }: { message: string }) => {
    if (!message) return;
    recentLogs.push(message);
    if (recentLogs.length > 12) recentLogs.shift();
  };

  const progressHandler = ({ progress }: { progress: number }) => {
    const pct = Math.min(95, 20 + Math.round(Math.max(0, Math.min(1, progress)) * 75));
    onProgress?.({
      stage: "converting",
      progress: pct,
      message: `Extracting speech audio... ${pct}%`,
    });
  };

  try {
    onProgress?.({
      stage: "loading",
      progress: 10,
      message: "Loading audio extractor...",
    });

    ffmpeg = await loadFFmpeg();
    ffmpeg.on("log", logHandler);

    onProgress?.({
      stage: "converting",
      progress: 20,
      message: `Reading local file (${formatFileSize(file.size)})...`,
    });

    const ext = getExtension(file.name) || ".mp4";
    const safeAsciiName = `input_${Date.now()}${ext}`;
    let inputPath: string | null = null;

    if (file.size >= 48 * 1024 * 1024) {
      const mountDir = `/worker_${Date.now()}`;
      try {
        await ffmpeg.createDir(mountDir);
        const asciiFile = new File([file], safeAsciiName, { type: file.type });
        const mounted = await ffmpeg.mount(
          "WORKERFS" as never,
          { files: [asciiFile] },
          mountDir
        );
        if (mounted) {
          mountedDir = mountDir;
          inputPath = `${mountDir}/${safeAsciiName}`;
        } else {
          await ffmpeg.deleteDir(mountDir).catch(() => {});
        }
      } catch {
        await ffmpeg.deleteDir(mountDir).catch(() => {});
      }
    }

    if (!inputPath) {
      const { fetchFile } = await import("@ffmpeg/util");
      await ffmpeg.writeFile(safeAsciiName, await fetchFile(file));
      wroteInputName = safeAsciiName;
      inputPath = safeAsciiName;
    }

    ffmpeg.on("progress", progressHandler);

    onProgress?.({
      stage: "converting",
      progress: 25,
      message: "Extracting speech audio (64kbps MP3)...",
    });

    const exitCode = await ffmpeg.exec([
      "-i", inputPath,
      "-vn",
      "-ac", "1",
      "-ab", "64k",
      "-ar", "16000",
      "-f", "mp3",
      outputName,
    ]);

    if (exitCode !== 0) {
      const tail = recentLogs.slice(-3).join(" | ");
      throw new Error(
        `FFmpeg exited with code ${exitCode}${tail ? ` (${tail})` : ""}`
      );
    }

    const outputData = await ffmpeg.readFile(outputName);
    // @ts-expect-error -- ffmpeg.wasm FileData is Uint8Array at runtime, TS strict mode has ArrayBufferLike mismatch
    const outputBlob = new Blob([outputData], { type: "audio/mpeg" });
    if (outputBlob.size === 0) {
      throw new Error("Extracted audio is empty (video may have no audio track)");
    }

    const outputFile = new File(
      [outputBlob],
      file.name.replace(/\.[^.]+$/, ".mp3"),
      { type: "audio/mpeg" }
    );

    onProgress?.({
      stage: "done",
      progress: 100,
      message: `Audio ready (${formatFileSize(file.size)} -> ${formatFileSize(outputFile.size)})`,
      outputSize: outputFile.size,
    });

    return outputFile;
  } finally {
    if (ffmpeg) {
      ffmpeg.off("progress", progressHandler);
      ffmpeg.off("log", logHandler);
      if (mountedDir) {
        await ffmpeg.unmount(mountedDir).catch(() => {});
        await ffmpeg.deleteDir(mountedDir).catch(() => {});
      }
      if (wroteInputName) {
        await ffmpeg.deleteFile(wroteInputName).catch(() => {});
      }
      await ffmpeg.deleteFile(outputName).catch(() => {});
    }
  }
}

/**
 * Convert a video file to speech-optimized audio (Tier 1: ffmpeg.wasm MP3,
 * Tier 2: browser-native Web Audio 16kHz WAV fallback for <= 150MB files).
 */
export async function convertToMp3(
  file: File,
  onProgress?: (p: ConvertProgress) => void
): Promise<File> {
  if (!needsConversion(file)) {
    onProgress?.({
      stage: "done",
      progress: 100,
      message: "Audio file ready — no conversion needed",
    });
    return file;
  }

  try {
    return await extractMp3WithFFmpeg(file, onProgress);
  } catch (ffmpegErr) {
    console.warn("[ffmpeg-convert] FFmpeg extraction failed, checking Web Audio fallback:", ffmpegErr);

    if (file.size <= MAX_WEBAUDIO_BYTES) {
      try {
        return await extractWavWithWebAudio(file, onProgress);
      } catch (webAudioErr) {
        const detail =
          ffmpegErr instanceof Error ? ffmpegErr.message : String(ffmpegErr);
        const fallbackDetail =
          webAudioErr instanceof Error ? webAudioErr.message : String(webAudioErr);
        const combined = new Error(
          `Audio extraction failed (${detail}; fallback: ${fallbackDetail})`
        );
        onProgress?.({
          stage: "error",
          progress: 0,
          message: combined.message,
        });
        throw combined;
      }
    }

    const err =
      ffmpegErr instanceof Error ? ffmpegErr : new Error(String(ffmpegErr));
    onProgress?.({
      stage: "error",
      progress: 0,
      message: `Audio extraction failed: ${err.message}`,
    });
    throw err;
  }
}

/**
 * Decode lightweight normalized audio waveform peaks [0..1] for the Studio timeline.
 * Skips files > 120MB to protect browser RAM and never throws.
 */
export async function extractWaveformPeaks(
  file: File,
  barCount = 240
): Promise<number[] | null> {
  if (typeof window === "undefined" || file.size > MAX_WAVEFORM_BYTES) {
    return null;
  }
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) return null;

  const ctx = new AudioCtx();
  try {
    const arrayBuffer = await file.arrayBuffer();
    const decoded = await ctx.decodeAudioData(arrayBuffer.slice(0));
    const channelData = decoded.getChannelData(0);
    if (!channelData || channelData.length === 0) return null;

    const bars = Math.max(24, Math.min(600, Math.round(barCount)));
    const blockSize = Math.max(1, Math.floor(channelData.length / bars));
    const step = Math.max(1, Math.floor(blockSize / 64));
    const rawPeaks = new Array<number>(bars).fill(0);
    let maxPeak = 0.001;

    for (let i = 0; i < bars; i++) {
      const start = i * blockSize;
      const end = Math.min(channelData.length, start + blockSize);
      let peak = 0;
      for (let j = start; j < end; j += step) {
        const v = Math.abs(channelData[j]);
        if (v > peak) peak = v;
      }
      rawPeaks[i] = peak;
      if (peak > maxPeak) maxPeak = peak;
    }

    return rawPeaks.map((p) => Math.max(0.04, Math.min(1, p / maxPeak)));
  } catch {
    return null;
  } finally {
    await ctx.close().catch(() => {});
  }
}

/**
 * Remux/transcode a recorded WebM blob to an H.264/AAC MP4 blob via ffmpeg.wasm.
 */
export async function remuxWebmToMp4(
  webmBlob: Blob,
  onProgress?: (pct: number) => void
): Promise<Blob> {
  const ffmpeg = await loadFFmpeg();
  const inputName = `export_in_${Date.now()}.webm`;
  const outputName = `export_out_${Date.now()}.mp4`;

  const progressHandler = ({ progress }: { progress: number }) => {
    const pct = Math.max(0, Math.min(99, Math.round(progress * 100)));
    onProgress?.(pct);
  };
  ffmpeg.on("progress", progressHandler);

  try {
    const { fetchFile } = await import("@ffmpeg/util");
    await ffmpeg.writeFile(inputName, await fetchFile(webmBlob));

    let code = await ffmpeg.exec([
      "-i",
      inputName,
      "-c:v",
      "libx264",
      "-preset",
      "veryfast",
      "-crf",
      "22",
      "-pix_fmt",
      "yuv420p",
      "-c:a",
      "aac",
      "-b:a",
      "128k",
      "-movflags",
      "+faststart",
      outputName,
    ]);

    if (code !== 0) {
      // Fallback to container remux if libx264 is unavailable in the core build
      code = await ffmpeg.exec(["-i", inputName, "-c", "copy", outputName]);
    }
    if (code !== 0) {
      throw new Error(`MP4 conversion failed (exit code ${code})`);
    }

    const outData = await ffmpeg.readFile(outputName);
    onProgress?.(100);
    // @ts-expect-error -- ffmpeg.wasm FileData is Uint8Array at runtime
    return new Blob([outData], { type: "video/mp4" });
  } finally {
    ffmpeg.off("progress", progressHandler);
    await ffmpeg.deleteFile(inputName).catch(() => {});
    await ffmpeg.deleteFile(outputName).catch(() => {});
  }
}

function getExtension(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return dot >= 0 ? filename.substring(dot).toLowerCase() : "";
}

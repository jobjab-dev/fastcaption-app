/**
 * ffmpeg-convert.ts
 * Client-side video/audio → MP3 conversion using ffmpeg.wasm
 * 
 * Loads ffmpeg from CDN (unpkg) to avoid bloating the bundle.
 * Converts to 128kbps mono MP3 — optimal for Whisper transcription.
 */

import type { FFmpeg } from "@ffmpeg/ffmpeg";

// Singleton ffmpeg instance
let ffmpegInstance: FFmpeg | null = null;
let ffmpegLoaded = false;

// Video file extensions that need conversion to mp3
const VIDEO_EXTENSIONS = new Set([
  ".mp4", ".mkv", ".avi", ".mov", ".webm", ".flv", ".wmv", ".m4v", ".ts",
]);

/**
 * Check if a file needs conversion (is it a video file?)
 */
export function needsConversion(file: File): boolean {
  const ext = "." + file.name.split(".").pop()?.toLowerCase();
  return VIDEO_EXTENSIONS.has(ext);
}

/**
 * Get a human-readable file size
 */
export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

/**
 * Load ffmpeg.wasm from CDN
 */
async function loadFFmpeg(
  onLog?: (msg: string) => void
): Promise<FFmpeg> {
  if (ffmpegInstance && ffmpegLoaded) return ffmpegInstance;

  const { FFmpeg: FFmpegCtor } = await import("@ffmpeg/ffmpeg");
  const ffmpeg = new FFmpegCtor();

  ffmpeg.on("log", ({ message }) => {
    onLog?.(message);
  });

  // Load from unpkg CDN — avoids bundling the 30MB wasm file
  const baseURL = "https://unpkg.com/@ffmpeg/core@0.12.10/dist/esm";

  await ffmpeg.load({
    coreURL: `${baseURL}/ffmpeg-core.js`,
    wasmURL: `${baseURL}/ffmpeg-core.wasm`,
  });

  ffmpegInstance = ffmpeg;
  ffmpegLoaded = true;
  return ffmpeg;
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
 * Convert a video/audio file to speech-optimized MP3 (64kbps mono 16kHz).
 * Uses Emscripten WORKERFS streaming mount for large files so huge local videos do not OOM.
 */
export async function convertToMp3(
  file: File,
  onProgress?: (p: ConvertProgress) => void,
): Promise<File> {
  // If already audio, skip conversion
  if (!needsConversion(file)) {
    onProgress?.({
      stage: "done",
      progress: 100,
      message: "Audio file ready — no conversion needed",
    });
    return file;
  }

  let ffmpeg: FFmpeg | null = null;
  let mountedDir: string | null = null;
  let wroteInputName: string | null = null;
  const outputName = `output_${Date.now()}.mp3`;
  const progressHandler = ({ progress }: { progress: number }) => {
    const pct = Math.min(95, 20 + Math.round(progress * 75));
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

    onProgress?.({
      stage: "converting",
      progress: 20,
      message: `Reading local file (${formatFileSize(file.size)})...`,
    });

    let inputPath: string;
    const mountDir = `/worker_${Date.now()}`;
    const useWorkerFs = file.size >= 48 * 1024 * 1024;

    if (useWorkerFs) {
      try {
        await ffmpeg.createDir(mountDir);
        await ffmpeg.mount("WORKERFS" as never, { files: [file] }, mountDir);
        mountedDir = mountDir;
        inputPath = `${mountDir}/${file.name}`;
      } catch {
        const { fetchFile } = await import("@ffmpeg/util");
        const inputName = `input_${Date.now()}${getExtension(file.name)}`;
        await ffmpeg.writeFile(inputName, await fetchFile(file));
        wroteInputName = inputName;
        inputPath = inputName;
      }
    } else {
      const { fetchFile } = await import("@ffmpeg/util");
      const inputName = `input_${Date.now()}${getExtension(file.name)}`;
      await ffmpeg.writeFile(inputName, await fetchFile(file));
      wroteInputName = inputName;
      inputPath = inputName;
    }

    ffmpeg.on("progress", progressHandler);

    onProgress?.({
      stage: "converting",
      progress: 25,
      message: "Extracting speech audio (64kbps MP3)...",
    });

    // Extract speech as 64kbps mono 16kHz MP3 (~28MB per 60 minutes)
    await ffmpeg.exec([
      "-i", inputPath,
      "-vn",
      "-ac", "1",
      "-ab", "64k",
      "-ar", "16000",
      "-f", "mp3",
      outputName,
    ]);

    const outputData = await ffmpeg.readFile(outputName);
    // @ts-expect-error -- ffmpeg.wasm FileData is Uint8Array at runtime, TS strict mode has ArrayBufferLike mismatch
    const outputBlob = new Blob([outputData], { type: "audio/mpeg" });
    const outputFile = new File(
      [outputBlob],
      file.name.replace(/\.[^.]+$/, ".mp3"),
      { type: "audio/mpeg" },
    );

    onProgress?.({
      stage: "done",
      progress: 100,
      message: `Audio ready (${formatFileSize(file.size)} -> ${formatFileSize(outputFile.size)})`,
      outputSize: outputFile.size,
    });

    return outputFile;
  } catch (error) {
    onProgress?.({
      stage: "error",
      progress: 0,
      message: `Audio extraction failed: ${error}`,
    });
    throw error;
  } finally {
    if (ffmpeg) {
      ffmpeg.off("progress", progressHandler);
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

    try {
      await ffmpeg.exec([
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
    } catch {
      // Fallback to container remux if libx264 is unavailable in the core build
      await ffmpeg.exec(["-i", inputName, "-c", "copy", outputName]);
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

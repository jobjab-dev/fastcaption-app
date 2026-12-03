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
 * Convert a video/audio file to MP3 (128kbps mono)
 * 
 * @param file - Input file (video or audio)
 * @param onProgress - Progress callback
 * @returns Converted MP3 File, or the original file if no conversion needed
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
      message: "ไฟล์เสียง — ไม่ต้องแปลง",
    });
    return file;
  }

  try {
    // Stage 1: Load ffmpeg
    onProgress?.({
      stage: "loading",
      progress: 10,
      message: "กำลังโหลดตัวแปลงไฟล์...",
    });

    const ffmpeg = await loadFFmpeg();

    // Stage 2: Write input file
    onProgress?.({
      stage: "converting",
      progress: 20,
      message: `กำลังอ่านไฟล์ ${formatFileSize(file.size)}...`,
    });

    const { fetchFile } = await import("@ffmpeg/util");

    const inputName = "input" + getExtension(file.name);
    const outputName = "output.mp3";

    await ffmpeg.writeFile(inputName, await fetchFile(file));

    // Stage 3: Convert
    // Track progress via ffmpeg time output
    let lastProgress = 20;
    ffmpeg.on("progress", ({ progress }) => {
      const pct = Math.min(95, 20 + Math.round(progress * 75));
      if (pct > lastProgress) {
        lastProgress = pct;
        onProgress?.({
          stage: "converting",
          progress: pct,
          message: `กำลังแปลงเป็น MP3... ${pct}%`,
        });
      }
    });

    onProgress?.({
      stage: "converting",
      progress: 25,
      message: "กำลังแปลงเป็น MP3...",
    });

    // Convert: extract audio as 128kbps mono mp3
    await ffmpeg.exec([
      "-i", inputName,
      "-vn",              // no video
      "-ac", "1",         // mono
      "-ab", "128k",      // 128kbps
      "-ar", "16000",     // 16kHz (Whisper native sample rate)
      "-f", "mp3",
      outputName,
    ]);

    // Stage 4: Read output
    const outputData = await ffmpeg.readFile(outputName);
    // @ts-expect-error -- ffmpeg.wasm FileData is Uint8Array at runtime, TS strict mode has ArrayBufferLike mismatch
    const outputBlob = new Blob([outputData], { type: "audio/mpeg" });
    const outputFile = new File(
      [outputBlob],
      file.name.replace(/\.[^.]+$/, ".mp3"),
      { type: "audio/mpeg" },
    );

    // Cleanup
    await ffmpeg.deleteFile(inputName).catch(() => {});
    await ffmpeg.deleteFile(outputName).catch(() => {});

    onProgress?.({
      stage: "done",
      progress: 100,
      message: `แปลงสำเร็จ! ${formatFileSize(file.size)} → ${formatFileSize(outputFile.size)}`,
      outputSize: outputFile.size,
    });

    return outputFile;
  } catch (error) {
    onProgress?.({
      stage: "error",
      progress: 0,
      message: `แปลงไฟล์ไม่สำเร็จ: ${error}`,
    });
    throw error;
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

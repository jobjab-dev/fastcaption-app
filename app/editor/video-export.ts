import { remuxWebmToMp4 } from "@/app/lib/ffmpeg-convert";
import type { CaptionItem, CaptionStyle, CaptionWord, TrimRange } from "./types";

interface AudioPipeline {
  ctx: AudioContext;
  source: MediaElementAudioSourceNode;
  dest: MediaStreamAudioDestinationNode;
  monitorGain: GainNode;
}

const audioPipelines = new WeakMap<HTMLVideoElement, AudioPipeline>();

function getOrCreateAudioPipeline(videoEl: HTMLVideoElement): AudioPipeline {
  const existing = audioPipelines.get(videoEl);
  if (existing) return existing;

  const ctx = new AudioContext();
  const source = ctx.createMediaElementSource(videoEl);
  const dest = ctx.createMediaStreamDestination();
  const monitorGain = ctx.createGain();
  monitorGain.gain.value = 1;

  source.connect(dest);
  source.connect(monitorGain);
  monitorGain.connect(ctx.destination);

  const pipeline = { ctx, source, dest, monitorGain };
  audioPipelines.set(videoEl, pipeline);
  return pipeline;
}

/**
 * Resolve word-level timings for a caption (uses Whisper words when available,
 * otherwise distributes evenly across space-separated or Thai-segmented tokens).
 */
export function resolveCaptionWords(caption: CaptionItem): CaptionWord[] {
  if (caption.words && caption.words.length > 0) {
    return caption.words;
  }
  const text = caption.text.trim();
  if (!text) return [];

  let tokens: string[] = [];
  if (typeof Intl !== "undefined" && "Segmenter" in Intl) {
    try {
      const seg = new Intl.Segmenter("th", { granularity: "word" });
      tokens = [...seg.segment(text)]
        .map((s) => s.segment.trim())
        .filter(Boolean);
    } catch {
      tokens = text.split(/\s+/).filter(Boolean);
    }
  } else {
    tokens = text.split(/\s+/).filter(Boolean);
  }
  if (!tokens.length) return [];

  const totalChars = tokens.reduce((sum, t) => sum + [...t].length, 0) || 1;
  const dur = Math.max(0.1, caption.end - caption.start);
  let cursor = caption.start;

  return tokens.map((tok) => {
    const share = ([...tok].length / totalChars) * dur;
    const w: CaptionWord = { word: tok, start: cursor, end: cursor + share };
    cursor += share;
    return w;
  });
}

function isNonSpaceToken(s: string): boolean {
  return /[\u0E00-\u0E7F\u3040-\u30FF\u4E00-\u9FFF]/.test(s);
}

/** Wrap caption tokens into visual lines fitting maxChars */
export function wrapCaptionTokens(
  words: CaptionWord[],
  maxChars: number
): CaptionWord[][] {
  if (!words.length) return [];
  const limit = Math.max(6, maxChars);
  const lines: CaptionWord[][] = [];
  let currentLine: CaptionWord[] = [];
  let currentLen = 0;

  for (const w of words) {
    const tokLen = [...w.word].length;
    const extraSpace =
      currentLine.length > 0 &&
      !(isNonSpaceToken(currentLine[currentLine.length - 1].word) && isNonSpaceToken(w.word))
        ? 1
        : 0;

    if (currentLine.length > 0 && currentLen + extraSpace + tokLen > limit) {
      lines.push(currentLine);
      currentLine = [w];
      currentLen = tokLen;
    } else {
      currentLine.push(w);
      currentLen += extraSpace + tokLen;
    }
  }
  if (currentLine.length > 0) lines.push(currentLine);
  return lines;
}

/**
 * Resolve visual lines to render for the current playhead time.
 * In "one-word" mode, returns only the single active word at `currentTime`.
 */
export function resolveDisplayLines(
  caption: CaptionItem,
  currentTime: number,
  style: Pick<CaptionStyle, "displayMode" | "maxCharsPerLine">
): CaptionWord[][] {
  const words = resolveCaptionWords(caption);
  if (!words.length) return [];

  if (style.displayMode === "one-word") {
    let active = words.find((w) => currentTime >= w.start && currentTime <= w.end);
    if (!active) {
      for (let i = words.length - 1; i >= 0; i--) {
        if (currentTime >= words[i].start) {
          active = words[i];
          break;
        }
      }
    }
    return [[active || words[0]]];
  }

  return wrapCaptionTokens(words, style.maxCharsPerLine);
}

function hexToRgba(hex: string, opacity: number): string {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return `rgba(0,0,0,${opacity})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${opacity})`;
}

/** WYSIWYG Canvas renderer matching the studio live preview */
export function drawCaptionOnCanvas(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  caption: CaptionItem,
  currentTime: number,
  style: CaptionStyle
) {
  const lines = resolveDisplayLines(caption, currentTime, style);
  if (!lines.length) return;

  const scale = height / 1080;
  const fontSize = Math.max(16, Math.round(style.fontSize * scale * 0.85));
  const lineHeight = Math.round(fontSize * 1.32);
  const fontPrefix = `${style.bold ? "700 " : "500 "}${style.italic ? "italic " : ""}`;
  ctx.font = `${fontPrefix}${fontSize}px "${style.fontName}", "Kanit", sans-serif`;
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";

  const marginScaled = Math.round(style.marginV * scale * 0.65);
  const totalHeight = lines.length * lineHeight;

  let startY: number;
  if (style.position === "top") {
    startY = marginScaled + lineHeight / 2;
  } else if (style.position === "middle") {
    startY = height / 2 - totalHeight / 2 + lineHeight / 2;
  } else {
    startY = height - marginScaled - totalHeight + lineHeight / 2;
  }

  // Optional background box behind all lines
  if (style.bgOpacity > 0) {
    let maxW = 0;
    for (const line of lines) {
      const lineStr = buildLinePieces(line).map((p) => p.text).join("");
      maxW = Math.max(maxW, ctx.measureText(lineStr).width);
    }
    const padX = Math.round(fontSize * 0.45);
    const padY = Math.round(fontSize * 0.28);
    const boxW = maxW + padX * 2;
    const boxH = totalHeight + padY * 2;
    const boxX = width / 2 - boxW / 2;
    const boxY = startY - lineHeight / 2 - padY;

    ctx.save();
    ctx.fillStyle = hexToRgba(style.bgColor, style.bgOpacity);
    roundRectPath(ctx, boxX, boxY, boxW, boxH, Math.round(fontSize * 0.25));
    ctx.fill();
    ctx.restore();
  }

  lines.forEach((line, li) => {
    const pieces = buildLinePieces(line);
    const totalW = pieces.reduce((acc, p) => acc + ctx.measureText(p.text).width, 0);
    let drawX = width / 2 - totalW / 2;
    const drawY = startY + li * lineHeight;

    for (const piece of pieces) {
      const pw = ctx.measureText(piece.text).width;
      const isCurrent =
        piece.word &&
        currentTime >= piece.word.start &&
        currentTime <= piece.word.end;
      const isSpoken = piece.word && currentTime >= piece.word.start;

      if (style.highlightMode === "box" && isCurrent && piece.text.trim()) {
        ctx.save();
        ctx.fillStyle = style.highlightColor;
        roundRectPath(
          ctx,
          drawX - 4,
          drawY - fontSize * 0.58,
          pw + 8,
          fontSize * 1.16,
          Math.round(fontSize * 0.2)
        );
        ctx.fill();
        ctx.restore();
      }

      ctx.save();
      if (style.shadowDepth > 0) {
        ctx.shadowColor = "rgba(0,0,0,0.8)";
        ctx.shadowBlur = style.shadowDepth * 2 * scale;
        ctx.shadowOffsetX = style.shadowDepth * scale;
        ctx.shadowOffsetY = style.shadowDepth * scale;
      }

      if (style.outlineWidth > 0) {
        ctx.strokeStyle = style.outlineColor;
        ctx.lineWidth = Math.max(1, style.outlineWidth * 2 * scale);
        ctx.lineJoin = "round";
        ctx.strokeText(piece.text, drawX, drawY);
      }

      let fill = style.color;
      if (style.highlightMode === "word" && isCurrent) {
        fill = style.highlightColor;
      } else if (style.highlightMode === "karaoke" && isSpoken) {
        fill = style.highlightColor;
      }
      ctx.fillStyle = fill;
      ctx.fillText(piece.text, drawX, drawY);
      ctx.restore();

      drawX += pw;
    }
  });
}

function buildLinePieces(line: CaptionWord[]): Array<{ text: string; word?: CaptionWord }> {
  const pieces: Array<{ text: string; word?: CaptionWord }> = [];
  for (let i = 0; i < line.length; i++) {
    const curr = line[i];
    if (i > 0) {
      const prev = line[i - 1];
      if (!(isNonSpaceToken(prev.word) && isNonSpaceToken(curr.word))) {
        pieces.push({ text: " " });
      }
    }
    pieces.push({ text: curr.word, word: curr });
  }
  return pieces;
}

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export async function exportBurnedVideo(params: {
  videoEl: HTMLVideoElement;
  captions: CaptionItem[];
  style: CaptionStyle;
  trim: TrimRange;
  format: "webm" | "mp4";
  signal?: AbortSignal;
  onProgress: (msg: string, pct: number) => void;
}): Promise<{ blob: Blob; ext: "webm" | "mp4" }> {
  const { videoEl, captions, style, trim, format, signal, onProgress } = params;

  if (typeof MediaRecorder === "undefined") {
    throw new Error("Your browser does not support video export (MediaRecorder unavailable)");
  }

  const canvas = document.createElement("canvas");
  canvas.width = videoEl.videoWidth || 1280;
  canvas.height = videoEl.videoHeight || 720;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("Canvas 2D context unavailable");
  if (typeof canvas.captureStream !== "function") {
    throw new Error("Canvas captureStream is not supported in this browser");
  }

  const pipeline = getOrCreateAudioPipeline(videoEl);
  if (pipeline.ctx.state === "suspended") {
    await pipeline.ctx.resume();
  }

  const canvasStream = canvas.captureStream(30);
  const combinedStream = new MediaStream([
    ...canvasStream.getVideoTracks(),
    ...pipeline.dest.stream.getAudioTracks(),
  ]);

  const nativeMp4 =
    format === "mp4" && MediaRecorder.isTypeSupported("video/mp4;codecs=avc1,mp4a.40.2")
      ? "video/mp4;codecs=avc1,mp4a.40.2"
      : format === "mp4" && MediaRecorder.isTypeSupported("video/mp4")
        ? "video/mp4"
        : "";

  const mimeType = nativeMp4
    ? nativeMp4
    : MediaRecorder.isTypeSupported("video/webm;codecs=vp9,opus")
      ? "video/webm;codecs=vp9,opus"
      : MediaRecorder.isTypeSupported("video/webm;codecs=vp8,opus")
        ? "video/webm;codecs=vp8,opus"
        : "video/webm";

  const recorder = new MediaRecorder(combinedStream, {
    mimeType,
    videoBitsPerSecond: 6_000_000,
  });

  const chunks: Blob[] = [];
  recorder.ondataavailable = (e) => {
    if (e.data && e.data.size > 0) chunks.push(e.data);
  };

  const prevMuted = videoEl.muted;
  const prevRate = videoEl.playbackRate;
  const prevTime = videoEl.currentTime;
  const startAt = Math.max(0, trim.start);
  const endAt = Math.min(videoEl.duration || trim.end, trim.end || videoEl.duration);
  const totalDur = Math.max(0.1, endAt - startAt);

  // Silence monitor speakers without muting the <video> element so Web Audio captures full audio
  pipeline.monitorGain.gain.value = 0;
  videoEl.muted = false;
  videoEl.playbackRate = 1;

  let rafId = 0;
  const onAbort = () => {
    videoEl.pause();
    if (recorder.state === "recording") recorder.stop();
  };
  signal?.addEventListener("abort", onAbort);

  try {
    await new Promise<void>((resolve, reject) => {
      const timeout = setTimeout(() => reject(new Error("Video seek timed out")), 10000);
      const onSeeked = () => {
        clearTimeout(timeout);
        videoEl.removeEventListener("seeked", onSeeked);
        resolve();
      };
      videoEl.addEventListener("seeked", onSeeked);
      videoEl.currentTime = startAt;
    });

    const stoppedPromise = new Promise<Blob>((resolve, reject) => {
      recorder.onstop = () => {
        if (signal?.aborted) {
          reject(new Error("Export cancelled"));
          return;
        }
        resolve(new Blob(chunks, { type: mimeType }));
      };
      recorder.onerror = () => reject(new Error("MediaRecorder error"));
    });

    recorder.start(250);
    await videoEl.play();

    const drawLoop = () => {
      if (signal?.aborted) {
        if (recorder.state === "recording") recorder.stop();
        return;
      }
      if (videoEl.ended || videoEl.paused || videoEl.currentTime >= endAt) {
        videoEl.pause();
        if (recorder.state === "recording") recorder.stop();
        return;
      }

      ctx.drawImage(videoEl, 0, 0, canvas.width, canvas.height);
      const active = captions.find(
        (c) => videoEl.currentTime >= c.start && videoEl.currentTime <= c.end
      );
      if (active) {
        drawCaptionOnCanvas(ctx, canvas.width, canvas.height, active, videoEl.currentTime, style);
      }

      const pct = Math.min(99, Math.round(((videoEl.currentTime - startAt) / totalDur) * 100));
      onProgress(`Rendering video... ${pct}%`, pct);
      rafId = requestAnimationFrame(drawLoop);
    };

    rafId = requestAnimationFrame(drawLoop);
    const recordedBlob = await stoppedPromise;

    if (format === "mp4" && !nativeMp4) {
      onProgress("Converting to MP4 (H.264/AAC)...", 99);
      const mp4Blob = await remuxWebmToMp4(recordedBlob, (pct) => {
        onProgress(`Converting to MP4... ${pct}%`, pct);
      });
      return { blob: mp4Blob, ext: "mp4" };
    }

    return { blob: recordedBlob, ext: nativeMp4 ? "mp4" : "webm" };
  } finally {
    cancelAnimationFrame(rafId);
    signal?.removeEventListener("abort", onAbort);
    videoEl.pause();
    pipeline.monitorGain.gain.value = 1;
    videoEl.muted = prevMuted;
    videoEl.playbackRate = prevRate;
    try {
      videoEl.currentTime = prevTime;
    } catch {
      // ignore seek restore errors
    }
  }
}

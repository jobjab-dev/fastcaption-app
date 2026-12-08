"use client";

import { useState, useRef, useEffect } from "react";
import { resolveDisplayLines } from "../video-export";
import { formatTimecode } from "../subtitle-io";
import type { CaptionItem, CaptionStyle, TrimRange } from "../types";
import { FilmIcon, PauseIcon, PlayIcon, VolumeIcon, VolumeOffIcon } from "@/app/components/Icons";

interface EditorCanvasProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  videoUrl: string | null;
  activeCaption: CaptionItem | null;
  currentTime: number;
  duration: number;
  playing: boolean;
  playbackRate: number;
  muted: boolean;
  trim: TrimRange;
  style: CaptionStyle;
  aspect: "auto" | "portrait" | "landscape";
  isThai: boolean;
  onAspectChange: (a: "auto" | "portrait" | "landscape") => void;
  onRateChange: (r: number) => void;
  onToggleMute: () => void;
  onTogglePlay: () => void;
  onStep: (deltaSec: number) => void;
  onDropVideo: (file: File) => void;
  onPickVideo: () => void;
}

function isNonSpaceToken(s: string): boolean {
  return /[\u0E00-\u0E7F\u0E80-\u0EFF\u1780-\u17FF\u1000-\u109F\u3040-\u30FF\u4E00-\u9FFF]/.test(s);
}

function hexToRgba(hex: string, alpha: number): string {
  const clean = hex.replace("#", "").trim();
  if (clean.length !== 6) return `rgba(0,0,0,${alpha})`;
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  return `rgba(${r},${g},${b},${alpha})`;
}

export function EditorCanvas({
  videoRef,
  videoUrl,
  activeCaption,
  currentTime,
  duration,
  playing,
  playbackRate,
  muted,
  trim,
  style,
  aspect,
  isThai,
  onAspectChange,
  onRateChange,
  onToggleMute,
  onTogglePlay,
  onStep,
  onDropVideo,
  onPickVideo,
}: EditorCanvasProps) {
  const stageFrameRef = useRef<HTMLDivElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [stageHeight, setStageHeight] = useState(520);
  const [naturalMeta, setNaturalMeta] = useState<{ url: string; ratio: number } | null>(null);
  const naturalRatio = videoUrl && naturalMeta?.url === videoUrl ? naturalMeta.ratio : null;

  useEffect(() => {
    const el = stageFrameRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const h = Math.round(entries[0]?.contentRect?.height || 0);
      if (h > 60) {
        setStageHeight((prev) => (Math.abs(prev - h) < 2 ? prev : h));
      }
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, [videoUrl, aspect]);

  const lines = activeCaption
    ? resolveDisplayLines(activeCaption, currentTime, style)
    : [];

  const stageAspectStyle: React.CSSProperties =
    aspect === "portrait"
      ? { aspectRatio: "9 / 16", height: "100%", maxHeight: "100%", width: "auto" }
      : aspect === "landscape"
        ? { aspectRatio: "16 / 9", width: "100%", maxWidth: "100%", height: "auto" }
        : naturalRatio
          ? naturalRatio < 1
            ? { aspectRatio: String(naturalRatio), height: "100%", maxHeight: "100%", width: "auto" }
            : { aspectRatio: String(naturalRatio), width: "100%", maxWidth: "100%", height: "auto" }
          : { width: "100%", height: "100%" };

  const previewFontPx = Math.max(12, Math.round(style.fontSize * (stageHeight / 1080) * 0.85));
  const outlineShadow =
    style.outlineWidth > 0
      ? `-${style.outlineWidth}px -${style.outlineWidth}px 0 ${style.outlineColor}, ${style.outlineWidth}px -${style.outlineWidth}px 0 ${style.outlineColor}, -${style.outlineWidth}px ${style.outlineWidth}px 0 ${style.outlineColor}, ${style.outlineWidth}px ${style.outlineWidth}px 0 ${style.outlineColor}${style.shadowDepth > 0 ? `, 0 ${style.shadowDepth * 2}px ${style.shadowDepth * 3}px rgba(0,0,0,0.85)` : ""}`
      : style.shadowDepth > 0
        ? `0 ${style.shadowDepth * 2}px ${style.shadowDepth * 3}px rgba(0,0,0,0.85)`
        : "none";

  const overlayPosStyle: React.CSSProperties =
    style.position === "top"
      ? { top: `${Math.min(40, Math.round(style.marginV * 0.14))}%`, transform: "translateY(0)" }
      : style.position === "middle"
        ? { top: "50%", transform: "translateY(-50%)" }
        : { bottom: `${Math.min(40, Math.max(6, Math.round(style.marginV * 0.12)))}%`, transform: "translateY(0)" };

  return (
    <div
      style={{
        height: "100%",
        display: "flex",
        flexDirection: "column",
        minWidth: 0,
        minHeight: 0,
        overflow: "hidden",
        background: "var(--bg-alt)",
      }}
    >
      {/* Top viewport bar */}
      <div
        style={{
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "5px 12px",
          borderBottom: "1px solid var(--border)",
          background: "var(--surface)",
          gap: "8px",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
          <span style={{ fontSize: "0.72rem", color: "#94a3b8", marginRight: "4px" }}>
            {isThai ? "กรอบจอ:" : "Frame:"}
          </span>
          {(["auto", "portrait", "landscape"] as const).map((a) => (
            <button
              key={a}
              onClick={() => onAspectChange(a)}
              className={`studio-chip ${aspect === a ? "active" : ""}`}
            >
              {a === "auto" ? "Auto" : a === "portrait" ? "9:16" : "16:9"}
            </button>
          ))}
        </div>
        <div style={{ fontSize: "0.72rem", color: "#94a3b8", fontFamily: "monospace" }}>
          Trim: {formatTimecode(trim.start)} – {formatTimecode(trim.end || duration)}
        </div>
      </div>

      {/* Video Stage */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          overflow: "hidden",
          position: "relative",
        }}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const f = e.dataTransfer.files?.[0];
          if (f) onDropVideo(f);
        }}
      >
        <div
          style={{
            position: "absolute",
            inset: "8px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
        {videoUrl ? (
          <div
            ref={stageFrameRef}
            style={{
              ...stageAspectStyle,
              maxHeight: "100%",
              maxWidth: "100%",
              position: "relative",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              background: "#000",
              borderRadius: "10px",
              overflow: "hidden",
              border: "1px solid rgba(255,255,255,0.08)",
            }}
            onClick={onTogglePlay}
          >
            <video
              ref={videoRef}
              src={videoUrl}
              playsInline
              onLoadedMetadata={(e) => {
                const v = e.currentTarget;
                if (videoUrl && v.videoWidth > 0 && v.videoHeight > 0) {
                  setNaturalMeta({ url: videoUrl, ratio: v.videoWidth / v.videoHeight });
                }
              }}
              style={{
                width: "100%",
                height: "100%",
                objectFit: aspect === "auto" ? "contain" : "cover",
                display: "block",
              }}
            />
            {activeCaption && lines.length > 0 && (
              <div
                style={{
                  position: "absolute",
                  left: "6%",
                  right: "6%",
                  textAlign: "center",
                  pointerEvents: "none",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  ...overlayPosStyle,
                }}
              >
                <div
                  style={{
                    display: "inline-flex",
                    flexDirection: "column",
                    alignItems: "center",
                    gap: "4px",
                    maxWidth: "100%",
                    padding: style.bgOpacity > 0 ? "6px 12px" : "0",
                    borderRadius: "8px",
                    background:
                      style.bgOpacity > 0
                        ? hexToRgba(style.bgColor, style.bgOpacity)
                        : "transparent",
                  }}
                >
                  {lines.map((line, li) => (
                    <div
                      key={li}
                      style={{
                        fontFamily: `"${style.fontName}", "Kanit", sans-serif`,
                        fontSize: `${previewFontPx}px`,
                        fontWeight: style.bold ? 700 : 500,
                        fontStyle: style.italic ? "italic" : "normal",
                        lineHeight: 1.28,
                        display: "flex",
                        flexWrap: "wrap",
                        justifyContent: "center",
                        maxWidth: "100%",
                        overflowWrap: "anywhere",
                      }}
                    >
                      {line.map((w, wi) => {
                        const prevWord = wi > 0 ? line[wi - 1] : null;
                        const needsSpaceBefore =
                          Boolean(prevWord) &&
                          !(isNonSpaceToken(prevWord!.word) && isNonSpaceToken(w.word));
                        const isOneWord = style.displayMode === "one-word";
                        const isCurr =
                          isOneWord || (currentTime >= w.start && currentTime <= w.end);
                        const isSpoken = isOneWord || currentTime >= w.start;
                        const wordColor =
                          style.highlightMode === "word" && isCurr
                            ? style.highlightColor
                            : style.highlightMode === "karaoke" && isSpoken
                              ? style.highlightColor
                              : style.color;
                        const boxBg =
                          style.highlightMode === "box" && isCurr
                            ? style.highlightColor
                            : "transparent";

                        return (
                          <span
                            key={wi}
                            style={{
                              color: wordColor,
                              background: boxBg,
                              padding: boxBg !== "transparent" ? "0 5px" : undefined,
                              marginLeft: needsSpaceBefore ? "0.24em" : undefined,
                              borderRadius: "5px",
                              textShadow: outlineShadow,
                            }}
                          >
                            {w.word}
                          </span>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : (
          <button
            type="button"
            onClick={onPickVideo}
            style={{
              width: "100%",
              maxWidth: "460px",
              padding: "40px 24px",
              borderRadius: "14px",
              border: `2px dashed ${dragOver ? "#f97316" : "rgba(255,255,255,0.14)"}`,
              background: dragOver ? "rgba(249,115,22,0.08)" : "rgba(17,24,39,0.55)",
              color: "#e2e8f0",
              cursor: "pointer",
              textAlign: "center",
            }}
          >
            <div style={{ display: "inline-flex", color: "var(--accent-light)", marginBottom: "10px" }}>
              <FilmIcon size={32} />
            </div>
            <div style={{ fontWeight: 700, fontSize: "1rem", marginBottom: "6px" }}>
              {isThai ? "ลากไฟล์วิดีโอมาวาง หรือคลิกเพื่อเลือก" : "Drop a video file here or click to open"}
            </div>
            <div style={{ fontSize: "0.8rem", color: "#94a3b8", lineHeight: 1.55 }}>
              {isThai
                ? "ไฟล์วิดีโอประมวลผลบนเครื่องของคุณ 100% ไม่จำกัดขนาด (ส่งเฉพาะเสียงเมื่อกดถอดเสียง AI)"
                : "Your video stays 100% local in your browser (any size). Only extracted audio is sent for AI transcription."}
            </div>
          </button>
        )}
        </div>
      </div>

      {/* Transport bar */}
      <div
        style={{
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "5px 12px",
          borderTop: "1px solid var(--border)",
          background: "var(--surface)",
          gap: "8px",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <button
            type="button"
            className="studio-btn"
            onClick={() => onStep(-0.1)}
            disabled={!videoUrl}
            title="-0.1s"
          >
            -0.1s
          </button>
          <button
            type="button"
            className="studio-btn primary"
            onClick={onTogglePlay}
            disabled={!videoUrl}
            style={{ minWidth: "78px", justifyContent: "center" }}
          >
            {playing ? <PauseIcon size={13} /> : <PlayIcon size={13} />}
            <span>{playing ? "Pause" : "Play"}</span>
          </button>
          <button
            type="button"
            className="studio-btn"
            onClick={() => onStep(0.1)}
            disabled={!videoUrl}
            title="+0.1s"
          >
            +0.1s
          </button>
          <span
            style={{
              fontFamily: "monospace",
              fontSize: "0.76rem",
              color: "#cbd5e1",
              marginLeft: "6px",
            }}
          >
            {formatTimecode(currentTime)} / {formatTimecode(duration)}
          </span>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <select
            aria-label="Playback speed"
            className="studio-select"
            value={playbackRate}
            onChange={(e) => onRateChange(parseFloat(e.target.value))}
            style={{ width: "auto" }}
          >
            {[0.5, 0.75, 1, 1.25, 1.5, 2].map((r) => (
              <option key={r} value={r}>
                {r}x
              </option>
            ))}
          </select>
          <button
            type="button"
            className="studio-btn"
            onClick={onToggleMute}
            disabled={!videoUrl}
            aria-label={muted ? "Unmute" : "Mute"}
          >
            {muted ? <VolumeOffIcon size={14} /> : <VolumeIcon size={14} />}
          </button>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useState, useRef, useEffect, useCallback } from "react";
import { formatTimecode } from "../subtitle-io";
import type { CaptionItem, TrimRange } from "../types";
import { PlusIcon, RefreshIcon, ScissorsIcon } from "@/app/components/Icons";

interface EditorTimelineProps {
  duration: number;
  currentTime: number;
  playing: boolean;
  captions: CaptionItem[];
  selectedId: string | null;
  activeId: string | null;
  trim: TrimRange;
  zoom: number;
  fileName?: string | null;
  waveformPeaks?: number[] | null;
  isThai?: boolean;
  onZoomChange: (z: number) => void;
  onSeek: (timeSec: number) => void;
  onSelectCaption: (id: string) => void;
  onUpdateCaptions: (
    next: CaptionItem[],
    commitHistory?: boolean,
    snapshotBeforeDrag?: CaptionItem[]
  ) => void;
  onUpdateTrim: (next: TrimRange) => void;
  onAddCaptionAt: (timeSec: number) => void;
  onSplitAtPlayhead: () => void;
  canSplit: boolean;
}

type DragState =
  | { kind: "playhead" }
  | { kind: "trim-start" }
  | { kind: "trim-end" }
  | {
      kind: "cap";
      id: string;
      mode: "move" | "left" | "right";
      startX: number;
      origStart: number;
      origEnd: number;
      origWords?: CaptionItem["words"];
      preDragCaptions: CaptionItem[];
      moved: boolean;
    };

const LABEL_COL_W = 84;
const RULER_H = 20;

function chooseTickStep(visibleSeconds: number): number {
  if (visibleSeconds > 300) return 60;
  if (visibleSeconds > 120) return 30;
  if (visibleSeconds > 50) return 10;
  if (visibleSeconds > 20) return 5;
  if (visibleSeconds > 8) return 2;
  return 1;
}

export function EditorTimeline({
  duration,
  currentTime,
  playing,
  captions,
  selectedId,
  activeId,
  trim,
  zoom,
  fileName,
  waveformPeaks,
  isThai = false,
  onZoomChange,
  onSeek,
  onSelectCaption,
  onUpdateCaptions,
  onUpdateTrim,
  onAddCaptionAt,
  onSplitAtPlayhead,
  canSplit,
}: EditorTimelineProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);
  const waveBoxRef = useRef<HTMLDivElement>(null);
  const waveCanvasRef = useRef<HTMLCanvasElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [hoverTime, setHoverTime] = useState<number | null>(null);
  const [dragBadge, setDragBadge] = useState<{ pct: number; label: string } | null>(null);
  const [waveSize, setWaveSize] = useState<{ w: number; h: number }>({ w: 600, h: 32 });

  const effectiveDur = Math.max(
    duration,
    captions.reduce((m, c) => Math.max(m, c.end), 0),
    1
  );
  const effectiveTrimEnd = trim.end > 0 ? Math.min(effectiveDur, trim.end) : effectiveDur;
  const effectiveTrimStart = Math.max(0, Math.min(trim.start, Math.max(0, effectiveTrimEnd - 0.1)));
  const isTrimmed =
    effectiveTrimStart > 0.02 ||
    (duration > 0 && effectiveTrimEnd < duration - 0.05);

  const latestRef = useRef({
    duration,
    effectiveDur,
    currentTime,
    captions,
    trim: { start: effectiveTrimStart, end: effectiveTrimEnd },
    snapEnabled,
    onSeek,
    onUpdateCaptions,
    onUpdateTrim,
  });

  useEffect(() => {
    latestRef.current = {
      duration,
      effectiveDur,
      currentTime,
      captions,
      trim: { start: effectiveTrimStart, end: effectiveTrimEnd },
      snapEnabled,
      onSeek,
      onUpdateCaptions,
      onUpdateTrim,
    };
  });

  const clientXToTime = useCallback(
    (clientX: number): number => {
      const el = trackRef.current;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return 0;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return ratio * effectiveDur;
    },
    [effectiveDur]
  );

  // Observe waveform container dimensions so vertical/horizontal panel drags redraw crisply
  useEffect(() => {
    const box = waveBoxRef.current;
    if (!box || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver((entries) => {
      const rect = entries[0]?.contentRect;
      if (!rect) return;
      const w = Math.max(120, Math.round(rect.width));
      const h = Math.max(20, Math.round(rect.height));
      setWaveSize((prev) => (prev.w === w && prev.h === h ? prev : { w, h }));
    });
    ro.observe(box);
    return () => ro.disconnect();
  }, []);

  // Draw audio waveform on canvas whenever peaks, zoom, or container size change
  useEffect(() => {
    const canvas = waveCanvasRef.current;
    if (!canvas) return;
    const width = Math.max(120, waveSize.w);
    const height = Math.max(20, waveSize.h);
    const dpr = typeof window !== "undefined" ? Math.min(2, window.devicePixelRatio || 1) : 1;
    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, width, height);

    if (!waveformPeaks || waveformPeaks.length === 0) return;

    const barCount = waveformPeaks.length;
    const step = width / barCount;
    const barW = Math.max(1.5, Math.min(4, step * 0.65));
    const midY = height / 2;

    ctx.fillStyle = "rgba(56, 189, 248, 0.55)";
    for (let i = 0; i < barCount; i++) {
      const amp = waveformPeaks[i];
      const barH = Math.max(2, amp * (height - 6));
      const x = i * step + (step - barW) / 2;
      ctx.fillRect(x, midY - barH / 2, barW, barH);
    }
  }, [waveformPeaks, zoom, waveSize]);

  // Auto-scroll timeline during playback when zoomed in
  useEffect(() => {
    if (!playing || zoom <= 1) return;
    const scroller = scrollRef.current;
    if (!scroller) return;
    const totalW = scroller.scrollWidth;
    const viewW = scroller.clientWidth;
    if (totalW <= viewW) return;
    const playX = (currentTime / effectiveDur) * totalW;
    if (playX < scroller.scrollLeft + 40 || playX > scroller.scrollLeft + viewW - 80) {
      scroller.scrollLeft = Math.max(0, playX - viewW * 0.25);
    }
  }, [playing, currentTime, effectiveDur, zoom]);

  // Pointer drag lifecycle
  useEffect(() => {
    if (!drag) return;

    let didMutateCaption = drag.kind === "cap" ? drag.moved : false;

    const getTimeAtX = (clientX: number): number => {
      const el = trackRef.current;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return 0;
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return ratio * latestRef.current.effectiveDur;
    };

    const snapTime = (val: number, ignoreId?: string): number => {
      const { currentTime: ct, captions: caps, snapEnabled: snap, effectiveDur: dur } =
        latestRef.current;
      if (!snap) return val;
      const el = trackRef.current;
      const pxWidth = el ? el.getBoundingClientRect().width : 800;
      const threshold = Math.max(0.06, Math.min(0.25, (8 / Math.max(200, pxWidth)) * dur));

      if (Math.abs(val - ct) <= threshold) return ct;
      for (const c of caps) {
        if (c.id === ignoreId) continue;
        if (Math.abs(val - c.start) <= threshold) return c.start;
        if (Math.abs(val - c.end) <= threshold) return c.end;
      }
      return val;
    };

    const onMove = (e: PointerEvent) => {
      const {
        captions: caps,
        trim: curTrim,
        effectiveDur: dur,
        onSeek: seekFn,
        onUpdateCaptions: updateCaps,
        onUpdateTrim: updateTrim,
      } = latestRef.current;

      if (drag.kind === "playhead") {
        const t = getTimeAtX(e.clientX);
        seekFn(t);
        setDragBadge({ pct: (t / dur) * 100, label: formatTimecode(t) });
        return;
      }

      if (drag.kind === "trim-start") {
        const raw = getTimeAtX(e.clientX);
        const t = Math.round(Math.max(0, Math.min(raw, curTrim.end - 0.5)) * 100) / 100;
        updateTrim({ start: t, end: curTrim.end });
        seekFn(t);
        setDragBadge({ pct: (t / dur) * 100, label: `In ${formatTimecode(t)}` });
        return;
      }

      if (drag.kind === "trim-end") {
        const raw = getTimeAtX(e.clientX);
        const t = Math.round(Math.min(dur, Math.max(raw, curTrim.start + 0.5)) * 100) / 100;
        updateTrim({ start: curTrim.start, end: t });
        seekFn(t);
        setDragBadge({ pct: (t / dur) * 100, label: `Out ${formatTimecode(t)}` });
        return;
      }

      if (drag.kind === "cap") {
        const el = trackRef.current;
        if (!el) return;
        const deltaPx = e.clientX - drag.startX;
        if (!didMutateCaption && Math.abs(deltaPx) <= 3) {
          return;
        }
        didMutateCaption = true;

        const width = el.getBoundingClientRect().width || 1;
        const dxSec = (deltaPx / width) * dur;
        let badgePct = 0;
        let badgeLabel = "";

        const next = caps.map((c) => {
          if (c.id !== drag.id) return c;
          if (drag.mode === "move") {
            const len = drag.origEnd - drag.origStart;
            const rawStart = Math.max(0, Math.min(dur - len, drag.origStart + dxSec));
            const s = Math.round(snapTime(rawStart, c.id) * 1000) / 1000;
            const en = Math.round((s + len) * 1000) / 1000;
            const shift = s - drag.origStart;
            badgePct = (s / dur) * 100;
            badgeLabel = `${formatTimecode(s)} – ${formatTimecode(en)}`;
            return {
              ...c,
              start: s,
              end: en,
              words: drag.origWords?.map((w) => ({
                ...w,
                start: Math.max(0, Math.round((w.start + shift) * 1000) / 1000),
                end: Math.max(0, Math.round((w.end + shift) * 1000) / 1000),
              })),
            };
          }
          if (drag.mode === "left") {
            const rawStart = Math.max(0, Math.min(drag.origStart + dxSec, c.end - 0.15));
            const s = Math.round(Math.min(snapTime(rawStart, c.id), c.end - 0.15) * 1000) / 1000;
            badgePct = (s / dur) * 100;
            badgeLabel = formatTimecode(s);
            return { ...c, start: s };
          }
          const rawEnd = Math.min(dur, Math.max(c.start + 0.15, drag.origEnd + dxSec));
          const en = Math.round(Math.max(c.start + 0.15, snapTime(rawEnd, c.id)) * 1000) / 1000;
          badgePct = (en / dur) * 100;
          badgeLabel = formatTimecode(en);
          return { ...c, end: en };
        });

        setDragBadge({ pct: badgePct, label: badgeLabel });
        updateCaps(next, false);
      }
    };

    const onUp = () => {
      if (drag.kind === "cap") {
        if (didMutateCaption) {
          latestRef.current.onUpdateCaptions(
            latestRef.current.captions,
            true,
            drag.preDragCaptions
          );
        } else {
          // Plain click on caption block -> seek cleanly to its start
          latestRef.current.onSeek(drag.origStart);
        }
      }
      setDragBadge(null);
      setDrag(null);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
  }, [drag]);

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.5 : -0.5;
    const nextZoom = Math.max(1, Math.min(12, Math.round((zoom + delta) * 2) / 2));
    if (nextZoom !== zoom) {
      onZoomChange(nextZoom);
    }
  };

  const tickStep = chooseTickStep(effectiveDur / zoom);
  const ticks: number[] = [];
  for (let t = 0; t <= effectiveDur; t += tickStep) {
    ticks.push(Math.round(t * 100) / 100);
  }

  const trimStartPct = (effectiveTrimStart / effectiveDur) * 100;
  const trimEndPct = (effectiveTrimEnd / effectiveDur) * 100;
  const playheadPct = Math.max(0, Math.min(100, (currentTime / effectiveDur) * 100));

  return (
    <div
      style={{
        height: "100%",
        minHeight: 0,
        overflow: "hidden",
        background: "var(--surface)",
        padding: "6px 10px",
        display: "flex",
        flexDirection: "column",
        gap: "4px",
      }}
    >
      {/* Timeline Header Bar */}
      <div
        style={{
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          flexWrap: "wrap",
          minHeight: "24px",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
          <span
            style={{
              fontSize: "0.72rem",
              fontWeight: 700,
              letterSpacing: "0.04em",
              color: "var(--text-secondary)",
            }}
          >
            TIMELINE ({captions.length})
          </span>
          <span
            style={{
              fontSize: "0.72rem",
              fontFamily: "var(--font-mono)",
              fontVariantNumeric: "tabular-nums",
              color: "var(--accent-light)",
              background: "var(--bg-alt)",
              border: "1px solid var(--border)",
              padding: "2px 7px",
              borderRadius: "4px",
            }}
          >
            {formatTimecode(currentTime)} / {formatTimecode(duration || effectiveDur)}
          </span>

          <button
            type="button"
            className="studio-chip"
            onClick={() => onAddCaptionAt(currentTime)}
            style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}
            title={isThai ? "เพิ่มคำบรรยายที่ตำแหน่ง Playhead" : "Add caption at playhead"}
          >
            <PlusIcon size={12} />
            <span>{isThai ? "เพิ่มซับ" : "Add"}</span>
          </button>

          <button
            type="button"
            className="studio-chip"
            disabled={!canSplit}
            onClick={onSplitAtPlayhead}
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: "4px",
              opacity: canSplit ? 1 : 0.45,
              cursor: canSplit ? "pointer" : "not-allowed",
            }}
            title={isThai ? "ตัดแบ่งคำบรรยายที่ Playhead (S)" : "Split caption at playhead (S)"}
          >
            <ScissorsIcon size={12} />
            <span>{isThai ? "ตัดแบ่ง" : "Split"}</span>
          </button>

          <button
            type="button"
            className={`studio-chip ${snapEnabled ? "active" : ""}`}
            onClick={() => setSnapEnabled((v) => !v)}
            title={isThai ? "ดูดเส้นเวลาอัตโนมัติ" : "Magnetic snap to playhead and edges"}
          >
            {isThai ? "Snap" : "Snap"}: {snapEnabled ? "ON" : "OFF"}
          </button>

          {isTrimmed && (
            <button
              type="button"
              className="studio-chip"
              onClick={() => onUpdateTrim({ start: 0, end: duration || effectiveDur })}
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "4px",
                color: "#7dd3fc",
                borderColor: "rgba(56, 189, 248, 0.45)",
              }}
              title={isThai ? "รีเซ็ตช่วงตัดวิดีโอ" : "Reset trim range"}
            >
              <RefreshIcon size={11} />
              <span>{isThai ? "รีเซ็ต Trim" : "Reset Trim"}</span>
            </button>
          )}
        </div>

        {/* Zoom Controls */}
        <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
          <button
            type="button"
            className="studio-icon-btn"
            onClick={() => onZoomChange(Math.max(1, zoom - 0.5))}
            aria-label="Zoom out"
            title="Zoom out"
          >
            -
          </button>
          <input
            type="range"
            aria-label="Timeline zoom"
            min={1}
            max={12}
            step={0.5}
            value={zoom}
            onChange={(e) => onZoomChange(parseFloat(e.target.value))}
            style={{ width: "96px", accentColor: "#ea580c" }}
          />
          <button
            type="button"
            className="studio-icon-btn"
            onClick={() => onZoomChange(Math.min(12, zoom + 0.5))}
            aria-label="Zoom in"
            title="Zoom in"
          >
            +
          </button>
          <span
            style={{
              fontSize: "0.7rem",
              fontFamily: "var(--font-mono)",
              color: "var(--text-muted)",
              minWidth: "32px",
              textAlign: "right",
            }}
          >
            {zoom.toFixed(1)}x
          </span>
          {zoom > 1 && (
            <button
              type="button"
              className="studio-chip"
              onClick={() => onZoomChange(1)}
              style={{ padding: "2px 6px" }}
            >
              Fit
            </button>
          )}
        </div>
      </div>

      {/* 2-Column Timeline Body: Track Labels + Scrollable Lanes */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: "flex",
          borderRadius: "8px",
          border: "1px solid var(--border)",
          background: "var(--bg-alt)",
          overflow: "hidden",
        }}
      >
        {/* Fixed Left Track Labels */}
        <div
          style={{
            width: `${LABEL_COL_W}px`,
            flexShrink: 0,
            borderRight: "1px solid var(--border)",
            background: "var(--surface)",
            display: "flex",
            flexDirection: "column",
            userSelect: "none",
          }}
        >
          <div
            style={{
              height: `${RULER_H}px`,
              flexShrink: 0,
              borderBottom: "1px solid var(--border)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "0.65rem",
              fontFamily: "var(--font-mono)",
              color: hoverTime !== null ? "var(--accent-light)" : "var(--text-muted)",
            }}
          >
            {hoverTime !== null ? formatTimecode(hoverTime) : "TIME"}
          </div>
          <div
            style={{
              flex: "1 1 38px",
              minHeight: "34px",
              maxHeight: "64px",
              borderBottom: "1px solid var(--border)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              padding: "0 8px",
              fontSize: "0.68rem",
              fontWeight: 600,
              color: "#7dd3fc",
            }}
          >
            <span>Video</span>
            <span style={{ fontSize: "0.6rem", color: "var(--text-muted)", fontWeight: 400 }}>
              {waveformPeaks ? "Waveform" : "Trim"}
            </span>
          </div>
          <div
            style={{
              flex: "1 1 36px",
              minHeight: "32px",
              maxHeight: "56px",
              borderBottom: "1px solid var(--border)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              padding: "0 8px",
              fontSize: "0.68rem",
              fontWeight: 600,
              color: "var(--accent-light)",
            }}
          >
            <span>{isThai ? "ซับไตเติ้ล" : "Captions"}</span>
            <span style={{ fontSize: "0.6rem", color: "var(--text-muted)", fontWeight: 400 }}>
              {captions.length} {isThai ? "ช่วง" : "items"}
            </span>
          </div>
        </div>

        {/* Horizontally Scrollable Tracks Viewport */}
        <div
          ref={scrollRef}
          onWheel={handleWheel}
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            overflowX: "auto",
            overflowY: "hidden",
            position: "relative",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            ref={trackRef}
            onPointerMove={(e) => {
              if (!drag) {
                setHoverTime(clientXToTime(e.clientX));
              }
            }}
            onPointerLeave={() => {
              if (!drag) setHoverTime(null);
            }}
            onPointerDown={(e) => {
              if (e.button !== 0) return;
              const t = clientXToTime(e.clientX);
              onSeek(t);
              setDrag({ kind: "playhead" });
              setDragBadge({ pct: (t / effectiveDur) * 100, label: formatTimecode(t) });
            }}
            style={{
              position: "relative",
              width: `${zoom * 100}%`,
              minWidth: "100%",
              flex: 1,
              minHeight: 0,
              display: "flex",
              flexDirection: "column",
              cursor: drag ? "grabbing" : "pointer",
              userSelect: "none",
              touchAction: "none",
            }}
          >
            {/* 1. Time Ruler */}
            <div
              style={{
                position: "relative",
                height: `${RULER_H}px`,
                flexShrink: 0,
                borderBottom: "1px solid var(--border)",
                background: "rgba(255,255,255,0.015)",
              }}
            >
              {ticks.map((t) => (
                <div
                  key={t}
                  style={{
                    position: "absolute",
                    left: `${(t / effectiveDur) * 100}%`,
                    top: 0,
                    bottom: 0,
                    borderLeft: "1px solid rgba(242,241,236,0.14)",
                    paddingLeft: "4px",
                    paddingTop: "4px",
                    fontSize: "0.64rem",
                    color: "var(--text-muted)",
                    fontFamily: "var(--font-mono)",
                    pointerEvents: "none",
                    whiteSpace: "nowrap",
                  }}
                >
                  {formatTimecode(t).split(".")[0]}
                </div>
              ))}
            </div>

            {/* 2. Video / Audio Waveform + Trim Track */}
            <div
              style={{
                position: "relative",
                flex: "1 1 38px",
                minHeight: "34px",
                maxHeight: "64px",
                borderBottom: "1px solid var(--border)",
                overflow: "hidden",
              }}
            >
              {/* Waveform canvas */}
              <div
                ref={waveBoxRef}
                style={{
                  position: "absolute",
                  inset: "4px 0",
                  background: "rgba(56, 189, 248, 0.08)",
                  pointerEvents: "none",
                }}
              >
                <canvas
                  ref={waveCanvasRef}
                  style={{ display: "block", width: "100%", height: "100%" }}
                />
                {!waveformPeaks && (
                  <div
                    style={{
                      position: "absolute",
                      inset: 0,
                      display: "flex",
                      alignItems: "center",
                      paddingLeft: "14px",
                      fontSize: "0.68rem",
                      color: "rgba(186, 230, 253, 0.7)",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                    }}
                  >
                    {fileName || (isThai ? "ยังไม่ได้เลือกวิดีโอ" : "No video loaded")}
                  </div>
                )}
              </div>

              {/* Left dimmed trimmed-out mask */}
              {trimStartPct > 0 && (
                <div
                  style={{
                    position: "absolute",
                    left: 0,
                    width: `${trimStartPct}%`,
                    top: 0,
                    bottom: 0,
                    background: "rgba(0, 0, 0, 0.62)",
                    pointerEvents: "none",
                    zIndex: 4,
                  }}
                />
              )}

              {/* Right dimmed trimmed-out mask */}
              {trimEndPct < 100 && (
                <div
                  style={{
                    position: "absolute",
                    left: `${trimEndPct}%`,
                    right: 0,
                    top: 0,
                    bottom: 0,
                    background: "rgba(0, 0, 0, 0.62)",
                    pointerEvents: "none",
                    zIndex: 4,
                  }}
                />
              )}

              {/* Active Trim Frame + Handles */}
              <div
                style={{
                  position: "absolute",
                  left: `${trimStartPct}%`,
                  width: `${Math.max(0.5, trimEndPct - trimStartPct)}%`,
                  top: "3px",
                  bottom: "3px",
                  borderTop: "2px solid rgba(56, 189, 248, 0.8)",
                  borderBottom: "2px solid rgba(56, 189, 248, 0.8)",
                  borderRadius: "4px",
                  pointerEvents: "none",
                  zIndex: 8,
                }}
              >
                {/* Trim Start Handle */}
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label={isThai ? "จุดเริ่มต้น Trim" : "Trim start"}
                  aria-valuemin={0}
                  aria-valuemax={Math.round(effectiveDur)}
                  aria-valuenow={Math.round(effectiveTrimStart)}
                  title={isThai ? "ลากเพื่อตัดจุดเริ่มต้น" : "Drag trim start"}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDrag({ kind: "trim-start" });
                    setDragBadge({
                      pct: trimStartPct,
                      label: `In ${formatTimecode(effectiveTrimStart)}`,
                    });
                  }}
                  style={{
                    position: "absolute",
                    left: 0,
                    top: "-2px",
                    bottom: "-2px",
                    width: "10px",
                    background: "#38bdf8",
                    cursor: "col-resize",
                    borderRadius: "4px 0 0 4px",
                    pointerEvents: "auto",
                    zIndex: 12,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <div style={{ width: "2px", height: "14px", background: "#0b0e17", borderRadius: "1px" }} />
                </div>

                {/* Trim End Handle */}
                <div
                  role="slider"
                  tabIndex={0}
                  aria-label={isThai ? "จุดสิ้นสุด Trim" : "Trim end"}
                  aria-valuemin={0}
                  aria-valuemax={Math.round(effectiveDur)}
                  aria-valuenow={Math.round(effectiveTrimEnd)}
                  title={isThai ? "ลากเพื่อตัดจุดสิ้นสุด" : "Drag trim end"}
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    setDrag({ kind: "trim-end" });
                    setDragBadge({
                      pct: trimEndPct,
                      label: `Out ${formatTimecode(effectiveTrimEnd)}`,
                    });
                  }}
                  style={{
                    position: "absolute",
                    right: 0,
                    top: "-2px",
                    bottom: "-2px",
                    width: "10px",
                    background: "#38bdf8",
                    cursor: "col-resize",
                    borderRadius: "0 4px 4px 0",
                    pointerEvents: "auto",
                    zIndex: 12,
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                  }}
                >
                  <div style={{ width: "2px", height: "14px", background: "#0b0e17", borderRadius: "1px" }} />
                </div>
              </div>
            </div>

            {/* 3. Captions Track */}
            <div
              onDoubleClick={(e) => {
                e.stopPropagation();
                onAddCaptionAt(clientXToTime(e.clientX));
              }}
              style={{
                position: "relative",
                flex: "1 1 36px",
                minHeight: "32px",
                maxHeight: "56px",
                borderBottom: "1px solid var(--border)",
                background: "rgba(255,255,255,0.01)",
              }}
            >
              {captions.length === 0 ? (
                <div
                  style={{
                    position: "absolute",
                    inset: "6px 10px",
                    border: "1px dashed var(--border)",
                    borderRadius: "6px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: "0.7rem",
                    color: "var(--text-muted)",
                    pointerEvents: "none",
                  }}
                >
                  {isThai
                    ? "ดับเบิลคลิกที่นี่เพื่อเพิ่มซับ หรือกดปุ่ม AI Transcribe ด้านบน"
                    : "Double-click here to add a caption, or click AI Transcribe above"}
                </div>
              ) : (
                captions.map((c) => {
                  const left = `${(c.start / effectiveDur) * 100}%`;
                  const width = `${Math.max(0.4, ((c.end - c.start) / effectiveDur) * 100)}%`;
                  const isSelected = c.id === selectedId;
                  const isActive = c.id === activeId;
                  return (
                    <div
                      key={c.id}
                      title={`${formatTimecode(c.start)} -> ${formatTimecode(c.end)}\n${c.text}`}
                      onPointerDown={(e) => {
                        if (e.button !== 0) return;
                        e.stopPropagation();
                        onSelectCaption(c.id);
                        setDrag({
                          kind: "cap",
                          id: c.id,
                          mode: "move",
                          startX: e.clientX,
                          origStart: c.start,
                          origEnd: c.end,
                          origWords: c.words,
                          preDragCaptions: captions,
                          moved: false,
                        });
                      }}
                      style={{
                        position: "absolute",
                        left,
                        width,
                        top: "4px",
                        bottom: "4px",
                        borderRadius: "5px",
                        background: isActive
                          ? "var(--accent)"
                          : isSelected
                            ? "rgba(234, 88, 12, 0.55)"
                            : "rgba(234, 88, 12, 0.28)",
                        border: isSelected
                          ? "1.5px solid #f2f1ec"
                          : "1px solid rgba(246, 139, 80, 0.55)",
                        color: "#ffffff",
                        fontSize: "0.68rem",
                        fontWeight: isActive || isSelected ? 600 : 500,
                        display: "flex",
                        alignItems: "center",
                        overflow: "hidden",
                        cursor: "grab",
                        zIndex: isSelected ? 6 : 3,
                      }}
                    >
                      {/* Left resize handle */}
                      <div
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          e.stopPropagation();
                          onSelectCaption(c.id);
                          setDrag({
                            kind: "cap",
                            id: c.id,
                            mode: "left",
                            startX: e.clientX,
                            origStart: c.start,
                            origEnd: c.end,
                            origWords: c.words,
                            preDragCaptions: captions,
                            moved: true,
                          });
                        }}
                        style={{
                          position: "absolute",
                          left: 0,
                          top: 0,
                          bottom: 0,
                          width: "7px",
                          cursor: "col-resize",
                          background: "rgba(255,255,255,0.24)",
                        }}
                      />
                      <span
                        style={{
                          padding: "0 9px",
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          pointerEvents: "none",
                        }}
                      >
                        {c.text}
                      </span>
                      {/* Right resize handle */}
                      <div
                        onPointerDown={(e) => {
                          if (e.button !== 0) return;
                          e.stopPropagation();
                          onSelectCaption(c.id);
                          setDrag({
                            kind: "cap",
                            id: c.id,
                            mode: "right",
                            startX: e.clientX,
                            origStart: c.start,
                            origEnd: c.end,
                            origWords: c.words,
                            preDragCaptions: captions,
                            moved: true,
                          });
                        }}
                        style={{
                          position: "absolute",
                          right: 0,
                          top: 0,
                          bottom: 0,
                          width: "7px",
                          cursor: "col-resize",
                          background: "rgba(255,255,255,0.24)",
                        }}
                      />
                    </div>
                  );
                })
              )}
            </div>

            {/* Hover Ghost Line */}
            {hoverTime !== null && !drag && (
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  bottom: 0,
                  left: `${(hoverTime / effectiveDur) * 100}%`,
                  width: "1px",
                  background: "rgba(242, 241, 236, 0.25)",
                  pointerEvents: "none",
                  zIndex: 15,
                }}
              />
            )}

            {/* Drag Timecode Tooltip */}
            {dragBadge && (
              <div
                style={{
                  position: "absolute",
                  top: "2px",
                  left: `${Math.max(4, Math.min(92, dragBadge.pct))}%`,
                  transform: "translateX(-50%)",
                  background: "var(--accent)",
                  color: "#fff",
                  fontSize: "0.64rem",
                  fontFamily: "var(--font-mono)",
                  fontWeight: 600,
                  padding: "2px 6px",
                  borderRadius: "4px",
                  whiteSpace: "nowrap",
                  pointerEvents: "none",
                  zIndex: 30,
                  boxShadow: "0 2px 8px rgba(0,0,0,0.5)",
                }}
              >
                {dragBadge.label}
              </div>
            )}

            {/* Playhead Indicator — line has pointerEvents:none so it NEVER blocks trim handles */}
            <div
              style={{
                position: "absolute",
                top: 0,
                bottom: 0,
                left: `${playheadPct}%`,
                width: "2px",
                background: "#f97316",
                zIndex: 20,
                pointerEvents: "none",
              }}
            >
              {/* Draggable Playhead Cap in the Ruler Lane only */}
              <div
                onPointerDown={(e) => {
                  if (e.button !== 0) return;
                  e.stopPropagation();
                  setDrag({ kind: "playhead" });
                  setDragBadge({
                    pct: playheadPct,
                    label: formatTimecode(currentTime),
                  });
                }}
                style={{
                  position: "absolute",
                  top: 0,
                  left: "-6px",
                  width: "14px",
                  height: "14px",
                  background: "#f97316",
                  borderRadius: "2px 2px 7px 7px",
                  pointerEvents: "auto",
                  cursor: "ew-resize",
                  zIndex: 25,
                }}
              />
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

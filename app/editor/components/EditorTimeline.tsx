"use client";

import { useState, useRef, useEffect } from "react";
import { formatTimecode } from "../subtitle-io";
import type { CaptionItem, TrimRange } from "../types";

interface EditorTimelineProps {
  duration: number;
  currentTime: number;
  captions: CaptionItem[];
  selectedId: string | null;
  activeId: string | null;
  trim: TrimRange;
  zoom: number;
  onZoomChange: (z: number) => void;
  onSeek: (timeSec: number) => void;
  onSelectCaption: (id: string) => void;
  onUpdateCaptions: (next: CaptionItem[], commitHistory?: boolean) => void;
  onUpdateTrim: (next: TrimRange) => void;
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
    };

export function EditorTimeline({
  duration,
  currentTime,
  captions,
  selectedId,
  activeId,
  trim,
  zoom,
  onZoomChange,
  onSeek,
  onSelectCaption,
  onUpdateCaptions,
  onUpdateTrim,
}: EditorTimelineProps) {
  const trackRef = useRef<HTMLDivElement>(null);
  const [drag, setDrag] = useState<DragState | null>(null);

  // Refs prevent stale closures during high-frequency mousemove updates
  const latestRef = useRef({
    duration,
    currentTime,
    captions,
    trim,
    onSeek,
    onUpdateCaptions,
    onUpdateTrim,
  });
  useEffect(() => {
    latestRef.current = {
      duration,
      currentTime,
      captions,
      trim,
      onSeek,
      onUpdateCaptions,
      onUpdateTrim,
    };
  });

  const effectiveDur = Math.max(
    duration,
    captions.reduce((m, c) => Math.max(m, c.end), 0),
    1
  );

  const toTime = (clientX: number): number => {
    const el = trackRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    return ratio * effectiveDur;
  };

  useEffect(() => {
    if (!drag) return;

    const getTimeAtX = (clientX: number): number => {
      const el = trackRef.current;
      if (!el) return 0;
      const rect = el.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
      return ratio * effectiveDur;
    };

    const snapTime = (val: number, ignoreId?: string): number => {
      const { currentTime: ct, captions: caps } = latestRef.current;
      const threshold = 0.12;
      if (Math.abs(val - ct) <= threshold) return ct;
      for (const c of caps) {
        if (c.id === ignoreId) continue;
        if (Math.abs(val - c.start) <= threshold) return c.start;
        if (Math.abs(val - c.end) <= threshold) return c.end;
      }
      return val;
    };

    const onMove = (e: MouseEvent) => {
      const {
        captions: caps,
        trim: curTrim,
        onSeek: seekFn,
        onUpdateCaptions: updateCaps,
        onUpdateTrim: updateTrim,
      } = latestRef.current;

      if (drag.kind === "playhead") {
        seekFn(getTimeAtX(e.clientX));
        return;
      }

      if (drag.kind === "trim-start") {
        const t = Math.max(0, Math.min(getTimeAtX(e.clientX), curTrim.end - 0.5));
        updateTrim({ start: Math.round(t * 100) / 100, end: curTrim.end });
        return;
      }

      if (drag.kind === "trim-end") {
        const t = Math.min(effectiveDur, Math.max(getTimeAtX(e.clientX), curTrim.start + 0.5));
        updateTrim({ start: curTrim.start, end: Math.round(t * 100) / 100 });
        return;
      }

      if (drag.kind === "cap") {
        const el = trackRef.current;
        if (!el) return;
        const dxSec = ((e.clientX - drag.startX) / el.getBoundingClientRect().width) * effectiveDur;

        const next = caps.map((c) => {
          if (c.id !== drag.id) return c;
          if (drag.mode === "move") {
            const len = drag.origEnd - drag.origStart;
            const rawStart = Math.max(0, Math.min(effectiveDur - len, drag.origStart + dxSec));
            const s = snapTime(rawStart, c.id);
            return {
              ...c,
              start: Math.round(s * 1000) / 1000,
              end: Math.round((s + len) * 1000) / 1000,
            };
          }
          if (drag.mode === "left") {
            const rawStart = Math.max(0, Math.min(drag.origStart + dxSec, c.end - 0.1));
            const s = snapTime(rawStart, c.id);
            return { ...c, start: Math.round(Math.min(s, c.end - 0.1) * 1000) / 1000 };
          }
          const rawEnd = Math.min(effectiveDur, Math.max(c.start + 0.1, drag.origEnd + dxSec));
          const en = snapTime(rawEnd, c.id);
          return { ...c, end: Math.round(Math.max(c.start + 0.1, en) * 1000) / 1000 };
        });

        updateCaps(next, false);
      }
    };

    const onUp = () => {
      if (drag.kind === "cap") {
        latestRef.current.onUpdateCaptions(latestRef.current.captions, true);
      }
      setDrag(null);
    };

    window.addEventListener("mousemove", onMove);
    window.addEventListener("mouseup", onUp);
    return () => {
      window.removeEventListener("mousemove", onMove);
      window.removeEventListener("mouseup", onUp);
    };
  }, [drag, effectiveDur]);

  const tickStep = effectiveDur / zoom > 120 ? 30 : effectiveDur / zoom > 40 ? 10 : effectiveDur / zoom > 15 ? 5 : 1;
  const ticks: number[] = [];
  for (let t = 0; t <= effectiveDur; t += tickStep) {
    ticks.push(t);
  }

  const trimStartPct = (trim.start / effectiveDur) * 100;
  const trimEndPct = ((trim.end || effectiveDur) / effectiveDur) * 100;

  return (
    <div style={{ background: "#0e131f", borderTop: "1px solid rgba(255,255,255,0.08)", padding: "8px 12px" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "6px", gap: "12px" }}>
        <span style={{ fontSize: "0.72rem", fontWeight: 600, color: "#94a3b8" }}>
          TIMELINE ({captions.length})
        </span>
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span style={{ fontSize: "0.7rem", color: "#94a3b8" }}>Zoom {zoom.toFixed(1)}x</span>
          <input
            type="range"
            aria-label="Timeline zoom"
            min={1}
            max={12}
            step={0.5}
            value={zoom}
            onChange={(e) => onZoomChange(parseFloat(e.target.value))}
            style={{ width: "110px", accentColor: "#f97316" }}
          />
        </div>
      </div>

      <div style={{ overflowX: "auto", overflowY: "hidden", borderRadius: "8px", border: "1px solid rgba(255,255,255,0.07)", background: "#090c14" }}>
        <div
          ref={trackRef}
          onMouseDown={(e) => {
            if (e.target === trackRef.current || (e.target as HTMLElement).dataset.seekable) {
              onSeek(toTime(e.clientX));
              setDrag({ kind: "playhead" });
            }
          }}
          style={{
            position: "relative",
            width: `${zoom * 100}%`,
            minWidth: "100%",
            height: "84px",
            cursor: "pointer",
            userSelect: "none",
          }}
        >
          {/* Ruler */}
          <div data-seekable="true" style={{ position: "relative", height: "18px", borderBottom: "1px solid rgba(255,255,255,0.06)" }}>
            {ticks.map((t) => (
              <div
                key={t}
                data-seekable="true"
                style={{
                  position: "absolute",
                  left: `${(t / effectiveDur) * 100}%`,
                  top: 0,
                  bottom: 0,
                  borderLeft: "1px solid rgba(255,255,255,0.12)",
                  paddingLeft: "3px",
                  fontSize: "0.62rem",
                  color: "#64748b",
                  fontFamily: "monospace",
                  pointerEvents: "none",
                }}
              >
                {formatTimecode(t).split(".")[0]}
              </div>
            ))}
          </div>

          {/* Video + Trim track */}
          <div data-seekable="true" style={{ position: "relative", height: "24px", marginTop: "4px" }}>
            <div
              data-seekable="true"
              style={{
                position: "absolute",
                left: `${trimStartPct}%`,
                width: `${Math.max(0.5, trimEndPct - trimStartPct)}%`,
                top: 2,
                bottom: 2,
                background: "linear-gradient(90deg, rgba(30,58,95,0.85), rgba(14,116,144,0.75))",
                border: "1px solid rgba(56,189,248,0.45)",
                borderRadius: "4px",
                display: "flex",
                alignItems: "center",
                paddingLeft: "8px",
                fontSize: "0.65rem",
                color: "#e0f2fe",
              }}
            >
              🎬 Video Trim
              <div
                title="Drag Trim Start"
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setDrag({ kind: "trim-start" });
                }}
                style={{
                  position: "absolute",
                  left: 0,
                  top: 0,
                  bottom: 0,
                  width: "6px",
                  background: "#38bdf8",
                  cursor: "col-resize",
                  borderRadius: "4px 0 0 4px",
                }}
              />
              <div
                title="Drag Trim End"
                onMouseDown={(e) => {
                  e.stopPropagation();
                  setDrag({ kind: "trim-end" });
                }}
                style={{
                  position: "absolute",
                  right: 0,
                  top: 0,
                  bottom: 0,
                  width: "6px",
                  background: "#38bdf8",
                  cursor: "col-resize",
                  borderRadius: "0 4px 4px 0",
                }}
              />
            </div>
          </div>

          {/* Caption track */}
          <div data-seekable="true" style={{ position: "relative", height: "30px", marginTop: "4px" }}>
            {captions.map((c) => {
              const left = `${(c.start / effectiveDur) * 100}%`;
              const width = `${Math.max(0.3, ((c.end - c.start) / effectiveDur) * 100)}%`;
              const isSelected = c.id === selectedId;
              const isActive = c.id === activeId;
              return (
                <div
                  key={c.id}
                  title={`${formatTimecode(c.start)} → ${formatTimecode(c.end)}\n${c.text}`}
                  onMouseDown={(e) => {
                    e.stopPropagation();
                    onSelectCaption(c.id);
                    setDrag({
                      kind: "cap",
                      id: c.id,
                      mode: "move",
                      startX: e.clientX,
                      origStart: c.start,
                      origEnd: c.end,
                    });
                  }}
                  style={{
                    position: "absolute",
                    left,
                    width,
                    top: "2px",
                    height: "24px",
                    borderRadius: "4px",
                    background: isActive
                      ? "linear-gradient(135deg, #f97316, #fb923c)"
                      : isSelected
                        ? "rgba(249,115,22,0.55)"
                        : "rgba(249,115,22,0.28)",
                    border: isSelected ? "1px solid #fff" : "1px solid rgba(249,115,22,0.5)",
                    color: "#fff",
                    fontSize: "0.66rem",
                    display: "flex",
                    alignItems: "center",
                    overflow: "hidden",
                    cursor: "grab",
                  }}
                >
                  <div
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      onSelectCaption(c.id);
                      setDrag({
                        kind: "cap",
                        id: c.id,
                        mode: "left",
                        startX: e.clientX,
                        origStart: c.start,
                        origEnd: c.end,
                      });
                    }}
                    style={{
                      position: "absolute",
                      left: 0,
                      top: 0,
                      bottom: 0,
                      width: "5px",
                      cursor: "col-resize",
                      background: "rgba(255,255,255,0.25)",
                    }}
                  />
                  <span
                    style={{
                      padding: "0 7px",
                      whiteSpace: "nowrap",
                      overflow: "hidden",
                      textOverflow: "ellipsis",
                      pointerEvents: "none",
                    }}
                  >
                    {c.text}
                  </span>
                  <div
                    onMouseDown={(e) => {
                      e.stopPropagation();
                      onSelectCaption(c.id);
                      setDrag({
                        kind: "cap",
                        id: c.id,
                        mode: "right",
                        startX: e.clientX,
                        origStart: c.start,
                        origEnd: c.end,
                      });
                    }}
                    style={{
                      position: "absolute",
                      right: 0,
                      top: 0,
                      bottom: 0,
                      width: "5px",
                      cursor: "col-resize",
                      background: "rgba(255,255,255,0.25)",
                    }}
                  />
                </div>
              );
            })}
          </div>

          {/* Playhead */}
          <div
            onMouseDown={(e) => {
              e.stopPropagation();
              setDrag({ kind: "playhead" });
            }}
            style={{
              position: "absolute",
              top: 0,
              bottom: 0,
              left: `${(currentTime / effectiveDur) * 100}%`,
              width: "2px",
              background: "#f97316",
              zIndex: 10,
              cursor: "ew-resize",
            }}
          >
            <div
              style={{
                position: "absolute",
                top: 0,
                left: "-5px",
                width: "12px",
                height: "10px",
                background: "#f97316",
                borderRadius: "2px 2px 6px 6px",
              }}
            />
          </div>
        </div>
      </div>
    </div>
  );
}

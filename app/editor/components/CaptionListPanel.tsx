"use client";

import { useState, useEffect, useRef } from "react";
import { formatTimecode, parseTimecode } from "../subtitle-io";
import type { CaptionItem } from "../types";
import { ClockIcon, MergeIcon, ScissorsIcon, XIcon } from "@/app/components/Icons";

interface CaptionListPanelProps {
  captions: CaptionItem[];
  activeId: string | null;
  selectedId: string | null;
  currentTime: number;
  isThai: boolean;
  onSelect: (id: string, seekSec?: number) => void;
  onAddAtPlayhead: () => void;
  onUpdateText: (id: string, text: string) => void;
  onUpdateTiming: (id: string, start: number, end: number) => void;
  onSplit: (id: string) => void;
  onMergeNext: (id: string) => void;
  onDelete: (id: string) => void;
  onShiftAll: (deltaSec: number) => void;
}

export function CaptionListPanel({
  captions,
  activeId,
  selectedId,
  isThai,
  onSelect,
  onAddAtPlayhead,
  onUpdateText,
  onUpdateTiming,
  onSplit,
  onMergeNext,
  onDelete,
  onShiftAll,
}: CaptionListPanelProps) {
  const [search, setSearch] = useState("");
  const [autoScroll, setAutoScroll] = useState(true);
  const [shiftOpen, setShiftOpen] = useState(false);
  const [shiftVal, setShiftVal] = useState("0.2");
  const activeRowRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (autoScroll && activeRowRef.current) {
      activeRowRef.current.scrollIntoView({ block: "nearest", behavior: "smooth" });
    }
  }, [activeId, autoScroll]);

  const filtered = search.trim()
    ? captions.filter((c) => c.text.toLowerCase().includes(search.toLowerCase()))
    : captions;

  return (
    <div style={{ display: "flex", flexDirection: "column", height: "100%", minHeight: 0, background: "#0b0e17", borderRight: "1px solid rgba(255,255,255,0.07)" }}>
      {/* Header Controls */}
      <div style={{ padding: "8px 10px", borderBottom: "1px solid rgba(255,255,255,0.06)", display: "flex", flexDirection: "column", gap: "6px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "6px" }}>
          <span style={{ fontSize: "0.78rem", fontWeight: 700, color: "#e2e8f0" }}>
            {isThai ? `คำบรรยาย (${captions.length})` : `Captions (${captions.length})`}
          </span>
          <div style={{ display: "flex", gap: "4px" }}>
            <button
              type="button"
              className={`studio-chip ${autoScroll ? "active" : ""}`}
              onClick={() => setAutoScroll((v) => !v)}
              title="Auto-scroll"
            >
              Auto
            </button>
            <button
              type="button"
              className="studio-chip"
              style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}
              onClick={() => setShiftOpen((v) => !v)}
            >
              <ClockIcon size={12} />
              <span>Shift</span>
            </button>
            <button
              type="button"
              className="studio-btn primary"
              style={{ padding: "3px 8px", fontSize: "0.72rem" }}
              onClick={onAddAtPlayhead}
            >
              + Add
            </button>
          </div>
        </div>

        {shiftOpen && (
          <div style={{ display: "flex", gap: "4px", alignItems: "center", background: "#111827", padding: "6px", borderRadius: "6px" }}>
            <input
              type="number"
              step="0.1"
              value={shiftVal}
              onChange={(e) => setShiftVal(e.target.value)}
              className="studio-input"
              style={{ width: "70px" }}
            />
            <span style={{ fontSize: "0.72rem", color: "#94a3b8" }}>sec</span>
            <button
              type="button"
              className="studio-btn"
              onClick={() => {
                const n = parseFloat(shiftVal);
                if (Number.isFinite(n) && n !== 0) onShiftAll(n);
                setShiftOpen(false);
              }}
            >
              Apply
            </button>
          </div>
        )}

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder={isThai ? "ค้นหาข้อความ..." : "Search captions..."}
          className="studio-input"
        />
      </div>

      {/* Caption Rows */}
      <div style={{ flex: 1, overflowY: "auto", padding: "6px" }}>
        {filtered.length === 0 ? (
          <div style={{ padding: "24px 12px", textAlign: "center", color: "#64748b", fontSize: "0.8rem" }}>
            {captions.length === 0
              ? isThai
                ? "อัปโหลดวิดีโอแล้วกด AI Transcribe หรือนำเข้า SRT/ASS/JSON"
                : "Upload a video and run AI Transcribe, or import SRT/ASS/JSON"
              : isThai
                ? "ไม่พบข้อความที่ค้นหา"
                : "No matching captions"}
          </div>
        ) : (
          filtered.map((c, idx) => {
            const isActive = c.id === activeId;
            const isSelected = c.id === selectedId;
            return (
              <div
                key={c.id}
                ref={isActive ? activeRowRef : undefined}
                onClick={() => onSelect(c.id, c.start)}
                style={{
                  padding: "7px 8px",
                  marginBottom: "5px",
                  borderRadius: "8px",
                  background: isActive
                    ? "rgba(249,115,22,0.14)"
                    : isSelected
                      ? "rgba(255,255,255,0.06)"
                      : "rgba(17,24,39,0.7)",
                  border: isActive
                    ? "1px solid rgba(249,115,22,0.55)"
                    : isSelected
                      ? "1px solid rgba(255,255,255,0.22)"
                      : "1px solid rgba(255,255,255,0.05)",
                  cursor: "pointer",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "4px", marginBottom: "4px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "4px" }} onClick={(e) => e.stopPropagation()}>
                    <input
                      aria-label="Start time"
                      defaultValue={formatTimecode(c.start)}
                      key={`${c.id}-s-${c.start}`}
                      onBlur={(e) => {
                        const t = parseTimecode(e.target.value);
                        if (t !== null && t < c.end - 0.05) {
                          onUpdateTiming(c.id, t, c.end);
                        } else {
                          e.target.value = formatTimecode(c.start);
                        }
                      }}
                      className="studio-time-input"
                    />
                    <span style={{ color: "#64748b", fontSize: "0.68rem" }}>→</span>
                    <input
                      aria-label="End time"
                      defaultValue={formatTimecode(c.end)}
                      key={`${c.id}-e-${c.end}`}
                      onBlur={(e) => {
                        const t = parseTimecode(e.target.value);
                        if (t !== null && t > c.start + 0.05) {
                          onUpdateTiming(c.id, c.start, t);
                        } else {
                          e.target.value = formatTimecode(c.end);
                        }
                      }}
                      className="studio-time-input"
                    />
                  </div>
                  <div style={{ display: "flex", gap: "3px" }} onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      className="studio-icon-btn"
                      title={isThai ? "แบ่งครึ่งซับ" : "Split caption"}
                      aria-label={isThai ? "แบ่งครึ่งซับ" : "Split caption"}
                      onClick={() => onSplit(c.id)}
                    >
                      <ScissorsIcon size={12} />
                    </button>
                    {idx < filtered.length - 1 && !search && (
                      <button
                        type="button"
                        className="studio-icon-btn"
                        title={isThai ? "รวมกับบรรทัดถัดไป" : "Merge with next"}
                        aria-label={isThai ? "รวมกับบรรทัดถัดไป" : "Merge with next"}
                        onClick={() => onMergeNext(c.id)}
                      >
                        <MergeIcon size={12} />
                      </button>
                    )}
                    <button
                      type="button"
                      className="studio-icon-btn danger"
                      title={isThai ? "ลบ" : "Delete"}
                      aria-label={isThai ? "ลบ" : "Delete"}
                      onClick={() => onDelete(c.id)}
                    >
                      <XIcon size={12} />
                    </button>
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={c.text}
                  onClick={(e) => e.stopPropagation()}
                  onChange={(e) => onUpdateText(c.id, e.target.value)}
                  style={{
                    width: "100%",
                    background: "rgba(0,0,0,0.28)",
                    border: "1px solid rgba(255,255,255,0.06)",
                    borderRadius: "5px",
                    color: "#f1f5f9",
                    padding: "4px 6px",
                    fontSize: "0.82rem",
                    fontFamily: "inherit",
                    resize: "vertical",
                    outline: "none",
                  }}
                />
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}

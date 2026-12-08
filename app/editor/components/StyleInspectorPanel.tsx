"use client";

import {
  EDITOR_FONTS,
  STYLE_PRESETS,
  type CaptionPosition,
  type CaptionStyle,
  type HighlightMode,
} from "../types";
import { SlidersIcon } from "@/app/components/Icons";

interface StyleInspectorPanelProps {
  style: CaptionStyle;
  assMode: "pause" | "word" | "smart";
  orient: "portrait" | "landscape";
  isThai: boolean;
  onChangeStyle: (patch: Partial<CaptionStyle>) => void;
  onAssModeChange: (m: "pause" | "word" | "smart") => void;
  onOrientChange: (o: "portrait" | "landscape") => void;
}

export function StyleInspectorPanel({
  style,
  assMode,
  orient,
  isThai,
  onChangeStyle,
  onAssModeChange,
  onOrientChange,
}: StyleInspectorPanelProps) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        height: "100%",
        minHeight: 0,
        overflowY: "auto",
        background: "var(--surface)",
        borderLeft: "1px solid var(--border)",
        padding: "10px 12px",
        gap: "12px",
      }}
    >
      <div style={{ display: "flex", alignItems: "center", gap: "6px", fontSize: "0.78rem", fontWeight: 700, color: "var(--text-primary)", borderBottom: "1px solid var(--border)", paddingBottom: "6px" }}>
        <SlidersIcon size={14} style={{ color: "var(--accent-light)" }} />
        <span>{isThai ? "สไตล์ซับไทเทิล" : "Subtitle Style"}</span>
      </div>

      {/* Presets */}
      <div>
        <span className="studio-label">{isThai ? "พรีเซ็ต" : "Presets"}</span>
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "4px" }}>
          {STYLE_PRESETS.map((p) => (
            <button
              key={p.id}
              type="button"
              className="studio-chip"
              onClick={() => onChangeStyle(p.style)}
              style={{ textAlign: "left", padding: "5px 7px" }}
            >
              {isThai ? p.nameTh : p.name}
            </button>
          ))}
        </div>
      </div>

      {/* Font + Size */}
      <div>
        <span className="studio-label">{isThai ? "ฟอนต์" : "Font"}</span>
        <select
          className="studio-select"
          value={style.fontName}
          onChange={(e) => onChangeStyle({ fontName: e.target.value })}
        >
          {EDITOR_FONTS.map((f) => (
            <option key={f} value={f}>
              {f}
            </option>
          ))}
        </select>
      </div>

      <div>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span className="studio-label">{isThai ? "ขนาด" : "Size"}</span>
          <span className="studio-val">{style.fontSize}px</span>
        </div>
        <input
          type="range"
          min={28}
          max={120}
          step={2}
          value={style.fontSize}
          onChange={(e) => onChangeStyle({ fontSize: parseInt(e.target.value, 10) })}
          style={{ width: "100%", accentColor: "#f97316" }}
        />
      </div>

      {/* Bold / Italic */}
      <div style={{ display: "flex", gap: "6px" }}>
        <button
          type="button"
          className={`studio-chip ${style.bold ? "active" : ""}`}
          style={{ flex: 1, fontWeight: 700 }}
          onClick={() => onChangeStyle({ bold: !style.bold })}
        >
          B
        </button>
        <button
          type="button"
          className={`studio-chip ${style.italic ? "active" : ""}`}
          style={{ flex: 1, fontStyle: "italic" }}
          onClick={() => onChangeStyle({ italic: !style.italic })}
        >
          I
        </button>
      </div>

      {/* Position + Margin */}
      <div>
        <span className="studio-label">{isThai ? "ตำแหน่ง" : "Position"}</span>
        <div style={{ display: "flex", gap: "4px" }}>
          {(["top", "middle", "bottom"] as CaptionPosition[]).map((pos) => (
            <button
              key={pos}
              type="button"
              className={`studio-chip ${style.position === pos ? "active" : ""}`}
              style={{ flex: 1 }}
              onClick={() => onChangeStyle({ position: pos })}
            >
              {pos === "top" ? "Top" : pos === "middle" ? "Mid" : "Bot"}
            </button>
          ))}
        </div>
      </div>

      <div>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span className="studio-label">{isThai ? "ระยะขอบ" : "Margin V"}</span>
          <span className="studio-val">{style.marginV}px</span>
        </div>
        <input
          type="range"
          min={20}
          max={360}
          step={10}
          value={style.marginV}
          onChange={(e) => onChangeStyle({ marginV: parseInt(e.target.value, 10) })}
          style={{ width: "100%", accentColor: "#f97316" }}
        />
      </div>

      {/* Highlight Mode */}
      <div>
        <span className="studio-label">{isThai ? "ไฮไลต์คำ" : "Word Highlight"}</span>
        <select
          className="studio-select"
          value={style.highlightMode}
          onChange={(e) => onChangeStyle({ highlightMode: e.target.value as HighlightMode })}
        >
          <option value="none">None</option>
          <option value="word">Active Word Color</option>
          <option value="karaoke">Karaoke Fill</option>
          <option value="box">Active Word Pill</option>
        </select>
      </div>

      {/* Colors */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px" }}>
        <div>
          <span className="studio-label">{isThai ? "สีหลัก" : "Text"}</span>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <input
              type="color"
              value={style.color}
              onChange={(e) => onChangeStyle({ color: e.target.value })}
            />
            <span className="studio-val">{style.color}</span>
          </div>
        </div>
        <div>
          <span className="studio-label">{isThai ? "สีไฮไลต์" : "Highlight"}</span>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <input
              type="color"
              value={style.highlightColor}
              onChange={(e) => onChangeStyle({ highlightColor: e.target.value })}
            />
            <span className="studio-val">{style.highlightColor}</span>
          </div>
        </div>
        <div>
          <span className="studio-label">{isThai ? "สีขอบ" : "Outline"}</span>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <input
              type="color"
              value={style.outlineColor}
              onChange={(e) => onChangeStyle({ outlineColor: e.target.value })}
            />
            <span className="studio-val">{style.outlineColor}</span>
          </div>
        </div>
        <div>
          <span className="studio-label">{isThai ? "พื้นหลัง" : "Box BG"}</span>
          <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
            <input
              type="color"
              value={style.bgColor}
              onChange={(e) => onChangeStyle({ bgColor: e.target.value })}
            />
            <span className="studio-val">{Math.round(style.bgOpacity * 100)}%</span>
          </div>
        </div>
      </div>

      <div>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span className="studio-label">{isThai ? "ความหนาขอบ" : "Outline Width"}</span>
          <span className="studio-val">{style.outlineWidth}</span>
        </div>
        <input
          type="range"
          min={0}
          max={8}
          value={style.outlineWidth}
          onChange={(e) => onChangeStyle({ outlineWidth: parseInt(e.target.value, 10) })}
          style={{ width: "100%", accentColor: "#f97316" }}
        />
      </div>

      <div>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span className="studio-label">{isThai ? "ทึบพื้นหลัง" : "Box Opacity"}</span>
          <span className="studio-val">{Math.round(style.bgOpacity * 100)}%</span>
        </div>
        <input
          type="range"
          min={0}
          max={1}
          step={0.05}
          value={style.bgOpacity}
          onChange={(e) => onChangeStyle({ bgOpacity: parseFloat(e.target.value) })}
          style={{ width: "100%", accentColor: "#f97316" }}
        />
      </div>

      <div>
        <div style={{ display: "flex", justifyContent: "space-between" }}>
          <span className="studio-label">{isThai ? "ตัวอักษร/บรรทัด" : "Max Chars/Line"}</span>
          <span className="studio-val">{style.maxCharsPerLine}</span>
        </div>
        <input
          type="range"
          min={8}
          max={48}
          step={2}
          value={style.maxCharsPerLine}
          onChange={(e) => onChangeStyle({ maxCharsPerLine: parseInt(e.target.value, 10) })}
          style={{ width: "100%", accentColor: "#f97316" }}
        />
      </div>

      {/* ASS Export Settings */}
      <div style={{ borderTop: "1px solid rgba(255,255,255,0.07)", paddingTop: "8px", display: "flex", flexDirection: "column", gap: "8px" }}>
        <span className="studio-label">ASS Export Mode</span>
        <div style={{ display: "flex", gap: "4px" }}>
          {(["pause", "word", "smart"] as const).map((m) => (
            <button
              key={m}
              type="button"
              className={`studio-chip ${assMode === m ? "active" : ""}`}
              style={{ flex: 1, textTransform: "capitalize" }}
              onClick={() => onAssModeChange(m)}
            >
              {m}
            </button>
          ))}
        </div>
        <span className="studio-label">ASS Orientation</span>
        <div style={{ display: "flex", gap: "4px" }}>
          <button
            type="button"
            className={`studio-chip ${orient === "portrait" ? "active" : ""}`}
            style={{ flex: 1 }}
            onClick={() => onOrientChange("portrait")}
          >
            9:16 Port
          </button>
          <button
            type="button"
            className={`studio-chip ${orient === "landscape" ? "active" : ""}`}
            style={{ flex: 1 }}
            onClick={() => onOrientChange("landscape")}
          >
            16:9 Land
          </button>
        </div>
      </div>
    </div>
  );
}

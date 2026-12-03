"use client";

import { useMemo, useState } from "react";
import { useLocale } from "./LocaleProvider";
import { CheckIcon, CopyIcon } from "./Icons";

interface FormatSpec {
  id: "ass" | "srt" | "json" | "txt";
  file: string;
  label: string;
  lines: { num: string; text: string; tone: "muted" | "accent" | "primary" }[];
}

export function OutputCarousel() {
  const { locale } = useLocale();
  const isTh = locale === "th";
  const [activeId, setActiveId] = useState<FormatSpec["id"]>("ass");
  const [copied, setCopied] = useState(false);

  const specs: FormatSpec[] = useMemo(
    () => [
      {
        id: "ass",
        file: "output.ass",
        label: ".ASS (TikTok Highlight)",
        lines: [
          { num: "01", text: "[Script Info]", tone: "muted" },
          { num: "02", text: "PlayResX: 1080  PlayResY: 1920", tone: "muted" },
          { num: "03", text: "[V4+ Styles]", tone: "muted" },
          { num: "04", text: "Style: WordPop,Anuphan,62,&H00FFFFFF,&H001658EA", tone: "primary" },
          { num: "05", text: "[Events]", tone: "muted" },
          {
            num: "06",
            text: isTh
              ? "Dialogue: 0,0:00:01.24,0:00:02.40,WordPop,,{\\kf45}เทคนิค{\\kf50}ทำซับ"
              : "Dialogue: 0,0:00:01.24,0:00:02.40,WordPop,,{\\kf45}Word{\\kf50} accurate",
            tone: "accent",
          },
          {
            num: "07",
            text: isTh
              ? "Dialogue: 0,0:00:02.40,0:00:03.82,WordPop,,{\\kf42}ภาษาไทย{\\kf60}ไม่ตัดคำขาด"
              : "Dialogue: 0,0:00:02.40,0:00:03.82,WordPop,,{\\kf42}short-form{\\kf60} captions",
            tone: "primary",
          },
        ],
      },
      {
        id: "srt",
        file: "output.srt",
        label: ".SRT (Premiere / YouTube)",
        lines: [
          { num: "01", text: "1", tone: "muted" },
          { num: "02", text: "00:00:01,240 --> 00:00:03,820", tone: "accent" },
          {
            num: "03",
            text: isTh ? "เทคนิคทำซับภาษาไทยให้ไม่ตัดคำขาด" : "Word-accurate short-form captions",
            tone: "primary",
          },
          { num: "04", text: "", tone: "muted" },
          { num: "05", text: "2", tone: "muted" },
          { num: "06", text: "00:00:03,820 --> 00:00:06,100", tone: "accent" },
          {
            num: "07",
            text: isTh ? "พร้อมส่งออกเข้า Premiere Pro และ CapCut" : "Ready for Premiere Pro and CapCut",
            tone: "primary",
          },
        ],
      },
      {
        id: "json",
        file: "output.json",
        label: ".JSON (Word Timestamps)",
        lines: [
          { num: "01", text: "{", tone: "muted" },
          { num: "02", text: '  "start": 1.24,  "end": 3.82,', tone: "accent" },
          {
            num: "03",
            text: isTh ? '  "text": "เทคนิคทำซับภาษาไทยให้ไม่ตัดคำขาด",' : '  "text": "Word-accurate short-form captions",',
            tone: "primary",
          },
          { num: "04", text: '  "words": [', tone: "muted" },
          {
            num: "05",
            text: isTh ? '    { "word": "เทคนิค", "start": 1.24, "end": 1.69 },' : '    { "word": "Word", "start": 1.24, "end": 1.69 },',
            tone: "primary",
          },
          {
            num: "06",
            text: isTh ? '    { "word": "ทำซับ", "start": 1.69, "end": 2.40 }' : '    { "word": "accurate", "start": 1.69, "end": 2.40 }',
            tone: "primary",
          },
          { num: "07", text: "  ]", tone: "muted" },
          { num: "08", text: "}", tone: "muted" },
        ],
      },
      {
        id: "txt",
        file: "output.txt",
        label: ".TXT (Plain Transcript)",
        lines: [
          {
            num: "01",
            text: isTh
              ? "เทคนิคทำซับภาษาไทยให้ไม่ตัดคำขาด"
              : "Word-accurate short-form captions",
            tone: "primary",
          },
          {
            num: "02",
            text: isTh
              ? "พร้อมส่งออกเข้า Premiere Pro และ CapCut"
              : "Ready for Premiere Pro and CapCut",
            tone: "primary",
          },
          {
            num: "03",
            text: isTh
              ? "หรือแก้ไขบนไทม์ไลน์และเรนเดอร์คลิปในเบราว์เซอร์"
              : "Or refine timing and export burned-in MP4 in browser",
            tone: "primary",
          },
        ],
      },
    ],
    [isTh]
  );

  const current = specs.find((s) => s.id === activeId) ?? specs[0];

  const handleCopy = () => {
    const raw = current.lines.map((l) => l.text).join("\n");
    navigator.clipboard?.writeText(raw);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div
      style={{
        background: "var(--surface)",
        border: "1px solid var(--border)",
        borderRadius: "var(--radius-lg)",
        overflow: "hidden",
        boxShadow: "var(--shadow)",
      }}
    >
      {/* Format Tabs Bar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "8px",
          padding: "8px 12px",
          background: "var(--surface-2)",
          borderBottom: "1px solid var(--border)",
          flexWrap: "wrap",
        }}
      >
        <div role="tablist" aria-label="Subtitle output format preview" style={{ display: "flex", gap: "4px", flexWrap: "wrap" }}>
          {specs.map((spec) => {
            const active = spec.id === current.id;
            return (
              <button
                key={spec.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveId(spec.id)}
                style={{
                  padding: "6px 12px",
                  borderRadius: "6px",
                  border: active ? "1px solid rgba(234, 88, 12, 0.45)" : "1px solid transparent",
                  background: active ? "var(--accent-subtle)" : "transparent",
                  color: active ? "var(--text-primary)" : "var(--text-secondary)",
                  fontFamily: "var(--font-mono)",
                  fontSize: "0.78rem",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {spec.file}
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleCopy}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "6px",
            padding: "5px 10px",
            borderRadius: "6px",
            border: "1px solid var(--border)",
            background: "var(--bg-alt)",
            color: copied ? "var(--success)" : "var(--text-secondary)",
            fontSize: "0.75rem",
            fontWeight: 500,
            fontFamily: "inherit",
            cursor: "pointer",
          }}
        >
          {copied ? <CheckIcon size={13} /> : <CopyIcon size={13} />}
          <span>{copied ? (isTh ? "คัดลอกแล้ว" : "Copied") : current.label}</span>
        </button>
      </div>

      {/* Monospace Sample Output */}
      <div
        style={{
          padding: "18px 16px",
          background: "var(--bg-alt)",
          fontFamily: "var(--font-mono)",
          fontSize: "0.79rem",
          lineHeight: 1.7,
          minHeight: "236px",
          overflowX: "auto",
        }}
      >
        {current.lines.map((line) => (
          <div key={line.num} style={{ display: "flex", gap: "14px", whiteSpace: "pre" }}>
            <span style={{ color: "var(--text-muted)", userSelect: "none", fontVariantNumeric: "tabular-nums" }}>
              {line.num}
            </span>
            <span
              style={{
                color:
                  line.tone === "accent"
                    ? "var(--accent-light)"
                    : line.tone === "muted"
                      ? "var(--text-muted)"
                      : "var(--text-primary)",
              }}
            >
              {line.text || " "}
            </span>
          </div>
        ))}
      </div>

      {/* Active-Word Studio Caption Preview Strip */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "12px",
          padding: "12px 16px",
          background: "var(--surface)",
          borderTop: "1px solid var(--border)",
          flexWrap: "wrap",
        }}
      >
        <span style={{ fontFamily: "var(--font-mono)", fontSize: "0.76rem", color: "var(--text-muted)", fontVariantNumeric: "tabular-nums" }}>
          00:01.24 — 00:03.82
        </span>

        <div style={{ display: "flex", alignItems: "center", gap: "6px", fontWeight: 700, fontSize: "0.95rem" }}>
          <span style={{ color: "var(--text-secondary)" }}>
            {isTh ? "เทคนิค" : "Word"}
          </span>
          <span
            style={{
              background: "var(--accent)",
              color: "#ffffff",
              padding: "2px 8px",
              borderRadius: "5px",
            }}
          >
            {isTh ? "ทำซับภาษาไทย" : "accurate"}
          </span>
          <span style={{ color: "var(--text-secondary)" }}>
            {isTh ? "ไม่ตัดคำขาด" : "captions"}
          </span>
        </div>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import {
  parseSrt,
  parseVtt,
  parseAss,
  parseWhisperJson,
  toSrt,
  toVtt,
  toTxt,
} from "@/app/editor/subtitle-io";
import type { CaptionItem } from "@/app/editor/types";
import { CheckIcon, FolderIcon, MicIcon, ScissorsIcon } from "@/app/components/Icons";

export default function FreeSubtitleExtractorPage() {
  const [dragOver, setDragOver] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [captions, setCaptions] = useState<CaptionItem[]>([]);
  const [error, setError] = useState<string | null>(null);

  const handleFile = async (file: File) => {
    setError(null);
    setFileName(file.name);
    const ext = file.name.split(".").pop()?.toLowerCase() || "";
    try {
      const content = await file.text();
      let parsed: CaptionItem[] = [];
      if (ext === "srt") parsed = parseSrt(content);
      else if (ext === "vtt") parsed = parseVtt(content);
      else if (ext === "ass" || ext === "ssa") parsed = parseAss(content);
      else if (ext === "json") parsed = parseWhisperJson(content);
      else {
        setError("Unsupported file type. Please upload .srt, .vtt, .ass, or .json (or use AI Transcribe for audio/video).");
        setCaptions([]);
        return;
      }
      if (!parsed.length) {
        setError("No subtitle entries found in this file.");
        setCaptions([]);
        return;
      }
      setCaptions(parsed);
    } catch {
      setError("Could not parse subtitle file.");
      setCaptions([]);
    }
  };

  const downloadOutput = (text: string, suffix: string) => {
    const base = fileName?.replace(/\.[^.]+$/, "") || "subtitles";
    const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${base}.${suffix}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <>
      <section className="tool-hero">
        <div className="container">
          <h1 className="tool-hero-title">
            Free <span style={{ color: "var(--accent-light)" }}>Subtitle Extractor &amp; Converter</span>
          </h1>
          <p className="section-subtitle" style={{ margin: "0 auto 32px", textAlign: "center" }}>
            Extract plain text or convert between SRT, VTT, ASS, and Whisper JSON locally in your browser.
            Need AI speech-to-text from video/audio? Try FastCaption with 5,000 free credits.
          </p>
        </div>
      </section>

      <section className="landing-section" style={{ paddingTop: 0 }}>
        <div className="container">
          <div className="mini-tool-box">
            <label
              className={`mini-tool-upload${dragOver ? " drag-over" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                const files = e.dataTransfer.files;
                if (files.length > 0) handleFile(files[0]);
              }}
            >
              <input
                type="file"
                accept=".srt,.vtt,.ass,.ssa,.json"
                style={{ display: "none" }}
                onChange={(e) => {
                  const files = e.target.files;
                  if (files && files.length > 0) handleFile(files[0]);
                  e.target.value = "";
                }}
              />
              <div style={{ display: "inline-flex", color: "var(--accent-light)", marginBottom: 12 }}>
                <FolderIcon size={34} />
              </div>
              <div style={{ fontWeight: 700, fontSize: "1.05rem", marginBottom: 4 }}>
                {fileName ? `Loaded: ${fileName}` : "Drop your subtitle file here (.srt, .vtt, .ass, .json)"}
              </div>
              <div style={{ color: "var(--text-muted)", fontSize: "0.85rem" }}>
                Runs 100% locally in your browser — instant conversion to TXT, SRT, or VTT
              </div>
            </label>

            {error && (
              <div className="alert alert-error" style={{ marginTop: 16 }}>
                {error}
              </div>
            )}

            {captions.length > 0 && (
              <div style={{ marginTop: 24 }}>
                <div
                  style={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    flexWrap: "wrap",
                    gap: 10,
                    marginBottom: 16,
                    paddingBottom: 12,
                    borderBottom: "1px solid var(--border)",
                  }}
                >
                  <div style={{ fontWeight: 700, display: "inline-flex", alignItems: "center", gap: 8 }}>
                    <CheckIcon size={16} style={{ color: "var(--success)" }} />
                    <span>Extracted {captions.length} subtitle lines</span>
                  </div>
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <button className="btn btn-secondary" onClick={() => downloadOutput(toTxt(captions), "txt")}>
                      Export TXT
                    </button>
                    <button className="btn btn-secondary" onClick={() => downloadOutput(toSrt(captions), "srt")}>
                      Export SRT
                    </button>
                    <button className="btn btn-primary" onClick={() => downloadOutput(toVtt(captions), "vtt")}>
                      Export VTT
                    </button>
                  </div>
                </div>

                <div style={{ maxHeight: 280, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
                  {captions.slice(0, 50).map((c) => (
                    <div
                      key={c.id}
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: 12,
                        padding: "8px 12px",
                        background: "var(--surface-2)",
                        borderRadius: 8,
                        border: "1px solid var(--border)",
                      }}
                    >
                      <span style={{ fontSize: "0.72rem", color: "var(--accent-light)", fontFamily: "monospace", minWidth: 60 }}>
                        {c.start.toFixed(2)}s
                      </span>
                      <span style={{ fontSize: "0.88rem" }}>{c.text}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div style={{ maxWidth: 600, margin: "48px auto 0", textAlign: "center" }}>
            <h2 className="section-title" style={{ fontSize: "1.6rem" }}>
              Need AI Transcription from Video or Audio?
            </h2>
            <p style={{ color: "var(--text-secondary)", fontSize: "0.92rem", lineHeight: 1.75, marginTop: 12 }}>
              Have an MP4, MOV, or MP3 file without subtitles yet? Sign up free for 5,000 credits (≈25 minutes),
              transcribe in seconds, and fine-tune every line in our Subtitle &amp; Video Studio. Starting from ฿99 / $2.99.
            </p>
            <div style={{ display: "flex", gap: 12, justifyContent: "center", marginTop: 20, flexWrap: "wrap" }}>
              <Link href="/transcribe" className="btn btn-primary btn-lg">
                <MicIcon size={16} />
                <span>Transcribe Video / Audio</span>
              </Link>
              <Link href="/editor" className="btn btn-secondary btn-lg">
                <ScissorsIcon size={16} />
                <span>Open Subtitle Studio</span>
              </Link>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}

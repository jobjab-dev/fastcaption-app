"use client";

import { useState, useRef, useEffect } from "react";
import Link from "next/link";
import { useLocale } from "@/app/components/LocaleProvider";

interface JobActionsProps {
  jobId: string;
  fileName: string;
  status: string;
}

type DownloadType =
  | "json"
  | "srt"
  | "txt"
  | "ass-pause-portrait"
  | "ass-pause-landscape"
  | "ass-word-portrait"
  | "ass-word-landscape";

export default function JobActions({ jobId, fileName, status }: JobActionsProps) {
  const { isThai } = useLocale();
  const [open, setOpen] = useState(false);
  const [downloading, setDownloading] = useState<string | null>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    if (open) document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  if (status !== "done") return null;

  const baseName = fileName.replace(/\.[^.]+$/, "");

  const textGroup = isThai ? "ไฟล์ข้อความ" : "Transcript Files";
  const assGroup = isThai ? "ซับไทเทิล ASS" : "ASS Subtitles";
  const menuItems: { key: DownloadType; icon: string; label: string; group: string }[] = [
    { key: "json", icon: "📄", label: "JSON (word timestamps)", group: textGroup },
    { key: "srt", icon: "📝", label: "SRT (SubRip)", group: textGroup },
    { key: "txt", icon: "📃", label: "TXT (Plain Text)", group: textGroup },
    {
      key: "ass-pause-portrait",
      icon: "📱",
      label: isThai ? "ASS แนวตั้ง (Pause)" : "ASS Portrait (Pause)",
      group: assGroup,
    },
    {
      key: "ass-pause-landscape",
      icon: "🖥️",
      label: isThai ? "ASS แนวนอน (Pause)" : "ASS Landscape (Pause)",
      group: assGroup,
    },
    {
      key: "ass-word-portrait",
      icon: "📱",
      label: isThai ? "ASS แนวตั้ง (ทีละคำ)" : "ASS Portrait (Word)",
      group: assGroup,
    },
    {
      key: "ass-word-landscape",
      icon: "🖥️",
      label: isThai ? "ASS แนวนอน (ทีละคำ)" : "ASS Landscape (Word)",
      group: assGroup,
    },
  ];

  const groups = menuItems.reduce((acc, item) => {
    if (!acc[item.group]) acc[item.group] = [];
    acc[item.group].push(item);
    return acc;
  }, {} as Record<string, typeof menuItems>);

  const downloadBlob = (blob: Blob, name: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const handleDownload = async (type: DownloadType) => {
    setDownloading(type);
    try {
      let url: string;
      if (type.startsWith("ass-")) {
        const parts = type.split("-");
        url = `/api/jobs/${jobId}/download?type=ass&mode=${parts[1]}&orientation=${parts[2]}`;
      } else {
        url = `/api/jobs/${jobId}/download?type=${type}`;
      }

      const res = await fetch(url);
      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: "Download failed" }));
        throw new Error(err.error || "Download failed");
      }

      const blob = await res.blob();
      const disposition = res.headers.get("Content-Disposition") || "";
      const utf8Match = disposition.match(/filename\*=UTF-8''([^;]+)/i);
      const asciiMatch = disposition.match(/filename="([^"]+)"/i);
      const downloadName = utf8Match
        ? decodeURIComponent(utf8Match[1])
        : asciiMatch
          ? asciiMatch[1]
          : `${baseName}.${type.split("-")[0]}`;

      downloadBlob(blob, downloadName);
      setOpen(false);
    } catch (err) {
      alert(`${isThai ? "ดาวน์โหลดล้มเหลว" : "Download failed"}: ${err}`);
    } finally {
      setDownloading(null);
    }
  };

  return (
    <div ref={menuRef} style={{ position: "relative", display: "flex", alignItems: "center", gap: "6px" }}>
      <Link
        href={`/editor?jobId=${encodeURIComponent(jobId)}`}
        title={isThai ? "เปิดในหน้าตัดต่อ" : "Open in Studio"}
        style={{
          height: "36px",
          padding: "0 10px",
          borderRadius: "8px",
          border: "1px solid rgba(249,115,22,0.35)",
          background: "rgba(249,115,22,0.1)",
          color: "var(--accent-light)",
          fontSize: "0.78rem",
          fontWeight: 600,
          display: "inline-flex",
          alignItems: "center",
          gap: "4px",
          textDecoration: "none",
          whiteSpace: "nowrap",
        }}
      >
        ✂️ {isThai ? "ตัดต่อ" : "Edit"}
      </Link>

      <button
        onClick={() => setOpen(!open)}
        aria-label="Download options"
        style={{
          width: "36px",
          height: "36px",
          borderRadius: "8px",
          border: "1px solid var(--border)",
          background: open ? "var(--surface-2)" : "transparent",
          color: "var(--text-primary)",
          cursor: "pointer",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          fontSize: "1.1rem",
          transition: "all 0.15s",
          flexShrink: 0,
        }}
      >
        ⋮
      </button>

      {open && (
        <div
          style={{
            position: "absolute",
            top: "100%",
            right: 0,
            marginTop: "6px",
            width: "260px",
            background: "var(--surface)",
            border: "1px solid var(--border)",
            borderRadius: "12px",
            boxShadow: "0 8px 32px rgba(0,0,0,0.5)",
            zIndex: 50,
            overflow: "hidden",
            animation: "fadeIn 0.15s ease",
          }}
        >
          {Object.entries(groups).map(([groupName, items], gi) => (
            <div key={groupName}>
              {gi > 0 && <div style={{ height: "1px", background: "var(--border)" }} />}
              <div
                style={{
                  padding: "8px 14px 4px",
                  fontSize: "0.7rem",
                  fontWeight: 600,
                  color: "var(--text-muted)",
                  textTransform: "uppercase",
                  letterSpacing: "0.5px",
                }}
              >
                {groupName}
              </div>
              {items.map((item) => (
                <button
                  key={item.key}
                  onClick={() => handleDownload(item.key)}
                  disabled={downloading !== null}
                  style={{
                    width: "100%",
                    padding: "10px 14px",
                    background: "transparent",
                    border: "none",
                    color: "var(--text-primary)",
                    fontSize: "0.85rem",
                    cursor: downloading ? "wait" : "pointer",
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    textAlign: "left",
                    transition: "background 0.1s",
                    opacity: downloading === item.key ? 0.5 : 1,
                    fontFamily: "inherit",
                  }}
                  onMouseEnter={(e) => (e.currentTarget.style.background = "var(--surface-2)")}
                  onMouseLeave={(e) => (e.currentTarget.style.background = "transparent")}
                >
                  <span style={{ fontSize: "1rem", width: "20px", textAlign: "center" }}>
                    {downloading === item.key ? "⏳" : item.icon}
                  </span>
                  {item.label}
                </button>
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

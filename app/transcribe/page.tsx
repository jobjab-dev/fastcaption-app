"use client";

import { useState, useRef, useCallback, useEffect } from "react";
import Link from "next/link";
import {
  needsConversion,
  convertToMp3,
  formatFileSize,
  measureAudioDuration,
  type ConvertProgress,
} from "@/app/lib/ffmpeg-convert";
import { GLOBAL_LANGUAGES } from "@/app/lib/languages";
import { ASR_MODELS, type AsrModelId, type PublicAsrModel } from "@/app/lib/asr-models";
import { convertMathInText } from "@/app/lib/latex-to-unicode";
import { useLocale } from "@/app/components/LocaleProvider";
import { createSupabaseBrowserClient } from "@/app/lib/supabase/client";
import {
  CaptionsIcon,
  CheckIcon,
  FileTextIcon,
  FilmIcon,
  FolderIcon,
  ScissorsIcon,
  UploadIcon,
  XIcon,
} from "@/app/components/Icons";

// ASS_MODES labels are set dynamically via i18n in the component

type JobStatus = "idle" | "uploading" | "processing" | "done" | "failed";
type WorkMode = "transcribe" | "align";

interface JobResult {
  jobId: string;
  creditsUsed: number;
  durationSec: number;
  balanceAfter: number;
}

export default function TranscribePage() {
  const { t, isThai } = useLocale();

  const ASS_MODES = [
    { value: "pause", label: t("tx.assPause"), desc: t("tx.assPauseDesc") },
    { value: "word", label: t("tx.assWord"), desc: t("tx.assWordDesc") },
  ];
  // Main state
  const [workMode, setWorkMode] = useState<WorkMode>("transcribe");
  const [file, setFile] = useState<File | null>(null);
  const [language, setLanguage] = useState("th");
  const [scriptText, setScriptText] = useState("");
  const [convertMath, setConvertMath] = useState(false);
  const rawScriptRef = useRef("");
  const [status, setStatus] = useState<JobStatus>("idle");
  const [message, setMessage] = useState("");
  const [result, setResult] = useState<JobResult | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);
  const pollTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    return () => {
      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
    };
  }, []);

  // ASS options
  const [assMode, setAssMode] = useState<"pause" | "word" | "smart">("pause");
  const [orientation, setOrientation] = useState<"portrait" | "landscape">("portrait");
  const [maxChars, setMaxChars] = useState(16);
  const [assGenerating, setAssGenerating] = useState(false);
  const [timestampMode, setTimestampMode] = useState<"chunk" | "word">("chunk");
  const [subtitleFormat, setSubtitleFormat] = useState<"ass" | "srt">("ass");
  const [models, setModels] = useState<PublicAsrModel[]>(() =>
    ASR_MODELS.map((m) => ({ ...m, available: true }))
  );
  const [selectedModel, setSelectedModel] = useState<AsrModelId>("whisper-replicate");
  const [aiProofread, setAiProofread] = useState(false);
  const [aiProofreadAvailable, setAiProofreadAvailable] = useState(false);

  useEffect(() => {
    fetch("/api/models")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { models?: PublicAsrModel[]; aiProofreadAvailable?: boolean } | null) => {
        if (d?.models?.length) setModels(d.models);
        if (typeof d?.aiProofreadAvailable === "boolean") {
          setAiProofreadAvailable(d.aiProofreadAvailable);
        }
      })
      .catch(() => {});
  }, []);

  // Conversion state
  const [convertProgress, setConvertProgress] = useState<ConvertProgress | null>(null);

  // Upload JSON for ASS conversion
  const [jsonFile, setJsonFile] = useState<File | null>(null);
  const jsonFileRef = useRef<HTMLInputElement>(null);

  // Allowed audio/video extensions
  const ALLOWED_EXTS = new Set([
    ".mp3", ".wav", ".m4a", ".flac", ".ogg", ".wma", ".aac",
    ".mp4", ".mkv", ".avi", ".mov", ".webm", ".flv", ".wmv", ".m4v", ".ts",
  ]);

  const validateFile = (f: File): boolean => {
    const ext = "." + f.name.split(".").pop()?.toLowerCase();
    if (!ALLOWED_EXTS.has(ext)) {
      setMessage(t("tx.unsupported", { ext }));
      setStatus("failed");
      return false;
    }
    return true;
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    setDragOver(false);
    const f = e.dataTransfer.files[0];
    if (f) {
      const ext = "." + f.name.split(".").pop()?.toLowerCase();
      const allowed = new Set([
        ".mp3", ".wav", ".m4a", ".flac", ".ogg", ".wma", ".aac",
        ".mp4", ".mkv", ".avi", ".mov", ".webm", ".flv", ".wmv", ".m4v", ".ts",
      ]);
      if (!allowed.has(ext)) {
        setMessage(t("tx.unsupported", { ext }));
        setStatus("failed");
        return;
      }
      setFile(f);
      setMessage("");
      setStatus("idle");
    }
  }, [t]);

  const handleSubmit = async () => {
    if (!file) return;
    if (workMode === "align" && !scriptText.trim()) {
      setMessage(t("tx.noScript"));
      setStatus("failed");
      return;
    }

    setStatus("uploading");
    setResult(null);
    setConvertProgress(null);

    // Measure duration in browser before optional audio extraction
    const measuredDuration = await measureAudioDuration(file);

    // Convert video -> mp3 locally if needed (client-side)
    let uploadFile = file;
    if (needsConversion(file)) {
      setMessage(t("tx.convertMsg", { size: formatFileSize(file.size) }));
      try {
        uploadFile = await convertToMp3(file, (p) => {
          setConvertProgress(p);
          setMessage(p.message);
        });
      } catch (convErr) {
        const reason = convErr instanceof Error ? convErr.message : String(convErr);
        if (file.size <= 48 * 1024 * 1024) {
          console.warn("[transcribe] Audio extraction failed, falling back to direct upload:", reason);
          setMessage("Uploading video directly for transcription...");
          uploadFile = file;
        } else {
          setStatus("failed");
          setMessage(`${t("tx.convertFailed")} (${reason})`);
          return;
        }
      }
    }

    setMessage(t("tx.uploading"));
    setConvertProgress(null);

    try {
      // Step 1: Request server-scoped presigned upload URL
      const upReq = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: uploadFile.name,
          fileSize: uploadFile.size,
        }),
      });
      const upRaw = await upReq.text();
      let upData: { uploadUrl?: string; token?: string; storagePath?: string; error?: string } = {};
      try {
        upData = JSON.parse(upRaw);
      } catch {
        upData = { error: upRaw || `HTTP ${upReq.status}` };
      }
      if (!upReq.ok || !upData.storagePath || !upData.token) {
        setStatus("failed");
        setMessage(t("tx.errorGeneral", { error: upData.error || `HTTP ${upReq.status}` }));
        return;
      }

      const supabase = createSupabaseBrowserClient();
      if (!supabase) {
        setStatus("failed");
        setMessage(t("tx.errorGeneral", { error: "Supabase is not configured in .env" }));
        return;
      }
      const { error: uploadError } = await supabase.storage
        .from("audio-uploads")
        .uploadToSignedUrl(upData.storagePath, upData.token, uploadFile, {
          contentType: uploadFile.type || "audio/mpeg",
        });

      if (uploadError) {
        setStatus("failed");
        setMessage(t("tx.errorGeneral", { error: `Upload failed: ${uploadError.message}` }));
        return;
      }

      setMessage(t("tx.processingFile"));
      setStatus("processing");

      // Step 2: Send storagePath + metadata to API route
      const res = await fetch("/api/transcribe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          storagePath: upData.storagePath,
          fileName: uploadFile.name,
          fileType: uploadFile.type || "audio/mpeg",
          language,
          mode: workMode,
          scriptText: workMode === "align" ? scriptText : undefined,
          timestampMode,
          model: selectedModel,
          aiProofread,
          clientDurationSec: measuredDuration ?? undefined,
        }),
      });

      const rawText = await res.text();
      let data: {
        jobId?: string;
        status?: string;
        creditsUsed?: number;
        creditsNeeded?: number;
        balance?: number;
        balanceAfter?: number;
        durationSec?: number;
        error?: string;
      } = {};
      try {
        data = JSON.parse(rawText);
      } catch {
        setStatus("failed");
        setMessage(t("tx.errorGeneral", { error: rawText || `HTTP ${res.status}` }));
        return;
      }

      if (!res.ok) {
        setStatus("failed");
        if (res.status === 402) {
          setMessage(
            t("tx.creditsLow", {
              needed: data.creditsNeeded?.toLocaleString() || "?",
              balance: data.balance?.toLocaleString() || "?",
            })
          );
        } else {
          setMessage(t("tx.errorGeneral", { error: data.error || `HTTP ${res.status}` }));
        }
        return;
      }

      const jobId = data.jobId || "";
      const creditsUsed = data.creditsUsed ?? 0;
      const durationSec = data.durationSec ?? 0;
      const balanceAfter = data.balanceAfter ?? 0;

      // /api/transcribe executes synchronously and returns final status
      if (data.status === "done") {
        setStatus("done");
        setMessage(t("tx.success", { cred: creditsUsed, bal: balanceAfter }));
        setResult({ jobId, creditsUsed, durationSec, balanceAfter });
        return;
      }
      if (data.status === "failed") {
        setStatus("failed");
        setMessage(t("tx.jobFailed", { err: data.error || "Unknown error" }));
        return;
      }

      const modeLabel = workMode === "align" ? "align" : "transcribe";
      setMessage(t("tx.processingStatus", { mode: modeLabel, dur: durationSec, cred: creditsUsed }));

      if (pollTimerRef.current) clearInterval(pollTimerRef.current);
      let attempts = 0;
      pollTimerRef.current = setInterval(async () => {
        attempts += 1;
        if (attempts > 120) {
          if (pollTimerRef.current) clearInterval(pollTimerRef.current);
          pollTimerRef.current = null;
          setStatus("failed");
          setMessage(t("tx.jobFailed", { err: "Polling timeout" }));
          return;
        }
        try {
          const jobRes = await fetch(`/api/jobs/${jobId}`);
          const jobData = (await jobRes.json()) as { status?: string; errorMessage?: string };

          if (jobData.status === "done") {
            if (pollTimerRef.current) clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
            setStatus("done");
            setMessage(t("tx.success", { cred: creditsUsed, bal: balanceAfter }));
            setResult({ jobId, creditsUsed, durationSec, balanceAfter });
          } else if (jobData.status === "failed") {
            if (pollTimerRef.current) clearInterval(pollTimerRef.current);
            pollTimerRef.current = null;
            setStatus("failed");
            setMessage(t("tx.jobFailed", { err: jobData.errorMessage || "Unknown error" }));
          }
        } catch {
          // Retry next interval
        }
      }, 3000);
    } catch (err) {
      setStatus("failed");
      setMessage(t("tx.errorGeneral", { error: err instanceof Error ? err.message : String(err) }));
    }
  };

  // ─── Download helpers ────────────────────────────────────────

  /** Fetch the raw JSON from the completed job */
  const fetchJobJson = async (): Promise<{ segments: Array<{ start: number; end: number; text: string }>; [k: string]: unknown } | null> => {
    if (!result) return null;
    const res = await fetch(`/api/jobs/${result.jobId}`, { method: "POST" });
    if (!res.ok) throw new Error("Download failed");
    return res.json();
  };

  const triggerDownload = (content: string, filename: string, mime = "text/plain") => {
    const blob = new Blob([content], { type: `${mime};charset=utf-8` });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  };

  const baseName = () =>
    file?.name.replace(/\.[^.]+$/, "") || "result";

  // JSON
  const handleDownloadJson = async () => {
    try {
      const data = await fetchJobJson();
      if (!data) return;
      triggerDownload(JSON.stringify(data, null, 2), `${baseName()}.json`, "application/json");
    } catch (err) {
      setMessage(t("tx.errorDownload", { err: err instanceof Error ? err.message : String(err) }));
    }
  };

  // SRT
  const handleDownloadSrt = async () => {
    try {
      const data = await fetchJobJson();
      if (!data?.segments) { setMessage(t("tx.noSegments")); return; }
      const srt = data.segments.map((seg, i) => {
        const fmt = (s: number) => {
          const totalMs = Math.max(0, Math.round(s * 1000));
          const h = Math.floor(totalMs / 3600000);
          const m = Math.floor((totalMs % 3600000) / 60000);
          const sec = Math.floor((totalMs % 60000) / 1000);
          const ms = totalMs % 1000;
          return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
        };
        return `${i + 1}\n${fmt(seg.start)} --> ${fmt(seg.end)}\n${seg.text}\n`;
      }).join("\n");
      triggerDownload(srt, `${baseName()}.srt`);
    } catch (err) {
      setMessage(t("tx.errorDownload", { err: err instanceof Error ? err.message : String(err) }));
    }
  };

  // TXT (plain text)
  const handleDownloadTxt = async () => {
    try {
      const data = await fetchJobJson();
      if (!data?.segments) { setMessage(t("tx.noSegments")); return; }
      const txt = data.segments.map(seg => seg.text).join("\n");
      triggerDownload(txt, `${baseName()}.txt`);
    } catch (err) {
      setMessage(t("tx.errorDownload", { err: err instanceof Error ? err.message : String(err) }));
    }
  };

  // ASS subtitle (server-side generation)
  const handleDownloadAss = async (source: "job" | "upload") => {
    setAssGenerating(true);
    try {
      const formData = new FormData();
      formData.append("assMode", assMode);
      formData.append("orientation", orientation);
      formData.append("language", language);
      formData.append("maxChars", String(maxChars));

      if (source === "job" && result) {
        formData.append("jobId", result.jobId);
      } else if (source === "upload" && jsonFile) {
        formData.append("jsonFile", jsonFile);
      } else {
        setMessage(t("tx.unsupported", { ext: "none" }));
        return;
      }

      const res = await fetch("/api/transcribe/ass", { method: "POST", body: formData });

      if (!res.ok) {
        const err = await res.json();
        setMessage(t("tx.assError", { error: err.error }));
        return;
      }

      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const name = source === "upload" && jsonFile
        ? jsonFile.name.replace(/\.json$/i, "")
        : baseName();
      a.download = `${name}.ass`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setMessage(t("tx.assDownloadError", { error: String(err) }));
    } finally {
      setAssGenerating(false);
    }
  };

  // SRT from JSON source (job or uploaded file)
  const handleDownloadSrtFromSource = async (source: "job" | "upload") => {
    setAssGenerating(true);
    try {
      let data: { segments: Array<{ start: number; end: number; text: string }> };

      if (source === "job" && result) {
        const res = await fetch(`/api/jobs/${result.jobId}`, { method: "POST" });
        if (!res.ok) throw new Error("Download failed");
        data = await res.json();
      } else if (source === "upload" && jsonFile) {
        const text = await jsonFile.text();
        data = JSON.parse(text);
      } else {
        setMessage(t("tx.unsupported", { ext: "none" }));
        return;
      }

      if (!data?.segments) { setMessage(t("tx.noSegments")); return; }

      const srt = data.segments.map((seg, i) => {
        const fmt = (s: number) => {
          const totalMs = Math.max(0, Math.round(s * 1000));
          const h = Math.floor(totalMs / 3600000);
          const m = Math.floor((totalMs % 3600000) / 60000);
          const sec = Math.floor((totalMs % 60000) / 1000);
          const ms = totalMs % 1000;
          return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(sec).padStart(2, "0")},${String(ms).padStart(3, "0")}`;
        };
        return `${i + 1}\n${fmt(seg.start)} --> ${fmt(seg.end)}\n${seg.text}\n`;
      }).join("\n");

      const name = source === "upload" && jsonFile
        ? jsonFile.name.replace(/\.json$/i, "")
        : baseName();
      triggerDownload(srt, `${name}.srt`);
    } catch (err) {
      setMessage(t("tx.assDownloadError", { error: String(err) }));
    } finally {
      setAssGenerating(false);
    }
  };

  // Unified handler for subtitle generation (ASS or SRT)
  const handleGenerateSubtitle = (source: "job" | "upload") => {
    if (subtitleFormat === "srt") {
      handleDownloadSrtFromSource(source);
    } else {
      handleDownloadAss(source);
    }
  };

  const formatSize = (bytes: number) => {
    if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  };

  return (
    <div className="page">
      <div className="container" style={{ maxWidth: "780px" }}>
        <h1 style={{ marginBottom: "8px" }}>{t("tx.title")}</h1>
        <p style={{ color: "var(--text-secondary)", marginBottom: "24px" }}>
          {t("tx.desc")}
        </p>

        {/* Mode Toggle */}
        <div className="mode-toggle" style={{ display: "flex", gap: "8px", marginBottom: "24px" }}>
          <button
            className={`btn ${workMode === "transcribe" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setWorkMode("transcribe")}
            style={{ flex: 1 }}
          >
            {t("tx.modeTranscribe")}
          </button>
          <button
            className={`btn ${workMode === "align" ? "btn-primary" : "btn-secondary"}`}
            onClick={() => setWorkMode("align")}
            style={{ flex: 1 }}
          >
            {t("tx.modeAlign")}
          </button>
        </div>

        {workMode === "align" && (
          <div className="alert alert-info" style={{ marginBottom: "16px", fontSize: "0.9rem" }}>
            <strong>Align mode:</strong> {t("tx.alignInfo")}
          </div>
        )}

        {/* Upload Zone */}
        <div
          className={`upload-zone ${dragOver ? "drag-over" : ""}`}
          onClick={() => fileRef.current?.click()}
          onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
        >
          <input
            ref={fileRef}
            type="file"
            accept="audio/*,video/*,.mp3,.wav,.m4a,.flac,.ogg,.wma,.aac,.mp4,.mkv,.avi,.mov,.webm,.flv,.wmv,.m4v,.ts"
            style={{ display: "none" }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f && validateFile(f)) {
                setFile(f);
                setMessage("");
                setStatus("idle");
              }
              // Reset input so same file can be re-selected
              e.target.value = "";
            }}
          />
          {file ? (
            <>
              <span className="icon"><FolderIcon size={32} /></span>
              <div className="title">{file.name}</div>
              <div className="subtitle">{formatSize(file.size)} — {t("tx.changeFile")}</div>
              <button
                type="button"
                onClick={(e) => { e.stopPropagation(); setFile(null); setMessage(""); setStatus("idle"); }}
                style={{
                  position: "absolute",
                  top: "12px",
                  right: "12px",
                  background: "var(--surface-2)",
                  border: "1px solid var(--border)",
                  borderRadius: "50%",
                  width: "32px",
                  height: "32px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer",
                  color: "var(--text-secondary)",
                }}
                title={t("tx.cancelFile")}
                aria-label={t("tx.cancelFile")}
              >
                <XIcon size={15} />
              </button>
            </>
          ) : (
            <>
              <span className="icon"><UploadIcon size={32} /></span>
              <div className="title">{t("tx.dropzone")}</div>
              <div className="subtitle">{t("tx.dropzoneHint")}</div>
            </>
          )}
        </div>

        {/* Script Text (Align mode) */}
        {workMode === "align" && (
          <div style={{ marginTop: "16px" }}>
            <label className="form-label">{t("tx.scriptLabel")}</label>
            <textarea
              className="textarea"
              value={scriptText}
              onChange={(e) => setScriptText(e.target.value)}
              placeholder={t("tx.scriptPlaceholder")}
              rows={8}
              style={{
                width: "100%",
                padding: "12px 16px",
                borderRadius: "8px",
                border: "1px solid var(--border)",
                background: "var(--surface)",
                color: "var(--text-primary)",
                fontSize: "0.95rem",
                lineHeight: "1.6",
                resize: "vertical",
                fontFamily: "inherit",
              }}
            />
            {/* Math conversion checkbox */}
            <label
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                marginTop: "10px",
                cursor: "pointer",
                fontSize: "0.9rem",
                color: "var(--text-secondary)",
              }}
            >
              <input
                type="checkbox"
                checked={convertMath}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setConvertMath(checked);
                  if (checked) {
                    rawScriptRef.current = scriptText;
                    setScriptText(convertMathInText(scriptText));
                  } else {
                    setScriptText(rawScriptRef.current);
                  }
                }}
                style={{ accentColor: "var(--accent)", width: "16px", height: "16px" }}
              />
              <span>{t("tx.convertMath")}</span>
            </label>
          </div>
        )}

        {/* AI Model Select */}
        <div style={{ marginTop: "16px" }}>
          <label className="form-label">
            {isThai ? "โมเดล AI ถอดเสียง" : "AI Transcription Model"}
          </label>
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))",
              gap: "8px",
            }}
          >
            {models.map((m) => {
              const active = selectedModel === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  disabled={!m.available}
                  onClick={() => m.available && setSelectedModel(m.id)}
                  style={{
                    padding: "10px 12px",
                    borderRadius: "8px",
                    border: active
                      ? "1.5px solid var(--accent)"
                      : "1px solid var(--border)",
                    background: active ? "var(--accent-subtle)" : "var(--surface)",
                    color: "var(--text-primary)",
                    cursor: m.available ? "pointer" : "not-allowed",
                    opacity: m.available ? 1 : 0.55,
                    textAlign: "left",
                    transition: "border-color 0.15s, background-color 0.15s",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "6px",
                      marginBottom: "4px",
                    }}
                  >
                    <span style={{ fontWeight: 600, fontSize: "0.86rem" }}>
                      {m.name}
                    </span>
                    <span
                      style={{
                        fontSize: "0.7rem",
                        fontWeight: 600,
                        padding: "1px 7px",
                        borderRadius: "99px",
                        background: m.available
                          ? "rgba(234, 88, 12, 0.18)"
                          : "var(--surface-2)",
                        color: m.available ? "var(--accent-light)" : "var(--text-muted)",
                        fontFamily: "var(--font-mono)",
                      }}
                    >
                      {m.available ? m.badge : "Offline"}
                    </span>
                  </div>
                  <div style={{ fontSize: "0.75rem", color: "var(--text-secondary)", lineHeight: 1.45 }}>
                    {isThai ? m.summaryTh : m.summaryEn}
                  </div>
                </button>
              );
            })}
          </div>
          {aiProofreadAvailable && (
            <label
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                marginTop: "10px",
                cursor: "pointer",
                fontSize: "0.85rem",
                color: "var(--text-secondary)",
              }}
            >
              <input
                type="checkbox"
                checked={aiProofread}
                onChange={(e) => setAiProofread(e.target.checked)}
                style={{ accentColor: "var(--accent)", width: "15px", height: "15px" }}
              />
              <span>
                {isThai
                  ? "เปิด AI Proofread (ใช้ Gemini ตรวจแก้คำผิดโดยคงเวลาเดิม)"
                  : "Enable Gemini AI Proofread (fix misheard words while keeping timestamps)"}
              </span>
            </label>
          )}
        </div>

        {/* Language Select */}
        <div style={{ marginTop: "16px" }}>
          <label className="form-label">{t("tx.language")}</label>
          <select
            className="select"
            value={language}
            onChange={(e) => setLanguage(e.target.value)}
          >
            {GLOBAL_LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        {/* Timestamp Mode */}
        <div style={{ marginTop: "16px" }}>
          <label className="form-label">{t("tx.timestampMode")}</label>
          <div style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: "8px",
          }}>
            {([
              { value: "chunk" as const, label: t("tx.tsChunk"), desc: t("tx.tsChunkDesc") },
              { value: "word" as const, label: t("tx.tsWord"), desc: t("tx.tsWordDesc") },
            ]).map((opt) => (
              <button
                key={opt.value}
                onClick={() => setTimestampMode(opt.value)}
                style={{
                  padding: "10px 12px",
                  borderRadius: "8px",
                  border: timestampMode === opt.value
                    ? "2px solid var(--accent)"
                    : "1px solid var(--border)",
                  background: timestampMode === opt.value
                    ? "rgba(249, 115, 22, 0.1)"
                    : "var(--surface)",
                  cursor: "pointer",
                  textAlign: "left",
                  transition: "all 0.2s",
                }}
              >
                <div style={{
                  fontWeight: 600,
                  fontSize: "0.9rem",
                  color: timestampMode === opt.value ? "var(--accent-light)" : "var(--text-primary)",
                }}>{opt.label}</div>
                <div style={{
                  fontSize: "0.78rem",
                  color: "var(--text-secondary)",
                  marginTop: "2px",
                }}>{opt.desc}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Submit Button */}
        <button
          className="btn btn-primary btn-lg"
          style={{ width: "100%", marginTop: "20px" }}
          onClick={handleSubmit}
          disabled={!file || status === "uploading" || status === "processing"}
        >
          {status === "uploading" && <><span className="spinner" /> {t("tx.uploading")}</>}
          {status === "processing" && <><span className="spinner" /> {t("tx.processingFile")}</>}
          {(status === "idle" || status === "done" || status === "failed") && (
            workMode === "align" ? t("tx.submitAlign") : t("tx.submit")
          )}
        </button>

        {/* Conversion Progress Bar */}
        {convertProgress && convertProgress.stage !== "done" && (
          <div style={{
            marginTop: "16px",
            padding: "16px 20px",
            borderRadius: "10px",
            background: "rgba(249, 115, 22, 0.1)",
            border: "1px solid rgba(249, 115, 22, 0.25)",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px", fontSize: "0.88rem" }}>
              <span style={{ color: "var(--text-secondary)" }}>{t("tx.convertVideo")}</span>
              <span style={{ color: "var(--accent-light)", fontWeight: 600 }}>{convertProgress.progress}%</span>
            </div>
            <div style={{
              width: "100%",
              height: "6px",
              borderRadius: "3px",
              background: "var(--surface-2)",
              overflow: "hidden",
            }}>
              <div style={{
                width: `${convertProgress.progress}%`,
                height: "100%",
                borderRadius: "3px",
                background: "var(--accent)",
                transition: "width 0.3s ease",
              }} />
            </div>
          </div>
        )}

        {/* Status Message */}
        {message && (
          <div
            className={`alert ${status === "done" ? "alert-success" : status === "failed" ? "alert-error" : "alert-warning"}`}
            style={{ marginTop: "16px", whiteSpace: "pre-wrap" }}
          >
            {message}
          </div>
        )}

        {/* ─── Download Results (JSON, SRT, TXT) ─── */}
        {status === "done" && result && (
          <div style={{
            marginTop: "16px",
            padding: "20px",
            borderRadius: "12px",
            background: "var(--surface-2)",
            border: "1px solid rgba(234, 88, 12, 0.3)",
          }}>
            <div style={{ fontSize: "0.95rem", fontWeight: 600, marginBottom: "12px", color: "var(--text-primary)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
              <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                <CheckIcon size={16} style={{ color: "var(--success)" }} />
                {t("tx.downloadResults")}
              </span>
              <Link
                href={`/editor?jobId=${encodeURIComponent(result.jobId)}`}
                className="btn btn-primary"
                style={{ padding: "6px 14px", fontSize: "0.82rem" }}
              >
                <ScissorsIcon size={14} />
                <span>{t("dash.openEditor")}</span>
              </Link>
            </div>
            <div style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr 1fr",
              gap: "8px",
            }}>
              <button type="button" className="btn btn-secondary" onClick={handleDownloadJson}
                style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "12px 8px", gap: "6px" }}>
                <FileTextIcon size={18} style={{ color: "var(--accent-light)" }} />
                <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>JSON</span>
                <span style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>{t("tx.jsonDesc")}</span>
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleDownloadSrt}
                style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "12px 8px", gap: "6px" }}>
                <CaptionsIcon size={18} style={{ color: "var(--accent-light)" }} />
                <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>SRT</span>
                <span style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>{t("tx.srtDesc")}</span>
              </button>
              <button type="button" className="btn btn-secondary" onClick={handleDownloadTxt}
                style={{ display: "flex", flexDirection: "column", alignItems: "center", padding: "12px 8px", gap: "6px" }}>
                <FileTextIcon size={18} style={{ color: "var(--accent-light)" }} />
                <span style={{ fontWeight: 600, fontSize: "0.9rem" }}>TXT</span>
                <span style={{ fontSize: "0.74rem", color: "var(--text-secondary)" }}>{t("tx.txtDesc")}</span>
              </button>
            </div>
          </div>
        )}

        {/* ─── Subtitle Generator Section ─── */}
        <div style={{
          marginTop: "32px",
          paddingTop: "24px",
          borderTop: "1px solid var(--border)",
        }}>
          <h2 style={{ fontSize: "1.2rem", marginBottom: "16px" }}>{t("tx.subtitleTitle")}</h2>

          {/* Format Toggle: ASS / SRT */}
          <div style={{ marginBottom: "16px" }}>
            <label className="form-label">{t("tx.subtitleFormat")}</label>
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                type="button"
                className={`btn ${subtitleFormat === "ass" ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setSubtitleFormat("ass")}
                style={{ flex: 1 }}
              >
                <FilmIcon size={15} />
                <span>ASS</span>
              </button>
              <button
                type="button"
                className={`btn ${subtitleFormat === "srt" ? "btn-primary" : "btn-secondary"}`}
                onClick={() => setSubtitleFormat("srt")}
                style={{ flex: 1 }}
              >
                <CaptionsIcon size={15} />
                <span>SRT</span>
              </button>
            </div>
            <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", marginTop: "6px" }}>
              {subtitleFormat === "ass" ? t("tx.assFormatDesc") : t("tx.srtFormatDesc")}
            </div>
          </div>

          {/* ASS Mode — only show for ASS format */}
          {subtitleFormat === "ass" && (
          <div style={{ marginBottom: "16px" }}>
            <label className="form-label">{t("tx.assMode")}</label>
            <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
              {ASS_MODES.map((m) => (
                <label
                  key={m.value}
                  style={{
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    padding: "10px 14px",
                    borderRadius: "8px",
                    border: `1px solid ${assMode === m.value ? "var(--accent)" : "var(--border)"}`,
                    background: assMode === m.value ? "rgba(249, 115, 22, 0.1)" : "var(--surface)",
                    cursor: "pointer",
                    transition: "all 0.2s",
                  }}
                >
                  <input
                    type="radio"
                    name="assMode"
                    value={m.value}
                    checked={assMode === m.value}
                    onChange={() => setAssMode(m.value as "pause" | "word" | "smart")}
                    style={{ accentColor: "var(--accent)" }}
                  />
                  <div>
                    <div style={{ fontWeight: 500 }}>{m.label}</div>
                    <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>{m.desc}</div>
                  </div>
                </label>
              ))}
            </div>
          </div>
          )}

          {/* Orientation — only show for ASS format */}
          {subtitleFormat === "ass" && (
          <div style={{ marginBottom: "16px" }}>
            <label className="form-label">{t("tx.assOrientation")}</label>
            <div style={{ display: "flex", gap: "8px" }}>
              <button
                className={`btn ${orientation === "portrait" ? "btn-primary" : "btn-secondary"}`}
                onClick={() => { setOrientation("portrait"); setMaxChars(16); }}
                style={{ flex: 1 }}
              >
                {t("tx.assPortrait")}
              </button>
              <button
                className={`btn ${orientation === "landscape" ? "btn-primary" : "btn-secondary"}`}
                onClick={() => { setOrientation("landscape"); setMaxChars(24); }}
                style={{ flex: 1 }}
              >
                {t("tx.assLandscape")}
              </button>
            </div>
            <div style={{ fontSize: "0.8rem", color: "var(--text-secondary)", marginTop: "6px" }}>
              {orientation === "landscape" ? t("tx.orientLandscapeDesc") : t("tx.orientPortraitDesc")}
            </div>
          </div>
          )}

          {/* MaxChars Slider */}
          {/* MaxChars Slider — only show for ASS format with non-word mode */}
          {subtitleFormat === "ass" && assMode !== "word" && (
            <div style={{ marginBottom: "16px" }}>
              <label className="form-label">{t("tx.maxCharsLabel")}</label>
              <div style={{
                padding: "14px 16px",
                borderRadius: "10px",
                background: "var(--surface)",
                border: "1px solid var(--border)",
              }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                  <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>{t("tx.maxCharsShort")}</span>
                  <span style={{
                    fontSize: "1.1rem",
                    fontWeight: 600,
                    color: "var(--accent)",
                    minWidth: "60px",
                    textAlign: "center",
                  }}>
                    {t("tx.maxCharsUnit", { n: maxChars })}
                  </span>
                  <span style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>{t("tx.maxCharsLong")}</span>
                </div>
                <input
                  type="range"
                  min={10}
                  max={48}
                  step={2}
                  value={maxChars}
                  onChange={(e) => setMaxChars(Number(e.target.value))}
                  style={{
                    width: "100%",
                    accentColor: "var(--accent)",
                    cursor: "pointer",
                  }}
                />
                <div style={{
                  display: "flex",
                  justifyContent: "space-between",
                  marginTop: "6px",
                  fontSize: "0.75rem",
                  color: "var(--text-secondary)",
                }}>
                  <span>10</span>
                  <span>16</span>
                  <span>24</span>
                  <span>32</span>
                  <span>48</span>
                </div>
                <div style={{
                  fontSize: "0.8rem",
                  color: "var(--text-secondary)",
                  marginTop: "8px",
                  lineHeight: 1.4,
                }}>
                  {maxChars <= 16
                    ? t("tx.maxCharsHint16")
                    : maxChars <= 24
                    ? t("tx.maxCharsHint24")
                    : maxChars <= 32
                    ? t("tx.maxCharsHint32")
                    : t("tx.maxCharsHint48")}
                </div>
              </div>
            </div>
          )}

          {/* JSON Source: auto from job OR upload */}
          {!(status === "done" && result) && (
            <div style={{
              position: "relative",
              padding: "16px",
              borderRadius: "10px",
              border: `1px dashed ${jsonFile ? "var(--accent)" : "var(--border)"}`,
              background: jsonFile ? "rgba(249, 115, 22, 0.05)" : "var(--surface)",
              marginBottom: "12px",
              transition: "all 0.2s",
            }}>
              <div style={{ fontSize: "0.9rem", color: "var(--text-secondary)", marginBottom: "10px" }}>
                {t("tx.assFromJson")}
              </div>
              <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                <button
                  className="btn btn-secondary"
                  onClick={() => jsonFileRef.current?.click()}
                  style={{ flex: "0 0 auto" }}
                >
                  {jsonFile ? t("tx.changeJsonFile") : t("tx.selectJsonFile")}
                </button>
                <input
                  ref={jsonFileRef}
                  type="file"
                  accept=".json"
                  style={{ display: "none" }}
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) {
                      const ext = f.name.split(".").pop()?.toLowerCase();
                      if (ext !== "json") {
                        setMessage(t("tx.jsonOnly"));
                        setStatus("failed");
                      } else {
                        setJsonFile(f);
                        setMessage("");
                      }
                    }
                    e.target.value = "";
                  }}
                />
                {jsonFile && (
                  <span style={{ fontSize: "0.85rem", color: "var(--text-primary)", flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {jsonFile.name}
                  </span>
                )}
              </div>
              {/* Cancel button */}
              {jsonFile && (
                <button
                  onClick={() => setJsonFile(null)}
                  style={{
                    position: "absolute",
                    top: "8px",
                    right: "8px",
                    background: "var(--surface-2)",
                    border: "1px solid var(--border)",
                    borderRadius: "50%",
                    width: "28px",
                    height: "28px",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                    color: "var(--text-secondary)",
                    fontSize: "0.85rem",
                    transition: "all 0.2s",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.background = "rgba(239,68,68,0.3)"; e.currentTarget.style.color = "#f87171"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.background = "var(--surface-2)"; e.currentTarget.style.color = "var(--text-secondary)"; }}
                  title={t("tx.cancelFile")}
                >
                  ✕
                </button>
              )}
            </div>
          )}

          {/* Subtitle Generate Button — auto source detection */}
          {((status === "done" && result) || jsonFile) && (
            <button
              className="btn btn-primary btn-lg"
              style={{ width: "100%", marginTop: "8px" }}
              onClick={() => handleGenerateSubtitle(status === "done" && result ? "job" : "upload")}
              disabled={assGenerating}
            >
              {assGenerating
                ? <><span className="spinner" /> {t("tx.subtitleGenerating", { fmt: subtitleFormat.toUpperCase() })}</>
                : status === "done" && result
                  ? t("tx.subtitleBtn", { fmt: subtitleFormat.toUpperCase() })
                  : t("tx.subtitleBtnFile", { fmt: subtitleFormat.toUpperCase(), name: jsonFile?.name || "" })
              }
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

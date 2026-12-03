"use client";

import { useState, useRef, useCallback, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale } from "@/app/components/LocaleProvider";
import {
  DEFAULT_STYLE,
  EDITOR_LANGS,
  type CaptionItem,
  type CaptionStyle,
  type JobSummary,
  type TrimRange,
} from "./types";
import {
  exportAssFromCaptions,
  fetchUserJobs,
  loadJobCaptions,
  parseAss,
  parseSrt,
  parseVtt,
  parseWhisperJson,
  saveJobCaptions,
  toSrt,
  toTxt,
  toVtt,
  toWhisperJson,
  transcribeVideoSecure,
} from "./subtitle-io";
import { exportBurnedVideo } from "./video-export";
import { EditorCanvas } from "./components/EditorCanvas";
import { EditorTimeline } from "./components/EditorTimeline";
import { CaptionListPanel } from "./components/CaptionListPanel";
import { StyleInspectorPanel } from "./components/StyleInspectorPanel";

const DRAFT_KEY = "fastcaption-studio-draft-v1";
const MAX_HISTORY = 50;

function makeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `cap_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function StudioInner() {
  const { isThai } = useLocale();
  const searchParams = useSearchParams();
  const initialJobId = searchParams.get("jobId");

  const videoRef = useRef<HTMLVideoElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);
  const subInputRef = useRef<HTMLInputElement>(null);
  const exportAbortRef = useRef<AbortController | null>(null);

  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [playbackRate, setPlaybackRate] = useState(1);
  const [aspect, setAspect] = useState<"auto" | "portrait" | "landscape">("auto");
  const [trim, setTrim] = useState<TrimRange>({ start: 0, end: 0 });
  const [zoom, setZoom] = useState(1);

  const [captions, setCaptions] = useState<CaptionItem[]>([]);
  const [history, setHistory] = useState<CaptionItem[][]>([]);
  const [redoStack, setRedoStack] = useState<CaptionItem[][]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [style, setStyle] = useState<CaptionStyle>(DEFAULT_STYLE);
  const [lang, setLang] = useState("th");
  const [assMode, setAssMode] = useState<"pause" | "word" | "smart">("pause");
  const [orient, setOrient] = useState<"portrait" | "landscape">("portrait");

  const [jobs, setJobs] = useState<JobSummary[]>([]);
  const [activeJobId, setActiveJobId] = useState<string | null>(initialJobId);
  const [busy, setBusy] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [status, setStatus] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [exportOpen, setExportOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);

  const commitCaptions = useCallback((next: CaptionItem[], pushHistory = true) => {
    setCaptions((prev) => {
      if (pushHistory) {
        setHistory((h) => [...h.slice(-(MAX_HISTORY - 1)), prev]);
        setRedoStack([]);
      }
      return next;
    });
  }, []);

  const undo = useCallback(() => {
    setHistory((h) => {
      if (!h.length) return h;
      const previous = h[h.length - 1];
      setCaptions((curr) => {
        setRedoStack((r) => [...r, curr]);
        return previous;
      });
      return h.slice(0, -1);
    });
  }, []);

  const redo = useCallback(() => {
    setRedoStack((r) => {
      if (!r.length) return r;
      const next = r[r.length - 1];
      setCaptions((curr) => {
        setHistory((h) => [...h, curr]);
        return next;
      });
      return r.slice(0, -1);
    });
  }, []);

  // Load jobs list & restore draft / query jobId on mount
  useEffect(() => {
    fetchUserJobs().then(setJobs).catch(() => {});

    if (initialJobId) {
      setBusy(true);
      setStatus(isThai ? "กำลังโหลดงาน..." : "Loading job...");
      loadJobCaptions(initialJobId)
        .then((res) => {
          setCaptions(res.captions);
          setLang(res.language || "th");
          setActiveJobId(initialJobId);
          setStatus(`✓ ${res.fileName} (${res.captions.length})`);
        })
        .catch((err) => {
          setErrorMsg(err instanceof Error ? err.message : "Failed to load job");
        })
        .finally(() => setBusy(false));
      return;
    }

    try {
      const saved = localStorage.getItem(DRAFT_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as {
          captions?: CaptionItem[];
          style?: Partial<CaptionStyle>;
          lang?: string;
        };
        if (Array.isArray(parsed.captions) && parsed.captions.length > 0) {
          setCaptions(parsed.captions);
        }
        if (parsed.style) {
          setStyle((prev) => ({ ...prev, ...parsed.style }));
        }
        if (parsed.lang) setLang(parsed.lang);
      }
    } catch {
      // ignore corrupted draft
    }
  }, [initialJobId, isThai]);

  // Debounced draft save
  useEffect(() => {
    const timer = setTimeout(() => {
      try {
        localStorage.setItem(
          DRAFT_KEY,
          JSON.stringify({ captions, style, lang })
        );
      } catch {
        // ignore quota exceeded
      }
    }, 500);
    return () => clearTimeout(timer);
  }, [captions, style, lang]);

  // Revoke object URL on unmount / change
  useEffect(() => {
    return () => {
      if (videoUrl) URL.revokeObjectURL(videoUrl);
    };
  }, [videoUrl]);

  // Attach video element listeners
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onTime = () => {
      setCurrentTime(v.currentTime);
      if (trim.end > 0 && v.currentTime >= trim.end && !v.paused && !exporting) {
        v.pause();
      }
    };
    const onMeta = () => {
      const d = Number.isFinite(v.duration) ? v.duration : 0;
      setDuration(d);
      setTrim({ start: 0, end: d });
    };
    const onPlay = () => setPlaying(true);
    const onPause = () => setPlaying(false);

    v.addEventListener("timeupdate", onTime);
    v.addEventListener("loadedmetadata", onMeta);
    v.addEventListener("play", onPlay);
    v.addEventListener("pause", onPause);
    return () => {
      v.removeEventListener("timeupdate", onTime);
      v.removeEventListener("loadedmetadata", onMeta);
      v.removeEventListener("play", onPlay);
      v.removeEventListener("pause", onPause);
    };
  }, [videoUrl, trim.end, exporting]);

  const loadVideoFile = useCallback((f: File) => {
    setErrorMsg(null);
    setVideoFile(f);
    setVideoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(f);
    });
  }, []);

  const seekTo = useCallback((sec: number) => {
    const v = videoRef.current;
    const clamped = Math.max(0, sec);
    setCurrentTime(clamped);
    if (v) v.currentTime = clamped;
  }, []);

  const togglePlay = useCallback(() => {
    const v = videoRef.current;
    if (!v) return;
    if (v.paused) {
      if (trim.end > 0 && v.currentTime >= trim.end) {
        v.currentTime = trim.start;
      }
      v.play().catch(() => {});
    } else {
      v.pause();
    }
  }, [trim.end, trim.start]);

  const activeCaption =
    captions.find((c) => currentTime >= c.start && currentTime <= c.end) || null;
  const activeId = activeCaption?.id ?? null;

  const handleSplitCaption = useCallback(
    (id: string) => {
      const idx = captions.findIndex((c) => c.id === id);
      if (idx < 0) return;
      const target = captions[idx];
      const splitTime =
        currentTime > target.start + 0.1 && currentTime < target.end - 0.1
          ? currentTime
          : (target.start + target.end) / 2;

      const words = target.text.trim().split(/\s+/);
      let firstText = target.text;
      let secondText = target.text;
      if (words.length > 1) {
        const mid = Math.ceil(words.length / 2);
        firstText = words.slice(0, mid).join(" ");
        secondText = words.slice(mid).join(" ");
      } else {
        const chars = [...target.text];
        const mid = Math.ceil(chars.length / 2);
        firstText = chars.slice(0, mid).join("");
        secondText = chars.slice(mid).join("");
      }

      const first: CaptionItem = {
        id: target.id,
        start: target.start,
        end: Math.round(splitTime * 1000) / 1000,
        text: firstText || target.text,
      };
      const second: CaptionItem = {
        id: makeId(),
        start: Math.round(splitTime * 1000) / 1000,
        end: target.end,
        text: secondText || target.text,
      };

      const next = [...captions.slice(0, idx), first, second, ...captions.slice(idx + 1)];
      commitCaptions(next);
      setSelectedId(second.id);
    },
    [captions, currentTime, commitCaptions]
  );

  // Global keyboard shortcuts (disabled while typing inside inputs/textareas)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const editingText = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "z") {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "y") {
        e.preventDefault();
        redo();
        return;
      }
      if (editingText) return;

      if (e.code === "Space") {
        e.preventDefault();
        togglePlay();
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        seekTo(currentTime - (e.shiftKey ? 1 : 0.1));
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        seekTo(currentTime + (e.shiftKey ? 1 : 0.1));
      } else if (e.key.toLowerCase() === "s" && selectedId) {
        e.preventDefault();
        handleSplitCaption(selectedId);
      } else if ((e.key === "Delete" || e.key === "Backspace") && selectedId) {
        e.preventDefault();
        commitCaptions(captions.filter((c) => c.id !== selectedId));
        setSelectedId(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [
    undo,
    redo,
    togglePlay,
    seekTo,
    currentTime,
    selectedId,
    handleSplitCaption,
    captions,
    commitCaptions,
  ]);

  const handleTranscribe = async () => {
    if (!videoFile) return;
    setBusy(true);
    setErrorMsg(null);
    setStatus(isThai ? "กำลังเตรียมไฟล์..." : "Preparing...");
    try {
      const ext = videoFile.name.split(".").pop() || "mp4";
      const safeFile = new File([videoFile], `video_${Date.now()}.${ext}`, {
        type: videoFile.type,
      });
      const res = await transcribeVideoSecure(safeFile, lang, setStatus);
      commitCaptions(res.captions);
      setActiveJobId(res.jobId);
      setStatus(`✓ ${res.captions.length} captions`);
      fetchUserJobs().then(setJobs).catch(() => {});
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : String(err));
      setStatus("");
    } finally {
      setBusy(false);
    }
  };

  const handleImportSubtitles = async (file: File) => {
    setErrorMsg(null);
    try {
      const content = await file.text();
      const ext = file.name.split(".").pop()?.toLowerCase() || "";
      let parsed: CaptionItem[] = [];
      if (ext === "srt") parsed = parseSrt(content);
      else if (ext === "vtt") parsed = parseVtt(content);
      else if (ext === "ass" || ext === "ssa") parsed = parseAss(content);
      else if (ext === "json") parsed = parseWhisperJson(content);
      else throw new Error("Unsupported subtitle format (use .srt, .vtt, .ass, .json)");

      if (!parsed.length) throw new Error("No captions found in file");
      commitCaptions(parsed);
      setStatus(`✓ Imported ${parsed.length} captions`);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to import subtitles");
    }
  };

  const handleSaveJob = async () => {
    if (!activeJobId) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      await saveJobCaptions(activeJobId, captions);
      setStatus(isThai ? "✓ บันทึกลง Job แล้ว" : "✓ Saved to job");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Save failed");
    } finally {
      setBusy(false);
    }
  };

  const triggerDownloadBlob = (blob: Blob, filename: string) => {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const baseName = videoFile?.name.replace(/\.[^.]+$/, "") || "fastcaption";

  const handleExportText = async (fmt: "ass" | "srt" | "vtt" | "json" | "txt") => {
    setExportOpen(false);
    if (!captions.length) return;
    setErrorMsg(null);
    if (fmt === "srt") {
      triggerDownloadBlob(new Blob([toSrt(captions)], { type: "text/plain;charset=utf-8" }), `${baseName}.srt`);
      return;
    }
    if (fmt === "vtt") {
      triggerDownloadBlob(new Blob([toVtt(captions)], { type: "text/vtt;charset=utf-8" }), `${baseName}.vtt`);
      return;
    }
    if (fmt === "txt") {
      triggerDownloadBlob(new Blob([toTxt(captions)], { type: "text/plain;charset=utf-8" }), `${baseName}.txt`);
      return;
    }
    if (fmt === "json") {
      triggerDownloadBlob(new Blob([toWhisperJson(captions)], { type: "application/json;charset=utf-8" }), `${baseName}.json`);
      return;
    }

    setBusy(true);
    setStatus("Generating ASS...");
    try {
      const blob = await exportAssFromCaptions(captions, {
        assMode,
        orient,
        lang,
        maxChars: style.maxCharsPerLine,
        style,
      });
      triggerDownloadBlob(blob, `${baseName}.ass`);
      setStatus("✓ ASS exported");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "ASS export failed");
    } finally {
      setBusy(false);
    }
  };

  const handleExportVideo = async (format: "webm" | "mp4") => {
    setExportOpen(false);
    const v = videoRef.current;
    if (!v || !captions.length) return;

    const controller = new AbortController();
    exportAbortRef.current = controller;
    setExporting(true);
    setErrorMsg(null);
    setStatus("Starting video export...");

    try {
      const { blob, ext } = await exportBurnedVideo({
        videoEl: v,
        captions,
        style,
        trim,
        format,
        signal: controller.signal,
        onProgress: (msg) => setStatus(msg),
      });
      triggerDownloadBlob(blob, `${baseName}_subtitled.${ext}`);
      setStatus(`✓ ${ext.toUpperCase()} exported`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg !== "Export cancelled") {
        setErrorMsg(msg);
      } else {
        setStatus("Export cancelled");
      }
    } finally {
      exportAbortRef.current = null;
      setExporting(false);
    }
  };

  return (
    <div
      style={{
        height: "calc(100vh - 56px)",
        background: "#07090f",
        color: "#f1f5f9",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        fontFamily: "'Inter', sans-serif",
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;600;700&family=Kanit:wght@400;600;700&family=Noto+Sans+Thai:wght@400;600;700&family=Prompt:wght@400;600;700&family=Sarabun:wght@400;600;700&display=swap');
        .studio-btn { border: 1px solid rgba(255,255,255,0.12); background: rgba(255,255,255,0.05); color: #e2e8f0; border-radius: 6px; padding: 5px 10px; font-size: 0.76rem; font-weight: 500; cursor: pointer; font-family: inherit; transition: all 0.15s; white-space: nowrap; }
        .studio-btn:hover:not(:disabled) { border-color: rgba(249,115,22,0.5); background: rgba(249,115,22,0.12); }
        .studio-btn:disabled { opacity: 0.45; cursor: not-allowed; }
        .studio-btn.primary { background: linear-gradient(135deg, #f97316, #ea580c); border: none; color: #fff; font-weight: 600; }
        .studio-btn.primary:hover:not(:disabled) { background: linear-gradient(135deg, #fb923c, #f97316); }
        .studio-chip { border: 1px solid rgba(255,255,255,0.1); background: rgba(255,255,255,0.04); color: #cbd5e1; border-radius: 6px; padding: 4px 8px; font-size: 0.72rem; cursor: pointer; font-family: inherit; }
        .studio-chip.active { background: rgba(249,115,22,0.2); border-color: #f97316; color: #fff; font-weight: 600; }
        .studio-select, .studio-input { width: 100%; background: #111827; color: #e2e8f0; border: 1px solid rgba(255,255,255,0.12); border-radius: 6px; padding: 5px 8px; font-size: 0.76rem; font-family: inherit; outline: none; }
        .studio-select:focus, .studio-input:focus { border-color: #f97316; }
        .studio-time-input { width: 66px; background: rgba(0,0,0,0.35); border: 1px solid rgba(255,255,255,0.1); border-radius: 4px; color: #fb923c; font-family: monospace; font-size: 0.7rem; padding: 2px 4px; text-align: center; }
        .studio-icon-btn { border: 1px solid rgba(255,255,255,0.1); background: rgba(255,255,255,0.04); color: #cbd5e1; border-radius: 4px; width: 22px; height: 22px; font-size: 0.7rem; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
        .studio-icon-btn:hover { border-color: #f97316; color: #fff; }
        .studio-icon-btn.danger:hover { border-color: #f87171; color: #f87171; }
        .studio-label { display: block; font-size: 0.68rem; color: #94a3b8; margin-bottom: 4px; font-weight: 600; }
        .studio-val { font-size: 0.7rem; color: #cbd5e1; font-family: monospace; }
        .studio-grid { flex: 1; min-height: 0; display: grid; grid-template-columns: 300px 1fr 260px; }
        @media (max-width: 1024px) {
          .studio-grid { grid-template-columns: 1fr; overflow-y: auto; }
        }
      `}</style>

      {/* Hidden inputs */}
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*,.mp4,.mkv,.mov,.webm"
        style={{ display: "none" }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) loadVideoFile(f);
          e.target.value = "";
        }}
      />
      <input
        ref={subInputRef}
        type="file"
        accept=".srt,.vtt,.ass,.ssa,.json"
        style={{ display: "none" }}
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) handleImportSubtitles(f);
          e.target.value = "";
        }}
      />

      {/* Top Studio Toolbar */}
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "8px 12px",
          background: "#0b0e17",
          borderBottom: "1px solid rgba(255,255,255,0.08)",
          gap: "8px",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
          <button
            type="button"
            className="studio-btn"
            onClick={() => videoInputRef.current?.click()}
          >
            📹 {videoFile ? videoFile.name.slice(0, 16) : isThai ? "เปิดวิดีโอ" : "Open Video"}
          </button>

          <button
            type="button"
            className="studio-btn"
            onClick={() => subInputRef.current?.click()}
          >
            📥 {isThai ? "นำเข้าซับ" : "Import SRT/ASS"}
          </button>

          {jobs.length > 0 && (
            <select
              aria-label="Load existing job"
              className="studio-select"
              value={activeJobId || ""}
              style={{ width: "auto", maxWidth: "180px" }}
              onChange={(e) => {
                const jid = e.target.value;
                if (!jid) return;
                setBusy(true);
                loadJobCaptions(jid)
                  .then((res) => {
                    commitCaptions(res.captions);
                    setActiveJobId(jid);
                    setLang(res.language || "th");
                    setStatus(`✓ Loaded ${res.fileName}`);
                  })
                  .catch((err) => setErrorMsg(err instanceof Error ? err.message : "Load failed"))
                  .finally(() => setBusy(false));
              }}
            >
              <option value="">{isThai ? "โหลดงานจาก Dashboard..." : "Load Job..."}</option>
              {jobs.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.fileName.slice(0, 28)}
                </option>
              ))}
            </select>
          )}

          <select
            aria-label="Transcription language"
            className="studio-select"
            value={lang}
            onChange={(e) => setLang(e.target.value)}
            style={{ width: "auto" }}
          >
            {EDITOR_LANGS.map((l) => (
              <option key={l.c} value={l.c}>
                {l.n}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="studio-btn primary"
            disabled={!videoFile || busy || exporting}
            onClick={handleTranscribe}
          >
            {busy ? `⏳ ${status || "..."}` : `🎙 ${isThai ? "ถอดเสียง AI" : "AI Transcribe"}`}
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
          <button
            type="button"
            className="studio-btn"
            disabled={!history.length}
            onClick={undo}
            title="Undo (Ctrl+Z)"
          >
            ↩
          </button>
          <button
            type="button"
            className="studio-btn"
            disabled={!redoStack.length}
            onClick={redo}
            title="Redo (Ctrl+Y)"
          >
            ↪
          </button>

          {activeJobId && (
            <button
              type="button"
              className="studio-btn"
              disabled={busy || !captions.length}
              onClick={handleSaveJob}
            >
              💾 {isThai ? "บันทึกงาน" : "Save Job"}
            </button>
          )}

          {exporting ? (
            <button
              type="button"
              className="studio-btn"
              style={{ borderColor: "#f87171", color: "#f87171" }}
              onClick={() => exportAbortRef.current?.abort()}
            >
              ✕ {isThai ? "ยกเลิก Export" : "Cancel Export"} ({status})
            </button>
          ) : (
            <div style={{ position: "relative" }}>
              <button
                type="button"
                className="studio-btn primary"
                disabled={!captions.length || busy}
                onClick={() => setExportOpen((o) => !o)}
              >
                📤 Export ▾
              </button>
              {exportOpen && (
                <div
                  style={{
                    position: "absolute",
                    right: 0,
                    top: "calc(100% + 6px)",
                    width: "210px",
                    background: "#111827",
                    border: "1px solid rgba(255,255,255,0.14)",
                    borderRadius: "8px",
                    boxShadow: "0 12px 32px rgba(0,0,0,0.6)",
                    zIndex: 40,
                    padding: "4px",
                    display: "flex",
                    flexDirection: "column",
                    gap: "2px",
                  }}
                >
                  {(["ass", "srt", "vtt", "json", "txt"] as const).map((fmt) => (
                    <button
                      key={fmt}
                      type="button"
                      className="studio-btn"
                      style={{ textAlign: "left", border: "none", background: "transparent" }}
                      onClick={() => handleExportText(fmt)}
                    >
                      📄 Export .{fmt.toUpperCase()}
                    </button>
                  ))}
                  <div style={{ height: "1px", background: "rgba(255,255,255,0.08)", margin: "2px 0" }} />
                  <button
                    type="button"
                    className="studio-btn"
                    style={{ textAlign: "left", border: "none", background: "transparent" }}
                    disabled={!videoUrl}
                    onClick={() => handleExportVideo("mp4")}
                  >
                    🎬 Export Video (.MP4)
                  </button>
                  <button
                    type="button"
                    className="studio-btn"
                    style={{ textAlign: "left", border: "none", background: "transparent" }}
                    disabled={!videoUrl}
                    onClick={() => handleExportVideo("webm")}
                  >
                    🎞 Export Video (.WebM)
                  </button>
                </div>
              )}
            </div>
          )}

          <button
            type="button"
            className="studio-btn"
            onClick={() => setHelpOpen((o) => !o)}
            title="Keyboard Shortcuts"
          >
            ⌨
          </button>
        </div>
      </div>

      {/* Status / Error banner */}
      {(errorMsg || (status && !busy && !exporting)) && (
        <div
          style={{
            padding: "5px 12px",
            fontSize: "0.75rem",
            background: errorMsg ? "rgba(248,113,113,0.12)" : "rgba(52,211,153,0.08)",
            color: errorMsg ? "#fca5a5" : "#6ee7b7",
            borderBottom: "1px solid rgba(255,255,255,0.06)",
            display: "flex",
            justifyContent: "space-between",
          }}
        >
          <span>{errorMsg || status}</span>
          <button
            type="button"
            onClick={() => {
              setErrorMsg(null);
              setStatus("");
            }}
            style={{ background: "none", border: "none", color: "inherit", cursor: "pointer" }}
          >
            ✕
          </button>
        </div>
      )}

      {helpOpen && (
        <div
          style={{
            padding: "8px 14px",
            background: "#111827",
            borderBottom: "1px solid rgba(255,255,255,0.08)",
            fontSize: "0.74rem",
            color: "#cbd5e1",
            display: "flex",
            gap: "16px",
            flexWrap: "wrap",
          }}
        >
          <span><strong>Space</strong>: Play/Pause</span>
          <span><strong>← / →</strong>: ±0.1s (Shift ±1s)</span>
          <span><strong>S</strong>: Split selected caption</span>
          <span><strong>Del</strong>: Delete selected</span>
          <span><strong>Ctrl+Z / Ctrl+Y</strong>: Undo / Redo</span>
        </div>
      )}

      {/* Main 3-Column Studio */}
      <div className="studio-grid">
        <CaptionListPanel
          captions={captions}
          activeId={activeId}
          selectedId={selectedId}
          currentTime={currentTime}
          isThai={isThai}
          onSelect={(id, sec) => {
            setSelectedId(id);
            if (typeof sec === "number") seekTo(sec);
          }}
          onAddAtPlayhead={() => {
            const newCap: CaptionItem = {
              id: makeId(),
              start: Math.round(currentTime * 1000) / 1000,
              end: Math.round((currentTime + 2) * 1000) / 1000,
              text: isThai ? "ข้อความใหม่" : "New caption",
            };
            const next = [...captions, newCap].sort((a, b) => a.start - b.start);
            commitCaptions(next);
            setSelectedId(newCap.id);
          }}
          onUpdateText={(id, text) => {
            commitCaptions(
              captions.map((c) => (c.id === id ? { ...c, text, words: undefined } : c))
            );
          }}
          onUpdateTiming={(id, start, end) => {
            commitCaptions(
              captions.map((c) => (c.id === id ? { ...c, start, end } : c))
            );
          }}
          onSplit={handleSplitCaption}
          onMergeNext={(id) => {
            const idx = captions.findIndex((c) => c.id === id);
            if (idx < 0 || idx + 1 >= captions.length) return;
            const a = captions[idx];
            const b = captions[idx + 1];
            const merged: CaptionItem = {
              id: a.id,
              start: a.start,
              end: Math.max(a.end, b.end),
              text: `${a.text.trim()} ${b.text.trim()}`.trim(),
            };
            commitCaptions([
              ...captions.slice(0, idx),
              merged,
              ...captions.slice(idx + 2),
            ]);
          }}
          onDelete={(id) => {
            commitCaptions(captions.filter((c) => c.id !== id));
            if (selectedId === id) setSelectedId(null);
          }}
          onShiftAll={(delta) => {
            commitCaptions(
              captions.map((c) => ({
                ...c,
                start: Math.max(0, Math.round((c.start + delta) * 1000) / 1000),
                end: Math.max(0.1, Math.round((c.end + delta) * 1000) / 1000),
              }))
            );
          }}
        />

        <EditorCanvas
          videoRef={videoRef}
          videoUrl={videoUrl}
          activeCaption={activeCaption}
          currentTime={currentTime}
          duration={duration}
          playing={playing}
          playbackRate={playbackRate}
          muted={muted}
          trim={trim}
          style={style}
          aspect={aspect}
          isThai={isThai}
          onAspectChange={setAspect}
          onRateChange={(r) => {
            setPlaybackRate(r);
            if (videoRef.current) videoRef.current.playbackRate = r;
          }}
          onToggleMute={() => {
            const next = !muted;
            setMuted(next);
            if (videoRef.current) videoRef.current.muted = next;
          }}
          onTogglePlay={togglePlay}
          onStep={(d) => seekTo(currentTime + d)}
          onDropVideo={loadVideoFile}
          onPickVideo={() => videoInputRef.current?.click()}
        />

        <StyleInspectorPanel
          style={style}
          assMode={assMode}
          orient={orient}
          isThai={isThai}
          onChangeStyle={(patch) => setStyle((prev) => ({ ...prev, ...patch }))}
          onAssModeChange={setAssMode}
          onOrientChange={(o) => {
            setOrient(o);
            setStyle((prev) => ({ ...prev, maxCharsPerLine: o === "portrait" ? 16 : 28 }));
          }}
        />
      </div>

      {/* Bottom Interactive Timeline */}
      <EditorTimeline
        duration={duration}
        currentTime={currentTime}
        captions={captions}
        selectedId={selectedId}
        activeId={activeId}
        trim={trim}
        zoom={zoom}
        onZoomChange={setZoom}
        onSeek={seekTo}
        onSelectCaption={setSelectedId}
        onUpdateCaptions={commitCaptions}
        onUpdateTrim={setTrim}
      />
    </div>
  );
}

export default function EditorPage() {
  return (
    <Suspense
      fallback={
        <div
          style={{
            height: "calc(100vh - 56px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            background: "#07090f",
          }}
        >
          <span className="spinner spinner-lg" />
        </div>
      }
    >
      <StudioInner />
    </Suspense>
  );
}

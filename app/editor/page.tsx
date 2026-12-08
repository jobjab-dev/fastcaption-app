"use client";

import { useState, useRef, useCallback, useEffect, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { useLocale } from "@/app/components/LocaleProvider";
import { ASR_MODELS, type AsrModelId, type PublicAsrModel } from "@/app/lib/asr-models";
import { extractWaveformPeaks } from "@/app/lib/ffmpeg-convert";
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
import {
  ChevronDownIcon,
  ClockIcon,
  DownloadIcon,
  FileTextIcon,
  FilmIcon,
  KeyboardIcon,
  MicIcon,
  RedoIcon,
  UndoIcon,
  UploadIcon,
  XIcon,
} from "@/app/components/Icons";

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
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const exportAbortRef = useRef<AbortController | null>(null);
  const waveformReqRef = useRef(0);

  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [waveformPeaks, setWaveformPeaks] = useState<number[] | null>(null);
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
  const [models, setModels] = useState<PublicAsrModel[]>(() =>
    ASR_MODELS.map((m) => ({ ...m, available: true }))
  );
  const [selectedModel, setSelectedModel] = useState<AsrModelId>("whisper-replicate");
  const [aiProofread, setAiProofread] = useState(false);
  const [aiProofreadAvailable, setAiProofreadAvailable] = useState(false);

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

  // Load jobs list, available ASR models & restore draft / query jobId on mount
  useEffect(() => {
    fetchUserJobs().then(setJobs).catch(() => {});
    fetch("/api/models")
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { models?: PublicAsrModel[]; aiProofreadAvailable?: boolean } | null) => {
        if (d?.models?.length) setModels(d.models);
        if (typeof d?.aiProofreadAvailable === "boolean") {
          setAiProofreadAvailable(d.aiProofreadAvailable);
        }
      })
      .catch(() => {});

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

  const trimRef = useRef(trim);
  const exportingRef = useRef(exporting);
  useEffect(() => {
    trimRef.current = trim;
    exportingRef.current = exporting;
  });

  // Close export menu on outside click or Escape
  useEffect(() => {
    if (!exportOpen) return;
    const onDown = (e: MouseEvent) => {
      if (exportMenuRef.current && !exportMenuRef.current.contains(e.target as Node)) {
        setExportOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setExportOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      window.removeEventListener("keydown", onKey);
    };
  }, [exportOpen]);

  // Attach video element listeners (stable across trim drags via refs)
  useEffect(() => {
    const v = videoRef.current;
    if (!v) return;
    const onTime = () => {
      setCurrentTime(v.currentTime);
      const curTrimEnd = trimRef.current.end;
      if (curTrimEnd > 0 && v.currentTime >= curTrimEnd && !v.paused && !exportingRef.current) {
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
  }, [videoUrl]);

  // 60fps smooth playhead & karaoke highlight loop while playing
  useEffect(() => {
    if (!playing) return;
    let rafId = 0;
    const tick = () => {
      const v = videoRef.current;
      if (!v) return;
      setCurrentTime(v.currentTime);
      const curTrimEnd = trimRef.current.end;
      if (curTrimEnd > 0 && v.currentTime >= curTrimEnd && !v.paused && !exportingRef.current) {
        v.pause();
        return;
      }
      if (!v.paused && !v.ended) {
        rafId = requestAnimationFrame(tick);
      }
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [playing]);

  const loadVideoFile = useCallback((f: File) => {
    setErrorMsg(null);
    setVideoFile(f);
    setCurrentTime(0);
    setWaveformPeaks(null);
    setVideoUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return URL.createObjectURL(f);
    });

    const reqId = ++waveformReqRef.current;
    extractWaveformPeaks(f, 240)
      .then((peaks) => {
        if (waveformReqRef.current === reqId) {
          setWaveformPeaks(peaks);
        }
      })
      .catch(() => {});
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

  const handleAddCaptionAt = useCallback(
    (timeSec: number) => {
      const start = Math.max(0, Math.round(timeSec * 1000) / 1000);
      const maxEnd = duration > 0 ? Math.min(duration, start + 2) : start + 2;
      const end = Math.max(start + 0.5, Math.round(maxEnd * 1000) / 1000);
      const newCap: CaptionItem = {
        id: makeId(),
        start,
        end,
        text: isThai ? "ข้อความใหม่" : "New caption",
      };
      const next = [...captions, newCap].sort((a, b) => a.start - b.start);
      commitCaptions(next);
      setSelectedId(newCap.id);
    },
    [captions, commitCaptions, duration, isThai]
  );

  const handleSplitAtPlayhead = useCallback(() => {
    const targetId = activeId || selectedId;
    if (targetId) {
      handleSplitCaption(targetId);
    }
  }, [activeId, selectedId, handleSplitCaption]);

  const handleTranscribe = async () => {
    if (!videoFile) return;
    setBusy(true);
    setErrorMsg(null);
    setStatus(isThai ? "กำลังเตรียมไฟล์..." : "Preparing...");
    try {
      const res = await transcribeVideoSecure(videoFile, lang, setStatus, {
        model: selectedModel,
        aiProofread,
        durationSec: duration,
      });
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

  const handleDropAnyFile = useCallback(
    (f: File) => {
      const ext = f.name.split(".").pop()?.toLowerCase() || "";
      if (["srt", "vtt", "ass", "ssa", "json"].includes(ext)) {
        void handleImportSubtitles(f);
      } else {
        loadVideoFile(f);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [loadVideoFile]
  );

  return (
    <div
      onDragOver={(e) => {
        if (e.dataTransfer.types.includes("Files")) {
          e.preventDefault();
        }
      }}
      onDrop={(e) => {
        const f = e.dataTransfer.files?.[0];
        if (!f) return;
        e.preventDefault();
        handleDropAnyFile(f);
      }}
      style={{
        height: "calc(100dvh - 56px)",
        minHeight: "560px",
        background: "var(--bg-alt)",
        color: "var(--text-primary)",
        display: "flex",
        flexDirection: "column",
        overflow: "hidden",
        fontFamily: "var(--font-body)",
      }}
    >
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;600;700&family=Kanit:wght@400;600;700&family=Montserrat:wght@500;700&family=Noto+Sans+Arabic:wght@500;700&family=Noto+Sans+JP:wght@500;700&family=Noto+Sans+KR:wght@500;700&family=Noto+Sans+SC:wght@500;700&family=Noto+Sans+Thai:wght@400;600;700&family=Noto+Sans:wght@500;700&family=Poppins:wght@500;700&family=Prompt:wght@400;600;700&family=Sarabun:wght@400;600;700&display=swap');
        .studio-btn { display: inline-flex; align-items: center; gap: 6px; border: 1px solid var(--border); background: var(--surface-2); color: var(--text-primary); border-radius: 6px; padding: 5px 10px; font-size: 0.78rem; font-weight: 500; cursor: pointer; font-family: inherit; transition: border-color 0.15s, background-color 0.15s; white-space: nowrap; }
        .studio-btn:hover:not(:disabled) { border-color: var(--accent); background: var(--accent-subtle); }
        .studio-btn:disabled { opacity: 0.45; cursor: not-allowed; }
        .studio-btn.primary { background: var(--accent); border-color: var(--accent); color: #ffffff; font-weight: 600; }
        .studio-btn.primary:hover:not(:disabled) { background: var(--accent-hover); border-color: var(--accent-hover); }
        .studio-chip { border: 1px solid var(--border); background: var(--surface-2); color: var(--text-secondary); border-radius: 6px; padding: 4px 8px; font-size: 0.72rem; cursor: pointer; font-family: inherit; }
        .studio-chip.active { background: var(--accent-subtle); border-color: var(--accent); color: var(--text-primary); font-weight: 600; }
        .studio-select, .studio-input { width: 100%; background: var(--surface); color: var(--text-primary); border: 1px solid var(--border); border-radius: 6px; padding: 5px 8px; font-size: 0.76rem; font-family: inherit; outline: none; }
        .studio-select:focus, .studio-input:focus { border-color: var(--accent); }
        .studio-time-input { width: 66px; background: var(--bg-alt); border: 1px solid var(--border); border-radius: 4px; color: var(--accent-light); font-family: var(--font-mono); font-variant-numeric: tabular-nums; font-size: 0.7rem; padding: 2px 4px; text-align: center; }
        .studio-icon-btn { border: 1px solid var(--border); background: var(--surface-2); color: var(--text-secondary); border-radius: 4px; width: 22px; height: 22px; font-size: 0.7rem; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; }
        .studio-icon-btn:hover { border-color: var(--accent); color: var(--text-primary); }
        .studio-icon-btn.danger:hover { border-color: var(--error); color: var(--error); }
        .studio-label { display: block; font-size: 0.7rem; color: var(--text-muted); margin-bottom: 4px; font-weight: 600; }
        .studio-val { font-size: 0.7rem; color: var(--text-secondary); font-family: var(--font-mono); font-variant-numeric: tabular-nums; }
        .studio-grid { flex: 1; min-height: 0; display: grid; grid-template-columns: 300px minmax(0, 1fr) 260px; grid-template-rows: minmax(0, 1fr); }
        @media (max-width: 1024px) {
          .studio-grid { grid-template-columns: 1fr; overflow-y: auto; }
        }
      `}</style>

      {/* Hidden inputs */}
      <input
        ref={videoInputRef}
        type="file"
        accept="video/*,audio/*,.mp4,.mkv,.mov,.webm,.mp3,.wav,.m4a"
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
            <FilmIcon size={14} />
            <span>{videoFile ? videoFile.name.slice(0, 16) : isThai ? "เปิดวิดีโอ" : "Open Video"}</span>
          </button>

          <button
            type="button"
            className="studio-btn"
            onClick={() => subInputRef.current?.click()}
          >
            <UploadIcon size={14} />
            <span>{isThai ? "นำเข้าซับ" : "Import SRT/ASS"}</span>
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
            style={{ width: "auto", maxWidth: "170px" }}
          >
            {EDITOR_LANGS.map((l) => (
              <option key={l.c} value={l.c}>
                {l.n}
              </option>
            ))}
          </select>

          <select
            aria-label="AI transcription model"
            className="studio-select"
            value={selectedModel}
            onChange={(e) => setSelectedModel(e.target.value as AsrModelId)}
            style={{ width: "auto", maxWidth: "215px" }}
            title={
              models.find((m) => m.id === selectedModel)?.[isThai ? "summaryTh" : "summaryEn"] || ""
            }
          >
            {models.map((m) => (
              <option key={m.id} value={m.id} disabled={!m.available}>
                {m.name} ({m.badge}){!m.available ? " — Offline" : ""}
              </option>
            ))}
          </select>

          {aiProofreadAvailable && (
            <button
              type="button"
              className={`studio-chip ${aiProofread ? "active" : ""}`}
              onClick={() => setAiProofread((v) => !v)}
              title={isThai ? "ใช้ Gemini ช่วยตรวจแก้คำผิดโดยคงเวลาเดิม" : "Use Gemini AI to proofread words while keeping timestamps"}
            >
              {isThai ? "AI แก้คำผิด" : "AI Proofread"}
            </button>
          )}

          <button
            type="button"
            className="studio-btn primary"
            disabled={!videoFile || busy || exporting}
            onClick={handleTranscribe}
          >
            {busy ? <ClockIcon size={14} /> : <MicIcon size={14} />}
            <span>
              {busy
                ? isThai
                  ? "กำลังถอดเสียง..."
                  : "Transcribing..."
                : isThai
                  ? "ถอดเสียง AI"
                  : "AI Transcribe"}
            </span>
          </button>
        </div>

        <div style={{ display: "flex", alignItems: "center", gap: "6px", flexWrap: "wrap" }}>
          <button
            type="button"
            className="studio-btn"
            disabled={!history.length}
            onClick={undo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
          >
            <UndoIcon size={14} />
          </button>
          <button
            type="button"
            className="studio-btn"
            disabled={!redoStack.length}
            onClick={redo}
            title="Redo (Ctrl+Y)"
            aria-label="Redo"
          >
            <RedoIcon size={14} />
          </button>

          {activeJobId && (
            <button
              type="button"
              className="studio-btn"
              disabled={busy || !captions.length}
              onClick={handleSaveJob}
            >
              <span>{isThai ? "บันทึกงาน" : "Save Job"}</span>
            </button>
          )}

          {exporting ? (
            <button
              type="button"
              className="studio-btn"
              style={{ borderColor: "var(--error)", color: "var(--error)" }}
              onClick={() => exportAbortRef.current?.abort()}
            >
              <XIcon size={14} />
              <span>{isThai ? "ยกเลิก Export" : "Cancel Export"} ({status})</span>
            </button>
          ) : (
            <div ref={exportMenuRef} style={{ position: "relative" }}>
              <button
                type="button"
                className="studio-btn primary"
                disabled={!captions.length || busy}
                onClick={() => setExportOpen((o) => !o)}
              >
                <DownloadIcon size={14} />
                <span>Export</span>
                <ChevronDownIcon size={13} />
              </button>
              {exportOpen && (
                <div
                  style={{
                    position: "absolute",
                    right: 0,
                    top: "calc(100% + 6px)",
                    width: "216px",
                    background: "var(--surface)",
                    border: "1px solid var(--border)",
                    borderRadius: "8px",
                    boxShadow: "var(--shadow)",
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
                      style={{ textAlign: "left", border: "none", background: "transparent", width: "100%" }}
                      onClick={() => handleExportText(fmt)}
                    >
                      <FileTextIcon size={14} />
                      <span>Export .{fmt.toUpperCase()}</span>
                    </button>
                  ))}
                  <div style={{ height: "1px", background: "var(--border)", margin: "2px 0" }} />
                  <button
                    type="button"
                    className="studio-btn"
                    style={{ textAlign: "left", border: "none", background: "transparent", width: "100%" }}
                    disabled={!videoUrl}
                    onClick={() => handleExportVideo("mp4")}
                  >
                    <FilmIcon size={14} />
                    <span>Export Video (.MP4)</span>
                  </button>
                  <button
                    type="button"
                    className="studio-btn"
                    style={{ textAlign: "left", border: "none", background: "transparent", width: "100%" }}
                    disabled={!videoUrl}
                    onClick={() => handleExportVideo("webm")}
                  >
                    <FilmIcon size={14} />
                    <span>Export Video (.WebM)</span>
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
            aria-label="Keyboard Shortcuts"
          >
            <KeyboardIcon size={15} />
          </button>
        </div>
      </div>

      {/* Status / Progress / Error banner */}
      {(errorMsg || status) && (
        <div
          style={{
            flexShrink: 0,
            padding: "6px 12px",
            fontSize: "0.75rem",
            background: errorMsg
              ? "rgba(248,113,113,0.12)"
              : busy || exporting
                ? "rgba(234,88,12,0.12)"
                : "rgba(52,211,153,0.08)",
            color: errorMsg
              ? "#fca5a5"
              : busy || exporting
                ? "var(--accent-light)"
                : "#6ee7b7",
            borderBottom: "1px solid var(--border)",
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "10px",
          }}
        >
          <span style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
            {(busy || exporting) && !errorMsg && <span className="spinner" style={{ width: "12px", height: "12px" }} />}
            <span>{errorMsg || status}</span>
          </span>
          {!busy && !exporting && (
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setStatus("");
              }}
              aria-label="Dismiss status"
              style={{ background: "none", border: "none", color: "inherit", cursor: "pointer", display: "inline-flex" }}
            >
              <XIcon size={13} />
            </button>
          )}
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
          onAddAtPlayhead={() => handleAddCaptionAt(currentTime)}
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
          onDropVideo={handleDropAnyFile}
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
        playing={playing}
        captions={captions}
        selectedId={selectedId}
        activeId={activeId}
        trim={trim}
        zoom={zoom}
        fileName={videoFile?.name ?? null}
        waveformPeaks={waveformPeaks}
        isThai={isThai}
        onZoomChange={setZoom}
        onSeek={seekTo}
        onSelectCaption={setSelectedId}
        onUpdateCaptions={commitCaptions}
        onUpdateTrim={setTrim}
        onAddCaptionAt={handleAddCaptionAt}
        onSplitAtPlayhead={handleSplitAtPlayhead}
        canSplit={Boolean(activeId || selectedId)}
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

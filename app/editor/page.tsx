"use client";

import { useState, useRef, useCallback, useEffect, useSyncExternalStore, Suspense } from "react";
import { useSearchParams } from "next/navigation";
import { Group, Panel, Separator, useDefaultLayout, useGroupRef } from "react-resizable-panels";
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
  expandCaptionsToOneWord,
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
  RefreshIcon,
  UndoIcon,
  UploadIcon,
  XIcon,
} from "@/app/components/Icons";

const DRAFT_KEY = "fastcaption-studio-draft-v1";
const VERTICAL_LAYOUT_KEY = "fastcaption-studio-layout-vertical-v2";
const HORIZONTAL_LAYOUT_KEY = "fastcaption-studio-layout-horizontal-v2";
const MAX_HISTORY = 50;

const emptySubscribe = () => () => {};
const subscribeNarrowViewport = (cb: () => void) => {
  if (typeof window === "undefined") return () => {};
  const mq = window.matchMedia("(max-width: 900px)");
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
};
const getNarrowViewportSnapshot = () =>
  typeof window !== "undefined" && window.matchMedia("(max-width: 900px)").matches;
const getNarrowViewportServerSnapshot = () => false;

const safeLocalStorage = {
  getItem(key: string) {
    if (typeof window === "undefined") return null;
    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },
  setItem(key: string, value: string) {
    if (typeof window === "undefined") return;
    try {
      window.localStorage.setItem(key, value);
    } catch {
      // ignore storage quota / privacy mode errors
    }
  },
};

function makeId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `cap_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function StudioInner() {
  const { isThai } = useLocale();
  const isClient = useSyncExternalStore(emptySubscribe, () => true, () => false);
  const isNarrow = useSyncExternalStore(
    subscribeNarrowViewport,
    getNarrowViewportSnapshot,
    getNarrowViewportServerSnapshot
  );
  const verticalGroupRef = useGroupRef();
  const horizontalGroupRef = useGroupRef();
  const verticalLayout = useDefaultLayout({
    id: VERTICAL_LAYOUT_KEY,
    storage: safeLocalStorage,
    onlySaveAfterUserInteractions: true,
  });
  const horizontalLayout = useDefaultLayout({
    id: HORIZONTAL_LAYOUT_KEY,
    storage: safeLocalStorage,
    onlySaveAfterUserInteractions: true,
  });

  const handleResetLayout = useCallback(() => {
    try {
      window.localStorage.removeItem(VERTICAL_LAYOUT_KEY);
      window.localStorage.removeItem(HORIZONTAL_LAYOUT_KEY);
    } catch {
      // ignore storage errors
    }
    verticalGroupRef.current?.setLayout({ workspace: 74, timeline: 26 });
    horizontalGroupRef.current?.setLayout({ captions: 22, preview: 56, inspector: 22 });
  }, [verticalGroupRef, horizontalGroupRef]);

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

  const [capState, setCapState] = useState<{
    past: CaptionItem[][];
    present: CaptionItem[];
    future: CaptionItem[][];
  }>({ past: [], present: [], future: [] });
  const captions = capState.present;
  const canUndo = capState.past.length > 0;
  const canRedo = capState.future.length > 0;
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

  const commitCaptions = useCallback(
    (next: CaptionItem[], pushHistory = true, snapshotBeforeDrag?: CaptionItem[]) => {
      setCapState((s) => {
        if (!pushHistory) {
          return { ...s, present: next };
        }
        const prevSnapshot = snapshotBeforeDrag ?? s.present;
        return {
          past: [...s.past.slice(-(MAX_HISTORY - 1)), prevSnapshot],
          present: next,
          future: [],
        };
      });
    },
    []
  );

  const undo = useCallback(() => {
    setCapState((s) => {
      if (s.past.length === 0) return s;
      const previous = s.past[s.past.length - 1];
      return {
        past: s.past.slice(0, -1),
        present: previous,
        future: [...s.future.slice(-(MAX_HISTORY - 1)), s.present],
      };
    });
  }, []);

  const redo = useCallback(() => {
    setCapState((s) => {
      if (s.future.length === 0) return s;
      const next = s.future[s.future.length - 1];
      return {
        past: [...s.past.slice(-(MAX_HISTORY - 1)), s.present],
        present: next,
        future: s.future.slice(0, -1),
      };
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
          setCapState({ past: [], present: res.captions, future: [] });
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
          setCapState({ past: [], present: parsed.captions, future: [] });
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

      const isNoSpace = (s: string) => /[\u0E00-\u0E7F\u3040-\u30FF\u4E00-\u9FFF]/.test(s);
      const joinWords = (list: Array<{ word: string }>) => {
        let out = "";
        for (let i = 0; i < list.length; i++) {
          const w = list[i].word;
          if (!w) continue;
          if (i > 0 && !(isNoSpace(list[i - 1].word) && isNoSpace(w))) {
            out += " ";
          }
          out += w;
        }
        return out.trim();
      };

      // 1. Prefer native word timestamps when available (>1 word)
      if (target.words && target.words.length > 1) {
        let splitIdx = target.words.findIndex((w) => w.start >= splitTime);
        if (splitIdx <= 0) splitIdx = Math.ceil(target.words.length / 2);
        splitIdx = Math.max(1, Math.min(target.words.length - 1, splitIdx));

        const firstWords = target.words.slice(0, splitIdx);
        const secondWords = target.words.slice(splitIdx);
        const boundaryTime = Math.round(
          Math.max(
            target.start + 0.1,
            Math.min(target.end - 0.1, secondWords[0]?.start || splitTime)
          ) * 1000
        ) / 1000;

        const first: CaptionItem = {
          id: target.id,
          start: target.start,
          end: boundaryTime,
          text: joinWords(firstWords),
          words: firstWords,
        };
        const second: CaptionItem = {
          id: makeId(),
          start: boundaryTime,
          end: target.end,
          text: joinWords(secondWords),
          words: secondWords,
        };
        const next = [...captions.slice(0, idx), first, second, ...captions.slice(idx + 1)];
        commitCaptions(next);
        setSelectedId(second.id);
        return;
      }

      // 2. Split on space word boundary if multi-word text
      const spaceWords = target.text.trim().split(/\s+/).filter(Boolean);
      let firstText = "";
      let secondText = "";
      if (spaceWords.length > 1) {
        const ratio = Math.max(
          0.15,
          Math.min(0.85, (splitTime - target.start) / Math.max(0.1, target.end - target.start))
        );
        const mid = Math.max(1, Math.min(spaceWords.length - 1, Math.round(spaceWords.length * ratio)));
        firstText = spaceWords.slice(0, mid).join(" ");
        secondText = spaceWords.slice(mid).join(" ");
      } else if (isNoSpace(target.text) && typeof Intl !== "undefined" && "Segmenter" in Intl) {
        // 3. Split Thai/CJK on real word boundaries via Intl.Segmenter
        try {
          const segLocale = /[\u0E00-\u0E7F]/.test(target.text) ? "th" : lang || "en";
          const seg = new Intl.Segmenter(segLocale, { granularity: "word" });
          const parts = [...seg.segment(target.text.trim())]
            .map((s) => s.segment.trim())
            .filter(Boolean);
          if (parts.length > 1) {
            const mid = Math.ceil(parts.length / 2);
            firstText = parts.slice(0, mid).join("");
            secondText = parts.slice(mid).join("");
          }
        } catch {
          // fall through to single-word guard
        }
      }

      // 4. Never chop a single indivisible word in half (e.g. "Welcome" -> "Welc" / "ome")
      if (!firstText || !secondText) {
        setStatus(
          isThai
            ? "ไม่สามารถตัดแบ่งคำเดี่ยวได้ (เลือกประโยคที่มีหลายคำ)"
            : "Cannot split a single word"
        );
        return;
      }

      const boundary = Math.round(splitTime * 1000) / 1000;
      const first: CaptionItem = {
        id: target.id,
        start: target.start,
        end: boundary,
        text: firstText,
      };
      const second: CaptionItem = {
        id: makeId(),
        start: boundary,
        end: target.end,
        text: secondText,
      };

      const next = [...captions.slice(0, idx), first, second, ...captions.slice(idx + 1)];
      commitCaptions(next);
      setSelectedId(second.id);
    },
    [captions, currentTime, commitCaptions, isThai, lang]
  );

  // Global keyboard shortcuts (disabled while typing inside inputs/textareas)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      const editingText = tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT";

      const isUndoKey = (e.ctrlKey || e.metaKey) && (e.code === "KeyZ" || e.key.toLowerCase() === "z");
      const isRedoKey = (e.ctrlKey || e.metaKey) && (e.code === "KeyY" || e.key.toLowerCase() === "y");

      if (isUndoKey) {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (isRedoKey) {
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
      } else if ((e.code === "KeyS" || e.key.toLowerCase() === "s") && selectedId) {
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

  const handleConvertTimelineToOneWord = useCallback(() => {
    if (!captions.length) return;
    const expanded = expandCaptionsToOneWord(captions);
    if (!expanded.length) return;
    commitCaptions(expanded);
    setSelectedId(expanded[0].id);
    setStatus(
      isThai
        ? `✓ แตกเป็น ${expanded.length} คำเดี่ยวแล้ว (กด Ctrl+Z เพื่อย้อนกลับ)`
        : `✓ Split into ${expanded.length} one-word captions (Ctrl+Z to undo)`
    );
  }, [captions, commitCaptions, isThai]);

  const handleExportText = async (fmt: "ass" | "srt" | "vtt" | "json" | "txt") => {
    setExportOpen(false);
    if (!captions.length) return;
    setErrorMsg(null);
    const exportCaps =
      style.displayMode === "one-word" && (fmt === "srt" || fmt === "vtt")
        ? expandCaptionsToOneWord(captions)
        : captions;
    if (fmt === "srt") {
      triggerDownloadBlob(new Blob([toSrt(exportCaps)], { type: "text/plain;charset=utf-8" }), `${baseName}.srt`);
      return;
    }
    if (fmt === "vtt") {
      triggerDownloadBlob(new Blob([toVtt(exportCaps)], { type: "text/vtt;charset=utf-8" }), `${baseName}.vtt`);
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
        maxHeight: "calc(100dvh - 56px)",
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
        .studio-workspace-host { flex: 1; min-height: 0; overflow: hidden; display: flex; flex-direction: column; }
        .studio-mobile-stack { flex: 1; min-height: 0; overflow-y: auto; display: flex; flex-direction: column; gap: 1px; background: var(--border); }
        .studio-resize-handle { position: relative; background: transparent; outline: none; transition: background-color 0.14s ease; flex-shrink: 0; z-index: 15; }
        .studio-resize-handle::before { content: ""; position: absolute; background: var(--border); transition: background-color 0.14s ease, transform 0.14s ease; }
        .studio-resize-handle::after { content: ""; position: absolute; border-radius: 999px; background: rgba(242, 241, 236, 0.24); transition: background-color 0.14s ease, opacity 0.14s ease; opacity: 0.55; }
        .studio-resize-handle-x { width: 6px; cursor: col-resize; }
        .studio-resize-handle-x::before { top: 0; bottom: 0; left: 50%; width: 1px; transform: translateX(-50%); }
        .studio-resize-handle-x::after { top: 50%; left: 50%; width: 2px; height: 26px; transform: translate(-50%, -50%); }
        .studio-resize-handle-y { height: 6px; cursor: row-resize; }
        .studio-resize-handle-y::before { left: 0; right: 0; top: 50%; height: 1px; transform: translateY(-50%); }
        .studio-resize-handle-y::after { left: 50%; top: 50%; height: 2px; width: 32px; transform: translate(-50%, -50%); }
        .studio-resize-handle:hover,
        .studio-resize-handle:focus-visible,
        .studio-resize-handle[data-separator="hover"],
        .studio-resize-handle[data-separator="active"] { background: rgba(234, 88, 12, 0.2); }
        .studio-resize-handle:hover::before,
        .studio-resize-handle:focus-visible::before,
        .studio-resize-handle[data-separator="hover"]::before,
        .studio-resize-handle[data-separator="active"]::before { background: var(--accent); }
        .studio-resize-handle-x:hover::before,
        .studio-resize-handle-x[data-separator="hover"]::before,
        .studio-resize-handle-x[data-separator="active"]::before { width: 2px; }
        .studio-resize-handle-y:hover::before,
        .studio-resize-handle-y[data-separator="hover"]::before,
        .studio-resize-handle-y[data-separator="active"]::before { height: 2px; }
        .studio-resize-handle:hover::after,
        .studio-resize-handle:focus-visible::after,
        .studio-resize-handle[data-separator="hover"]::after,
        .studio-resize-handle[data-separator="active"]::after { background: var(--accent-light); opacity: 1; }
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
          flexShrink: 0,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "6px 10px",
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
            disabled={!canUndo}
            onClick={undo}
            title="Undo (Ctrl+Z)"
            aria-label="Undo"
          >
            <UndoIcon size={14} />
          </button>
          <button
            type="button"
            className="studio-btn"
            disabled={!canRedo}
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
            onClick={handleResetLayout}
            title={isThai ? "รีเซ็ตขนาดหน้าต่าง" : "Reset panel layout"}
            aria-label={isThai ? "รีเซ็ตขนาดหน้าต่าง" : "Reset panel layout"}
          >
            <RefreshIcon size={14} />
          </button>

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

      {/* Main Resizable Studio Workspace + Bottom Timeline */}
      {(() => {
        const captionsEl = (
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
        );

        const canvasEl = (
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
        );

        const inspectorEl = (
          <StyleInspectorPanel
            style={style}
            assMode={assMode}
            orient={orient}
            isThai={isThai}
            hasCaptions={captions.length > 0}
            onChangeStyle={(patch) => {
              setStyle((prev) => ({ ...prev, ...patch }));
              if (patch.displayMode === "one-word") {
                setAssMode("word");
              } else if (patch.displayMode === "phrase") {
                setAssMode((prev) => (prev === "word" ? "pause" : prev));
              }
            }}
            onAssModeChange={(m) => {
              setAssMode(m);
              setStyle((prev) => ({
                ...prev,
                displayMode: m === "word" ? "one-word" : "phrase",
              }));
            }}
            onOrientChange={(o) => {
              setOrient(o);
              setStyle((prev) => ({ ...prev, maxCharsPerLine: o === "portrait" ? 16 : 28 }));
            }}
            onConvertTimelineToOneWord={handleConvertTimelineToOneWord}
          />
        );

        const timelineEl = (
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
        );

        if (!isClient) {
          return (
            <div className="studio-workspace-host" style={{ background: "var(--bg-alt)" }} />
          );
        }

        if (isNarrow) {
          return (
            <div className="studio-mobile-stack">
              <div style={{ minHeight: "320px" }}>{canvasEl}</div>
              <div style={{ height: "160px" }}>{timelineEl}</div>
              <div style={{ minHeight: "280px" }}>{captionsEl}</div>
              <div style={{ minHeight: "320px" }}>{inspectorEl}</div>
            </div>
          );
        }

        return (
          <div className="studio-workspace-host">
            <Group
              id="studio-vertical"
              groupRef={verticalGroupRef}
              orientation="vertical"
              defaultLayout={verticalLayout.defaultLayout}
              onLayoutChanged={verticalLayout.onLayoutChanged}
              style={{ height: "100%", width: "100%" }}
            >
              <Panel
                id="workspace"
                defaultSize="74%"
                minSize="52%"
                maxSize="84%"
                style={{ minHeight: 0, overflow: "hidden" }}
              >
                <Group
                  id="studio-horizontal"
                  groupRef={horizontalGroupRef}
                  orientation="horizontal"
                  defaultLayout={horizontalLayout.defaultLayout}
                  onLayoutChanged={horizontalLayout.onLayoutChanged}
                  style={{ height: "100%", width: "100%" }}
                >
                  <Panel
                    id="captions"
                    defaultSize="22%"
                    minSize="210px"
                    maxSize="40%"
                    style={{ minWidth: 0, overflow: "hidden" }}
                  >
                    {captionsEl}
                  </Panel>

                  <Separator
                    id="sep-captions-preview"
                    className="studio-resize-handle studio-resize-handle-x"
                    aria-label="Resize captions and preview panels"
                  />

                  <Panel
                    id="preview"
                    defaultSize="56%"
                    minSize="30%"
                    style={{ minWidth: 0, overflow: "hidden" }}
                  >
                    {canvasEl}
                  </Panel>

                  <Separator
                    id="sep-preview-inspector"
                    className="studio-resize-handle studio-resize-handle-x"
                    aria-label="Resize preview and subtitle style panels"
                  />

                  <Panel
                    id="inspector"
                    defaultSize="22%"
                    minSize="200px"
                    maxSize="38%"
                    style={{ minWidth: 0, overflow: "hidden" }}
                  >
                    {inspectorEl}
                  </Panel>
                </Group>
              </Panel>

              <Separator
                id="sep-workspace-timeline"
                className="studio-resize-handle studio-resize-handle-y"
                aria-label="Resize workspace and timeline panels"
              />

              <Panel
                id="timeline"
                defaultSize="26%"
                minSize="136px"
                maxSize="48%"
                style={{ minHeight: 0, overflow: "hidden" }}
              >
                {timelineEl}
              </Panel>
            </Group>
          </div>
        );
      })()}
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

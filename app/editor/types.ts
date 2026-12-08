export interface CaptionWord {
  word: string;
  start: number;
  end: number;
}

export interface CaptionItem {
  id: string;
  start: number;
  end: number;
  text: string;
  words?: CaptionWord[];
}

export type HighlightMode = "none" | "word" | "karaoke" | "box";
export type DisplayMode = "phrase" | "one-word";
export type CaptionPosition = "bottom" | "middle" | "top";

export interface CaptionStyle {
  fontName: string;
  fontSize: number;
  color: string;
  highlightColor: string;
  outlineColor: string;
  outlineWidth: number;
  shadowDepth: number;
  bgColor: string;
  bgOpacity: number;
  bold: boolean;
  italic: boolean;
  position: CaptionPosition;
  marginV: number;
  displayMode: DisplayMode;
  highlightMode: HighlightMode;
  maxCharsPerLine: number;
}

export interface TrimRange {
  start: number;
  end: number;
}

export interface StylePreset {
  id: string;
  name: string;
  nameTh: string;
  style: Partial<CaptionStyle>;
}

import { GLOBAL_LANGUAGES } from "@/app/lib/languages";

export const EDITOR_FONTS = [
  "Inter",
  "Montserrat",
  "Poppins",
  "Noto Sans",
  "Kanit",
  "Prompt",
  "Sarabun",
  "Noto Sans Thai",
  "IBM Plex Sans Thai",
  "Noto Sans SC",
  "Noto Sans JP",
  "Noto Sans KR",
  "Noto Sans Arabic",
  "Arial",
  "Impact",
] as const;

export const EDITOR_LANGS = GLOBAL_LANGUAGES.map((l) => ({
  c: l.code,
  n: l.label,
}));

export const DEFAULT_STYLE: CaptionStyle = {
  fontName: "Kanit",
  fontSize: 64,
  color: "#FFFFFF",
  highlightColor: "#F97316",
  outlineColor: "#111111",
  outlineWidth: 3,
  shadowDepth: 2,
  bgColor: "#000000",
  bgOpacity: 0,
  bold: true,
  italic: false,
  position: "bottom",
  marginV: 120,
  displayMode: "phrase",
  highlightMode: "word",
  maxCharsPerLine: 20,
};

export const STYLE_PRESETS: StylePreset[] = [
  {
    id: "tiktok-bold",
    name: "TikTok Bold",
    nameTh: "TikTok ตัวหนา",
    style: {
      fontName: "Kanit",
      fontSize: 68,
      color: "#FFFFFF",
      highlightColor: "#FACC15",
      outlineColor: "#000000",
      outlineWidth: 4,
      shadowDepth: 2,
      bgColor: "#000000",
      bgOpacity: 0,
      bold: true,
      italic: false,
      position: "bottom",
      marginV: 140,
      highlightMode: "word",
    },
  },
  {
    id: "karaoke-pop",
    name: "Karaoke Pop",
    nameTh: "คาราโอเกะส้ม",
    style: {
      fontName: "Prompt",
      fontSize: 64,
      color: "#F8FAFC",
      highlightColor: "#F97316",
      outlineColor: "#0F172A",
      outlineWidth: 4,
      shadowDepth: 2,
      bgColor: "#000000",
      bgOpacity: 0,
      bold: true,
      italic: false,
      position: "bottom",
      marginV: 120,
      highlightMode: "karaoke",
    },
  },
  {
    id: "youtube-clean",
    name: "YouTube Clean",
    nameTh: "YouTube สะอาด",
    style: {
      fontName: "Sarabun",
      fontSize: 54,
      color: "#FFFFFF",
      highlightColor: "#38BDF8",
      outlineColor: "#000000",
      outlineWidth: 2,
      shadowDepth: 1,
      bgColor: "#0B0E17",
      bgOpacity: 0.72,
      bold: false,
      italic: false,
      position: "bottom",
      marginV: 90,
      highlightMode: "none",
    },
  },
  {
    id: "pill-box",
    name: "Highlight Pill",
    nameTh: "กล่องเน้นคำ",
    style: {
      fontName: "Noto Sans Thai",
      fontSize: 62,
      color: "#FFFFFF",
      highlightColor: "#EA580C",
      outlineColor: "#111827",
      outlineWidth: 2,
      shadowDepth: 0,
      bgColor: "#000000",
      bgOpacity: 0.35,
      bold: true,
      italic: false,
      position: "middle",
      marginV: 0,
      highlightMode: "box",
    },
  },
  {
    id: "cinema-subtle",
    name: "Cinema Subtle",
    nameTh: "ภาพยนตร์",
    style: {
      fontName: "IBM Plex Sans Thai",
      fontSize: 48,
      color: "#FDE68A",
      highlightColor: "#FDE68A",
      outlineColor: "#000000",
      outlineWidth: 2,
      shadowDepth: 2,
      bgColor: "#000000",
      bgOpacity: 0,
      bold: false,
      italic: false,
      position: "bottom",
      marginV: 80,
      highlightMode: "none",
    },
  },
  {
    id: "thai-impact",
    name: "Thai Impact",
    nameTh: "หัวข้อใหญ่",
    style: {
      fontName: "Kanit",
      fontSize: 76,
      color: "#FACC15",
      highlightColor: "#34D399",
      outlineColor: "#000000",
      outlineWidth: 5,
      shadowDepth: 3,
      bgColor: "#000000",
      bgOpacity: 0,
      bold: true,
      italic: false,
      position: "top",
      marginV: 140,
      highlightMode: "word",
    },
  },
];

export interface JobSummary {
  id: string;
  fileName: string;
  status: string;
  durationSec: number;
  language: string;
  createdAt: string;
}

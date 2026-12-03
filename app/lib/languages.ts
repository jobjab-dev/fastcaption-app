export interface LanguageOption {
  code: string;
  label: string;
  whisperName: string;
}

export const GLOBAL_LANGUAGES: readonly LanguageOption[] = [
  { code: "auto", label: "Auto Detect (All Languages)", whisperName: "None" },
  { code: "en", label: "English", whisperName: "english" },
  { code: "th", label: "ไทย (Thai)", whisperName: "thai" },
  { code: "zh", label: "中文 (Chinese)", whisperName: "chinese" },
  { code: "ja", label: "日本語 (Japanese)", whisperName: "japanese" },
  { code: "ko", label: "한국어 (Korean)", whisperName: "korean" },
  { code: "es", label: "Español (Spanish)", whisperName: "spanish" },
  { code: "fr", label: "Français (French)", whisperName: "french" },
  { code: "de", label: "Deutsch (German)", whisperName: "german" },
  { code: "pt", label: "Português (Portuguese)", whisperName: "portuguese" },
  { code: "it", label: "Italiano (Italian)", whisperName: "italian" },
  { code: "nl", label: "Nederlands (Dutch)", whisperName: "dutch" },
  { code: "ru", label: "Русский (Russian)", whisperName: "russian" },
  { code: "ar", label: "العربية (Arabic)", whisperName: "arabic" },
  { code: "hi", label: "हिन्दी (Hindi)", whisperName: "hindi" },
  { code: "vi", label: "Tiếng Việt (Vietnamese)", whisperName: "vietnamese" },
  { code: "id", label: "Bahasa Indonesia", whisperName: "indonesian" },
  { code: "ms", label: "Bahasa Melayu", whisperName: "malay" },
  { code: "tl", label: "Tagalog / Filipino", whisperName: "tagalog" },
  { code: "tr", label: "Türkçe (Turkish)", whisperName: "turkish" },
  { code: "pl", label: "Polski (Polish)", whisperName: "polish" },
  { code: "uk", label: "Українська (Ukrainian)", whisperName: "ukrainian" },
  { code: "sv", label: "Svenska (Swedish)", whisperName: "swedish" },
  { code: "da", label: "Dansk (Danish)", whisperName: "danish" },
  { code: "fi", label: "Suomi (Finnish)", whisperName: "finnish" },
  { code: "no", label: "Norsk (Norwegian)", whisperName: "norwegian" },
  { code: "cs", label: "Čeština (Czech)", whisperName: "czech" },
  { code: "el", label: "Ελληνικά (Greek)", whisperName: "greek" },
  { code: "he", label: "עברית (Hebrew)", whisperName: "hebrew" },
  { code: "bn", label: "বাংলা (Bengali)", whisperName: "bengali" },
  { code: "ta", label: "தமிழ் (Tamil)", whisperName: "tamil" },
  { code: "ur", label: "اردو (Urdu)", whisperName: "urdu" },
  { code: "km", label: "ខ្មែរ (Khmer)", whisperName: "khmer" },
  { code: "lo", label: "ລາວ (Lao)", whisperName: "lao" },
  { code: "my", label: "မြန်မာ (Burmese)", whisperName: "myanmar" },
] as const;

const LANG_NAME_MAP = new Map<string, string>(
  GLOBAL_LANGUAGES.map((l) => [l.code, l.whisperName])
);

/** Map an ISO language code to the language string expected by Replicate Whisper. */
export function getWhisperLanguageName(code?: string): string {
  if (!code) return "None";
  const normalized = code.trim().toLowerCase();
  return LANG_NAME_MAP.get(normalized) ?? "None";
}

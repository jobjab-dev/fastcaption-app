export type AsrModelId =
  | "elevenlabs-scribe-v2"
  | "whisper-turbo"
  | "whisper-replicate"
  | "whisperx"
  | "gpt-4o-mini-transcribe"
  | "gpt-4o-transcribe";

export interface AsrModelDefinition {
  id: AsrModelId;
  name: string;
  provider: "Replicate";
  replicateModel: string;
  creditMultiplier: number;
  envKey: "REPLICATE_API_TOKEN";
  nativeWordTimestamps: boolean;
  maxFileSizeMb: number;
  badge: string;
  summaryEn: string;
  summaryTh: string;
}

export interface PublicAsrModel extends AsrModelDefinition {
  available: boolean;
}

export const ASR_MODELS: readonly AsrModelDefinition[] = [
  {
    id: "elevenlabs-scribe-v2",
    name: "ElevenLabs Scribe v2",
    provider: "Replicate",
    replicateModel: "elevenlabs/scribe-v2",
    creditMultiplier: 1.5,
    envKey: "REPLICATE_API_TOKEN",
    nativeWordTimestamps: true,
    maxFileSizeMb: 50,
    badge: "1.5x Studio",
    summaryEn: "Best multilingual & Thai word-level timing for tight karaoke sync.",
    summaryTh: "แม่นยำสูงสุดสำหรับภาษาไทยและหลายภาษา เวลาตรงคำระดับมิลลิวินาที",
  },
  {
    id: "whisper-turbo",
    name: "Whisper V3 Turbo",
    provider: "Replicate",
    replicateModel:
      "thomasmol/whisper-diarization:744c4f2bffae674f82e79ed46f9cc54796d4903b3e20e68353e05a93eb10a55c",
    creditMultiplier: 0.75,
    envKey: "REPLICATE_API_TOKEN",
    nativeWordTimestamps: true,
    maxFileSizeMb: 50,
    badge: "0.75x Fast",
    summaryEn: "Fast Whisper Large v3 Turbo with speaker & word timing support.",
    summaryTh: "Whisper V3 Turbo ถอดเสียงไว ใช้เครดิตน้อยลง (0.75x)",
  },
  {
    id: "whisper-replicate",
    name: "Whisper Large v3",
    provider: "Replicate",
    replicateModel:
      "vaibhavs10/incredibly-fast-whisper:3ab86df6c8f54c11309d4d1f930ac292bad43ace52d10c80d87eb258b3c9f79c",
    creditMultiplier: 1.0,
    envKey: "REPLICATE_API_TOKEN",
    nativeWordTimestamps: false,
    maxFileSizeMb: 50,
    badge: "1x Standard",
    summaryEn: "99+ languages with smart word segmentation for global scripts.",
    summaryTh: "รองรับ 99+ ภาษา พร้อมตัวตัดคำอัตโนมัติสำหรับภาษาไทยและเอเชีย",
  },
  {
    id: "whisperx",
    name: "WhisperX Aligned",
    provider: "Replicate",
    replicateModel:
      "victor-upmeet/whisperx:655845d6190ef70573c669245f245892cd039df4b880a1e3a65852c09252f5cc",
    creditMultiplier: 1.2,
    envKey: "REPLICATE_API_TOKEN",
    nativeWordTimestamps: true,
    maxFileSizeMb: 50,
    badge: "1.2x Aligned",
    summaryEn: "Forced phoneme alignment on top of Whisper Large v3.",
    summaryTh: "WhisperX Large v3 จัดจังหวะเวลาคำแม่นยำขึ้นด้วย forced alignment",
  },
  {
    id: "gpt-4o-mini-transcribe",
    name: "GPT-4o Mini Transcribe",
    provider: "Replicate",
    replicateModel: "openai/gpt-4o-mini-transcribe",
    creditMultiplier: 1.0,
    envKey: "REPLICATE_API_TOKEN",
    nativeWordTimestamps: false,
    maxFileSizeMb: 50,
    badge: "1x Mini AI",
    summaryEn: "Fast context-aware transcription powered by OpenAI GPT-4o Mini.",
    summaryTh: "โมเดลบริบทฉลาดจาก OpenAI แบบรวดเร็ว ใช้เครดิตเท่ามาตรฐาน (1x)",
  },
  {
    id: "gpt-4o-transcribe",
    name: "GPT-4o Transcribe",
    provider: "Replicate",
    replicateModel: "openai/gpt-4o-transcribe",
    creditMultiplier: 2.0,
    envKey: "REPLICATE_API_TOKEN",
    nativeWordTimestamps: false,
    maxFileSizeMb: 50,
    badge: "2x Context",
    summaryEn: "Maximum context accuracy for slang, mixed languages, and accents.",
    summaryTh: "เข้าใจบริบทคำทับศัพท์ สแลง และสำเนียงผสมได้แม่นยำสูงสุด",
  },
] as const;

const MODEL_MAP = new Map<string, AsrModelDefinition>(
  ASR_MODELS.map((m) => [m.id, m])
);

const DEFAULT_MODEL_ID: AsrModelId = "whisper-replicate";

export function getAsrModel(id?: string): AsrModelDefinition {
  if (id && MODEL_MAP.has(id)) {
    return MODEL_MAP.get(id)!;
  }
  return MODEL_MAP.get(DEFAULT_MODEL_ID)!;
}

export function isAsrModelConfigured(id: AsrModelId): boolean {
  const model = getAsrModel(id);
  const val = process.env[model.envKey];
  return Boolean(val && val.trim().length > 0 && !val.startsWith("your_"));
}

export function getPublicAsrModels(): PublicAsrModel[] {
  return ASR_MODELS.map((m) => ({
    ...m,
    available: isAsrModelConfigured(m.id),
  }));
}

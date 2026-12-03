import { NextResponse } from "next/server";
import { getPublicAsrModels } from "@/app/lib/asr-models";

export async function GET() {
  const models = getPublicAsrModels();
  const geminiKey = process.env.GEMINI_API_KEY;
  const aiProofreadAvailable = Boolean(
    geminiKey && geminiKey.trim().length > 0 && !geminiKey.startsWith("your_")
  );

  return NextResponse.json({
    models,
    aiProofreadAvailable,
  });
}

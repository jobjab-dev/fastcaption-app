import type { Metadata } from "next";
import Link from "next/link";
import { FAQAccordion, FAQSchema } from "../../components/FAQAccordion";
import {
  BoltIcon,
  DownloadIcon,
  GlobeIcon,
  PlayIcon,
  SearchIcon,
  UploadIcon,
} from "../../components/Icons";

export const metadata: Metadata = {
  title: "YouTube Subtitle Generator — AI-Powered SRT Files | FastCaption",
  description: "Generate accurate YouTube subtitles with AI. Get SRT files in seconds, support 15+ languages. Boost SEO, accessibility, and watch time. Free to start.",
  keywords: ["youtube subtitle generator", "youtube srt generator", "youtube auto subtitle", "generate youtube captions", "ซับยูทูป", "ซับไตเติ้ล youtube"],
  alternates: { canonical: "https://fastcaption.app/tools/youtube-subtitle-generator" },
};

const faq = [
  { q: "How do I add subtitles to YouTube videos?", a: "Upload your video or audio to FastCaption to generate an SRT file. Then go to YouTube Studio → Subtitles → Add Language → Upload File → SRT. Your subtitles will appear on the video within minutes." },
  { q: "Do YouTube subtitles help with SEO?", a: "Yes! YouTube indexes subtitle text, making your video discoverable through search queries that match your spoken content. Adding accurate subtitles can significantly increase organic views." },
  { q: "Can I generate subtitles in multiple languages?", a: "FastCaption supports 15+ languages. You can transcribe your video in its original language, then create additional subtitle tracks for other languages." },
  { q: "How much does it cost?", a: "Free to start with 5,000 credits (≈25 minutes). Additional packs start at ฿99 ($2.99) for 50,000 credits (5x promo). No monthly subscription." },
  { q: "ทำซับ YouTube ยังไง?", a: "อัปโหลดวิดีโอหรือไฟล์เสียงใน FastCaption สร้างไฟล์ SRT แล้วนำไปอัปโหลดใน YouTube Studio → Subtitles → Upload File ซับจะแสดงบนวิดีโอทันที" },
];

export default function YouTubeSubtitlePage() {
  return (
    <>
      <FAQSchema items={faq} />
      <section className="tool-hero">
        <div className="container">
          <h1 className="tool-hero-title">YouTube <span style={{ color: "var(--accent-light)" }}>Subtitle Generator</span></h1>
          <p className="section-subtitle" style={{ margin: "0 auto 32px", textAlign: "center" }}>
            Generate accurate SRT subtitle files for YouTube in seconds. Improve search indexing, accessibility, and retention. <strong>5,000 free starter credits.</strong>
          </p>
          <div style={{ display: "flex", gap: 14, justifyContent: "center", flexWrap: "wrap" }}>
            <Link href="/transcribe" className="btn btn-primary btn-xl">Generate YouTube Subtitles Free</Link>
          </div>
        </div>
      </section>

      <section className="landing-section" style={{ background: "var(--bg-alt)" }}>
        <div className="container">
          <div className="section-header"><h2 className="section-title">Why Add YouTube Subtitles</h2></div>
          <div className="features-grid">
            <div className="feature-card"><span className="feature-icon"><SearchIcon size={22} /></span><h3 className="feature-title">YouTube Search Indexing</h3><p className="feature-desc">YouTube indexes uploaded caption text, helping viewers discover your video through spoken topics.</p></div>
            <div className="feature-card"><span className="feature-icon"><BoltIcon size={22} /></span><h3 className="feature-title">Higher Retention</h3><p className="feature-desc">Viewers watching with accurate captions stay engaged longer on long-form and Shorts videos.</p></div>
            <div className="feature-card"><span className="feature-icon"><GlobeIcon size={22} /></span><h3 className="feature-title">Global Reach</h3><p className="feature-desc">Export clean SRT tracks across 15+ languages with natural Thai and CJK phrase breaks.</p></div>
          </div>
        </div>
      </section>

      <section className="landing-section">
        <div className="container">
          <div className="section-header"><h2 className="section-title">How to Add Subtitles to YouTube</h2></div>
          <div className="steps-grid">
            <div className="step-card"><div className="step-num">1</div><div className="step-icon"><UploadIcon size={22} /></div><h3 className="step-title">Upload to FastCaption</h3><p className="step-desc">Upload your YouTube video or audio track (videos convert client-side before upload).</p></div>
            <div className="step-card"><div className="step-num">2</div><div className="step-icon"><DownloadIcon size={22} /></div><h3 className="step-title">Download SRT File</h3><p className="step-desc">Review lines if needed and download the standard SRT subtitle track in one click.</p></div>
            <div className="step-card"><div className="step-num">3</div><div className="step-icon"><PlayIcon size={22} /></div><h3 className="step-title">Upload to YouTube Studio</h3><p className="step-desc">Open YouTube Studio → Subtitles → Upload File and publish immediately.</p></div>
          </div>
        </div>
      </section>

      <section className="landing-section" style={{ background: "var(--bg-alt)" }}>
        <div className="container">
          <div className="section-header"><h2 className="section-title">YouTube Subtitle FAQ</h2></div>
          <FAQAccordion items={faq} />
        </div>
      </section>

      <section className="landing-section" style={{ paddingBottom: 88 }}>
        <div className="container">
          <div className="cta-banner">
            <h2 className="section-title">Generate YouTube <span style={{ color: "var(--accent-light)" }}>SRT Subtitles</span> Faster</h2>
            <p>5,000 free credits on sign-up. Generate clean SRT files in seconds.</p>
            <Link href="/login" className="btn btn-primary btn-xl">Start Free Now</Link>
          </div>
        </div>
      </section>
    </>
  );
}

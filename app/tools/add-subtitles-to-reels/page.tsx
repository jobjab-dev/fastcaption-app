import type { Metadata } from "next";
import Link from "next/link";
import { FAQAccordion, FAQSchema } from "../../components/FAQAccordion";
import {
  BoltIcon,
  CaptionsIcon,
  CheckCircleIcon,
  FilmIcon,
  GlobeIcon,
  UploadIcon,
} from "../../components/Icons";

export const metadata: Metadata = {
  title: "Add Subtitles to Instagram Reels — AI Subtitle Generator | FastCaption",
  description: "Add professional subtitles to Instagram Reels automatically. AI-powered caption generator with word-level accuracy. Export SRT & ASS files. Free to start.",
  keywords: ["add subtitles to reels", "instagram reel subtitle generator", "instagram caption generator", "reels auto caption", "ซับ instagram reels"],
  alternates: { canonical: "https://fastcaption.app/tools/add-subtitles-to-reels" },
};

const faq = [
  { q: "How do I add subtitles to Instagram Reels?", a: "Upload your Reel video to FastCaption, let AI transcribe it, then download the ASS or SRT subtitle file. Import it into your video editor (CapCut, Premiere Pro, etc.), burn the subtitles in, and upload to Instagram." },
  { q: "Does Instagram support subtitle files?", a: "Instagram doesn't support uploading separate subtitle files. You need to burn the subtitles into the video itself. FastCaption's ASS export with styled word-by-word effects makes your Reels look professional when burned in." },
  { q: "Do subtitles really improve Reels engagement?", a: "Yes! Studies show that Reels with captions get up to 40% more watch time and significantly higher engagement. Most users browse Instagram with sound off." },
  { q: "How much does it cost?", a: "Free 5,000 credits to start (≈25 min). Additional packs start at ฿99 ($2.99) for 50,000 credits (5x promo). No subscription." },
  { q: "ใส่ซับ Instagram Reels ยังไง?", a: "อัปโหลดวิดีโอ Reels ใน FastCaption ดาวน์โหลดไฟล์ ASS หรือ SRT ใส่ใน CapCut หรือ Premiere Pro แล้วอัปโหลดขึ้น Instagram ได้เลย" },
];

export default function AddSubtitlesToReelsPage() {
  return (
    <>
      <FAQSchema items={faq} />
      <section className="tool-hero">
        <div className="container">
          <h1 className="tool-hero-title">Add Subtitles to <span style={{ color: "var(--accent-light)" }}>Instagram Reels</span></h1>
          <p className="section-subtitle" style={{ margin: "0 auto 32px", textAlign: "center" }}>
            Create word-by-word Reels subtitles in seconds and export styled ASS or burned-in video. <strong>5,000 starter credits included.</strong>
          </p>
          <div style={{ display: "flex", gap: 14, justifyContent: "center", flexWrap: "wrap" }}>
            <Link href="/transcribe" className="btn btn-primary btn-xl">Add Subtitles to Reels Free</Link>
          </div>
        </div>
      </section>

      <section className="landing-section" style={{ background: "var(--bg-alt)" }}>
        <div className="container">
          <div className="section-header"><h2 className="section-title">Why Add Subtitles to Your Reels</h2></div>
          <div className="features-grid">
            <div className="feature-card"><span className="feature-icon"><BoltIcon size={22} /></span><h3 className="feature-title">Higher Watch Retention</h3><p className="feature-desc">Captioned Reels hold attention through silent feeds and encourage saves and shares.</p></div>
            <div className="feature-card"><span className="feature-icon"><GlobeIcon size={22} /></span><h3 className="feature-title">Multilingual Support</h3><p className="feature-desc">Clean phrase segmentation across Thai, English, Japanese, Korean, Chinese, and more.</p></div>
            <div className="feature-card"><span className="feature-icon"><CheckCircleIcon size={22} /></span><h3 className="feature-title">Accessible Video</h3><p className="feature-desc">Keep your Reels clear and readable for deaf and hard-of-hearing audiences.</p></div>
          </div>
        </div>
      </section>

      <section className="landing-section">
        <div className="container">
          <div className="section-header"><h2 className="section-title">How to Add Subtitles to Reels</h2></div>
          <div className="steps-grid">
            <div className="step-card"><div className="step-num">1</div><div className="step-icon"><UploadIcon size={22} /></div><h3 className="step-title">Upload Your Reel</h3><p className="step-desc">Upload MP4 or MOV up to 50MB audio; video extracts locally before transcription.</p></div>
            <div className="step-card"><div className="step-num">2</div><div className="step-icon"><CaptionsIcon size={22} /></div><h3 className="step-title">Generate Subtitles</h3><p className="step-desc">WhisperX transcribes at word level for portrait ASS or SRT output.</p></div>
            <div className="step-card"><div className="step-num">3</div><div className="step-icon"><FilmIcon size={22} /></div><h3 className="step-title">Burn In &amp; Upload</h3><p className="step-desc">Export burned-in MP4 directly in /editor or import into CapCut and Premiere Pro.</p></div>
          </div>
        </div>
      </section>

      <section className="landing-section" style={{ background: "var(--bg-alt)" }}>
        <div className="container">
          <div className="section-header"><h2 className="section-title">Instagram Reels Subtitle FAQ</h2></div>
          <FAQAccordion items={faq} />
        </div>
      </section>

      <section className="landing-section" style={{ paddingBottom: 88 }}>
        <div className="container">
          <div className="cta-banner">
            <h2 className="section-title">Caption Your Reels <span style={{ color: "var(--accent-light)" }}>in Minutes</span></h2>
            <p>5,000 free credits on sign-up. No credit card required.</p>
            <Link href="/login" className="btn btn-primary btn-xl">Start Free Now</Link>
          </div>
        </div>
      </section>
    </>
  );
}

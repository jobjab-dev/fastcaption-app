"use client";

import Link from "next/link";
import type { CSSProperties } from "react";
import { useLocale } from "@/app/components/LocaleProvider";
import {
  SUPPORT_EMAIL,
  TELEGRAM_HANDLE,
  TELEGRAM_URL,
  WHATSAPP_DISPLAY,
  WHATSAPP_URL,
  X_HANDLE,
  X_URL,
} from "@/app/lib/contact";

const EFFECTIVE_DATE_TH = "3 ธันวาคม 2569";
const EFFECTIVE_DATE_EN = "December 3, 2026";

const sectionCardStyle: CSSProperties = {
  background: "var(--surface)",
  border: "1px solid var(--border)",
  borderRadius: "var(--radius-lg)",
  padding: "24px 28px",
  marginBottom: "18px",
};

const sectionHeadingStyle: CSSProperties = {
  fontSize: "1.1rem",
  fontWeight: 700,
  color: "var(--text-primary)",
  marginBottom: "12px",
};

const bodyTextStyle: CSSProperties = {
  color: "var(--text-secondary)",
  fontSize: "0.94rem",
  lineHeight: 1.75,
  marginBottom: "10px",
};

const listStyle: CSSProperties = {
  color: "var(--text-secondary)",
  fontSize: "0.94rem",
  lineHeight: 1.75,
  paddingLeft: "20px",
  margin: "8px 0 0",
  display: "flex",
  flexDirection: "column",
  gap: "8px",
};

export function PrivacyContent() {
  const { isThai } = useLocale();

  return (
    <main
      className="page"
      style={{
        maxWidth: "820px",
        margin: "0 auto",
        padding: "48px 20px 80px",
        width: "100%",
      }}
    >
      <div style={{ marginBottom: "28px" }}>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            flexWrap: "wrap",
            marginBottom: "12px",
            fontSize: "0.85rem",
            color: "var(--text-muted)",
          }}
        >
          <Link href="/" style={{ color: "var(--text-muted)", textDecoration: "none" }}>
            {isThai ? "หน้าแรก" : "Home"}
          </Link>
          <span>/</span>
          <span style={{ color: "var(--accent-light)" }}>
            {isThai ? "นโยบายความเป็นส่วนตัว" : "Privacy Policy"}
          </span>
          <span style={{ marginLeft: "auto" }}>
            <Link href="/terms" style={{ color: "var(--accent-light)", textDecoration: "none" }}>
              {isThai ? "อ่านข้อกำหนดการใช้งาน →" : "Read Terms of Service →"}
            </Link>
          </span>
        </div>

        <h1
          style={{
            fontFamily: "var(--font-heading, inherit)",
            fontSize: "clamp(1.75rem, 3.2vw, 2.3rem)",
            fontWeight: 800,
            letterSpacing: "-0.5px",
            marginBottom: "8px",
          }}
        >
          {isThai ? "นโยบายความเป็นส่วนตัว (Privacy Policy)" : "Privacy Policy"}
        </h1>
        <p style={{ color: "var(--text-muted)", fontSize: "0.88rem", margin: 0 }}>
          {isThai
            ? `วันที่มีผลบังคับใช้ / อัปเดตล่าสุด: ${EFFECTIVE_DATE_TH}`
            : `Effective Date / Last Updated: ${EFFECTIVE_DATE_EN}`}
        </p>
      </div>

      {/* 1. Controller & Contact */}
      <section style={sectionCardStyle}>
        <h2 style={sectionHeadingStyle}>
          {isThai
            ? "1. ผู้ควบคุมข้อมูลส่วนบุคคลและช่องทางติดต่อ"
            : "1. Data Controller & Contact Details"}
        </h2>
        <p style={bodyTextStyle}>
          {isThai
            ? "FastCaption (\"เรา\") ให้บริการแพลตฟอร์มสร้าง แก้ไข และตัดต่อคำบรรยายอัตโนมัติด้วย AI ที่ https://fastcaption.app นโยบายฉบับนี้อธิบายวิธีที่เราเก็บรวบรวม ใช้ เปิดเผย และคุ้มครองข้อมูลส่วนบุคคลของคุณตาม พ.ร.บ. คุ้มครองข้อมูลส่วนบุคคล พ.ศ. 2562 (PDPA) รวมถึงมาตรฐานสากล เช่น GDPR (สหภาพยุโรป/สหราชอาณาจักร), CCPA/CPRA, LGPD และ PIPEDA"
            : "FastCaption (\"we\", \"us\", or \"our\") operates the AI subtitle generation and studio service at https://fastcaption.app (the \"Service\"). This Privacy Policy explains how we collect, use, disclose, and protect personal data under Thailand's PDPA, EU/UK GDPR, US state privacy laws (including CCPA/CPRA), LGPD, PIPEDA, applicable APAC frameworks, and COPPA."}
        </p>
        <ul style={listStyle}>
          <li>
            <strong>{isThai ? "ผู้ให้บริการ / ผู้ควบคุมข้อมูล:" : "Operator / Data Controller:"}</strong>{" "}
            FastCaption (https://fastcaption.app)
          </li>
          <li>
            <strong>{isThai ? "เขตอำนาจหลัก:" : "Primary Jurisdiction:"}</strong>{" "}
            {isThai ? "ประเทศไทย" : "Thailand"}
          </li>
          <li>
            <strong>{isThai ? "อีเมลติดต่อด้านความเป็นส่วนตัวและซัพพอร์ต:" : "Privacy & Support Email:"}</strong>{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} style={{ color: "var(--accent-light)" }}>
              {SUPPORT_EMAIL}
            </a>
          </li>
        </ul>
      </section>

      {/* 2. Data We Collect */}
      <section style={sectionCardStyle}>
        <h2 style={sectionHeadingStyle}>
          {isThai ? "2. ข้อมูลส่วนบุคคลที่เราเก็บรวบรวม" : "2. Personal Data We Collect"}
        </h2>
        <p style={bodyTextStyle}>
          {isThai
            ? "เราเก็บเฉพาะข้อมูลที่จำเป็นต่อการให้บริการ รักษาความปลอดภัย และบริหารเครดิตของคุณ:"
            : "We collect only the minimum personal data strictly needed to operate, secure, and bill for the Service:"}
        </p>
        <ul style={listStyle}>
          <li>
            <strong>{isThai ? "ข้อมูลบัญชีและการยืนยันตัวตน:" : "Account & Identity Data:"}</strong>{" "}
            {isThai
              ? "ชื่อ อีเมล รูปโปรไฟล์ และรหัสผู้ใช้จากระบบล็อกอินของ Supabase Auth / Google OAuth (เมื่อคุณเลือกล็อกอินด้วย Google หรือ Magic Link)"
              : "Name, email address, profile avatar URL, and authentication user ID via Supabase Auth / Google OAuth or email magic link."}
          </li>
          <li>
            <strong>{isThai ? "ไฟล์สื่อและคำบรรยายของคุณ:" : "Uploaded Media & Subtitle Outputs:"}</strong>{" "}
            {isThai
              ? "ไฟล์เสียง/วิดีโอที่คุณอัปโหลดเพื่อถอดเสียงชั่วคราว และผลลัพธ์คำบรรยาย (JSON, SRT, VTT, ASS, TXT) พร้อมข้อมูลชื่อไฟล์ ความยาว และภาษา"
              : "Audio/video files uploaded temporarily for transcription and resulting subtitle data (JSON, SRT, VTT, ASS, TXT), filenames, file sizes, durations, and language settings."}
          </li>
          <li>
            <strong>{isThai ? "ข้อมูลการชำระเงินและประวัติเครดิต:" : "Billing & Credit Transactions:"}</strong>{" "}
            {isThai
              ? "แพ็กเกจที่ซื้อ จำนวนเครดิต และเลขอ้างอิงธุรกรรมจากผู้ให้บริการชำระเงิน (Stripe, Opn Payments/Omise, NOWPayments) โดยเราไม่จัดเก็บหมายเลขบัตรเครดิตหรือข้อมูลการชำระเงินฉบับเต็มไว้บนเซิร์ฟเวอร์ของเรา"
              : "Purchased packages, credit balances, and payment processor reference IDs via Stripe, Opn Payments (Omise), or NOWPayments. We never store full payment card numbers or sensitive banking credentials."}
          </li>
          <li>
            <strong>{isThai ? "ข้อมูล API Key และระบบ Affiliate:" : "API Keys & Affiliate Records:"}</strong>{" "}
            {isThai
              ? "API Key ถูกจัดเก็บในรูปแบบค่าแฮช (SHA-256 hash) เท่านั้น ไม่เก็บข้อความคีย์จริงย้อนหลัง และสำหรับผู้เข้าร่วม Affiliate จะเก็บโค้ดแนะนำ บันทึกคลิกแนะนำ และรายละเอียดช่องทางรับเงินที่ระบุ"
              : "Developer API keys are stored solely as SHA-256 cryptographic hashes. For affiliate partners, we store referral codes, click attribution records, commission amounts, and submitted payout details."}
          </li>
          <li>
            <strong>{isThai ? "ข้อมูลในเบราว์เซอร์ (Editor Drafts) และ Telemetry:" : "Local Browser Drafts & Telemetry:"}</strong>{" "}
            {isThai
              ? "งานตัดต่อในหน้า Studio อาจถูกบันทึกชั่วคราวใน localStorage ของเบราว์เซอร์คุณเพื่อกันข้อมูลสูญหาย (การตัดต่อวิดีโอในเบราว์เซอร์ประมวลผลบนเครื่องของคุณโดยตรง) รวมถึงข้อมูลประสิทธิภาพเว็บไซต์แบบไม่ระบุตัวตนผ่าน Vercel Analytics / Speed Insights"
              : "Studio edits may save drafts locally in your browser's localStorage (video rendering in /editor runs locally in your browser). Aggregated performance metrics are collected via Vercel Analytics and Speed Insights."}
          </li>
        </ul>
      </section>

      {/* 3. AI Processing & Purpose Limitation */}
      <section style={sectionCardStyle}>
        <h2 style={sectionHeadingStyle}>
          {isThai
            ? "3. การประมวลผลด้วย AI และการจำกัดวัตถุประสงค์"
            : "3. AI Processing & Purpose Limitation"}
        </h2>
        <ul style={listStyle}>
          <li>
            {isThai
              ? "ไฟล์เสียงและข้อความคำบรรยายของคุณถูกส่งไปยังโมเดล AI ภายนอก (Replicate Whisper สำหรับถอดเสียง และ Google Gemini API สำหรับจัดแบ่งบรรทัด/แก้ไขคำผิดในซับไตเติล) เพื่อส่งมอบผลลัพธ์ตามคำสั่งของคุณเท่านั้น"
              : "Audio streams and transcript segments are sent to third-party AI processors (Replicate Whisper for speech-to-text and Google Gemini API for line segmentation and spelling cleanup) solely to fulfill your requested job."}
          </li>
          <li>
            {isThai
              ? "เราไม่นำไฟล์เสียง วิดีโอ หรือข้อความคำบรรยายของคุณไปขายต่อ ไปใช้อบรมโมเดล AI ของเราเอง หรือนำไปใช้ยิงโฆษณาโดยเด็ดขาด"
              : "We do not sell your personal data, use your uploaded media or subtitles to train proprietary AI models, or share your media for third-party advertising audiences."}
          </li>
          <li>
            {isThai
              ? "ไฟล์เสียงที่อัปโหลดเพื่อถอดเสียงจะถูกลบออกจาก Supabase Storage โดยอัตโนมัติทันทีเมื่อขั้นตอนการถอดเสียงเสร็จสิ้นหรือล้มเหลว"
              : "Temporary audio uploads in Supabase Storage are deleted automatically upon transcription completion or failure."}
          </li>
        </ul>
      </section>

      {/* 4. Lawful Bases */}
      <section style={sectionCardStyle}>
        <h2 style={sectionHeadingStyle}>
          {isThai
            ? "4. ฐานทางกฎหมายในการประมวลผลข้อมูล"
            : "4. Lawful Bases for Processing"}
        </h2>
        <ul style={listStyle}>
          <li>
            <strong>{isThai ? "การปฏิบัติตามสัญญา (Contractual Necessity):" : "Contractual Necessity:"}</strong>{" "}
            {isThai
              ? "เพื่อสร้างบัญชี จัดการเครดิต ประมวลผลไฟล์คำบรรยาย และดำเนินการชำระเงินตามที่คุณร้องขอ"
              : "To authenticate your account, manage credits, process requested subtitles, and complete purchases."}
          </li>
          <li>
            <strong>{isThai ? "ความยินยอม (Explicit Consent):" : "Consent:"}</strong>{" "}
            {isThai
              ? "ในกรณีที่มีการใช้ข้อมูลเสริมหรือการสื่อสารทางการตลาด ซึ่งคุณสามารถถอนความยินยอมได้ทุกเมื่อ"
              : "Where required for optional non-essential preferences or communications, which you may withdraw at any time."}
          </li>
          <li>
            <strong>{isThai ? "การปฏิบัติตามกฎหมาย (Legal Obligation):" : "Legal Obligation:"}</strong>{" "}
            {isThai
              ? "เพื่อเก็บรักษาหลักฐานทางบัญชี/ภาษี การป้องกันการฉ้อโกง และการปฏิบัติตามคำสั่งที่ชอบด้วยกฎหมาย"
              : "To retain accounting and payment records, prevent fraud, and comply with statutory obligations."}
          </li>
          <li>
            <strong>{isThai ? "ประโยชน์อันชอบธรรม (Legitimate Interests):" : "Legitimate Interests:"}</strong>{" "}
            {isThai
              ? "เพื่อรักษาความปลอดภัย ป้องกันการโจมตี API / การปั่นเครดิต และแก้ไขข้อผิดพลาดของระบบ"
              : "To protect service security, prevent abuse and rate-limit evasion, and maintain system reliability."}
          </li>
        </ul>
      </section>

      {/* 5. Sub-Processors */}
      <section style={sectionCardStyle}>
        <h2 style={sectionHeadingStyle}>
          {isThai
            ? "5. ผู้ประมวลผลข้อมูลภายนอก (Sub-Processors) และการโอนข้อมูลข้ามประเทศ"
            : "5. Third-Party Sub-Processors & International Transfers"}
        </h2>
        <p style={bodyTextStyle}>
          {isThai
            ? "เราใช้งานผู้ให้บริการโครงสร้างพื้นฐานและ AI ดังต่อไปนี้เท่าที่จำเป็นต่อการทำงานของระบบ ข้อมูลอาจถูกประมวลผลในภูมิภาคของเซิร์ฟเวอร์ผู้ให้บริการภายใต้มาตรการคุ้มครองตามกฎหมาย (เช่น Standard Contractual Clauses หรือมาตรการที่เทียบเท่า):"
            : "We rely on the following vetted third-party processors to operate the Service. Data may be transferred to and processed in the regions listed below under applicable contractual safeguards:"}
        </p>
        <div style={{ overflowX: "auto", marginTop: "12px" }}>
          <table
            style={{
              width: "100%",
              borderCollapse: "collapse",
              fontSize: "0.88rem",
              color: "var(--text-secondary)",
            }}
          >
            <thead>
              <tr style={{ borderBottom: "1px solid var(--border)", textAlign: "left" }}>
                <th style={{ padding: "10px 12px", color: "var(--text-primary)" }}>
                  {isThai ? "ผู้ให้บริการ" : "Provider"}
                </th>
                <th style={{ padding: "10px 12px", color: "var(--text-primary)" }}>
                  {isThai ? "วัตถุประสงค์" : "Purpose"}
                </th>
                <th style={{ padding: "10px 12px", color: "var(--text-primary)" }}>
                  {isThai ? "ภูมิภาคประมวลผล" : "Processing Region"}
                </th>
              </tr>
            </thead>
            <tbody>
              {[
                [
                  "Vercel Inc.",
                  isThai
                    ? "โฮสติ้งเว็บ, Edge Network และ Vercel Analytics / Speed Insights"
                    : "Web hosting, edge delivery, and aggregated performance telemetry",
                  "US / Global Edge",
                ],
                [
                  "Supabase, Inc.",
                  isThai
                    ? "ระบบยืนยันตัวตน (Auth), ฐานข้อมูล PostgreSQL และ Storage ส่วนตัว"
                    : "Authentication, PostgreSQL database, and private object storage",
                  "Tokyo (ap-northeast-1) / Global",
                ],
                [
                  "Replicate, Inc.",
                  isThai
                    ? "ประมวลผลถอดเสียงเป็นข้อความด้วยโมเดล AI Whisper"
                    : "AI speech-to-text transcription (Whisper)",
                  "United States",
                ],
                [
                  "Google LLC",
                  isThai
                    ? "การล็อกอินผ่าน Google OAuth และจัดแบ่งคำบรรยายผ่าน Google Gemini API"
                    : "Google OAuth sign-in and Google Gemini API subtitle formatting",
                  "United States / Global",
                ],
                [
                  "Stripe, Inc.",
                  isThai
                    ? "ประมวลผลการชำระเงินผ่านบัตรเครดิต/เดบิตและช่องทางสากล"
                    : "Card and international payment processing",
                  "United States / Global",
                ],
                [
                  "Opn Payments (Omise)",
                  isThai
                    ? "ประมวลผลการชำระเงินในประเทศไทย (PromptPay, TrueMoney, Mobile Banking)"
                    : "Thai local payment processing (PromptPay, TrueMoney, Mobile Banking)",
                  "Thailand / APAC",
                ],
                [
                  "NOWPayments",
                  isThai
                    ? "ประมวลผลการชำระเงินด้วยคริปโตเคอร์เรนซี"
                    : "Cryptocurrency payment processing",
                  "Global",
                ],
              ].map(([provider, purpose, region]) => (
                <tr key={provider} style={{ borderBottom: "1px solid var(--border)" }}>
                  <td style={{ padding: "10px 12px", fontWeight: 600, color: "var(--text-primary)" }}>
                    {provider}
                  </td>
                  <td style={{ padding: "10px 12px" }}>{purpose}</td>
                  <td style={{ padding: "10px 12px", whiteSpace: "nowrap" }}>{region}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 6. Cookies & GPC */}
      <section style={sectionCardStyle}>
        <h2 style={sectionHeadingStyle}>
          {isThai
            ? "6. คุกกี้ (Cookies), Local Storage และสัญญาณ Global Privacy Control"
            : "6. Cookies, Local Storage & Global Privacy Control"}
        </h2>
        <ul style={listStyle}>
          <li>
            <strong>{isThai ? "คุกกี้ที่จำเป็น (Strictly Necessary):" : "Strictly Necessary Cookies:"}</strong>{" "}
            {isThai
              ? "คุกกี้ session การล็อกอินของ Supabase Auth เพื่อรักษาสถานะการเข้าสู่ระบบของคุณอย่างปลอดภัย"
              : "Supabase Auth session cookies required solely to keep your account signed in securely."}
          </li>
          <li>
            <strong>{isThai ? "คุกกี้การตั้งค่าและการแนะนำ (Preferences & Referral):" : "Preference & Referral Cookies:"}</strong>{" "}
            {isThai
              ? "fastcaption-locale (จดจำภาษา TH/EN ที่คุณเลือก) และ ref_code (บันทึกโค้ดแนะนำจากลิงก์ Affiliate แบบ HttpOnly อายุจำกัด)"
              : "fastcaption-locale (remembers your TH/EN UI choice) and ref_code (records Affiliate referral attribution via HttpOnly cookie with bounded expiration)."}
          </li>
          <li>
            <strong>Global Privacy Control (GPC):</strong>{" "}
            {isThai
              ? "เราเคารพสัญญาณ Global Privacy Control (GPC) จากเบราว์เซอร์ โดยไม่ใช้คุกกี้โฆษณาติดตามข้ามเว็บไซต์ (Cross-site ad pixels)"
              : "We honor browser Global Privacy Control (GPC) signals and do not load third-party cross-site advertising pixels."}
          </li>
        </ul>
      </section>

      {/* 7. Retention */}
      <section style={sectionCardStyle}>
        <h2 style={sectionHeadingStyle}>
          {isThai ? "7. ระยะเวลาการจัดเก็บข้อมูล" : "7. Data Retention"}
        </h2>
        <ul style={listStyle}>
          <li>
            {isThai
              ? "ไฟล์เสียงชั่วคราว: ลบทันทีหลังถอดเสียงเสร็จหรือเกิดข้อผิดพลาด"
              : "Temporary audio uploads: deleted immediately once transcription completes or fails."}
          </li>
          <li>
            {isThai
              ? "ประวัติงานคำบรรยายและบัญชีผู้ใช้: เก็บไว้ตลอดระยะเวลาที่บัญชีของคุณยังเปิดใช้งานอยู่ หรือจนกว่าคุณจะลบรายการงานหรือขอลบบัญชี"
              : "Account profiles and subtitle job history: retained while your account remains active or until deleted by you."}
          </li>
          <li>
            {isThai
              ? "บันทึกธุรกรรมการชำระเงิน: เก็บไว้ 5–7 ปีตามข้อกำหนดทางบัญชีและภาษี โดยแยก/ลดทอนข้อมูลระบุตัวตนเมื่อมีการลบบัญชี"
              : "Payment & tax transaction logs: retained for 5–7 years as required by accounting laws, with personal identifiers decoupled upon account deletion."}
          </li>
        </ul>
      </section>

      {/* 8. Deletion */}
      <section style={sectionCardStyle}>
        <h2 style={sectionHeadingStyle}>
          {isThai ? "8. การลบงานและการลบบัญชีถาวร" : "8. Account & Data Deletion"}
        </h2>
        <p style={bodyTextStyle}>
          {isThai
            ? "คุณสามารถจัดการและลบข้อมูลของคุณได้ดังนี้:"
            : "You can remove your subtitle data or request full account erasure at any time:"}
        </p>
        <ul style={listStyle}>
          <li>
            <strong>{isThai ? "ลบงานคำบรรยายรายชิ้น:" : "Delete Individual Jobs:"}</strong>{" "}
            {isThai
              ? "สามารถกดลบงานและไฟล์ผลลัพธ์ได้โดยตรงจากหน้า Dashboard"
              : "Delete any transcription job and its stored outputs directly from your Dashboard."}
          </li>
          <li>
            <strong>{isThai ? "ลบบัญชีและข้อมูลทั้งหมด:" : "Full Account Deletion:"}</strong>{" "}
            {isThai
              ? `ส่งอีเมลคำขอจากอีเมลที่ลงทะเบียนมาที่ ${SUPPORT_EMAIL} เราจะดำเนินการลบข้อมูลบัญชี ประวัติงาน API Key คอมมิชชันที่ยังไม่ระบุตัวตน และข้อมูลบน Auth/Storage ให้แล้วเสร็จภายใน 15–30 วัน`
              : `Email ${SUPPORT_EMAIL} from your registered address. We will cascade deletion across database records, active sessions, authentication records, and remaining object storage within 15–30 days.`}
          </li>
        </ul>
      </section>

      {/* 9. Global Privacy Rights */}
      <section style={sectionCardStyle}>
        <h2 style={sectionHeadingStyle}>
          {isThai ? "9. สิทธิของเจ้าของข้อมูลส่วนบุคคล" : "9. Your Global Privacy Rights"}
        </h2>
        <p style={bodyTextStyle}>
          {isThai
            ? `ภายใต้ PDPA, GDPR, CCPA/CPRA, LGPD และกฎหมายที่เกี่ยวข้อง คุณมีสิทธิขอเข้าถึงและขอรับสำเนาข้อมูลในรูปแบบอิเล็กทรอนิกส์ (JSON) ขอแก้ไขให้ถูกต้อง ขอลบหรือทำลาย ขอระงับหรือคัดค้านการประมวลผล ถอนความยินยอม รวมถึงร้องเรียนต่อหน่วยงานคุ้มครองข้อมูลส่วนบุคคล (เช่น สคส. ในประเทศไทย) โดยติดต่อเราได้ที่ ${SUPPORT_EMAIL}`
            : `Depending on your location (Thailand PDPA, EU/UK GDPR, CCPA/CPRA and US state laws, LGPD, PIPEDA), you have the right to request access and machine-readable JSON portability, rectification, erasure, restriction or objection to processing, withdrawal of consent, and to appeal a denied request or lodge a complaint with your local data protection authority by contacting ${SUPPORT_EMAIL}.`}
        </p>
      </section>

      {/* 10. Children & Updates */}
      <section style={sectionCardStyle}>
        <h2 style={sectionHeadingStyle}>
          {isThai
            ? "10. ความเป็นส่วนตัวของเด็กและการเปลี่ยนแปลงนโยบาย"
            : "10. Children's Privacy & Policy Updates"}
        </h2>
        <p style={bodyTextStyle}>
          {isThai
            ? `บริการนี้ไม่ได้มุ่งเป้าให้เด็กอายุต่ำกว่า 13 ปี (หรืออายุขั้นต่ำตามกฎหมายในประเทศของคุณ เช่น 13–16 ปี) ใช้งานโดยไม่ได้รับความยินยอมจากผู้ปกครอง หากเราทราบว่ามีการเก็บข้อมูลของเด็กโดยไม่ได้รับอนุญาต เราจะลบข้อมูลนั้นโดยเร็ว หากมีการเปลี่ยนแปลงสำคัญในนโยบายนี้ เราจะอัปเดตวันที่ด้านบนและแจ้งให้ทราบผ่านหน้าเว็บไซต์หรืออีเมล ติดต่อ: ${SUPPORT_EMAIL}`
            : `The Service is not directed to children under 13 (or 13–16 where required by local digital consent laws) without verifiable parental or guardian consent. If we learn personal data was collected from a child without proper authorization, we will delete it promptly. Material changes to this policy will update the Effective Date above and be announced on the site or by email. Contact: ${SUPPORT_EMAIL}.`}
        </p>
        <p style={{ ...bodyTextStyle, marginBottom: 0 }}>
          {isThai ? "ช่องทางติดต่อเพิ่มเติม: " : "Additional support channels: "}
          <Link href="/contact" style={{ color: "var(--accent-light)" }}>
            {isThai ? "หน้าติดต่อเรา (/contact)" : "Contact Form (/contact)"}
          </Link>
          {" · "}
          <a href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-light)" }}>
            Telegram @{TELEGRAM_HANDLE}
          </a>
          {" · "}
          <a href={WHATSAPP_URL} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-light)" }}>
            WhatsApp {WHATSAPP_DISPLAY}
          </a>
          {" · "}
          <a href={X_URL} target="_blank" rel="noopener noreferrer" style={{ color: "var(--accent-light)" }}>
            X @{X_HANDLE}
          </a>
        </p>
      </section>
    </main>
  );
}

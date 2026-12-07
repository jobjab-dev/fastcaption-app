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

export function TermsContent() {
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
            {isThai ? "ข้อกำหนดการใช้งาน" : "Terms of Service"}
          </span>
          <span style={{ marginLeft: "auto" }}>
            <Link href="/privacy" style={{ color: "var(--accent-light)", textDecoration: "none" }}>
              {isThai ? "อ่านนโยบายความเป็นส่วนตัว →" : "Read Privacy Policy →"}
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
          {isThai ? "ข้อกำหนดและเงื่อนไขการใช้งาน (Terms of Service)" : "Terms of Service"}
        </h1>
        <p style={{ color: "var(--text-muted)", fontSize: "0.88rem", margin: 0 }}>
          {isThai
            ? `วันที่มีผลบังคับใช้ / อัปเดตล่าสุด: ${EFFECTIVE_DATE_TH}`
            : `Effective Date / Last Updated: ${EFFECTIVE_DATE_EN}`}
        </p>
      </div>

      {/* 1. Eligibility & Accounts */}
      <section style={sectionCardStyle}>
        <h2 style={sectionHeadingStyle}>
          {isThai
            ? "1. การยอมรับเงื่อนไขและคุณสมบัติผู้ใช้งาน"
            : "1. Acceptance, Eligibility & Accounts"}
        </h2>
        <p style={bodyTextStyle}>
          {isThai
            ? "ยินดีต้อนรับสู่ FastCaption (https://fastcaption.app) การเข้าถึงหรือใช้งานเว็บไซต์ แอปพลิเคชัน หรือ API ของเรา (\"บริการ\") ถือว่าคุณตกลงผูกพันตามข้อกำหนดฉบับนี้"
            : "Welcome to FastCaption (https://fastcaption.app). By accessing or using our website, Studio editor, or APIs (the \"Service\"), you agree to these Terms of Service."}
        </p>
        <ul style={listStyle}>
          <li>
            {isThai
              ? "คุณต้องมีอายุอย่างน้อย 18 ปีบริบูรณ์ หรือมีอายุ 13 ปีขึ้นไปโดยได้รับความยินยอมจากบิดามารดาหรือผู้ปกครองตามกฎหมาย"
              : "You must be at least 18 years old, or at least 13 years old (or local age of digital consent) with parent or legal guardian consent."}
          </li>
          <li>
            {isThai
              ? "คุณมีหน้าที่รักษาความปลอดภัยของบัญชี Google/อีเมล และ API Key ของตนเอง และรับผิดชอบต่อกิจกรรมทั้งหมดที่เกิดขึ้นภายใต้บัญชีหรือ API Key นั้น"
              : "You are responsible for safeguarding your login credentials and developer API keys, and for all activity performed under your account."}
          </li>
        </ul>
      </section>

      {/* 2. Service & Credits */}
      <section style={sectionCardStyle}>
        <h2 style={sectionHeadingStyle}>
          {isThai ? "2. บริการและระบบเครดิต" : "2. Service Description & Credit System"}
        </h2>
        <ul style={listStyle}>
          <li>
            {isThai
              ? "FastCaption ให้บริการถอดเสียงและสร้างคำบรรยายด้วย AI (รูปแบบ JSON, SRT, VTT, ASS, TXT) หน้าตัดต่อคำบรรยาย/วิดีโอในเบราว์เซอร์ (/editor) และบริการ REST API (/api/v1)"
              : "FastCaption provides AI speech-to-text transcription (JSON, SRT, VTT, ASS, TXT), an in-browser subtitle and video studio (/editor), and REST API endpoints (/api/v1)."}
          </li>
          <li>
            {isThai
              ? "การถอดเสียงด้วย AI ทำงานในระบบเติมเครดิต (Pay-as-you-go) โดยคิดเครดิตตามความยาวของไฟล์เสียง/วิดีโอจริง (บัญชีใหม่ที่ยืนยันตัวตนแล้วอาจได้รับเครดิตทดลองใช้ฟรี 5,000 เครดิตตามเงื่อนไขโปรโมชัน ณ ขณะนั้น)"
              : "AI transcription uses pay-as-you-go credits deducted based on actual media duration. Verified new accounts may receive 5,000 starter credits subject to current promotional terms."}
          </li>
          <li>
            {isThai
              ? "เครดิตใช้ได้เฉพาะภายในบัญชีของคุณ ไม่สามารถโอนย้ายหรือแลกเปลี่ยนเป็นเงินสดได้"
              : "Credits apply solely to your account and have no cash value and are non-transferable."}
          </li>
        </ul>
      </section>

      {/* 3. Billing & Refunds */}
      <section style={sectionCardStyle}>
        <h2 style={sectionHeadingStyle}>
          {isThai
            ? "3. การชำระเงินและการคืนเงิน / คืนเครดิต"
            : "3. Payments, Pricing & Refunds"}
        </h2>
        <ul style={listStyle}>
          <li>
            {isThai
              ? "ราคาแพ็กเกจแสดงเป็นสกุลเงินบาท (THB) หรือดอลลาร์สหรัฐ (USD) ตามหน้า Pricing และการชำระเงินดำเนินการผ่าน Stripe, Opn Payments (Omise) หรือ NOWPayments (Cryptocurrency)"
              : "Credit packages are priced as shown on the Pricing page and processed securely via Stripe, Opn Payments (Omise), or NOWPayments."}
          </li>
          <li>
            {isThai
              ? "คืนเครดิตอัตโนมัติ: หากงานถอดเสียงด้วย AI ล้มเหลวจากข้อผิดพลาดฝั่งระบบ ระบบจะคืนเครดิตของงานนั้นกลับเข้าบัญชีคุณโดยอัตโนมัติ"
              : "Automatic credit refund: If an AI transcription job fails due to a system error, deducted credits for that job are automatically refunded to your balance."}
          </li>
          <li>
            {isThai
              ? `คำขอคืนเงิน: เครดิตที่ถูกใช้งานไปแล้วไม่สามารถขอคืนเป็นเงินได้ ยกเว้นกรณีถูกเรียกเก็บเงินซ้ำซ้อนหรือผิดพลาดทางเทคนิค หรือกรณีที่กฎหมายคุ้มครองผู้บริโภคกำหนด โดยติดต่อได้ที่ ${SUPPORT_EMAIL} ภายใน 14 วันนับจากวันที่ทำรายการ`
              : `Refund requests: Purchased credits that have already been consumed are non-refundable except in cases of duplicate billing, technical error, or where required by mandatory consumer protection law. Contact ${SUPPORT_EMAIL} within 14 days of the charge.`}
          </li>
        </ul>
      </section>

      {/* 4. Affiliate */}
      <section style={sectionCardStyle}>
        <h2 style={sectionHeadingStyle}>
          {isThai ? "4. เงื่อนไขโปรแกรม Affiliate" : "4. Affiliate Program"}
        </h2>
        <p style={bodyTextStyle}>
          {isThai
            ? "ผู้เข้าร่วมโปรแกรม Affiliate ต้องแนะนำผู้ใช้ใหม่อย่างสุจริต ห้ามใช้ลิงก์แนะนำเพื่อสมัครบัญชีของตนเอง (Self-referral) ห้ามทำสแปม หรือโฆษณาที่ทำให้เข้าใจผิด ระบบขอสงวนสิทธิ์ระงับหรือปฏิเสธการจ่ายค่าคอมมิชชันหากตรวจพบการทุจริต"
            : "Affiliate partners may only promote the Service lawfully. Self-referrals, spam, automated click/signup farming, or deceptive marketing are prohibited and may result in forfeiture of commissions and account suspension."}
        </p>
      </section>

      {/* 5. Acceptable Use */}
      <section style={sectionCardStyle}>
        <h2 style={sectionHeadingStyle}>
          {isThai
            ? "5. ข้อกำหนดการใช้งานที่เหมาะสม (Acceptable Use)"
            : "5. Acceptable Use & Security"}
        </h2>
        <p style={bodyTextStyle}>
          {isThai ? "คุณตกลงที่จะไม่กระทำการดังต่อไปนี้:" : "You agree not to:"}
        </p>
        <ul style={listStyle}>
          <li>
            {isThai
              ? "เจาะระบบ ทดสอบช่องโหว่โดยไม่ได้รับอนุญาต หลีกเลี่ยงระบบจำกัดสิทธิ์/Rate Limit ยิงคำขอที่ตั้งใจเข้าถึงเครือข่ายภายใน (SSRF) หรือปลอมแปลง webhook"
              : "Probe, overload, reverse-engineer, bypass security or rate limits, submit internal-network SSRF targets, or spoof payment/webhook payloads."}
          </li>
          <li>
            {isThai
              ? "สร้างหลายบัญชีเพื่อฟาร์มเครดิตฟรีหรือหลีกเลี่ยงการระงับบัญชี"
              : "Create multiple accounts to farm promotional free credits or evade suspension."}
          </li>
          <li>
            {isThai
              ? "อัปโหลดเนื้อหาที่ผิดกฎหมาย ละเมิดลิขสิทธิ์โดยไม่ได้รับอนุญาต ล่วงละเมิดผู้อื่น หรือมีมัลแวร์"
              : "Upload unlawful, copyright-infringing, abusive, non-consensual, or malicious content."}
          </li>
        </ul>
      </section>

      {/* 6. IP & Content */}
      <section style={sectionCardStyle}>
        <h2 style={sectionHeadingStyle}>
          {isThai
            ? "6. ทรัพย์สินทางปัญญาและกรรมสิทธิ์ในเนื้อหาของคุณ"
            : "6. Intellectual Property & Your Content"}
        </h2>
        <ul style={listStyle}>
          <li>
            {isThai
              ? "ซอร์สโค้ด อินเทอร์เฟซ โลโก้ และเอกสารของ FastCaption เป็นทรัพย์สินของเรา"
              : "FastCaption retains all rights, title, and interest in the platform software, design, trademarks, and documentation."}
          </li>
          <li>
            {isThai
              ? "คุณยังคงเป็นเจ้าของกรรมสิทธิ์ 100% ในไฟล์เสียง วิดีโอ และไฟล์คำบรรยายทั้งหมดที่คุณอัปโหลดหรือส่งออก คุณเพียงให้สิทธิ์แบบจำกัดแก่เราในการประมวลผลไฟล์เหล่านั้นเพื่อให้บริการแก่คุณตามคำสั่งเท่านั้น"
              : "You retain 100% ownership of your uploaded audio, video, and exported subtitles (\"User Content\"). You grant us only a limited, non-exclusive license to host and process your files solely to provide the Service to you."}
          </li>
        </ul>
      </section>

      {/* 7. AI Disclaimer */}
      <section style={sectionCardStyle}>
        <h2 style={sectionHeadingStyle}>
          {isThai
            ? "7. ข้อจำกัดความรับผิดด้านผลลัพธ์ AI และการให้บริการ"
            : "7. AI Accuracy & Limitation of Liability"}
        </h2>
        <ul style={listStyle}>
          <li>
            {isThai
              ? "ข้อความและเวลาคำบรรยายที่สร้างจาก AI อาจมีความคลาดเคลื่อนในบางคำหรือบริบท โปรดตรวจสอบและแก้ไขคำบรรยายใน Studio ก่อนเผยแพร่จริง"
              : "AI-generated transcriptions and timestamps may contain inaccuracies. You are responsible for reviewing subtitles before publishing."}
          </li>
          <li>
            {isThai
              ? "บริการนี้จัดให้ \"ตามสภาพที่เป็นอยู่ (AS IS)\" เท่าที่กฎหมายอนุญาต เราไม่รับผิดต่อความเสียหายทางอ้อม การสูญหายของรายได้ หรือเหตุสุดวิสัยของโครงสร้างพื้นฐานภายนอก โดยไม่จำกัดสิทธิ์ผู้บริโภคที่กฎหมายบังคับคุ้มครองไว้"
              : "To the maximum extent permitted by law, the Service is provided \"AS IS\" and \"AS AVAILABLE\" without warranties of uninterrupted operation, and nothing herein limits liability where exclusion is prohibited by applicable consumer law."}
          </li>
        </ul>
      </section>

      {/* 8. Privacy, Termination & Law */}
      <section style={sectionCardStyle}>
        <h2 style={sectionHeadingStyle}>
          {isThai
            ? "8. ความเป็นส่วนตัว การยุติการใช้งาน และกฎหมายที่ใช้บังคับ"
            : "8. Privacy, Termination, Governing Law & Contact"}
        </h2>
        <ul style={listStyle}>
          <li>
            {isThai ? "การประมวลผลข้อมูลส่วนบุคคลเป็นไปตาม " : "Personal data handling is governed by our "}
            <Link href="/privacy" style={{ color: "var(--accent-light)" }}>
              {isThai ? "นโยบายความเป็นส่วนตัว (Privacy Policy)" : "Privacy Policy"}
            </Link>
            .
          </li>
          <li>
            {isThai
              ? `คุณสามารถขอลบบัญชีได้ทุกเมื่อ และเราอาจระงับบัญชีที่ละเมิดข้อกำหนดนี้อย่างร้ายแรงหรือก่อความเสี่ยงด้านความปลอดภัย`
              : "You may request account deletion at any time. We may suspend accounts that materially violate these Terms or pose security risks."}
          </li>
          <li>
            {isThai
              ? "ข้อกำหนดนี้อยู่ภายใต้กฎหมายของประเทศไทย โดยไม่ลิดรอนสิทธิคุ้มครองผู้บริโภคภาคบังคับตามกฎหมายในประเทศที่คุณพำนักอาศัย"
              : "These Terms are governed by the laws of Thailand, without overriding mandatory consumer protections in your country of residence."}
          </li>
          <li>
            <strong>{isThai ? "ติดต่อเรา:" : "Contact:"}</strong>{" "}
            <a href={`mailto:${SUPPORT_EMAIL}`} style={{ color: "var(--accent-light)" }}>
              {SUPPORT_EMAIL}
            </a>
            {" · "}
            <Link href="/contact" style={{ color: "var(--accent-light)" }}>
              {isThai ? "แบบฟอร์มติดต่อ" : "Contact Form"}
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
          </li>
        </ul>
      </section>
    </main>
  );
}

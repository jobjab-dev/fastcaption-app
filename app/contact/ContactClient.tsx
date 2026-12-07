"use client";

import { useState, useEffect, type FormEvent } from "react";
import Link from "next/link";
import { useLocale } from "@/app/components/LocaleProvider";
import { createSupabaseBrowserClient } from "@/app/lib/supabase/client";
import {
  SUPPORT_EMAIL,
  TELEGRAM_HANDLE,
  TELEGRAM_URL,
  WHATSAPP_DISPLAY,
  WHATSAPP_NUMBER,
  WHATSAPP_URL,
  X_HANDLE,
  X_URL,
  type ContactTopic,
} from "@/app/lib/contact";
import {
  AlertIcon,
  ArrowRightIcon,
  CheckCircleIcon,
  CheckIcon,
  ClockIcon,
  CopyIcon,
  ExternalLinkIcon,
  MailIcon,
  MessageCircleIcon,
  SendIcon,
  XBrandIcon,
} from "@/app/components/Icons";

interface TopicOption {
  value: ContactTopic;
  en: string;
  th: string;
}

const TOPICS: TopicOption[] = [
  { value: "billing", en: "Billing & Credits", th: "การชำระเงินและเครดิต" },
  { value: "bug", en: "Bug Report", th: "แจ้งปัญหาการใช้งาน" },
  { value: "api", en: "API & Integration", th: "API และการเชื่อมต่อ" },
  { value: "general", en: "General Inquiry", th: "สอบถามทั่วไป" },
];

export default function ContactClient() {
  const { isThai } = useLocale();

  const [topic, setTopic] = useState<ContactTopic>("general");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [jobId, setJobId] = useState("");
  const [message, setMessage] = useState("");
  const [website, setWebsite] = useState(""); // honeypot

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [ticketId, setTicketId] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<"email" | "whatsapp" | null>(null);

  useEffect(() => {
    const supabase = createSupabaseBrowserClient();
    if (!supabase) return;
    let active = true;
    supabase.auth
      .getUser()
      .then(({ data }) => {
        if (!active || !data.user) return;
        const userEmail = data.user.email || "";
        const meta = data.user.user_metadata as Record<string, unknown> | undefined;
        const userName =
          (typeof meta?.full_name === "string" && meta.full_name) ||
          (typeof meta?.name === "string" && meta.name) ||
          "";
        setEmail((prev) => prev || userEmail);
        setName((prev) => prev || userName);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const handleCopy = async (text: string, key: "email" | "whatsapp") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => {
        setCopiedKey((current) => (current === key ? null : current));
      }, 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError("");
    setTicketId(null);

    if (name.trim().length < 1) {
      setError(isThai ? "กรุณากรอกชื่อของคุณ" : "Please enter your name.");
      return;
    }
    if (!email.trim()) {
      setError(isThai ? "กรุณากรอกอีเมลของคุณ" : "Please enter your email address.");
      return;
    }
    if (message.trim().length < 10) {
      setError(
        isThai
          ? "กรุณากรอกรายละเอียดอย่างน้อย 10 ตัวอักษร"
          : "Please enter at least 10 characters in your message."
      );
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          topic,
          name: name.trim(),
          email: email.trim(),
          jobId: jobId.trim() || undefined,
          message: message.trim(),
          website,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(
          data.error ||
            (isThai
              ? "ไม่สามารถส่งข้อความได้ กรุณาลองใหม่อีกครั้ง"
              : "Could not send message. Please try again.")
        );
      }
      setTicketId(data.id || "received");
      setMessage("");
      setJobId("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isThai
            ? "เกิดข้อผิดพลาดในการส่งข้อความ"
            : "Failed to submit your message."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main
      style={{
        maxWidth: "1080px",
        margin: "0 auto",
        padding: "48px 20px 80px",
        width: "100%",
      }}
    >
      <style>{`
        .contact-grid {
          display: grid;
          grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr);
          gap: 24px;
          align-items: start;
        }
        @media (max-width: 860px) {
          .contact-grid {
            grid-template-columns: 1fr;
          }
        }
      `}</style>

      {/* Header */}
      <header style={{ marginBottom: "36px" }}>
        <div
          style={{
            fontSize: "0.78rem",
            fontWeight: 600,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
            color: "var(--accent-light)",
            marginBottom: "10px",
          }}
        >
          {isThai ? "ติดต่อทีมงานและซัพพอร์ต" : "Contact & Support"}
        </div>
        <h1
          style={{
            fontSize: "clamp(1.75rem, 3.2vw, 2.35rem)",
            fontWeight: 700,
            color: "var(--text-primary)",
            letterSpacing: "-0.02em",
            lineHeight: 1.2,
            marginBottom: "12px",
          }}
        >
          {isThai ? "มีคำถามหรือต้องการความช่วยเหลือ?" : "How can we help you?"}
        </h1>
        <p
          style={{
            color: "var(--text-secondary)",
            fontSize: "0.98rem",
            lineHeight: 1.65,
            maxWidth: "640px",
            margin: 0,
          }}
        >
          {isThai
            ? "ติดต่อทีม FastCaption ได้โดยตรงผ่านช่องทางที่สะดวก หรือส่งข้อความผ่านแบบฟอร์มด้านขวาเพื่อเปิด Ticket กับทีมงาน"
            : "Reach the FastCaption team directly on your preferred channel, or submit a support ticket using the form."}
        </p>
      </header>

      <div className="contact-grid">
        {/* Left Column: Direct Channels + Meta */}
        <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
          {/* Email */}
          <div className="card" style={{ padding: "18px 20px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", minWidth: 0 }}>
                <div
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "var(--radius)",
                    background: "var(--surface-2)",
                    border: "1px solid var(--border)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "var(--accent-light)",
                    flexShrink: 0,
                  }}
                >
                  <MailIcon size={18} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginBottom: "2px" }}>
                    {isThai ? "อีเมลซัพพอร์ต (หลัก)" : "Support Email"}
                  </div>
                  <a
                    href={`mailto:${SUPPORT_EMAIL}`}
                    style={{
                      color: "var(--text-primary)",
                      fontWeight: 600,
                      fontSize: "0.95rem",
                      textDecoration: "none",
                      fontFamily: "var(--font-mono)",
                      wordBreak: "break-all",
                    }}
                  >
                    {SUPPORT_EMAIL}
                  </a>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: "4px" }}>
                    {isThai
                      ? "สำหรับบิลลิ่ง ใบเสร็จ ขอคืนเงิน และคำขอทางกฎหมาย"
                      : "Best for billing, receipts, refunds, and privacy requests."}
                  </div>
                </div>
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => handleCopy(SUPPORT_EMAIL, "email")}
                aria-label="Copy support email"
                style={{
                  padding: "6px 10px",
                  fontSize: "0.78rem",
                  flexShrink: 0,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                }}
              >
                {copiedKey === "email" ? (
                  <>
                    <CheckIcon size={14} />
                    <span>{isThai ? "คัดลอกแล้ว" : "Copied"}</span>
                  </>
                ) : (
                  <>
                    <CopyIcon size={14} />
                    <span>{isThai ? "คัดลอก" : "Copy"}</span>
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Telegram */}
          <div className="card" style={{ padding: "18px 20px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", minWidth: 0 }}>
                <div
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "var(--radius)",
                    background: "var(--surface-2)",
                    border: "1px solid var(--border)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "var(--accent-light)",
                    flexShrink: 0,
                  }}
                >
                  <SendIcon size={17} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginBottom: "2px" }}>
                    Telegram
                  </div>
                  <a
                    href={TELEGRAM_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      color: "var(--text-primary)",
                      fontWeight: 600,
                      fontSize: "0.95rem",
                      textDecoration: "none",
                      fontFamily: "var(--font-mono)",
                    }}
                  >
                    @{TELEGRAM_HANDLE}
                  </a>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: "4px" }}>
                    {isThai
                      ? "แชทสอบถามด่วนและอัปเดตงานแบบเรียลไทม์"
                      : "Fast direct messaging for quick questions and updates."}
                  </div>
                </div>
              </div>
              <a
                href={TELEGRAM_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary"
                style={{
                  padding: "6px 10px",
                  fontSize: "0.78rem",
                  flexShrink: 0,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  textDecoration: "none",
                }}
              >
                <span>{isThai ? "เปิดแชท" : "Open"}</span>
                <ExternalLinkIcon size={13} />
              </a>
            </div>
          </div>

          {/* WhatsApp */}
          <div className="card" style={{ padding: "18px 20px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", minWidth: 0 }}>
                <div
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "var(--radius)",
                    background: "var(--surface-2)",
                    border: "1px solid var(--border)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "var(--accent-light)",
                    flexShrink: 0,
                  }}
                >
                  <MessageCircleIcon size={18} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginBottom: "2px" }}>
                    WhatsApp
                  </div>
                  <a
                    href={WHATSAPP_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      color: "var(--text-primary)",
                      fontWeight: 600,
                      fontSize: "0.95rem",
                      textDecoration: "none",
                      fontFamily: "var(--font-mono)",
                    }}
                  >
                    {WHATSAPP_DISPLAY}
                  </a>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: "4px" }}>
                    {isThai
                      ? "ติดต่อผ่าน WhatsApp สำหรับลูกค้าทั่วโลก"
                      : "Direct WhatsApp support for international creators."}
                  </div>
                </div>
              </div>
              <div style={{ display: "flex", gap: "6px", flexShrink: 0 }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => handleCopy(WHATSAPP_NUMBER, "whatsapp")}
                  aria-label="Copy WhatsApp number"
                  style={{
                    padding: "6px 9px",
                    fontSize: "0.78rem",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "5px",
                  }}
                >
                  {copiedKey === "whatsapp" ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
                </button>
                <a
                  href={WHATSAPP_URL}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn btn-secondary"
                  style={{
                    padding: "6px 10px",
                    fontSize: "0.78rem",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    textDecoration: "none",
                  }}
                >
                  <span>{isThai ? "แชท" : "Chat"}</span>
                  <ExternalLinkIcon size={13} />
                </a>
              </div>
            </div>
          </div>

          {/* X (Twitter) */}
          <div className="card" style={{ padding: "18px 20px" }}>
            <div
              style={{
                display: "flex",
                alignItems: "flex-start",
                justifyContent: "space-between",
                gap: "12px",
              }}
            >
              <div style={{ display: "flex", gap: "12px", alignItems: "flex-start", minWidth: 0 }}>
                <div
                  style={{
                    width: "36px",
                    height: "36px",
                    borderRadius: "var(--radius)",
                    background: "var(--surface-2)",
                    border: "1px solid var(--border)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    color: "var(--accent-light)",
                    flexShrink: 0,
                  }}
                >
                  <XBrandIcon size={16} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginBottom: "2px" }}>
                    X (Twitter)
                  </div>
                  <a
                    href={X_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      color: "var(--text-primary)",
                      fontWeight: 600,
                      fontSize: "0.95rem",
                      textDecoration: "none",
                      fontFamily: "var(--font-mono)",
                    }}
                  >
                    @{X_HANDLE}
                  </a>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: "4px" }}>
                    {isThai
                      ? "ติดตามอัปเดตฟีเจอร์และทัก DM ได้โดยตรง"
                      : "Product updates, announcements, and direct messages."}
                  </div>
                </div>
              </div>
              <a
                href={X_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-secondary"
                style={{
                  padding: "6px 10px",
                  fontSize: "0.78rem",
                  flexShrink: 0,
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  textDecoration: "none",
                }}
              >
                <span>{isThai ? "โปรไฟล์" : "Profile"}</span>
                <ExternalLinkIcon size={13} />
              </a>
            </div>
          </div>

          {/* Response Time & Quick Links */}
          <div
            className="card"
            style={{
              padding: "16px 20px",
              background: "var(--surface)",
              display: "flex",
              flexDirection: "column",
              gap: "12px",
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                fontSize: "0.84rem",
                color: "var(--text-secondary)",
              }}
            >
              <ClockIcon size={15} style={{ color: "var(--accent-light)" }} />
              <span>
                {isThai
                  ? "เวลาตอบกลับโดยเฉลี่ย: ภายใน 24 ชั่วโมง · GMT+7"
                  : "Typical response time: Within 24 hours · GMT+7"}
              </span>
            </div>
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                gap: "14px",
                paddingTop: "10px",
                borderTop: "1px solid var(--border)",
                fontSize: "0.84rem",
              }}
            >
              <Link
                href="/#faq"
                style={{
                  color: "var(--accent-light)",
                  textDecoration: "none",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                }}
              >
                <span>{isThai ? "คำถามที่พบบ่อย (FAQ)" : "Read FAQ"}</span>
                <ArrowRightIcon size={14} />
              </Link>
              <Link
                href="/api-docs"
                style={{
                  color: "var(--accent-light)",
                  textDecoration: "none",
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                }}
              >
                <span>{isThai ? "เอกสาร API" : "API Documentation"}</span>
                <ArrowRightIcon size={14} />
              </Link>
            </div>
          </div>
        </div>

        {/* Right Column: Support Ticket Form */}
        <div className="card" style={{ padding: "28px" }}>
          <h2
            style={{
              fontSize: "1.15rem",
              fontWeight: 700,
              color: "var(--text-primary)",
              marginBottom: "6px",
            }}
          >
            {isThai ? "ส่งข้อความถึงทีมงาน" : "Send a Support Message"}
          </h2>
          <p
            style={{
              fontSize: "0.86rem",
              color: "var(--text-muted)",
              marginBottom: "22px",
              lineHeight: 1.55,
            }}
          >
            {isThai
              ? "ข้อความจะถูกบันทึกลงระบบซัพพอร์ตโดยตรงและทีมงานจะตอบกลับไปยังอีเมลที่คุณระบุ"
              : "Messages go straight to our support inbox and we reply directly to your email."}
          </p>

          {ticketId ? (
            <div className="alert alert-success" style={{ padding: "18px 20px" }}>
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "8px",
                  fontWeight: 700,
                  marginBottom: "6px",
                }}
              >
                <CheckCircleIcon size={18} />
                <span>
                  {isThai ? "ส่งข้อความเรียบร้อยแล้ว" : "Message sent successfully"}
                </span>
              </div>
              <p style={{ fontSize: "0.88rem", margin: "0 0 10px", lineHeight: 1.6 }}>
                {isThai
                  ? "ทีมงานได้รับข้อความของคุณแล้ว และจะตอบกลับภายใน 24 ชั่วโมง"
                  : "We have received your message and will reply to your email within 24 hours."}
              </p>
              <div
                style={{
                  fontSize: "0.78rem",
                  fontFamily: "var(--font-mono)",
                  color: "var(--text-secondary)",
                  marginBottom: "14px",
                }}
              >
                Ticket ID: {ticketId}
              </div>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setTicketId(null)}
                style={{ fontSize: "0.84rem" }}
              >
                {isThai ? "ส่งข้อความเพิ่มเติม" : "Send another message"}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              {/* Hidden Honeypot */}
              <div
                aria-hidden="true"
                style={{
                  position: "absolute",
                  left: "-9999px",
                  width: "1px",
                  height: "1px",
                  overflow: "hidden",
                }}
              >
                <label htmlFor="contact-website">Website</label>
                <input
                  id="contact-website"
                  name="website"
                  type="text"
                  tabIndex={-1}
                  autoComplete="off"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                />
              </div>

              {/* Topic Selector */}
              <div>
                <label className="form-label">
                  {isThai ? "หัวข้อที่ติดต่อ" : "Topic"}
                </label>
                <div style={{ display: "flex", flexWrap: "wrap", gap: "8px" }}>
                  {TOPICS.map((t) => {
                    const active = topic === t.value;
                    return (
                      <button
                        key={t.value}
                        type="button"
                        onClick={() => setTopic(t.value)}
                        style={{
                          padding: "8px 14px",
                          borderRadius: "var(--radius)",
                          fontSize: "0.84rem",
                          fontWeight: active ? 600 : 500,
                          cursor: "pointer",
                          border: active
                            ? "1px solid var(--accent)"
                            : "1px solid var(--border)",
                          background: active ? "var(--accent-subtle)" : "var(--surface-2)",
                          color: active ? "var(--accent-light)" : "var(--text-secondary)",
                          transition: "border-color 0.15s ease, background 0.15s ease",
                        }}
                      >
                        {isThai ? t.th : t.en}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Name & Email */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
                  gap: "14px",
                }}
              >
                <div>
                  <label className="form-label" htmlFor="contact-name">
                    {isThai ? "ชื่อของคุณ" : "Your Name"}
                  </label>
                  <input
                    id="contact-name"
                    className="input"
                    type="text"
                    required
                    maxLength={100}
                    placeholder={isThai ? "เช่น สมชาย" : "e.g. Alex Chen"}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                  />
                </div>
                <div>
                  <label className="form-label" htmlFor="contact-email">
                    {isThai ? "อีเมลสำหรับตอบกลับ" : "Email Address"}
                  </label>
                  <input
                    id="contact-email"
                    className="input"
                    type="email"
                    required
                    maxLength={200}
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>

              {/* Optional Job ID */}
              <div>
                <label className="form-label" htmlFor="contact-job-id">
                  {isThai ? "รหัสงาน / Job ID (ไม่บังคับ)" : "Job ID (Optional)"}
                </label>
                <input
                  id="contact-job-id"
                  className="input"
                  type="text"
                  maxLength={64}
                  placeholder={isThai ? "เช่น cmx7..." : "e.g. cmx7..."}
                  value={jobId}
                  onChange={(e) => setJobId(e.target.value)}
                  style={{ fontFamily: "var(--font-mono)", fontSize: "0.88rem" }}
                />
              </div>

              {/* Message */}
              <div>
                <div
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    marginBottom: "6px",
                  }}
                >
                  <label className="form-label" htmlFor="contact-message" style={{ marginBottom: 0 }}>
                    {isThai ? "รายละเอียดข้อความ" : "Message"}
                  </label>
                  <span
                    style={{
                      fontSize: "0.75rem",
                      fontFamily: "var(--font-mono)",
                      color: "var(--text-muted)",
                    }}
                  >
                    {message.length} / 3000
                  </span>
                </div>
                <textarea
                  id="contact-message"
                  className="input"
                  required
                  minLength={10}
                  maxLength={3000}
                  rows={5}
                  placeholder={
                    isThai
                      ? "อธิบายปัญหา คำถาม หรือรายละเอียดที่ต้องการให้ทีมงานช่วย..."
                      : "Describe your question, billing issue, or bug details..."
                  }
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  style={{ resize: "vertical", minHeight: "120px", lineHeight: 1.6 }}
                />
              </div>

              {error && (
                <div
                  className="alert alert-error"
                  style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.88rem" }}
                >
                  <AlertIcon size={16} />
                  <span>{error}</span>
                </div>
              )}

              <button
                type="submit"
                className="btn btn-primary btn-lg"
                disabled={submitting}
                style={{ width: "100%", display: "inline-flex", alignItems: "center", justifyContent: "center", gap: "8px" }}
              >
                {submitting ? (
                  <>
                    <span className="spinner" />
                    <span>{isThai ? "กำลังส่ง..." : "Sending..."}</span>
                  </>
                ) : (
                  <>
                    <SendIcon size={16} />
                    <span>{isThai ? "ส่งข้อความ" : "Send Message"}</span>
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </main>
  );
}

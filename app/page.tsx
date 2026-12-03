"use client";

import Link from "next/link";
import { useLocale } from "./components/LocaleProvider";
import { OutputCarousel } from "./components/OutputCarousel";
import { FAQAccordion, FAQSchema } from "./components/FAQAccordion";
import {
  BoltIcon,
  CheckIcon,
  DownloadIcon,
  FilmIcon,
  GlobeIcon,
  LinkIcon,
  MicIcon,
} from "./components/Icons";

const FAQ_COUNT = 12;

export default function HomePage() {
  const { t } = useLocale();

  const faqItems = Array.from({ length: FAQ_COUNT }, (_, i) => ({
    q: t(`faq.${i + 1}.q`),
    a: t(`faq.${i + 1}.a`),
  }));

  const capabilities = [
    { icon: <MicIcon size={18} />, title: t("home.feat1.title"), desc: t("home.feat1.desc") },
    { icon: <FilmIcon size={18} />, title: t("home.feat2.title"), desc: t("home.feat2.desc") },
    { icon: <GlobeIcon size={18} />, title: t("home.feat3.title"), desc: t("home.feat3.desc") },
    { icon: <BoltIcon size={18} />, title: t("home.feat4.title"), desc: t("home.feat4.desc") },
    { icon: <LinkIcon size={18} />, title: t("home.feat5.title"), desc: t("home.feat5.desc") },
    { icon: <DownloadIcon size={18} />, title: t("home.feat6.title"), desc: t("home.feat6.desc") },
  ];

  const facts = [
    t("home.trust.free"),
    t("home.trust.noCard"),
    t("home.trust.cheap"),
    t("home.trust.noSub"),
  ];

  return (
    <div className="page">
      {/* First Viewport: Studio Workstation Split */}
      <section className="container hero-split" aria-label="Product overview">
        <div>
          <h1
            style={{
              fontSize: "clamp(2rem, 3.9vw, 3rem)",
              fontWeight: 700,
              lineHeight: 1.15,
              letterSpacing: "-0.025em",
              marginBottom: "18px",
              color: "var(--text-primary)",
            }}
          >
            {t("home.title1")}{" "}
            <span style={{ color: "var(--accent-light)" }}>{t("home.title2")}</span>
          </h1>

          <p
            style={{
              fontSize: "1.02rem",
              color: "var(--text-secondary)",
              maxWidth: "52ch",
              marginBottom: "28px",
              lineHeight: 1.7,
            }}
          >
            {t("home.desc")}
          </p>

          <div style={{ display: "flex", gap: "12px", flexWrap: "wrap" }}>
            <Link href="/login" className="btn btn-primary btn-lg">
              {t("home.cta")}
            </Link>
            <Link href="/editor" className="btn btn-secondary btn-lg">
              {t("home.openStudio")}
            </Link>
            <Link
              href="/pricing"
              className="btn btn-lg"
              style={{
                background: "transparent",
                color: "var(--text-secondary)",
                paddingLeft: "10px",
                paddingRight: "10px",
              }}
            >
              {t("home.pricing")}
            </Link>
          </div>

          <div className="hero-facts">
            {facts.map((fact) => (
              <span key={fact} className="hero-fact-item">
                <CheckIcon size={14} style={{ color: "var(--success)" }} />
                <span>{fact}</span>
              </span>
            ))}
          </div>
        </div>

        <div>
          <OutputCarousel />
        </div>
      </section>

      <div className="container">
        <div className="divider" />
      </div>

      {/* Capabilities — 2-column hairline index (no generic card grid) */}
      <section className="container" style={{ paddingBottom: "48px" }} aria-label="Capabilities">
        <div style={{ marginBottom: "28px", maxWidth: "60ch" }}>
          <h2 className="section-title">{t("home.capHeading")}</h2>
          <p className="section-subtitle">{t("home.capSub")}</p>
        </div>

        <div className="capability-list">
          {capabilities.map((item) => (
            <article key={item.title} className="capability-item">
              <div className="capability-icon">{item.icon}</div>
              <div>
                <h3 style={{ fontSize: "1rem", fontWeight: 600, marginBottom: "4px" }}>
                  {item.title}
                </h3>
                <p
                  style={{
                    color: "var(--text-secondary)",
                    fontSize: "0.9rem",
                    lineHeight: 1.65,
                    margin: 0,
                    maxWidth: "48ch",
                  }}
                >
                  {item.desc}
                </p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <div className="container">
        <div className="divider" />
      </div>

      {/* FAQ Section */}
      <section className="container" style={{ paddingBottom: "56px" }} aria-label="FAQ" id="faq">
        <div style={{ marginBottom: "32px", maxWidth: "60ch" }}>
          <h2 className="section-title">{t("home.faq.title")}</h2>
          <p className="section-subtitle">{t("home.faq.subtitle")}</p>
        </div>
        <FAQAccordion items={faqItems} />
        <FAQSchema items={faqItems} />
      </section>

      {/* Closing Action Band */}
      <section className="container" style={{ paddingBottom: "48px" }} aria-label="Get started">
        <div className="studio-cta-band">
          <div>
            <h2 className="section-title" style={{ fontSize: "clamp(1.35rem, 2.4vw, 1.8rem)", marginBottom: "6px" }}>
              {t("home.bonus.title", { credits: "5,000" })}
            </h2>
            <p style={{ color: "var(--text-secondary)", marginBottom: "4px", fontSize: "0.95rem" }}>
              {t("home.bonus.desc")}
            </p>
            <p style={{ color: "var(--text-muted)", margin: 0, fontSize: "0.86rem" }}>
              {t("home.bonus.extra")}
            </p>
          </div>
          <Link href="/login" className="btn btn-primary btn-lg">
            {t("home.bonus.cta")}
          </Link>
        </div>
      </section>
    </div>
  );
}

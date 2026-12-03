import test from "node:test";
import assert from "node:assert/strict";
import crypto from "node:crypto";
import {
  sanitizeRedirectPath,
  validateStoragePath,
  validatePublicAudioUrl,
  safeContentDisposition,
  hashApiKey,
  sanitizeAssString,
  validateAssColor,
  safeJsonLd,
} from "../app/lib/security";
import { verifyNowPaymentsSignature, isSupportedCoin } from "../app/lib/nowpayments";
import { generateAssContent } from "../app/lib/ass-generator";
import {
  formatSrtTime,
  parseSrt,
  parseVtt,
  parseAss,
  toSrt,
  toVtt,
} from "../app/editor/subtitle-io";

test("sanitizeRedirectPath blocks external and protocol-relative URLs", () => {
  assert.equal(sanitizeRedirectPath("/dashboard"), "/dashboard");
  assert.equal(sanitizeRedirectPath("/editor?jobId=123"), "/editor?jobId=123");
  assert.equal(sanitizeRedirectPath("https://evil.com/phish"), "/dashboard");
  assert.equal(sanitizeRedirectPath("//evil.com"), "/dashboard");
  assert.equal(sanitizeRedirectPath("/\\evil.com"), "/dashboard");
  assert.equal(sanitizeRedirectPath("javascript:alert(1)"), "/dashboard");
  assert.equal(sanitizeRedirectPath("/bad\r\nheader"), "/dashboard");
});

test("validateStoragePath enforces tenant-scoped prefixes and rejects traversal", () => {
  assert.equal(validateStoragePath("web-uploads/u1/audio.mp3", ["web-uploads/u1/"]), true);
  assert.equal(validateStoragePath("web-uploads/u2/audio.mp3", ["web-uploads/u1/"]), false);
  assert.equal(validateStoragePath("web-uploads/u1/../u2/a.mp3", ["web-uploads/u1/"]), false);
  assert.equal(validateStoragePath("/web-uploads/u1/a.mp3", ["web-uploads/u1/"]), false);
  assert.equal(validateStoragePath("web-uploads\\u1\\a.mp3", ["web-uploads/u1/"]), false);
});

test("validatePublicAudioUrl blocks SSRF targets and non-HTTPS schemes", async () => {
  await assert.rejects(() => validatePublicAudioUrl("http://example.com/a.mp3"), /HTTPS/i);
  await assert.rejects(() => validatePublicAudioUrl("https://localhost/a.mp3"), /Private|internal/i);
  await assert.rejects(() => validatePublicAudioUrl("https://127.0.0.1/a.mp3"), /Private|reserved/i);
  await assert.rejects(() => validatePublicAudioUrl("https://169.254.169.254/latest"), /Private|reserved/i);
  await assert.rejects(() => validatePublicAudioUrl("https://10.0.0.1/a.mp3"), /Private|reserved/i);
});

test("safeContentDisposition supports Thai filenames without ByteString errors or injection", () => {
  const header = safeContentDisposition('คลิป"ทดสอบ\r\nX-Inject: 1', "ass");
  assert.ok(header.includes('filename="'));
  assert.ok(header.includes("filename*=UTF-8''"));
  assert.ok(!header.includes("\r") && !header.includes("\n"));
  // Verify Fetch Headers accepts it cleanly (no ByteString crash)
  const h = new Headers();
  h.set("Content-Disposition", header);
  assert.equal(h.get("Content-Disposition"), header);
});

test("hashApiKey and ASS sanitization helpers behave safely", () => {
  assert.ok(hashApiKey("fc-secret").startsWith("sha256:"));
  assert.equal(sanitizeAssString("Kanit,\r\n[Events]", "Arial"), "Kanit[Events]");
  assert.equal(validateAssColor("&H00ffffff", "&H00000000"), "&H00FFFFFF");
  assert.equal(validateAssColor("red\nDialogue:", "&H00FFFFFF"), "&H00FFFFFF");
  assert.equal(safeJsonLd({ text: "</script>" }), '{"text":"\\u003c/script>"}');
});

test("verifyNowPaymentsSignature uses recursive sort and constant-time HMAC", () => {
  process.env.NOWPAYMENTS_IPN_SECRET = "test-ipn-secret";
  const payload = {
    payment_status: "finished",
    nested: { z: 1, a: 2 },
    amount: 9.99,
  };
  const canonical = JSON.stringify({
    amount: 9.99,
    nested: { a: 2, z: 1 },
    payment_status: "finished",
  });
  const sig = crypto
    .createHmac("sha512", "test-ipn-secret")
    .update(canonical)
    .digest("hex");

  assert.equal(verifyNowPaymentsSignature(payload, sig), true);
  assert.equal(verifyNowPaymentsSignature(payload, "deadbeef"), false);
  assert.equal(verifyNowPaymentsSignature({ ...payload, amount: 1 }, sig), false);
  assert.equal(isSupportedCoin("usdttrc20"), true);
  assert.equal(isSupportedCoin("fake_coin"), false);
});

test("generateAssContent handles Chinese script, preserves punctuation, and strips ASS injection", async () => {
  const data = {
    segments: [
      {
        start: 0,
        end: 2.0,
        text: "你好世界, don't stop",
        words: [
          { word: "你好", start: 0, end: 0.7 },
          { word: "世界,", start: 0.7, end: 1.3 },
          { word: "don't", start: 1.3, end: 1.6 },
          { word: "stop", start: 1.6, end: 2.0 },
        ],
      },
    ],
  };

  const { content, captionCount } = await generateAssContent(data, {
    mode: "smart",
    orientation: "portrait",
    fontName: "Kanit,\r\n[Events]",
    primaryColor: "&H00FFFFFF",
  });

  assert.equal(captionCount >= 1, true);
  assert.ok(!content.includes("Kanit,\r\n[Events]"));
  assert.ok(content.includes("don't"));
  assert.ok(!content.includes("   "));
});

test("subtitle-io formatters and parsers avoid 1000ms overflow and round-trip cleanly", () => {
  assert.equal(formatSrtTime(0.9999), "00:00:01,000");
  assert.equal(formatSrtTime(61.5), "00:01:01,500");

  const sample = [
    { id: "1", start: 0.5, end: 2.25, text: "สวัสดีครับ" },
    { id: "2", start: 2.5, end: 4.0, text: "Hello world" },
  ];
  const srt = toSrt(sample);
  const parsedSrt = parseSrt(srt);
  assert.equal(parsedSrt.length, 2);
  assert.equal(parsedSrt[0].text, "สวัสดีครับ");

  const vtt = toVtt(sample);
  const parsedVtt = parseVtt(vtt);
  assert.equal(parsedVtt.length, 2);
  assert.equal(parsedVtt[1].text, "Hello world");

  const assText = `[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\nDialogue: 0,0:00:01.00,0:00:03.50,Default,,0,0,0,,{\\b1}Test\\NLine`;
  const parsedAss = parseAss(assText);
  assert.equal(parsedAss.length, 1);
  assert.equal(parsedAss[0].text, "Test Line");
});

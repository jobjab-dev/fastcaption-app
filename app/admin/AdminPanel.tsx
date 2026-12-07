"use client";

import { useState, useCallback, useEffect } from "react";
import {
  AlertIcon,
  CheckCircleIcon,
  CheckIcon,
  CoinsIcon,
  MailIcon,
  RefreshIcon,
  SearchIcon,
} from "@/app/components/Icons";

interface UserResult {
  id: string;
  email: string;
  name: string | null;
  credits: number;
  unlimitedCredits?: boolean;
  createdAt: string;
  _count: { jobs: number };
}

interface GrantResult {
  success: boolean;
  user: {
    id: string;
    email: string;
    name: string | null;
    previousBalance: number;
    newBalance: number;
    creditsAdded: number;
  };
}

interface SupportMessageItem {
  id: string;
  userId: string | null;
  name: string;
  email: string;
  topic: string;
  jobId: string | null;
  message: string;
  status: string;
  createdAt: string;
}

type AdminTab = "credits" | "support";
type MessageFilter = "all" | "open" | "resolved";

const TOPIC_LABELS: Record<string, string> = {
  billing: "Billing & Credits",
  bug: "Bug Report",
  api: "API & Integration",
  general: "General",
};

export default function AdminPanel() {
  const [activeTab, setActiveTab] = useState<AdminTab>("credits");

  // Credits tab state
  const [query, setQuery] = useState("");
  const [users, setUsers] = useState<UserResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserResult | null>(null);
  const [credits, setCredits] = useState("");
  const [reason, setReason] = useState("");
  const [granting, setGranting] = useState(false);
  const [result, setResult] = useState<GrantResult | null>(null);
  const [error, setError] = useState("");

  // Support inbox tab state
  const [messages, setMessages] = useState<SupportMessageItem[]>([]);
  const [openCount, setOpenCount] = useState(0);
  const [msgFilter, setMsgFilter] = useState<MessageFilter>("all");
  const [msgLoading, setMsgLoading] = useState(false);
  const [msgError, setMsgError] = useState("");
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const fetchMessages = useCallback(async (filter: MessageFilter) => {
    setMsgLoading(true);
    setMsgError("");
    try {
      const res = await fetch(`/api/admin/messages?status=${filter}`);
      if (!res.ok) throw new Error("Failed to load messages");
      const data = await res.json();
      setMessages(data.messages || []);
      setOpenCount(typeof data.openCount === "number" ? data.openCount : 0);
    } catch {
      setMsgError("โหลดข้อความติดต่อไม่สำเร็จ");
    } finally {
      setMsgLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchMessages(msgFilter);
  }, [fetchMessages, msgFilter]);

  const toggleMessageStatus = async (msg: SupportMessageItem) => {
    const nextStatus = msg.status === "open" ? "resolved" : "open";
    setUpdatingId(msg.id);
    setMsgError("");
    try {
      const res = await fetch("/api/admin/messages", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: msg.id, status: nextStatus }),
      });
      if (!res.ok) throw new Error("Failed to update status");
      setMessages((prev) => {
        const updated = prev.map((m) =>
          m.id === msg.id ? { ...m, status: nextStatus } : m
        );
        if (msgFilter === "open" && nextStatus === "resolved") {
          return updated.filter((m) => m.id !== msg.id);
        }
        if (msgFilter === "resolved" && nextStatus === "open") {
          return updated.filter((m) => m.id !== msg.id);
        }
        return updated;
      });
      setOpenCount((prev) =>
        nextStatus === "resolved" ? Math.max(0, prev - 1) : prev + 1
      );
    } catch {
      setMsgError("อัปเดตสถานะไม่สำเร็จ");
    } finally {
      setUpdatingId(null);
    }
  };

  const searchUsers = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/admin/users?q=${encodeURIComponent(query)}`);
      if (!res.ok) throw new Error("Failed to fetch users");
      const data = await res.json();
      setUsers(data.users);
    } catch {
      setError("ค้นหาไม่สำเร็จ");
    } finally {
      setLoading(false);
    }
  }, [query]);

  const grantCredits = async () => {
    if (!selectedUser || !credits) return;
    const amount = parseInt(credits, 10);
    if (isNaN(amount) || amount <= 0) {
      setError("กรุณาใส่จำนวนเครดิตที่ถูกต้อง");
      return;
    }

    setGranting(true);
    setError("");
    setResult(null);
    try {
      const res = await fetch("/api/admin/credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: selectedUser.id,
          credits: amount,
          reason: reason || undefined,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || "Failed to grant credits");
      }
      const data: GrantResult = await res.json();
      setResult(data);

      setUsers((prev) =>
        prev.map((u) =>
          u.id === selectedUser.id
            ? { ...u, credits: data.user.newBalance }
            : u
        )
      );
      setSelectedUser((prev) =>
        prev ? { ...prev, credits: data.user.newBalance } : null
      );
      setCredits("");
      setReason("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "เกิดข้อผิดพลาด");
    } finally {
      setGranting(false);
    }
  };

  const presets = [
    { label: "1,000", value: 1000 },
    { label: "5,000", value: 5000 },
    { label: "10,000", value: 10000 },
    { label: "50,000", value: 50000 },
    { label: "100,000", value: 100000 },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "24px" }}>
      {/* ── Tab Switcher ── */}
      <div
        style={{
          display: "flex",
          gap: "8px",
          borderBottom: "1px solid var(--border)",
          paddingBottom: "12px",
          flexWrap: "wrap",
        }}
      >
        <button
          type="button"
          className={activeTab === "credits" ? "btn btn-primary" : "btn btn-secondary"}
          onClick={() => setActiveTab("credits")}
          style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "0.88rem" }}
        >
          <CoinsIcon size={16} />
          <span>จัดการเครดิตผู้ใช้</span>
        </button>
        <button
          type="button"
          className={activeTab === "support" ? "btn btn-primary" : "btn btn-secondary"}
          onClick={() => setActiveTab("support")}
          style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "0.88rem" }}
        >
          <MailIcon size={16} />
          <span>ข้อความติดต่อ (Support)</span>
          {openCount > 0 && (
            <span
              style={{
                background: activeTab === "support" ? "rgba(17, 19, 21, 0.35)" : "var(--accent)",
                color: "#fff",
                fontSize: "0.72rem",
                fontWeight: 700,
                padding: "1px 7px",
                borderRadius: "999px",
                fontVariantNumeric: "tabular-nums",
              }}
            >
              {openCount}
            </span>
          )}
        </button>
      </div>

      {activeTab === "credits" ? (
        <>
          {/* ── Search Section ── */}
          <div className="card" style={{ padding: "28px" }}>
            <h2 style={{ fontSize: "1.1rem", marginBottom: "16px", display: "flex", alignItems: "center", gap: "8px" }}>
              <SearchIcon size={17} style={{ color: "var(--accent-light)" }} />
              <span>ค้นหาผู้ใช้</span>
            </h2>
            <div style={{ display: "flex", gap: "10px" }}>
              <input
                id="admin-search-input"
                className="input"
                type="text"
                placeholder="ค้นหาด้วย email หรือชื่อ..."
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && searchUsers()}
                style={{ flex: 1 }}
              />
              <button
                id="admin-search-btn"
                className="btn btn-primary"
                onClick={searchUsers}
                disabled={loading}
              >
                {loading ? <span className="spinner" /> : "ค้นหา"}
              </button>
            </div>
            <p style={{ fontSize: "0.78rem", color: "var(--text-muted)", marginTop: "8px" }}>
              เว้นว่างเพื่อดูผู้ใช้ทั้งหมด (50 คนล่าสุด)
            </p>
          </div>

          {/* ── Error ── */}
          {error && (
            <div className="alert alert-error" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <AlertIcon size={16} />
              <span>{error}</span>
            </div>
          )}

          {/* ── Success Result ── */}
          {result && (
            <div className="alert alert-success">
              <strong style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
                <CheckIcon size={16} /> เพิ่มเครดิตสำเร็จ
              </strong>
              <div style={{ marginTop: "6px", fontSize: "0.88rem" }}>
                <strong>{result.user.email}</strong> ·{" "}
                {result.user.previousBalance.toLocaleString()} → <strong>{result.user.newBalance.toLocaleString()}</strong> credits
                (+{result.user.creditsAdded.toLocaleString()})
              </div>
            </div>
          )}

          {/* ── Users List ── */}
          {users.length > 0 && (
            <div className="card" style={{ padding: 0, overflow: "hidden" }}>
              <div
                style={{
                  padding: "16px 20px",
                  borderBottom: "1px solid var(--border)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <h3 style={{ fontSize: "0.95rem", margin: 0 }}>
                  ผู้ใช้ ({users.length})
                </h3>
              </div>

              <div style={{ maxHeight: "400px", overflowY: "auto" }}>
                {users.map((user) => (
                  <div
                    key={user.id}
                    id={`admin-user-${user.id}`}
                    onClick={() => {
                      setSelectedUser(user);
                      setResult(null);
                      setError("");
                    }}
                    style={{
                      padding: "14px 20px",
                      borderBottom: "1px solid var(--border)",
                      cursor: "pointer",
                      transition: "all 0.15s ease",
                      background: selectedUser?.id === user.id ? "var(--accent-subtle)" : "transparent",
                    }}
                    onMouseEnter={(e) => {
                      if (selectedUser?.id !== user.id) {
                        e.currentTarget.style.background = "var(--surface-2)";
                      }
                    }}
                    onMouseLeave={(e) => {
                      if (selectedUser?.id !== user.id) {
                        e.currentTarget.style.background = "transparent";
                      }
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontWeight: 600, fontSize: "0.92rem", marginBottom: "2px" }}>
                          {user.name || "—"}
                        </div>
                        <div
                          style={{
                            fontSize: "0.82rem",
                            color: "var(--text-secondary)",
                            overflow: "hidden",
                            textOverflow: "ellipsis",
                            whiteSpace: "nowrap",
                          }}
                        >
                          {user.email}
                        </div>
                      </div>
                      <div style={{ textAlign: "right", flexShrink: 0 }}>
                        <div
                          style={{
                            fontWeight: 700,
                            fontSize: "1.05rem",
                            fontVariantNumeric: "tabular-nums",
                            color: "var(--accent-light)",
                          }}
                        >
                          {user.unlimitedCredits ? "Unlimited" : user.credits.toLocaleString()}
                        </div>
                        <div style={{ fontSize: "0.72rem", color: "var(--text-muted)" }}>
                          {user._count.jobs} jobs · {new Date(user.createdAt).toLocaleDateString("th-TH")}
                        </div>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ── Grant Credits Panel ── */}
          {selectedUser && (
            <div
              className="card"
              style={{
                padding: "28px",
                border: "1px solid rgba(234, 88, 12, 0.3)",
              }}
            >
              <h2 style={{ fontSize: "1.1rem", marginBottom: "16px" }}>
                เพิ่มเครดิตให้ผู้ใช้
              </h2>

              <div
                style={{
                  background: "var(--surface-2)",
                  borderRadius: "var(--radius)",
                  padding: "14px 18px",
                  marginBottom: "20px",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                }}
              >
                <div>
                  <div style={{ fontWeight: 700 }}>{selectedUser.name || "—"}</div>
                  <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                    {selectedUser.email}
                  </div>
                </div>
                <div style={{ textAlign: "right" }}>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                    ยอดปัจจุบัน
                  </div>
                  <div
                    style={{
                      fontWeight: 700,
                      fontSize: "1.3rem",
                      fontVariantNumeric: "tabular-nums",
                      color: "var(--accent-light)",
                    }}
                  >
                    {selectedUser.unlimitedCredits ? "Unlimited" : selectedUser.credits.toLocaleString()}
                  </div>
                </div>
              </div>

              <div style={{ marginBottom: "16px" }}>
                <label className="form-label">Quick Add</label>
                <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                  {presets.map((p) => (
                    <button
                      key={p.value}
                      className="btn btn-secondary"
                      style={{
                        fontSize: "0.82rem",
                        padding: "6px 14px",
                        borderColor: credits === String(p.value) ? "var(--accent)" : undefined,
                      }}
                      onClick={() => setCredits(String(p.value))}
                    >
                      +{p.label}
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ marginBottom: "14px" }}>
                <label className="form-label" htmlFor="admin-credits-input">จำนวนเครดิต</label>
                <input
                  id="admin-credits-input"
                  className="input"
                  type="number"
                  min="1"
                  placeholder="เช่น 5000"
                  value={credits}
                  onChange={(e) => setCredits(e.target.value)}
                />
              </div>

              <div style={{ marginBottom: "20px" }}>
                <label className="form-label" htmlFor="admin-reason-input">เหตุผล (ไม่บังคับ)</label>
                <input
                  id="admin-reason-input"
                  className="input"
                  type="text"
                  placeholder="เช่น ชดเชยปัญหาระบบ, โปรโมชั่น..."
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && grantCredits()}
                />
              </div>

              <button
                id="admin-grant-btn"
                className="btn btn-primary btn-lg"
                style={{ width: "100%" }}
                onClick={grantCredits}
                disabled={granting || !credits}
              >
                {granting ? (
                  <>
                    <span className="spinner" /> กำลังเพิ่ม...
                  </>
                ) : (
                  <>
                    เพิ่ม{" "}
                    {credits && Number.isFinite(parseInt(credits, 10)) && parseInt(credits, 10) > 0
                      ? `${parseInt(credits, 10).toLocaleString()} เครดิต`
                      : "เครดิต"}
                  </>
                )}
              </button>
            </div>
          )}
        </>
      ) : (
        /* ── Support Inbox Tab ── */
        <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          <div
            className="card"
            style={{
              padding: "16px 20px",
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              alignItems: "center",
              gap: "12px",
            }}
          >
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
              {(["all", "open", "resolved"] as MessageFilter[]).map((f) => (
                <button
                  key={f}
                  type="button"
                  className={msgFilter === f ? "btn btn-primary" : "btn btn-secondary"}
                  onClick={() => setMsgFilter(f)}
                  style={{ fontSize: "0.82rem", padding: "6px 14px" }}
                >
                  {f === "all" ? "All" : f === "open" ? `Open (${openCount})` : "Resolved"}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="btn btn-secondary"
              onClick={() => void fetchMessages(msgFilter)}
              disabled={msgLoading}
              style={{
                fontSize: "0.82rem",
                padding: "6px 12px",
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
              }}
            >
              <RefreshIcon size={14} />
              <span>รีเฟรช</span>
            </button>
          </div>

          {msgError && (
            <div className="alert alert-error" style={{ display: "flex", alignItems: "center", gap: "8px" }}>
              <AlertIcon size={16} />
              <span>{msgError}</span>
            </div>
          )}

          {msgLoading && messages.length === 0 ? (
            <div className="card" style={{ padding: "36px", textAlign: "center", color: "var(--text-muted)" }}>
              <span className="spinner" /> กำลังโหลดข้อความ...
            </div>
          ) : messages.length === 0 ? (
            <div className="card" style={{ padding: "36px", textAlign: "center", color: "var(--text-muted)" }}>
              ยังไม่มีข้อความติดต่อในหมวดนี้
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {messages.map((msg) => {
                const isOpen = msg.status === "open";
                const replySubject = `Re: [FastCaption Support] ${TOPIC_LABELS[msg.topic] || msg.topic} (${msg.id})`;
                return (
                  <div
                    key={msg.id}
                    className="card"
                    style={{
                      padding: "20px 22px",
                      borderColor: isOpen ? "rgba(234, 88, 12, 0.35)" : "var(--border)",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        flexWrap: "wrap",
                        justifyContent: "space-between",
                        alignItems: "flex-start",
                        gap: "10px",
                        marginBottom: "12px",
                      }}
                    >
                      <div>
                        <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                          <span style={{ fontWeight: 700, fontSize: "0.95rem" }}>{msg.name}</span>
                          <span
                            style={{
                              fontSize: "0.82rem",
                              color: "var(--text-secondary)",
                              fontFamily: "var(--font-mono)",
                            }}
                          >
                            {msg.email}
                          </span>
                        </div>
                        <div
                          style={{
                            display: "flex",
                            alignItems: "center",
                            gap: "8px",
                            flexWrap: "wrap",
                            marginTop: "6px",
                            fontSize: "0.75rem",
                            color: "var(--text-muted)",
                          }}
                        >
                          <span
                            style={{
                              padding: "2px 8px",
                              borderRadius: "999px",
                              background: "var(--surface-2)",
                              border: "1px solid var(--border)",
                              color: "var(--text-secondary)",
                              fontWeight: 600,
                            }}
                          >
                            {TOPIC_LABELS[msg.topic] || msg.topic}
                          </span>
                          <span
                            style={{
                              padding: "2px 8px",
                              borderRadius: "999px",
                              background: isOpen ? "var(--accent-subtle)" : "rgba(34, 197, 94, 0.12)",
                              color: isOpen ? "var(--accent-light)" : "#4ade80",
                              fontWeight: 600,
                            }}
                          >
                            {isOpen ? "Open" : "Resolved"}
                          </span>
                          {msg.jobId && (
                            <span style={{ fontFamily: "var(--font-mono)" }}>
                              Job: {msg.jobId}
                            </span>
                          )}
                          <span>{new Date(msg.createdAt).toLocaleString("th-TH")}</span>
                        </div>
                      </div>

                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                        <a
                          href={`mailto:${msg.email}?subject=${encodeURIComponent(replySubject)}`}
                          className="btn btn-secondary"
                          style={{
                            fontSize: "0.8rem",
                            padding: "6px 12px",
                            textDecoration: "none",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "6px",
                          }}
                        >
                          <MailIcon size={14} />
                          <span>Reply via Email</span>
                        </a>
                        <button
                          type="button"
                          className={isOpen ? "btn btn-primary" : "btn btn-secondary"}
                          disabled={updatingId === msg.id}
                          onClick={() => void toggleMessageStatus(msg)}
                          style={{
                            fontSize: "0.8rem",
                            padding: "6px 12px",
                            display: "inline-flex",
                            alignItems: "center",
                            gap: "6px",
                          }}
                        >
                          <CheckCircleIcon size={14} />
                          <span>
                            {updatingId === msg.id
                              ? "..."
                              : isOpen
                                ? "Mark Resolved"
                                : "Reopen"}
                          </span>
                        </button>
                      </div>
                    </div>

                    <p
                      style={{
                        margin: 0,
                        fontSize: "0.9rem",
                        color: "var(--text-primary)",
                        lineHeight: 1.65,
                        whiteSpace: "pre-wrap",
                        background: "var(--surface-2)",
                        padding: "12px 14px",
                        borderRadius: "var(--radius)",
                        border: "1px solid var(--border)",
                      }}
                    >
                      {msg.message}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

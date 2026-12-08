
import React, { useEffect, useRef, useState } from "react";

const API_BASE =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:5000";

export default function SupportChat() {
  const [open, setOpen] = useState(false);
  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [draft, setDraft] = useState("");
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");

  const bottomRef = useRef(null);

  async function request(url, options = {}) {
    const response = await fetch(`${API_BASE}${url}`, {
      credentials: "include",
      ...options,
      headers: {
        ...(options.body ? { "Content-Type": "application/json" } : {}),
        ...(options.headers || {})
      }
    });

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
      throw new Error(data.error || "Support request failed.");
    }

    return data;
  }

  async function loadConversation(createIfMissing = false) {
    const data = await request("/api/support/conversations/current");

    let current = data.conversation;

    if (!current && createIfMissing) {
      const created = await request("/api/support/conversations", {
        method: "POST",
        body: JSON.stringify({ subject: "GigNova Support" })
      });

      current = created.conversation;
    }

    setConversation(current);
    setMessages(data.messages || []);

    return current;
  }

  // Load conversation when chat opens
  useEffect(() => {
    if (!open) return;

    let cancelled = false;

    async function initialize() {
      setLoading(true);
      setError("");

      try {
        await loadConversation(true);
      } catch (err) {
        if (!cancelled) setError(err.message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    initialize();

    return () => {
      cancelled = true;
    };
  }, [open]);

  // Automatically check for new admin replies
  useEffect(() => {
    if (!open || !conversation?.id) return;

    const interval = setInterval(async () => {
      try {
        const data = await request(
          "/api/support/conversations/current"
        );

        if (data.conversation) {
          setConversation(data.conversation);
          setMessages(data.messages || []);
        }
      } catch {
        // Keep the current conversation visible if refresh fails.
      }
    }, 4000);

    return () => clearInterval(interval);
  }, [open, conversation?.id]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({
      behavior: "smooth"
    });
  }, [messages, open]);

  async function sendMessage(event) {
    event?.preventDefault();

    const message = draft.trim();

    if (!message || !conversation || sending) return;

    setSending(true);
    setError("");
    setDraft("");

    const optimistic = {
      id: `temp-${Date.now()}`,
      sender_type: "user",
      message,
      created_at: new Date().toISOString()
    };

    setMessages(previous => [...previous, optimistic]);

    try {
      const data = await request(
        `/api/support/conversations/${conversation.id}/messages`,
        {
          method: "POST",
          body: JSON.stringify({ message })
        }
      );

      setMessages(previous => [
        ...previous.filter(item => item.id !== optimistic.id),
        ...(data.messages || [])
      ]);

      if (data.status) {
        setConversation(previous => ({
          ...previous,
          status: data.status
        }));
      }
    } catch (err) {
      setMessages(previous =>
        previous.filter(item => item.id !== optimistic.id)
      );

      setDraft(message);
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  async function changeSupportMode(mode) {
    if (!conversation || sending) return;

    setSending(true);
    setError("");

    try {
      const endpoint =
        mode === "admin"
          ? `/api/support/conversations/${conversation.id}/handoff`
          : `/api/support/conversations/${conversation.id}/ai`;

      const data = await request(endpoint, {
        method: "POST",
        body: JSON.stringify({})
      });

      setConversation(previous => ({
        ...previous,
        status: data.status
      }));

      await loadConversation(false);
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  const isAiMode = conversation?.status === "ai";

  const statusLabel =
    conversation?.status === "waiting_admin"
      ? "Waiting for an admin"
      : conversation?.status === "admin"
        ? "Talking to GigNova Admin"
        : "Talking to GigNova AI";

  return (
    <>
      <button
        type="button"
        className="gn-support-launcher"
        onClick={() => setOpen(value => !value)}
        aria-label={open ? "Close support chat" : "Open support chat"}
      >
        {open ? "×" : "Chat with us"}
      </button>

      {open && (
        <section
          className="gn-support-panel"
          aria-label="GigNova support chat"
        >
          <header className="gn-support-header">
            <div>
              <strong>GigNova Support</strong>
              <small>{statusLabel}</small>
            </div>

            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close"
            >
              ×
            </button>
          </header>

          <div className="gn-support-messages">
            {loading && (
              <p className="gn-support-muted">
                Loading conversation...
              </p>
            )}

            {!loading && messages.length === 0 && (
              <div className="gn-support-welcome">
                <strong>How can we help?</strong>
                <p>
                  Ask about your GigNova account, gigs, proposals,
                  projects or payments.
                </p>
              </div>
            )}

            {messages.map(item => (
              <div
                key={item.id}
                className={`gn-support-bubble ${
                  item.sender_type === "user"
                    ? "is-user"
                    : "is-support"
                }`}
              >
                <small>
                  {item.sender_type === "user"
                    ? "You"
                    : item.sender_type === "admin"
                      ? "GigNova Admin"
                      : "GigNova Support"}
                </small>

                <p>{item.message}</p>
              </div>
            ))}

            {sending && (
              <p className="gn-support-muted">
                Sending...
              </p>
            )}

            <div ref={bottomRef} />
          </div>

          {error && (
            <p className="gn-support-error" role="alert">
              {error}
            </p>
          )}

          {conversation && (
            <div className="gn-support-mode">
              {isAiMode ? (
                <button
                  type="button"
                  className="gn-support-handoff"
                  disabled={sending}
                  onClick={() => changeSupportMode("admin")}
                >
                  Talk to Admin
                </button>
              ) : (
                <button
                  type="button"
                  className="gn-support-ai"
                  disabled={sending}
                  onClick={() => changeSupportMode("ai")}
                >
                  Talk to AI
                </button>
              )}
            </div>
          )}

          <form
            className="gn-support-form"
            onSubmit={sendMessage}
          >
            <input
              value={draft}
              onChange={event => setDraft(event.target.value)}
              placeholder="Type your message..."
              maxLength={2000}
              disabled={loading || sending || !conversation}
              aria-label="Support message"
            />

            <button
              type="submit"
              disabled={
                !draft.trim() ||
                sending ||
                loading ||
                !conversation
              }
            >
              Send
            </button>
          </form>
        </section>
      )}

      <style>{`
        .gn-support-launcher {
          position: fixed;
          right: 24px;
          bottom: 24px;
          z-index: 1200;
          border: 0;
          border-radius: 999px;
          padding: 14px 20px;
          background: #245c45;
          color: #fff;
          font-weight: 700;
          box-shadow: 0 5px 22px #0002;
          cursor: pointer;
        }

        .gn-support-panel {
          position: fixed;
          right: 24px;
          bottom: 84px;
          z-index: 1200;
          width: min(370px, calc(100vw - 28px));
          height: min(540px, calc(100vh - 125px));
          display: flex;
          flex-direction: column;
          background: #fff;
          border: 1px solid #dfe5df;
          border-radius: 16px;
          box-shadow: 0 12px 40px #0003;
          overflow: hidden;
          color: #202820;
        }

        .gn-support-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          padding: 15px 17px;
          background: #245c45;
          color: #fff;
        }

        .gn-support-header div {
          display: flex;
          flex-direction: column;
          gap: 3px;
        }

        .gn-support-header small {
          opacity: .85;
        }

        .gn-support-header button {
          border: 0;
          background: transparent;
          color: #fff;
          font-size: 25px;
          cursor: pointer;
        }

        .gn-support-messages {
          flex: 1;
          overflow-y: auto;
          padding: 14px;
          background: #f7f8f5;
        }

        .gn-support-welcome {
          padding: 14px;
          background: #fff;
          border-radius: 12px;
        }

        .gn-support-welcome p {
          margin-bottom: 0;
          color: #667085;
          font-size: 14px;
        }

        .gn-support-bubble {
          max-width: 88%;
          padding: 10px 12px;
          margin: 9px 0;
          border-radius: 12px;
          background: #fff;
          box-shadow: 0 1px 3px #0000000d;
          overflow-wrap: anywhere;
        }

        .gn-support-bubble.is-user {
          margin-left: auto;
          background: #e4f1e9;
        }

        .gn-support-bubble small {
          font-size: 11px;
          font-weight: 700;
          color: #667085;
        }

        .gn-support-bubble p {
          margin: 5px 0 0;
          white-space: pre-wrap;
          font-size: 14px;
          line-height: 1.45;
        }

        .gn-support-muted {
          color: #667085;
          font-size: 13px;
        }

        .gn-support-error {
          margin: 0;
          padding: 7px 12px;
          color: #b42318;
          font-size: 12px;
          background: #fff1f0;
        }

        .gn-support-mode {
          display: flex;
          gap: 8px;
          padding: 8px 12px 0;
        }

        .gn-support-handoff,
        .gn-support-ai {
          width: 100%;
          padding: 9px;
          border: 1px solid #245c45;
          border-radius: 8px;
          background: #fff;
          color: #245c45;
          font-weight: 700;
          cursor: pointer;
        }

        .gn-support-ai {
          background: #245c45;
          color: #fff;
        }

        .gn-support-form {
          display: flex;
          gap: 8px;
          padding: 12px;
          border-top: 1px solid #e5e7eb;
        }

        .gn-support-form input {
          min-width: 0;
          flex: 1;
          padding: 11px;
          border: 1px solid #d0d5dd;
          border-radius: 8px;
        }

        .gn-support-form button {
          padding: 0 15px;
          border: 0;
          border-radius: 8px;
          background: #245c45;
          color: #fff;
          font-weight: 700;
          cursor: pointer;
        }

        .gn-support-form button:disabled,
        .gn-support-handoff:disabled,
        .gn-support-ai:disabled {
          opacity: .5;
          cursor: not-allowed;
        }

        @media (max-width: 480px) {
          .gn-support-launcher {
            right: 14px;
            bottom: 14px;
          }

          .gn-support-panel {
            right: 14px;
            bottom: 72px;
          }
        }
      `}</style>
    </>
  );
}

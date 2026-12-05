import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { Lock, MessageSquare, RefreshCw, Send, Wifi, WifiOff } from "lucide-react";
import { apiFetch, ApiError } from "../../api/client";
import { useAuth } from "../../contexts/AuthContext";
import { MotionButton } from "../motion/MotionPrimitives";

interface ChatMessage {
  id: string;
  event_id: string;
  sender_id: string;
  sender_name: string;
  sender_role: string;
  content: string;
  created_at: string;
}

function buildWsUrl(eventId: string, ticket: string): string {
  const apiUrl = import.meta.env.VITE_API_BASE_URL || "/api";
  let wsBase: string;
  if (apiUrl.startsWith("http://") || apiUrl.startsWith("https://")) {
    const parsed = new URL(apiUrl);
    wsBase = `${parsed.protocol === "https:" ? "wss:" : "ws:"}//${parsed.host}`;
  } else {
    wsBase = `${window.location.protocol === "https:" ? "wss:" : "ws:"}//${window.location.host}`;
  }
  return `${wsBase}/ws/events/${eventId}/chat?ticket=${encodeURIComponent(ticket)}`;
}

export function EventChatPanel({ eventId }: { eventId: string }) {
  const { user } = useAuth();
  const { t } = useTranslation();
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [accessDenied, setAccessDenied] = useState(false);
  const [wsConnected, setWsConnected] = useState(false);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const wsRef = useRef<WebSocket | null>(null);
  const listRef = useRef<HTMLDivElement | null>(null);

  const connectSocket = async () => {
    if (!user) return;
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    try {
      const { ticket } = await apiFetch<{ ticket: string; expires_in_seconds: number }>(
        `/events/${eventId}/chat/ws-ticket`,
        { method: "POST" }
      );
      const ws = new WebSocket(buildWsUrl(eventId, ticket));
      wsRef.current = ws;
      ws.onopen = () => setWsConnected(true);
      ws.onclose = () => setWsConnected(false);
      ws.onerror = () => setWsConnected(false);
      ws.onmessage = (evt) => {
        try {
          const payload = JSON.parse(evt.data);
          if (payload.error) {
            setError(payload.error);
            return;
          }
          setMessages((prev) => (prev.some((m) => m.id === payload.id) ? prev : [...prev, payload]));
        } catch {
          // ignore malformed payload
        }
      };
    } catch {
      setWsConnected(false);
    }
  };

  useEffect(() => {
    let active = true;
    setAccessDenied(false);
    setError("");
    setMessages([]);

    if (!user) return;

    (async () => {
      try {
        const res = await apiFetch<{ items: ChatMessage[] }>(`/events/${eventId}/messages`);
        if (!active) return;
        setMessages(res.items);
        await connectSocket();
      } catch (err) {
        if (!active) return;
        if (err instanceof ApiError && err.status === 403) {
          setAccessDenied(true);
        } else {
          setError(err instanceof ApiError ? err.message : "Unable to load team chat.");
        }
      }
    })();

    return () => {
      active = false;
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [eventId, user?.id]);

  useEffect(() => {
    if (listRef.current) {
      listRef.current.scrollTop = listRef.current.scrollHeight;
    }
  }, [messages.length]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const content = draft.trim();
    if (!content) return;
    setError("");
    setSending(true);
    try {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ content }));
        setDraft("");
      } else {
        const created = await apiFetch<ChatMessage>(`/events/${eventId}/messages`, {
          method: "POST",
          body: JSON.stringify({ content })
        });
        setMessages((prev) => (prev.some((m) => m.id === created.id) ? prev : [...prev, created]));
        setDraft("");
      }
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Failed to send message.");
    } finally {
      setSending(false);
    }
  };

  if (!user) return null;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <MessageSquare className="h-5 w-5 text-teal-600 dark:text-teal-400" />
          <h2 className="text-lg font-bold">{t("pages.teamChatTitle")}</h2>
        </div>
        {!accessDenied && (
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                wsConnected
                  ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
                  : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300"
              }`}
            >
              {wsConnected ? <Wifi className="h-3 w-3" /> : <WifiOff className="h-3 w-3" />}
              {wsConnected ? "Live Ticket WS" : "HTTP Fallback"}
            </span>
            {!wsConnected && (
              <button
                type="button"
                onClick={connectSocket}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs hover:bg-slate-100 dark:border-slate-700 dark:hover:bg-slate-800"
              >
                <RefreshCw className="h-3 w-3" /> Reconnect
              </button>
            )}
          </div>
        )}
      </div>

      {accessDenied ? (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-600 dark:border-slate-800 dark:bg-slate-950 dark:text-slate-400">
          <Lock className="h-4 w-4 shrink-0 text-slate-400" />
          <span>Event chat unlocks once your application is approved (or for assigned coordinators and admins).</span>
        </div>
      ) : (
        <>
          <div
            ref={listRef}
            className="mt-4 h-64 space-y-2.5 overflow-y-auto rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-800 dark:bg-slate-950"
          >
            {messages.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                No messages yet. Coordinate meetup points or shift questions here.
              </div>
            ) : (
              messages.map((m) => {
                const mine = m.sender_id === user.id;
                return (
                  <div key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
                    <div
                      className={`max-w-[85%] rounded-2xl px-3.5 py-2 text-xs shadow-sm ${
                        mine
                          ? "bg-teal-700 text-white"
                          : "border border-slate-200 bg-white text-slate-800 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                      }`}
                    >
                      <div className={`mb-0.5 text-[10px] font-semibold ${mine ? "text-teal-100" : "text-teal-700 dark:text-teal-400"}`}>
                        {m.sender_name} · {m.sender_role}
                      </div>
                      <p className="whitespace-pre-wrap break-words" dangerouslySetInnerHTML={{ __html: m.content }} />
                    </div>
                    <span className="mt-0.5 px-1 text-[10px] text-slate-400">
                      {new Date(m.created_at).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                    </span>
                  </div>
                );
              })
            )}
          </div>

          {error && <p className="mt-2 text-xs text-rose-600 dark:text-rose-400">{error}</p>}

          <form onSubmit={handleSend} className="mt-3 flex gap-2">
            <input
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={2000}
              placeholder="Write a message to event members..."
              className="flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:border-teal-600 focus:outline-none dark:border-slate-700 dark:bg-slate-950"
            />
            <MotionButton
              type="submit"
              disabled={sending || !draft.trim()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" /> Send
            </MotionButton>
          </form>
        </>
      )}
    </div>
  );
}

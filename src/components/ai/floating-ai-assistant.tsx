"use client";

import React, { useState, useEffect, useRef, useTransition } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Sparkles,
  X,
  Send,
  Loader2,
  Plus,
  History,
  Maximize2,
  ChevronLeft,
} from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { usePreferences } from "@/components/providers/preferences-provider";
import {
  getChatMessages,
  getChatSessions,
  sendChatMessage,
  type ChatSessionSummary,
  type ChatSource,
  type ChatTurn,
} from "@/app/dashboard/actions/ai-actions";

const STARTER_PROMPTS = [
  "How much did I spend on food last month?",
  "What were my top 5 expenses this month?",
  "Find all recurring subscriptions",
];

interface DisplayMessage {
  role: "user" | "assistant";
  content: string;
  sources?: ChatSource[];
  pending?: boolean;
}

export function FloatingAiAssistant() {
  const pathname = usePathname();
  const { formatCurrency, preferences } = usePreferences();

  const [isOpen, setIsOpen] = useState(false);
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [input, setInput] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [sending, startSend] = useTransition();

  const bottomRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // If already on the dedicated full-screen assistant page, don't show floating button
  const isDedicatedPage = pathname === "/dashboard/assistant";

  // Load chat sessions when opened
  useEffect(() => {
    if (!isOpen) return;
    let alive = true;
    setLoadingHistory(true);
    getChatSessions()
      .then((data) => alive && setSessions(data.sessions || []))
      .catch(() => {})
      .finally(() => alive && setLoadingHistory(false));
    return () => {
      alive = false;
    };
  }, [isOpen]);

  // Scroll to bottom on new messages
  useEffect(() => {
    if (isOpen && !showHistory) {
      bottomRef.current?.scrollIntoView?.({ behavior: "smooth" });
    }
  }, [messages, isOpen, showHistory]);

  // Focus input on open
  useEffect(() => {
    if (isOpen && !showHistory) {
      setTimeout(() => inputRef.current?.focus(), 150);
    }
  }, [isOpen, showHistory]);

  if (isDedicatedPage) {
    return null;
  }

  const openSession = async (id: string) => {
    setSessionId(id);
    setShowHistory(false);
    try {
      const data = await getChatMessages(id);
      setMessages(data.messages.map((m) => ({ role: m.role, content: m.content })));
    } catch {
      toast.error("Could not load that conversation");
    }
  };

  const newChat = () => {
    setSessionId(null);
    setMessages([]);
    setShowHistory(false);
  };

  const handleSend = (text: string) => {
    const question = text.trim();
    if (!question || sending) return;
    setInput("");
    setMessages((prev) => [
      ...prev,
      { role: "user", content: question },
      { role: "assistant", content: "", pending: true },
    ]);
    startSend(async () => {
      try {
        const turn: ChatTurn = await sendChatMessage(sessionId, question);
        if (!sessionId) setSessionId(turn.sessionId);
        setSessions((prev) => {
          const exists = prev.some((s) => s.id === turn.sessionId);
          const title = question.slice(0, 60);
          return exists
            ? prev
            : [{ id: turn.sessionId, title, updatedAt: new Date().toISOString() }, ...prev];
        });
        setMessages((prev) => [
          ...prev.filter((m) => !m.pending),
          { role: "assistant", content: turn.answer, sources: turn.sources },
        ]);
      } catch (err: unknown) {
        setMessages((prev) => prev.filter((m) => !m.pending));
        toast.error(err instanceof Error ? err.message : "The assistant could not answer");
      }
    });
  };

  const fmtMinor = (minor: number | null) => {
    if (minor == null) return "";
    if (typeof formatCurrency === "function") {
      return formatCurrency(minor);
    }
    return `${preferences?.currency || "$"} ${(minor / 100).toFixed(2)}`;
  };

  return (
    <>
      {/* Floating Action Button */}
      <div className="fixed z-40 right-4 sm:right-6 bottom-20 sm:bottom-6">
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-label={isOpen ? "Close AI Assistant" : "Open AI Assistant"}
          aria-expanded={isOpen}
          title={isOpen ? "Close AI Assistant" : "FinSpace AI Assistant"}
          className={`group relative flex items-center justify-center size-12 sm:size-13 rounded-full text-white shadow-lg transition-all duration-200 cursor-pointer active:scale-95 ${
            isOpen
              ? "bg-muted-foreground/30 hover:bg-muted-foreground/40 text-foreground shadow-md backdrop-blur-md"
              : "bg-gradient-to-tr from-blue-600 via-indigo-600 to-violet-600 shadow-blue-500/30 hover:shadow-blue-500/50 hover:scale-105"
          }`}
        >
          {isOpen ? (
            <X size={20} className="transition-transform group-hover:rotate-90 duration-200" />
          ) : (
            <>
              <Sparkles size={22} className="animate-pulse" />
              <span className="sr-only">Open AI Assistant</span>
              {/* Subtle animated ring around FAB when idle */}
              <span className="absolute -inset-1 rounded-full bg-gradient-to-tr from-blue-600 to-violet-600 opacity-20 blur-sm group-hover:opacity-40 transition-opacity pointer-events-none" />
            </>
          )}
        </button>
      </div>

      {/* Floating Chat Window */}
      {isOpen && (
        <div
          role="dialog"
          aria-label="FinSpace AI Assistant"
          className="fixed z-50 right-4 sm:right-6 bottom-[5.25rem] sm:bottom-20 w-[calc(100vw-2rem)] sm:w-[400px] max-w-[420px] h-[520px] max-h-[calc(100dvh-7.5rem)] bg-background/95 backdrop-blur-xl border border-border rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-4 duration-200"
        >
          {/* Header */}
          <div className="px-4 py-3 border-b border-border/80 flex items-center justify-between bg-card/40 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="size-7 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Sparkles size={16} />
              </div>
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h3 className="font-semibold text-xs sm:text-sm text-foreground truncate">
                    AI Assistant
                  </h3>
                  <span className="text-[10px] bg-primary/10 text-primary px-1.5 py-0.2 rounded-full font-medium">
                    Ledger
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              {showHistory ? (
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-7 text-muted-foreground hover:text-foreground cursor-pointer"
                  onClick={() => setShowHistory(false)}
                  title="Back to chat"
                >
                  <ChevronLeft size={16} />
                </Button>
              ) : (
                <>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7 text-muted-foreground hover:text-foreground cursor-pointer"
                    onClick={newChat}
                    title="New conversation"
                  >
                    <Plus size={15} />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-7 text-muted-foreground hover:text-foreground cursor-pointer"
                    onClick={() => setShowHistory(true)}
                    title="Conversations history"
                  >
                    <History size={15} />
                  </Button>
                </>
              )}
              <Link
                href="/dashboard/assistant"
                onClick={() => setIsOpen(false)}
                className="size-7 inline-flex items-center justify-center rounded-md text-muted-foreground hover:text-foreground hover:bg-accent/50 transition-colors"
                title="Open full page"
              >
                <Maximize2 size={14} />
              </Link>
              <Button
                size="icon"
                variant="ghost"
                className="size-7 text-muted-foreground hover:text-foreground cursor-pointer"
                onClick={() => setIsOpen(false)}
                title="Close"
              >
                <X size={15} />
              </Button>
            </div>
          </div>

          {/* Body */}
          {showHistory ? (
            <div className="flex-1 overflow-y-auto p-3 space-y-1">
              <div className="flex items-center justify-between px-2 py-1 mb-1">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  Past Conversations
                </span>
                <button
                  type="button"
                  onClick={newChat}
                  className="text-xs text-primary hover:underline cursor-pointer flex items-center gap-1"
                >
                  <Plus size={12} /> New chat
                </button>
              </div>

              {loadingHistory ? (
                <div className="flex items-center justify-center gap-2 py-8 text-xs text-muted-foreground">
                  <Loader2 size={14} className="animate-spin text-primary" /> Loading…
                </div>
              ) : sessions.length === 0 ? (
                <p className="text-xs text-muted-foreground text-center py-8">
                  No saved conversations yet.
                </p>
              ) : (
                sessions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => openSession(s.id)}
                    className={`w-full text-left text-xs rounded-lg px-3 py-2.5 truncate cursor-pointer transition-colors block ${
                      sessionId === s.id
                        ? "bg-primary/10 text-primary font-medium"
                        : "hover:bg-accent/40 text-foreground/80"
                    }`}
                    title={s.title}
                  >
                    {s.title}
                  </button>
                ))
              )}
            </div>
          ) : (
            <div className="flex-1 overflow-y-auto p-3.5 space-y-3">
              {messages.length === 0 ? (
                <div className="h-full flex flex-col items-center justify-center text-center px-2 py-4">
                  <div className="size-11 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-3">
                    <Sparkles size={20} />
                  </div>
                  <p className="text-sm font-medium text-foreground mb-1">
                    Ask anything about your money
                  </p>
                  <p className="text-xs text-muted-foreground mb-4 max-w-[260px]">
                    Deterministic SQL over your ledger with semantic search across your transactions.
                  </p>

                  <div className="w-full space-y-1.5">
                    {STARTER_PROMPTS.map((prompt) => (
                      <button
                        key={prompt}
                        type="button"
                        onClick={() => handleSend(prompt)}
                        className="w-full text-left text-xs rounded-lg border border-border/80 bg-card/40 hover:bg-accent/40 px-3 py-2 transition-colors cursor-pointer text-foreground/90 truncate"
                      >
                        {prompt}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((m, i) =>
                  m.role === "user" ? (
                    <div key={i} className="flex justify-end">
                      <div className="max-w-[85%] rounded-2xl rounded-br-xs bg-primary text-primary-foreground px-3.5 py-2 text-xs leading-relaxed break-words">
                        {m.content}
                      </div>
                    </div>
                  ) : (
                    <div key={i} className="flex justify-start">
                      <div className="max-w-[88%] rounded-2xl rounded-bl-xs bg-card/60 border border-border/80 px-3.5 py-2.5 text-xs text-foreground">
                        {m.pending ? (
                          <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                            <Loader2 size={12} className="animate-spin text-primary" />
                            Analyzing ledger…
                          </span>
                        ) : (
                          <>
                            <p className="whitespace-pre-wrap leading-relaxed">{m.content}</p>
                            {m.sources && m.sources.length > 0 && (
                              <div className="flex flex-wrap gap-1 mt-2.5 pt-2 border-t border-border/40">
                                {m.sources.map((s, si) => (
                                  <span
                                    key={si}
                                    className="text-[10px] rounded-md border border-border/60 bg-background/50 px-1.5 py-0.5 text-muted-foreground truncate max-w-[180px]"
                                    title={`${s.merchant ?? "Unknown"} · ${s.date} · ${fmtMinor(s.amount)}`}
                                  >
                                    {s.merchant ?? "Tx"} {fmtMinor(s.amount) && `· ${fmtMinor(s.amount)}`}
                                  </span>
                                ))}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  )
                )
              )}
              <div ref={bottomRef} />
            </div>
          )}

          {/* Footer Input */}
          {!showHistory && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSend(input);
              }}
              className="p-2.5 border-t border-border/80 bg-card/40 flex items-center gap-1.5 shrink-0"
            >
              <Input
                ref={inputRef}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask about your finances…"
                className="h-9 text-xs flex-1 bg-background/60"
                maxLength={2000}
                disabled={sending}
              />
              <Button
                type="submit"
                size="icon"
                disabled={!input.trim() || sending}
                className="size-9 bg-primary text-primary-foreground hover:bg-primary/90 shrink-0 cursor-pointer"
                title="Send"
              >
                {sending ? <Loader2 size={14} className="animate-spin" /> : <Send size={14} />}
              </Button>
            </form>
          )}
        </div>
      )}
    </>
  );
}

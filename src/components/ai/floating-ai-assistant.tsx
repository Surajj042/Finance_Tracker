"use client";

import React, { useState, useEffect, useRef, useTransition, useCallback } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { AnimatePresence, motion } from "framer-motion";
import {
  X,
  Send,
  Loader2,
  Plus,
  History,
  Maximize2,
  ChevronLeft,
  Utensils,
  TrendingUp,
  Repeat,
  ArrowRight,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { usePreferences } from "@/components/providers/preferences-provider";
import { usePrivacy } from "@/hooks/use-privacy";
import { Money } from "@/components/ui/money";
import { redactMonetaryText } from "@/lib/currency";
import { AssistantLogo } from "@/components/ai/assistant-logo";
import { ChatMarkdown } from "@/components/ai/chat-markdown";
import {
  getChatMessages,
  getChatSessions,
  sendChatMessage,
  type ChatSessionSummary,
  type ChatSource,
  type ChatTurn,
} from "@/app/(workspace)/dashboard/actions/ai-actions";

const STARTER_PROMPTS = [
  {
    icon: Utensils,
    label: "Dining & Food",
    prompt: "How much did I spend on food last month?",
  },
  {
    icon: TrendingUp,
    label: "Top Expenses",
    prompt: "What were my top 5 expenses this month?",
  },
  {
    icon: Repeat,
    label: "Subscriptions",
    prompt: "Find all recurring subscriptions",
  },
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
  const { isPrivacyMode } = usePrivacy();

  const [isOpen, setIsOpen] = useState(false);
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [input, setInput] = useState("");
  const [showHistory, setShowHistory] = useState(false);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [aiAvailable, setAiAvailable] = useState(true);
  const [sending, startSend] = useTransition();

  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  // If already on the dedicated full-screen assistant page, don't show floating button
  const isDedicatedPage = pathname === "/dashboard/assistant";

  // Keyboard shortcut listener (Cmd+J / Ctrl+J to toggle, Escape to close) + custom open trigger
  useEffect(() => {
    if (isDedicatedPage) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "j") {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      } else if (e.key === "Escape" && isOpen) {
        setIsOpen(false);
      }
    };

    const handleCustomOpen = () => setIsOpen(true);

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("finspace:open-ai-assistant", handleCustomOpen);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("finspace:open-ai-assistant", handleCustomOpen);
    };
  }, [isOpen, isDedicatedPage]);

  // Load chat sessions when opened
  useEffect(() => {
    if (!isOpen) return;
    let alive = true;
    queueMicrotask(() => {
      if (alive) setLoadingHistory(true);
    });
    getChatSessions()
      .then((data) => {
        if (alive) setSessions(data.sessions || []);
      })
      .catch(() => {})
      .finally(() => {
        if (alive) setLoadingHistory(false);
      });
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

  // Focus input on open and adjust textarea height
  useEffect(() => {
    if (isOpen && !showHistory) {
      const timer = setTimeout(() => {
        if (textareaRef.current) {
          textareaRef.current.focus();
        }
      }, 150);
      return () => clearTimeout(timer);
    }
  }, [isOpen, showHistory]);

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
    if (textareaRef.current) {
      textareaRef.current.focus();
    }
  };

  const handleSend = useCallback((text: string) => {
    const question = text.trim();
    if (!question || sending) return;

    setInput("");
    if (textareaRef.current) {
      textareaRef.current.style.height = "auto";
    }

    setMessages((prev) => [
      ...prev,
      { role: "user", content: question },
      { role: "assistant", content: "", pending: true },
    ]);

    startSend(async () => {
      try {
        const turn: ChatTurn = await sendChatMessage(sessionId, question, pathname);
        setAiAvailable(Boolean(turn.aiAvailable));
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
  }, [sending, sessionId, pathname]);

  const fmtMinor = (minor: number | null) => {
    if (minor == null) return "";
    if (typeof formatCurrency === "function") {
      return formatCurrency(minor);
    }
    return `${preferences?.currency || "Rs."} ${(minor / 100).toFixed(2)}`;
  };

  if (isDedicatedPage) {
    return null;
  }

  return (
    <>
      {/* Refined Floating Action Button (FAB) */}
      {/* Redundant close button fix: Floating button is hidden when panel is open */}
      <AnimatePresence>
        {!isOpen && (
          <motion.div
            initial={{ opacity: 0, scale: 0.9, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.9, y: 10 }}
            transition={{ duration: 0.18, ease: "easeOut" }}
            className="fixed right-4 bottom-[calc(5rem+env(safe-area-inset-bottom))] lg:right-6 lg:bottom-6 z-40"
          >
            <button
              type="button"
              onClick={() => setIsOpen(true)}
              aria-label="Open AI Assistant"
              aria-expanded={false}
              title="Ledger AI Assistant (⌘J)"
              className="group relative flex items-center justify-center size-14 rounded-full bg-zinc-950/90 dark:bg-zinc-900/95 hover:bg-zinc-900 dark:hover:bg-zinc-800 text-zinc-100 border border-white/15 shadow-[0_12px_36px_rgba(0,0,0,0.4),inset_0_1px_0_0_rgba(255,255,255,0.18)] hover:border-white/30 hover:shadow-[0_16px_48px_rgba(0,0,0,0.55),inset_0_1px_0_0_rgba(255,255,255,0.3)] hover:scale-[1.05] active:scale-[0.95] transition-all duration-200 cursor-pointer backdrop-blur-xl"
            >
              <AssistantLogo
                className="size-8 text-blue-400 group-hover:text-blue-300 group-hover:scale-105 group-hover:rotate-6 transition-all duration-300"
              />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Floating Chat Panel Shell */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="dialog"
            aria-label="FinSpace AI Assistant"
            initial={{ opacity: 0, y: 14, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.2, ease: [0.16, 1, 0.3, 1] }}
            className={cn(
              "fixed z-50 flex flex-col overflow-hidden bg-background/95 dark:bg-[#0c0e14]/95 text-foreground backdrop-blur-xl border border-border/80 dark:border-white/[0.08] shadow-[0_24px_60px_rgba(0,0,0,0.45),0_0_0_1px_rgba(255,255,255,0.06)]",
              // Mobile viewports: Fullscreen / 100dvh sheet with safe-area padding
              "max-sm:inset-0 max-sm:h-[100dvh] max-sm:w-full max-sm:rounded-none max-sm:border-0",
              // Desktop viewports: Precision floating popover
              "sm:right-6 sm:bottom-6 sm:w-[420px] sm:h-[580px] sm:max-h-[calc(100dvh-3rem)] sm:rounded-2xl"
            )}
          >
            {/* Header */}
            <div className="px-4 py-3 border-b border-border/60 dark:border-white/[0.07] flex items-center justify-between bg-card/40 dark:bg-white/[0.02] shrink-0">
              <div className="flex items-center gap-2.5 min-w-0">
                <div className="size-7 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
                  <AssistantLogo size={16} />
                </div>
                <h3 className="font-semibold text-xs sm:text-sm text-foreground tracking-tight truncate">
                  Ledger AI
                </h3>
              </div>

              {/* Utility actions */}
              <div className="flex items-center gap-1 shrink-0">
                {showHistory ? (
                  <Button
                    size="icon"
                    variant="ghost"
                    className="size-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/[0.06] cursor-pointer"
                    onClick={() => setShowHistory(false)}
                    title="Back to chat"
                    aria-label="Back to chat"
                  >
                    <ChevronLeft size={16} />
                  </Button>
                ) : (
                  <>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/[0.06] cursor-pointer"
                      onClick={newChat}
                      title="New conversation"
                      aria-label="New conversation"
                    >
                      <Plus size={15} />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="size-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/[0.06] cursor-pointer"
                      onClick={() => setShowHistory(true)}
                      title="Conversations history"
                      aria-label="Conversations history"
                    >
                      <History size={15} />
                    </Button>
                  </>
                )}
                <Link
                  href="/dashboard/assistant"
                  onClick={() => setIsOpen(false)}
                  className="size-8 hidden sm:inline-flex items-center justify-center rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/[0.06] transition-colors"
                  title="Open full page"
                  aria-label="Open full page"
                >
                  <Maximize2 size={14} />
                </Link>
                <Button
                  size="icon"
                  variant="ghost"
                  className="size-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-white/[0.06] cursor-pointer"
                  onClick={() => setIsOpen(false)}
                  title="Close"
                  aria-label="Close"
                >
                  <X size={15} />
                </Button>
              </div>
            </div>

            {/* Body */}
            {showHistory ? (
              <div className="flex-1 overflow-y-auto p-3.5 space-y-1.5">
                <div className="flex items-center justify-between px-2 py-1 mb-1">
                  <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                    Past Conversations
                  </span>
                  <button
                    type="button"
                    onClick={newChat}
                    className="text-xs text-blue-500 hover:text-blue-400 font-medium cursor-pointer flex items-center gap-1 transition-colors"
                  >
                    <Plus size={12} /> New chat
                  </button>
                </div>

                {loadingHistory ? (
                  <div className="flex items-center justify-center gap-2 py-12 text-xs text-muted-foreground">
                    <Loader2 size={14} className="animate-spin text-blue-500" /> Loading…
                  </div>
                ) : sessions.length === 0 ? (
                  <div className="flex flex-col items-center justify-center text-center py-12 px-4">
                    <div className="size-9 rounded-full bg-white/[0.03] border border-white/[0.06] flex items-center justify-center mb-2.5 text-muted-foreground">
                      <History size={16} />
                    </div>
                    <p className="text-xs text-muted-foreground font-medium">
                      No saved conversations yet.
                    </p>
                  </div>
                ) : (
                  sessions.map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => openSession(s.id)}
                      className={cn(
                        "w-full text-left text-xs rounded-xl px-3.5 py-2.5 truncate cursor-pointer transition-all block border",
                        sessionId === s.id
                          ? "bg-blue-500/10 border-blue-500/25 text-blue-400 font-medium"
                          : "border-border/40 dark:border-white/[0.04] bg-card/30 dark:bg-white/[0.02] hover:bg-accent/40 text-foreground/80 hover:text-foreground"
                      )}
                      title={s.title}
                    >
                      <div className="truncate font-medium">{s.title}</div>
                      {s.updatedAt && (
                        <div className="text-[10px] text-muted-foreground mt-0.5 font-mono">
                          {new Date(s.updatedAt).toLocaleDateString(undefined, {
                            month: "short",
                            day: "numeric",
                          })}
                        </div>
                      )}
                    </button>
                  ))
                )}
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto p-4 space-y-3.5">
                {messages.length === 0 ? (
                  <div className="h-full flex flex-col items-center justify-center text-center px-2 py-4">
                    <div className="size-12 sm:size-14 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center mb-3.5 shadow-sm">
                      <AssistantLogo className="size-6 sm:size-7" />
                    </div>
                    <h4 className="text-sm font-semibold text-foreground mb-1 tracking-tight">
                      Ask anything about your money
                    </h4>
                    <p className="text-xs text-muted-foreground mb-4 max-w-[280px] leading-relaxed">
                      Instant answers from your transactions, budgets, and recurring bills.
                    </p>

                    {/* Upgraded Suggestion Cards */}
                    <div className="w-full space-y-2">
                      {STARTER_PROMPTS.map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.prompt}
                            type="button"
                            onClick={() => handleSend(item.prompt)}
                            className="group w-full text-left rounded-xl bg-card/40 dark:bg-white/[0.03] hover:bg-accent/40 dark:hover:bg-white/[0.07] border border-border/80 dark:border-white/[0.06] hover:border-border dark:hover:border-white/[0.12] p-2.5 sm:p-3 transition-all duration-150 cursor-pointer flex items-center justify-between gap-3 shadow-xs"
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <div className="size-7 rounded-lg bg-blue-500/10 border border-blue-500/15 text-blue-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                                <Icon size={14} />
                              </div>
                              <div className="min-w-0">
                                <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/80">
                                  {item.label}
                                </span>
                                <span className="block text-xs text-foreground/90 group-hover:text-foreground font-medium truncate">
                                  {item.prompt}
                                </span>
                              </div>
                            </div>
                            <ArrowRight
                              size={13}
                              className="text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all shrink-0"
                            />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  messages.map((m, i) =>
                    m.role === "user" ? (
                      <div key={i} className="flex justify-end">
                        <div className="max-w-[85%] rounded-2xl rounded-br-xs bg-blue-600 text-white px-3.5 py-2 text-xs leading-relaxed break-words shadow-xs">
                          {isPrivacyMode ? redactMonetaryText(m.content) : m.content}
                        </div>
                      </div>
                    ) : (
                      <div key={i} className="flex items-start gap-2.5 justify-start">
                        <div className="size-6 rounded-md bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                          <AssistantLogo size={13} />
                        </div>
                        <div className="max-w-[88%] rounded-2xl rounded-bl-xs bg-card/70 dark:bg-white/[0.04] border border-border/80 dark:border-white/[0.08] px-3.5 py-2.5 text-xs text-foreground shadow-xs">
                          {m.pending ? (
                            <div className="flex items-center gap-2 py-0.5">
                              <div className="flex items-center gap-1">
                                <span className="size-1.5 rounded-full bg-blue-500 dark:bg-blue-400 animate-pulse" />
                                <span className="size-1.5 rounded-full bg-blue-500 dark:bg-blue-400 animate-pulse [animation-delay:150ms]" />
                                <span className="size-1.5 rounded-full bg-blue-500 dark:bg-blue-400 animate-pulse [animation-delay:300ms]" />
                              </div>
                              <span className="text-[11px] text-muted-foreground font-medium">
                                Analyzing ledger…
                              </span>
                            </div>
                          ) : (
                            <>
                              <ChatMarkdown
                                content={
                                  isPrivacyMode ? redactMonetaryText(m.content) : m.content
                                }
                                onNavigate={() => setIsOpen(false)}
                              />
                              {m.sources && m.sources.length > 0 && (
                                <div className="flex flex-wrap gap-1.5 mt-2.5 pt-2 border-t border-border/40 dark:border-white/[0.06]">
                                  {m.sources.map((s, si) => (
                                    <span
                                      key={si}
                                      className="inline-flex items-center gap-1 text-[10px] font-mono tabular-nums rounded-md border border-border/60 dark:border-white/[0.08] bg-background/50 dark:bg-white/[0.03] px-1.5 py-0.5 text-muted-foreground truncate max-w-[200px]"
                                      title={isPrivacyMode ? `${s.merchant ?? "Unknown"} · ${s.date}` : `${s.merchant ?? "Unknown"} · ${s.date} · ${fmtMinor(s.amount)}`}
                                    >
                                      <span className="text-foreground/80 font-medium truncate max-w-[110px]">
                                        {s.merchant ?? "Tx"}
                                      </span>
                                      {s.amount != null && (
                                        <>
                                          <span className="opacity-40">·</span>
                                          <Money cents={s.amount} className="text-foreground font-semibold" />
                                        </>
                                      )}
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

            {/* Unified Command-Bar Composer */}
            {!showHistory && (
              <div className="p-3 border-t border-border/60 dark:border-white/[0.07] bg-card/30 dark:bg-white/[0.02] shrink-0 pb-[max(0.75rem,env(safe-area-inset-bottom))] space-y-2">
                {!aiAvailable && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl border border-primary/25 bg-primary/5 text-[11px]">
                    <span className="text-muted-foreground">
                      AI provider not active — using SQL fallback.
                    </span>
                    <Link
                      href="/settings/ai"
                      onClick={() => setIsOpen(false)}
                      className="text-primary hover:underline font-medium shrink-0"
                    >
                      Enable or add key →
                    </Link>
                  </div>
                )}
                <div className="flex items-center gap-2 rounded-2xl bg-background/80 dark:bg-white/[0.04] border border-border/80 dark:border-white/[0.08] focus-within:border-blue-500/50 focus-within:ring-2 focus-within:ring-blue-500/15 transition-all px-3 py-1.5 shadow-xs">
                  <textarea
                    ref={textareaRef}
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      e.target.style.height = "auto";
                      e.target.style.height = `${Math.min(e.target.scrollHeight, 120)}px`;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSend(input);
                      }
                    }}
                    placeholder="Ask about your finances…"
                    rows={1}
                    className="flex-1 resize-none bg-transparent text-base lg:text-xs text-foreground placeholder:text-muted-foreground focus:outline-none max-h-[120px] leading-normal py-1"
                    maxLength={2000}
                    disabled={sending}
                  />

                  <Button
                    type="button"
                    size="icon"
                    onClick={() => handleSend(input)}
                    disabled={!input.trim() || sending}
                    title="Send"
                    aria-label="Send message"
                    className={cn(
                      "size-7 rounded-lg transition-all duration-150 cursor-pointer shrink-0 self-end mb-0.5",
                      input.trim() && !sending
                        ? "bg-blue-600 hover:bg-blue-500 text-white shadow-xs active:scale-95"
                        : "bg-muted text-muted-foreground/50 cursor-not-allowed border border-transparent"
                    )}
                  >
                    {sending ? (
                      <Loader2 size={13} className="animate-spin text-white" />
                    ) : (
                      <Send size={13} />
                    )}
                  </Button>
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

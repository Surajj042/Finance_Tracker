"use client";

import { CompactHeader } from "@/components/layout/compact-header";

/**
 * Feature 6 — AI Finance Assistant: hybrid SQL + RAG chat over the user's own
 * financial history. The backend answers from exact PostgreSQL aggregates and
 * pgvector retrieval; the UI never invents numbers — sources are shown as
 * chips under each answer.
 */

import React, { useEffect, useRef, useState, useTransition, useCallback } from "react";
import Link from "next/link";
import {
  History,
  Loader2,
  Plus,
  Send,
  Utensils,
  TrendingUp,
  Repeat,
  Coffee,
  ArrowRight,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { GlobalSearch } from "@/components/layout/global-search";
import { PrivacyToggle } from "@/components/layout/privacy-toggle";
import { Money } from "@/components/ui/money";
import { redactMonetaryText } from "@/lib/currency";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { usePreferences } from "@/components/providers/preferences-provider";
import { usePrivacy } from "@/hooks/use-privacy";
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
    label: "Recent Purchases",
    prompt: "Did I buy any gifts recently?",
  },
  {
    icon: Coffee,
    label: "Merchant Search",
    prompt: "Find all coffee-related expenses",
  },
];

interface DisplayMessage {
  role: "user" | "assistant";
  content: string;
  sources?: ChatSource[];
  pending?: boolean;
}

export default function AssistantClient({ user }: { user?: any }) {
  const { navPlacement } = useNavPlacement();
  const { formatCurrency } = usePreferences();
  const { isPrivacyMode } = usePrivacy();
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [input, setInput] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, startSend] = useTransition();
  const [aiAvailable, setAiAvailable] = useState(true);
  const [historyOpen, setHistoryOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    let alive = true;
    getChatSessions()
      .then((data) => alive && setSessions(data.sessions))
      .catch(() => {}) // a fresh user has no sessions — empty state is fine
      .finally(() => alive && setLoadingHistory(false));
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const openSession = async (id: string) => {
    setSessionId(id);
    setHistoryOpen(false);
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
        let finalTurn: ChatTurn | null = null;
        if (typeof window !== "undefined" && typeof window.fetch === "function") {
          try {
            const res = await fetch("/api/ai/chat/stream", {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ sessionId, content: question, currentPath: "/dashboard/assistant" }),
            });
            if (res.ok && res.body) {
              const reader = res.body.getReader();
              const decoder = new TextDecoder();
              let buffer = "";
              let streamed = "";
              while (true) {
                const { value, done } = await reader.read();
                if (done) break;
                buffer += decoder.decode(value, { stream: true });
                const lines = buffer.split("\n\n");
                buffer = lines.pop() ?? "";
                for (const block of lines) {
                  if (!block.startsWith("data: ")) continue;
                  const payload = JSON.parse(block.slice(6));
                  if (payload.type === "delta" && typeof payload.delta === "string") {
                    streamed += payload.delta;
                    setMessages((prev) => [
                      ...prev.slice(0, -1),
                      { role: "assistant", content: streamed, pending: false },
                    ]);
                  } else if (payload.type === "done") {
                    finalTurn = payload as ChatTurn;
                  }
                }
              }
            }
          } catch {
            // Fall back to Server Action JSON path if SSE route isn't active
          }
        }

        const turn: ChatTurn =
          finalTurn ?? (await sendChatMessage(sessionId, question, "/dashboard/assistant"));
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
          ...prev.slice(0, -1),
          { role: "assistant", content: turn.answer, sources: turn.sources },
        ]);
      } catch (err: unknown) {
        setMessages((prev) => prev.filter((m) => !m.pending));
        toast.error(err instanceof Error ? err.message : "The assistant could not answer");
      }
    });
  }, [sending, sessionId]);

  const fmtAmount = (minor: number | null) =>
    minor == null ? "" : formatCurrency(minor);

  // Shared by the desktop sidebar and the mobile History sheet
  const renderSessionList = () => {
    if (loadingHistory) {
      return (
        <div className="flex items-center gap-2 text-xs text-muted-foreground p-3">
          <Loader2 size={13} className="animate-spin text-blue-500" /> Loading…
        </div>
      );
    }
    if (sessions.length === 0) {
      return (
        <div className="flex flex-col items-center justify-center text-center p-6 text-muted-foreground">
          <History size={16} className="mb-2 opacity-50" />
          <p className="text-xs">No conversations yet.</p>
        </div>
      );
    }
    return (
      <div className="space-y-1">
        {sessions.map((s) => (
          <button
            key={s.id}
            type="button"
            onClick={() => openSession(s.id)}
            className={cn(
              "w-full text-left text-xs rounded-xl px-3 py-2.5 truncate cursor-pointer transition-colors block border",
              sessionId === s.id
                ? "bg-blue-500/10 border-blue-500/25 text-blue-400 font-medium"
                : "border-transparent hover:bg-accent/40 text-foreground/80 hover:text-foreground"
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
        ))}
      </div>
    );
  };

  return (
    <>
      <CompactHeader placement={navPlacement} className={`h-16 border-b border-border px-4 md:px-8 flex items-center justify-between max-lg:bg-background max-lg:backdrop-blur-none bg-background/80 backdrop-blur-md z-10 shrink-0 ${navPlacement === "top" ? "lg:hidden" : ""}`}>
          <div className="flex items-center gap-3">
            <div className="size-8 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center shrink-0">
              <AssistantLogo size={18} />
            </div>
            <h1 className="text-base font-semibold tracking-tight hidden sm:block">
              AI Finance Assistant
            </h1>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <GlobalSearch />
            <div className="hidden min-[360px]:flex">
              <PrivacyToggle />
            </div>
            <ProfileDropdown user={user} />
          </div>
      </CompactHeader>

      <main className="flex-1 overflow-y-auto w-full">
        <div className="px-4 sm:px-6 lg:px-8 pt-6 md:pt-8 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-8 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 mb-6">
            <div>
              <div className="flex items-center gap-2.5 mb-1.5">
                <div className="size-8 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center shrink-0 sm:hidden">
                  <AssistantLogo size={18} />
                </div>
                <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground">
                  AI Finance Assistant
                </h1>
              </div>
              <p className="text-muted-foreground text-sm max-w-2xl">
                Deterministic SQL queries over your ledger and semantic vector retrieval across transactions.
                Get precise totals, trends, and itemized evidence.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 w-full md:w-auto">
              <Button
                onClick={() => setHistoryOpen(true)}
                variant="outline"
                className="border-border hover:bg-accent hover:text-foreground cursor-pointer lg:hidden"
              >
                <History size={16} className="mr-2" /> History
              </Button>
              <Button
                onClick={newChat}
                variant="outline"
                className="border-border hover:bg-accent hover:text-foreground cursor-pointer"
              >
                <Plus size={16} className="mr-2" /> New chat
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[280px_1fr] gap-6">
            {/* Sessions — desktop sidebar; on mobile the History sheet covers it */}
            <aside className="hidden lg:flex flex-col bg-card/30 dark:bg-white/[0.02] border border-border/80 dark:border-white/[0.06] rounded-2xl p-3 h-[620px] overflow-y-auto shadow-xs">
              <div className="flex items-center justify-between px-2 mb-2">
                <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider">
                  Conversations
                </span>
                <button
                  type="button"
                  onClick={newChat}
                  className="text-xs text-primary hover:text-primary/80 font-medium cursor-pointer flex items-center gap-1"
                >
                  <Plus size={12} /> New
                </button>
              </div>
              {renderSessionList()}
            </aside>

            {/* Mobile conversation history */}
            <Sheet open={historyOpen} onOpenChange={setHistoryOpen}>
              <SheetContent
                side="bottom"
                showCloseButton={false}
                className="rounded-t-2xl max-h-[75dvh] overflow-y-auto hide-scrollbar px-4 pt-3 pb-[calc(1rem+env(safe-area-inset-bottom))]"
              >
                <SheetTitle className="text-sm uppercase tracking-wider text-muted-foreground px-1 mb-3">
                  Conversations
                </SheetTitle>
                {renderSessionList()}
              </SheetContent>
            </Sheet>

            {/* Chat panel */}
            <div className={cn(
              "flex flex-col bg-card/30 dark:bg-white/[0.02] border border-border/80 dark:border-white/[0.06] rounded-2xl overflow-hidden shadow-xs",
              messages.length === 0
                ? "lg:h-[620px]"
                : "h-[calc(100dvh-16rem)] min-h-[260px] max-h-[680px] sm:h-[calc(100dvh-19rem)] lg:h-[620px]"
            )}>
              <div className="flex-1 min-h-0 overflow-y-auto p-3.5 sm:p-4 md:p-6 space-y-4">
                {messages.length === 0 && (
                  <div className="min-h-full flex flex-col items-center px-2 sm:px-4 py-4 sm:py-8 max-w-xl mx-auto">
                    <div className="my-auto flex w-full flex-col items-center text-center">
                      <div className="size-14 sm:size-16 lg:size-20 rounded-2xl bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center mb-4 shadow-sm shrink-0">
                        <AssistantLogo className="size-7 sm:size-8 lg:size-10" />
                      </div>
                      <h2 className="text-base sm:text-lg font-semibold tracking-tight text-foreground mb-1.5">
                        Ask anything about your money
                      </h2>
                      <p className="text-xs sm:text-sm text-muted-foreground max-w-md mb-6 leading-relaxed">
                        Instant answers from your transactions, budgets, and recurring bills.
                        Precision SQL aggregation with itemized transaction citations.
                      </p>

                      {/* Upgraded prompt cards grid */}
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 w-full">
                        {STARTER_PROMPTS.map((item) => {
                          const Icon = item.icon;
                          return (
                            <button
                              key={item.prompt}
                              type="button"
                              onClick={() => handleSend(item.prompt)}
                              className="group text-left rounded-xl border border-border/80 dark:border-white/[0.06] bg-card/40 dark:bg-white/[0.03] hover:bg-accent/40 dark:hover:bg-white/[0.07] p-3 cursor-pointer transition-all duration-150 flex items-center justify-between gap-3 shadow-xs"
                            >
                              <div className="flex items-center gap-2.5 min-w-0">
                                <div className="size-7 rounded-lg bg-blue-500/10 border border-blue-500/15 text-blue-400 flex items-center justify-center shrink-0 group-hover:scale-105 transition-transform">
                                  <Icon size={14} />
                                </div>
                                <div className="min-w-0">
                                  <span className="block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                                    {item.label}
                                  </span>
                                  <span className="block text-xs text-foreground/90 group-hover:text-foreground font-medium truncate">
                                    {item.prompt}
                                  </span>
                                </div>
                              </div>
                              <ArrowRight
                                size={14}
                                className="text-muted-foreground group-hover:text-foreground group-hover:translate-x-0.5 transition-all shrink-0"
                              />
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                )}

                {messages.map((m, i) =>
                  m.role === "user" ? (
                    <div key={i} className="flex justify-end">
                      <div className="max-w-[85%] sm:max-w-[75%] rounded-2xl rounded-br-xs bg-blue-600 text-white px-4 py-2.5 text-sm break-words shadow-xs">
                        {m.content}
                      </div>
                    </div>
                  ) : (
                    <div key={i} className="flex items-start gap-3 justify-start">
                      <div className="size-7 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-400 flex items-center justify-center shrink-0 mt-0.5 shadow-xs">
                        <AssistantLogo size={15} />
                      </div>
                      <div className="max-w-[88%] sm:max-w-[82%] rounded-2xl rounded-bl-xs bg-card/70 dark:bg-white/[0.04] border border-border/80 dark:border-white/[0.08] px-4 py-3 shadow-xs">
                        {m.pending ? (
                          <div className="flex items-center gap-2.5 py-1">
                            <div className="flex items-center gap-1">
                              <span className="size-1.5 rounded-full bg-blue-500 dark:bg-blue-400 animate-pulse" />
                              <span className="size-1.5 rounded-full bg-blue-500 dark:bg-blue-400 animate-pulse [animation-delay:150ms]" />
                              <span className="size-1.5 rounded-full bg-blue-500 dark:bg-blue-400 animate-pulse [animation-delay:300ms]" />
                            </div>
                            <span className="text-xs text-muted-foreground font-medium">
                              Analyzing ledger data…
                            </span>
                          </div>
                        ) : (
                          <>
                            <ChatMarkdown
                              content={
                                isPrivacyMode ? redactMonetaryText(m.content) : m.content
                              }
                              className="text-sm"
                            />
                            {m.sources && m.sources.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 mt-3 pt-2.5 border-t border-border/40 dark:border-white/[0.06]">
                                {m.sources.map((s, si) => (
                                  <span
                                    key={si}
                                    className="inline-flex items-center gap-1 text-[11px] font-mono tabular-nums rounded-md border border-border/60 dark:border-white/[0.08] bg-background/50 dark:bg-white/[0.03] px-2 py-0.5 text-muted-foreground truncate max-w-[240px]"
                                    title={isPrivacyMode ? `${s.merchant ?? "Unknown"} · ${s.date}` : `${s.merchant ?? "Unknown"} · ${s.date} · ${fmtAmount(s.amount)}`}
                                  >
                                    <span className="text-foreground/80 font-medium truncate max-w-[120px]">
                                      {s.merchant ?? "Unknown"}
                                    </span>
                                    <span className="opacity-40">·</span>
                                    <span>{s.date}</span>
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
                )}
                <div ref={bottomRef} />
              </div>

              {/* Composer */}
              <div className="p-3 md:p-4 border-t border-border/60 dark:border-white/[0.07] bg-card/20 dark:bg-white/[0.01] shrink-0 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:pb-4 space-y-2">
                {!aiAvailable && (
                  <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 rounded-xl border border-primary/25 bg-primary/5 text-xs">
                    <span className="text-muted-foreground">
                      Running in deterministic SQL fallback. Add your own API key for conversational answers.
                    </span>
                    <div className="flex items-center gap-3 shrink-0 font-medium">
                      <Link href="/settings/ai" className="text-primary hover:underline">
                        Add API key →
                      </Link>
                      <Link href="/dashboard/help" className="text-muted-foreground hover:text-foreground">
                        How to get a key
                      </Link>
                    </div>
                  </div>
                )}
                <div className="flex items-center gap-2.5 rounded-2xl bg-background/80 dark:bg-white/[0.04] border border-border/80 dark:border-white/[0.08] focus-within:border-blue-500/50 focus-within:ring-2 focus-within:ring-blue-500/15 transition-all px-3.5 py-2 shadow-xs">
                  <textarea
                    ref={textareaRef}
                    value={input}
                    onChange={(e) => {
                      setInput(e.target.value);
                      e.target.style.height = "auto";
                      e.target.style.height = `${Math.min(e.target.scrollHeight, 140)}px`;
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey) {
                        e.preventDefault();
                        handleSend(input);
                      }
                    }}
                    placeholder="e.g. How much did I spend on transport last month?"
                    rows={1}
                    className="flex-1 resize-none bg-transparent text-base lg:text-sm text-foreground placeholder:text-muted-foreground focus:outline-none max-h-[140px] leading-normal py-1"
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
                      "size-8 rounded-lg transition-all duration-150 cursor-pointer shrink-0 self-end mb-0.5",
                      input.trim() && !sending
                        ? "bg-blue-600 hover:bg-blue-500 text-white shadow-xs active:scale-95"
                        : "bg-muted text-muted-foreground/50 cursor-not-allowed border border-transparent"
                    )}
                  >
                    {sending ? (
                      <Loader2 size={15} className="animate-spin text-white" />
                    ) : (
                      <Send size={15} />
                    )}
                  </Button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>
    </>
  );
}

"use client";

/**
 * Feature 6 — AI Finance Assistant: hybrid SQL + RAG chat over the user's own
 * financial history. The backend answers from exact PostgreSQL aggregates and
 * pgvector retrieval; the UI never invents numbers — sources are shown as
 * chips under each answer.
 */

import React, { useEffect, useRef, useState, useTransition } from "react";
import { History, Loader2, Plus, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { GlobalSearch } from "@/components/layout/global-search";
import { useNavPlacement } from "@/components/layout/nav-shell";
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
  "Did I buy any gifts recently?",
  "Find all coffee-related expenses",
];

interface DisplayMessage {
  role: "user" | "assistant";
  content: string;
  sources?: ChatSource[];
  pending?: boolean;
}

export default function AssistantClient({ user }: { user?: any }) {
  const { navPlacement } = useNavPlacement();
  const { preferences } = usePreferences();
  const [sessions, setSessions] = useState<ChatSessionSummary[]>([]);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [messages, setMessages] = useState<DisplayMessage[]>([]);
  const [input, setInput] = useState("");
  const [loadingHistory, setLoadingHistory] = useState(true);
  const [sending, startSend] = useTransition();
  const [historyOpen, setHistoryOpen] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    getChatSessions()
      .then(data => alive && setSessions(data.sessions))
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
      setMessages(data.messages.map(m => ({ role: m.role, content: m.content })));
    } catch {
      toast.error("Could not load that conversation");
    }
  };

  const newChat = () => {
    setSessionId(null);
    setMessages([]);
  };

  const send = (text: string) => {
    const question = text.trim();
    if (!question || sending) return;
    setInput("");
    setMessages(prev => [...prev, { role: "user", content: question }, { role: "assistant", content: "", pending: true }]);
    startSend(async () => {
      try {
        const turn: ChatTurn = await sendChatMessage(sessionId, question);
        if (!sessionId) setSessionId(turn.sessionId);
        setSessions(prev => {
          const exists = prev.some(s => s.id === turn.sessionId);
          const title = question.slice(0, 60);
          return exists
            ? prev
            : [{ id: turn.sessionId, title, updatedAt: new Date().toISOString() }, ...prev];
        });
        setMessages(prev => [
          ...prev.filter(m => !m.pending),
          { role: "assistant", content: turn.answer, sources: turn.sources },
        ]);
      } catch (err: unknown) {
        setMessages(prev => prev.filter(m => !m.pending));
        toast.error(err instanceof Error ? err.message : "The assistant could not answer");
      }
    });
  };

  const fmtAmount = (minor: number | null) =>
    minor == null
      ? ""
      : `${preferences.currency} ${(minor / 100).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  // Shared by the desktop sidebar and the mobile History sheet
  const renderSessionList = () => {
    if (loadingHistory) {
      return (
        <div className="flex items-center gap-2 text-xs text-muted-foreground p-2">
          <Loader2 size={12} className="animate-spin" /> Loading…
        </div>
      );
    }
    if (sessions.length === 0) {
      return <p className="text-xs text-muted-foreground p-2">No conversations yet.</p>;
    }
    return sessions.map(s => (
      <button
        key={s.id}
        type="button"
        onClick={() => openSession(s.id)}
        className={`w-full text-left text-sm rounded-lg px-3 py-2.5 truncate cursor-pointer transition-colors ${
          sessionId === s.id ? "bg-primary/10 text-primary" : "hover:bg-accent/40 text-foreground/80"
        }`}
        title={s.title}
      >
        {s.title}
      </button>
    ));
  };

  return (
    <>
      {navPlacement === "side" && (
        <header className="h-16 border-b border-border px-4 md:px-8 flex items-center justify-between max-md:bg-background max-md:backdrop-blur-none bg-background/80 backdrop-blur-md z-10 shrink-0">
          <div className="flex items-center gap-3">
            <Sparkles size={18} className="text-primary" />
            <h1 className="text-lg font-medium hidden sm:block">AI Finance Assistant</h1>
          </div>
          <div className="flex items-center gap-2">
            <GlobalSearch />
            <ProfileDropdown user={user} />
          </div>
        </header>
      )}

      <div className="flex-1 overflow-y-auto w-full">
        <div className="px-4 sm:px-6 lg:px-8 py-6 md:py-8 pb-24 md:pb-8 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full">
          <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-4 mb-6">
            <div>
              <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground mb-1">
                AI Finance Assistant
              </h1>
              <p className="text-muted-foreground text-sm">
                Ask about your financial history — answers come from exact SQL over your ledger and semantic search over your transactions.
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
              <Button onClick={newChat} variant="outline" className="border-border hover:bg-accent hover:text-foreground cursor-pointer">
                <Plus size={16} className="mr-2" /> New chat
              </Button>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[260px_1fr] gap-6">
            {/* Sessions — desktop sidebar; on mobile the History sheet covers it */}
            <aside className="hidden lg:flex flex-col bg-card/20 border border-border rounded-2xl p-3 h-[560px] overflow-y-auto">
              <p className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider px-2 mb-2">
                Conversations
              </p>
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

            {/* Chat panel — fills the viewport on phones so the input stays
                pinned above the keyboard; fixed height on larger screens */}
            <div className="flex flex-col bg-card/20 border border-border rounded-2xl overflow-hidden h-[calc(100dvh-21rem)] min-h-[380px] sm:h-[calc(100dvh-24rem)] sm:min-h-[440px] lg:h-[560px] lg:min-h-0">
              <div className="flex-1 overflow-y-auto p-4 md:p-6 space-y-4">
                {messages.length === 0 && (
                  <div className="h-full flex flex-col items-center justify-center text-center gap-6">
                    <div className="w-14 h-14 bg-primary/10 rounded-full flex items-center justify-center">
                      <Sparkles className="w-7 h-7 text-primary" />
                    </div>
                    <div>
                      <p className="font-medium mb-1">Ask anything about your money</p>
                      <p className="text-xs text-muted-foreground max-w-[340px]">
                        Quantitative questions run deterministic SQL; fuzzy questions search your transactions semantically.
                      </p>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-w-lg w-full">
                      {STARTER_PROMPTS.map(prompt => (
                        <button
                          key={prompt}
                          type="button"
                          onClick={() => send(prompt)}
                          className="text-xs text-left rounded-xl border border-border bg-background/50 hover:bg-accent/40 px-3 py-2.5 cursor-pointer transition-colors"
                        >
                          {prompt}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {messages.map((m, i) =>
                  m.role === "user" ? (
                    <div key={i} className="flex justify-end">
                      <div className="max-w-[85%] sm:max-w-[80%] rounded-2xl rounded-br-sm bg-primary text-primary-foreground px-4 py-2.5 text-sm break-words">
                        {m.content}
                      </div>
                    </div>
                  ) : (
                    <div key={i} className="flex justify-start">
                      <div className="max-w-[85%] rounded-2xl rounded-bl-sm bg-background/70 border border-border px-4 py-3">
                        {m.pending ? (
                          <span className="flex items-center gap-2 text-xs text-muted-foreground">
                            <Loader2 size={13} className="animate-spin" /> Analyzing your ledger…
                          </span>
                        ) : (
                          <>
                            <p className="text-sm whitespace-pre-wrap leading-relaxed">{m.content}</p>
                            {m.sources && m.sources.length > 0 && (
                              <div className="flex flex-wrap gap-1.5 mt-3">
                                {m.sources.map((s, si) => (
                                  <span
                                    key={si}
                                    className="text-[11px] rounded-full border border-border bg-card/60 px-2 py-0.5 text-muted-foreground"
                                  >
                                    {s.merchant ?? "Unknown"} · {s.date} · {fmtAmount(s.amount)}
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

              <form
                onSubmit={e => {
                  e.preventDefault();
                  send(input);
                }}
                className="border-t border-border px-3 py-3 md:p-4 flex items-center gap-2 pb-[calc(0.75rem+env(safe-area-inset-bottom))] md:pb-4"
              >
                <Input
                  value={input}
                  onChange={e => setInput(e.target.value)}
                  placeholder="e.g. How much did I spend on transport last month?"
                  className="flex-1"
                  maxLength={2000}
                />
                <Button type="submit" disabled={!input.trim() || sending} className="bg-primary text-primary-foreground cursor-pointer">
                  {sending ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                </Button>
              </form>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}

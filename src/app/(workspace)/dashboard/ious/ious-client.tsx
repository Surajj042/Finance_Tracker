"use client";

import { CompactHeader } from "@/components/layout/compact-header";

import React, { useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Bell,
  CalendarClock,
  CheckCircle2,
  HandCoins,
  HeartHandshake,
  History,
  Plus,
  Search,
  Send,
  Trash2,
  Users,
} from "lucide-react";
import { toast } from "sonner";
import { cn } from "cn";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Money } from "@/components/ui/money";
import { PartialLoadBanner } from "@/components/ui/partial-load-banner";
import { convertMinorUsingBaseRates } from "@/lib/currency";
import { ConfirmDialog } from "@/components/modals/confirm-dialog";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@/components/ui/sheet";
import { GlobalSearch } from "@/components/layout/global-search";
import { PrivacyToggle } from "@/components/layout/privacy-toggle";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { useNavPlacement, useNavUser } from "@/components/layout/nav-shell";
import { usePreferences } from "@/components/providers/preferences-provider";
import {
  buildPersonTimeline,
  getDueBadge,
  summarizeByPerson,
  summarizePortfolio,
  type IouDirection,
  type IouRecord,
  type PersonRecord,
  type PersonSummary,
} from "@/lib/ious";
import { deleteIouAction } from "@/app/(workspace)/dashboard/actions/iou-actions";
import { IouFormSheet } from "@/components/ious/iou-form-sheet";
import { RepaymentDialog } from "@/components/ious/repayment-dialog";
import { ForgiveDialog } from "@/components/ious/forgive-dialog";
import { ReminderDialog } from "@/components/ious/reminder-dialog";

interface IousClientProps {
  initialPeople: PersonRecord[];
  initialIous: IouRecord[];
  accounts: Array<{ id: string; name: string; type?: string; isArchived?: boolean }>;
  categories: Array<{ id: string; name: string; type: string }>;
  fxRates?: Record<string, number> | null;
  partialLoadErrors?: string[];
}

export function IousClient({
  initialPeople,
  initialIous,
  accounts,
  categories,
  fxRates = null,
  partialLoadErrors = [],
}: IousClientProps) {
  const { navPlacement } = useNavPlacement();
  const navUser = useNavUser();
  const { preferences } = usePreferences();
  const defaultCurrency = preferences?.currency || "NPR";

  const [people, setPeople] = useState<PersonRecord[]>(initialPeople);
  const [ious, setIous] = useState<IouRecord[]>(initialIous);
  const [activeTab, setActiveTab] = useState<IouDirection>("lent");
  const [showSettled, setShowSettled] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(
    initialPeople[0]?.id || null
  );
  const [mobileDetailOpen, setMobileDetailOpen] = useState(false);

  const [isNewOpen, setIsNewOpen] = useState(false);
  const [newDirection, setNewDirection] = useState<IouDirection>("lent");
  const [newPreselectedPersonId, setNewPreselectedPersonId] = useState<
    string | null
  >(null);
  const [repayTarget, setRepayTarget] = useState<IouRecord | null>(null);
  const [forgiveTarget, setForgiveTarget] = useState<IouRecord | null>(null);
  const [remindTarget, setRemindTarget] = useState<IouRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<IouRecord | null>(null);
  const [swipedPersonId, setSwipedPersonId] = useState<string | null>(null);
  const touchStartXRef = useRef<number | null>(null);

  const portfolioSummaries = useMemo(() => summarizePortfolio(ious), [ious]);

  const allPersonSummaries = useMemo(
    () => summarizeByPerson(people, ious, defaultCurrency),
    [people, ious, defaultCurrency]
  );

  const tabCounts = useMemo(() => {
    const lentPeople = new Set<string>();
    const borrowedPeople = new Set<string>();
    for (const iou of ious) {
      const isOpen = iou.status === "open" || iou.status === "partial";
      if (!showSettled && !isOpen) continue;
      if (iou.direction === "lent") lentPeople.add(iou.personId);
      else borrowedPeople.add(iou.personId);
    }
    return {
      lent: lentPeople.size,
      borrowed: borrowedPeople.size,
    };
  }, [ious, showSettled]);

  const filteredSummaries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allPersonSummaries
      .map((summary) => {
        const directionIous = summary.ious.filter((iou) => {
          if (iou.direction !== activeTab) return false;
          if (!showSettled && iou.status !== "open" && iou.status !== "partial") {
            return false;
          }
          return true;
        });
        if (directionIous.length === 0) return null;
        if (q) {
          const matchesPerson =
            summary.person.name.toLowerCase().includes(q) ||
            (summary.person.contact || "").toLowerCase().includes(q);
          const matchesNote = directionIous.some((i) =>
            (i.note || "").toLowerCase().includes(q)
          );
          if (!matchesPerson && !matchesNote) return null;
        }
        return {
          ...summary,
          filteredIous: directionIous,
        };
      })
      .filter((item): item is PersonSummary & { filteredIous: IouRecord[] } =>
        Boolean(item)
      )
      .sort((a, b) => {
        const sumConverted = (items: IouRecord[]) =>
          items.reduce(
            (s, i) =>
              s +
              (convertMinorUsingBaseRates(
                i.outstandingMinor,
                i.currency,
                defaultCurrency,
                fxRates
              ) ?? i.outstandingMinor),
            0
          );
        const aOpen = sumConverted(a.filteredIous);
        const bOpen = sumConverted(b.filteredIous);
        if (aOpen !== bOpen) return bOpen - aOpen;
        return a.person.name.localeCompare(b.person.name);
      });
  }, [allPersonSummaries, activeTab, showSettled, searchQuery, defaultCurrency, fxRates]);

  const activeDetail = useMemo(() => {
    if (filteredSummaries.length === 0) return null;
    return (
      filteredSummaries.find((s) => s.person.id === selectedPersonId) ??
      filteredSummaries[0]
    );
  }, [filteredSummaries, selectedPersonId]);

  const upsertIou = (saved: IouRecord) => {
    setPeople((prev) =>
      prev.some((p) => p.id === saved.person.id) ? prev : [...prev, saved.person]
    );
    setIous((prev) =>
      prev.some((i) => i.id === saved.id)
        ? prev.map((i) => (i.id === saved.id ? saved : i))
        : [saved, ...prev]
    );
    setActiveTab(saved.direction);
    setSelectedPersonId(saved.personId);
  };

  const replaceIou = (updated: IouRecord) => {
    setIous((prev) => prev.map((i) => (i.id === updated.id ? updated : i)));
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    await deleteIouAction(deleteTarget.id);
    setIous((prev) => prev.filter((i) => i.id !== deleteTarget.id));
    toast.success("Deleted IOU record");
    setDeleteTarget(null);
  };

  const openNewSheet = (dir: IouDirection = activeTab, personId: string | null = null) => {
    setNewDirection(dir);
    setNewPreselectedPersonId(personId);
    setIsNewOpen(true);
  };

  const primarySummary = portfolioSummaries[0];

  const renderPersonDetailBody = (detail: PersonSummary & { filteredIous: IouRecord[] }) => {
    const personTimeline = buildPersonTimeline(
      detail.ious.filter((i) => i.direction === activeTab)
    );
    const openIous = detail.filteredIous.filter(
      (i) => i.status === "open" || i.status === "partial"
    );
    const closedIous = detail.filteredIous.filter(
      (i) => i.status === "settled" || i.status === "forgiven"
    );

    const openTotalByCurrency = summarizePortfolio(openIous);
    const netSummaryItem = openTotalByCurrency[0];

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3 pb-4 pr-10 lg:pr-0 border-b border-border/60">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="w-11 h-11 rounded-full flex items-center justify-center text-sm font-semibold text-white shrink-0"
              style={{ backgroundColor: detail.person.avatarColor || "#5B8CFF" }}
            >
              {detail.person.name.slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0">
              <h3 className="text-lg font-semibold text-foreground truncate">
                {detail.person.name}
              </h3>
              <p className="text-xs text-muted-foreground truncate">
                {detail.person.contact || "No contact saved"}
              </p>
            </div>
          </div>

          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => openNewSheet(activeTab, detail.person.id)}
            className="min-h-[40px] rounded-xl gap-1.5 cursor-pointer"
          >
            <Plus size={14} />
            Add {activeTab === "lent" ? "Lent" : "Borrowed"}
          </Button>
        </div>

        <div className="rounded-xl border border-border/70 bg-muted/25 p-3.5 flex flex-wrap items-center justify-between gap-3">
          <div>
            <span className="text-xs text-muted-foreground block">
              Current {activeTab === "lent" ? "owed to you" : "you owe"}
            </span>
            <div className="text-lg font-semibold text-foreground mt-0.5">
              {netSummaryItem ? (
                <span>
                  {activeTab === "lent"
                    ? `${detail.person.name} owes you `
                    : `You owe ${detail.person.name} `}
                  <Money
                    cents={Math.abs(netSummaryItem.netMinor)}
                    currency={netSummaryItem.currency}
                    absolute
                  />
                </span>
              ) : (
                <span>All settled</span>
              )}
            </div>
          </div>

          {openTotalByCurrency.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {openTotalByCurrency.slice(1).map((c) => (
                <span
                  key={c.currency}
                  className="text-xs font-medium px-2.5 py-1 rounded-full bg-background border border-border"
                >
                  <Money
                    cents={Math.abs(c.netMinor)}
                    currency={c.currency}
                    absolute
                  />
                </span>
              ))}
            </div>
          )}
        </div>

        {openIous.length > 0 && (
          <div className="space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Open Balances ({openIous.length})
            </h4>
            {openIous.map((iou) => {
              const badge = getDueBadge(iou);
              const pct =
                iou.principalMinor > 0
                  ? Math.min(100, Math.round((iou.paidMinor / iou.principalMinor) * 100))
                  : 0;
              return (
                <div
                  key={iou.id}
                  data-testid={`iou-item-${iou.id}`}
                  className="rounded-xl border border-border/80 bg-card p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="space-y-0.5 min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-base font-semibold text-foreground">
                          <Money
                            cents={iou.outstandingMinor}
                            currency={iou.currency}
                            absolute
                          />
                        </span>
                        <span className="text-xs text-muted-foreground">
                          of{" "}
                          <Money
                            cents={iou.principalMinor}
                            currency={iou.currency}
                            absolute
                          />
                        </span>
                        {iou.sourceSplitId && (
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-primary/10 text-primary">
                            Split
                          </span>
                        )}
                        {badge && (
                          <span
                            className={cn(
                              "text-[11px] font-medium px-2 py-0.5 rounded-full inline-flex items-center gap-1",
                              badge.kind === "overdue"
                                ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                : "bg-muted text-muted-foreground"
                            )}
                          >
                            <CalendarClock size={11} />
                            {badge.label}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {iou.date.slice(0, 10)}
                        {iou.note ? ` · ${iou.note}` : ""}
                      </p>
                    </div>

                    <span
                      className={cn(
                        "text-[11px] font-medium px-2 py-0.5 rounded-full capitalize",
                        iou.status === "partial"
                          ? "bg-sky-500/12 text-sky-700 dark:text-sky-300"
                          : "bg-muted text-muted-foreground"
                      )}
                    >
                      {iou.status}
                    </span>
                  </div>

                  <div className="space-y-1">
                    <div className="h-2 rounded-full bg-muted overflow-hidden">
                      <div
                        className="h-full rounded-full bg-primary transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="flex justify-between text-[11px] text-muted-foreground">
                      <span>
                        Paid{" "}
                        <Money cents={iou.paidMinor} currency={iou.currency} absolute />
                      </span>
                      <span>{pct}% settled</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Button
                      type="button"
                      size="sm"
                      onClick={() => setRepayTarget(iou)}
                      className="min-h-[44px] sm:min-h-[36px] rounded-xl bg-primary text-primary-foreground gap-1.5 cursor-pointer"
                    >
                      <CheckCircle2 size={14} />
                      Add repayment
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setRemindTarget(iou)}
                      className="min-h-[44px] sm:min-h-[36px] rounded-xl gap-1.5 cursor-pointer"
                    >
                      <Send size={14} />
                      Remind
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setForgiveTarget(iou)}
                      className="min-h-[44px] sm:min-h-[36px] rounded-xl text-muted-foreground hover:text-foreground gap-1.5 cursor-pointer"
                    >
                      <HeartHandshake size={14} />
                      Forgive
                    </Button>
                    <Button
                      type="button"
                      size="icon"
                      variant="ghost"
                      onClick={() => setDeleteTarget(iou)}
                      aria-label="Delete IOU"
                      className="min-h-[44px] min-w-[44px] sm:min-h-[36px] sm:min-w-[36px] ml-auto rounded-xl text-muted-foreground hover:text-destructive cursor-pointer"
                    >
                      <Trash2 size={15} />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {closedIous.length > 0 && (
          <div className="space-y-2.5">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Settled &amp; Forgiven ({closedIous.length})
            </h4>
            {closedIous.map((iou) => (
              <div
                key={iou.id}
                className="rounded-xl border border-border/60 bg-muted/20 p-3 flex items-center justify-between gap-3"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium text-foreground">
                      <Money cents={iou.principalMinor} currency={iou.currency} absolute />
                    </span>
                    <span
                      className={cn(
                        "text-[11px] font-medium px-2 py-0.5 rounded-full capitalize",
                        iou.status === "settled"
                          ? "bg-emerald-500/12 text-emerald-700 dark:text-emerald-300"
                          : "bg-amber-500/12 text-amber-700 dark:text-amber-300"
                      )}
                    >
                      {iou.status}
                    </span>
                  </div>
                  <p className="text-xs text-muted-foreground truncate">
                    {iou.date.slice(0, 10)}
                    {iou.note ? ` · ${iou.note}` : ""}
                    {iou.forgivenAsExpense ? " · Converted to expense" : ""}
                  </p>
                </div>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  onClick={() => setDeleteTarget(iou)}
                  aria-label="Delete settled IOU"
                  className="min-h-[40px] min-w-[40px] rounded-xl text-muted-foreground hover:text-destructive cursor-pointer shrink-0"
                >
                  <Trash2 size={14} />
                </Button>
              </div>
            ))}
          </div>
        )}

        {personTimeline.length > 0 && (
          <div className="space-y-2.5 pt-2 border-t border-border/60">
            <h4 className="text-xs font-semibold uppercase tracking-wide text-muted-foreground flex items-center gap-1.5">
              <History size={13} />
              Running Timeline
            </h4>
            <div className="space-y-2">
              {personTimeline.map((evt) => (
                <div
                  key={evt.id}
                  className="flex items-center justify-between gap-3 text-sm py-1.5"
                >
                  <div className="min-w-0">
                    <p className="font-medium text-foreground truncate">{evt.title}</p>
                    <p className="text-xs text-muted-foreground truncate">
                      {evt.date.slice(0, 10)}
                      {evt.note ? ` · ${evt.note}` : ""}
                    </p>
                  </div>
                  <span
                    className={cn(
                      "font-semibold shrink-0 font-numbers",
                      evt.kind === "payment"
                        ? "text-emerald-600 dark:text-emerald-400"
                        : "text-foreground"
                    )}
                  >
                    <Money cents={evt.amountMinor} currency={evt.currency} absolute />
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="flex-1 min-h-0 bg-background text-foreground flex flex-col overflow-hidden">
      <CompactHeader placement={navPlacement} className={`h-16 border-b border-border flex items-center justify-between px-4 sm:px-6 lg:px-8 shrink-0 bg-card/50 backdrop-blur-md z-30 ${navPlacement === "top" ? "lg:hidden" : ""}`}>
          <div className="flex items-center gap-3 min-w-0">
            <Link href="/dashboard">
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label="Back to Dashboard"
              >
                <ArrowLeft size={16} />
              </Button>
            </Link>
            <h1 className="text-lg font-medium tracking-tight truncate">
              People &amp; IOUs
            </h1>
          </div>
          <div className="flex items-center gap-2 sm:gap-3">
            <PrivacyToggle />
            <GlobalSearch variant="top" />
            <NotificationDropdown />
            <ProfileDropdown user={navUser} />
          </div>
      </CompactHeader>

      <div className="flex-1 overflow-y-auto w-full">
        <main className="px-4 sm:px-6 lg:px-8 pt-6 max-w-6xl w-full mx-auto space-y-5 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-10">
        <PartialLoadBanner errors={partialLoadErrors} />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-2xl font-semibold tracking-tight flex items-center gap-2.5">
              <Users size={22} className="text-primary" />
              People &amp; IOUs
            </h2>
            <p className="text-sm text-muted-foreground mt-0.5">
              Lending and borrowing move cash between accounts without skewing your spending reports.
            </p>
          </div>
          <Button
            type="button"
            onClick={() => openNewSheet(activeTab, null)}
            className="inline-flex w-full sm:w-auto justify-center min-h-[44px] px-4 rounded-xl bg-primary text-primary-foreground gap-1.5 cursor-pointer"
          >
            <Plus size={16} />
            New IOU
          </Button>
        </div>

        {/* Portfolio summary banner */}
        <section
          aria-label="IOU summary"
          className="rounded-2xl border border-border bg-card p-4 sm:p-5 shadow-2xs"
        >
          {portfolioSummaries.length === 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">
                  Net Peer Balance
                </p>
                <p className="text-base font-medium text-foreground mt-0.5">
                  All settled — you are owed{" "}
                  <Money cents={0} currency={defaultCurrency} absolute />, you owe{" "}
                  <Money cents={0} currency={defaultCurrency} absolute />
                </p>
              </div>
              <span className="text-xs font-medium px-3 py-1 rounded-full bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                Zero open balances
              </span>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-sm text-muted-foreground">
                  Overall summary:{" "}
                  <span className="font-semibold text-foreground">
                    You are owed{" "}
                    <Money
                      cents={primarySummary.owedToMeMinor}
                      currency={primarySummary.currency}
                      absolute
                    />
                    , you owe{" "}
                    <Money
                      cents={primarySummary.iOweMinor}
                      currency={primarySummary.currency}
                      absolute
                    />
                  </span>
                </p>
                <span className="text-xs font-medium text-muted-foreground">
                  {ious.filter((i) => i.status === "open" || i.status === "partial").length} active
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {portfolioSummaries.map((cur) => (
                  <div
                    key={cur.currency}
                    className="rounded-xl border border-border/70 bg-background/60 p-3 flex items-center justify-between gap-3"
                  >
                    <div>
                      <span className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                        {cur.currency} Net
                      </span>
                      <p
                        className={cn(
                          "text-base font-semibold font-numbers",
                          cur.netMinor >= 0
                            ? "text-emerald-600 dark:text-emerald-400"
                            : "text-amber-600 dark:text-amber-400"
                        )}
                      >
                        <Money
                          cents={Math.abs(cur.netMinor)}
                          currency={cur.currency}
                          sign={cur.netMinor > 0 ? "+" : cur.netMinor < 0 ? "-" : undefined}
                          absolute
                        />
                      </p>
                    </div>
                    <div className="text-right text-xs text-muted-foreground space-y-0.5">
                      <div>
                        Owed:{" "}
                        <span className="text-foreground font-medium">
                          <Money cents={cur.owedToMeMinor} currency={cur.currency} absolute />
                        </span>
                      </div>
                      <div>
                        I owe:{" "}
                        <span className="text-foreground font-medium">
                          <Money cents={cur.iOweMinor} currency={cur.currency} absolute />
                        </span>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>

        {/* Controls row: Tabs + Search + Settled toggle */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="IOU direction"
            className="inline-flex rounded-xl border border-border bg-card p-1 w-full sm:w-auto"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "lent"}
              onClick={() => setActiveTab("lent")}
              className={cn(
                "flex-1 sm:flex-initial min-h-[44px] sm:min-h-[36px] px-4 rounded-lg text-sm font-medium transition-colors cursor-pointer",
                activeTab === "lent"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              Owed to me ({tabCounts.lent})
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === "borrowed"}
              onClick={() => setActiveTab("borrowed")}
              className={cn(
                "flex-1 sm:flex-initial min-h-[44px] sm:min-h-[36px] px-4 rounded-lg text-sm font-medium transition-colors cursor-pointer",
                activeTab === "borrowed"
                  ? "bg-primary text-primary-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              I owe ({tabCounts.borrowed})
            </button>
          </div>

          <div className="flex items-center gap-2 flex-1 sm:max-w-sm">
            <div className="relative flex-1">
              <Search
                size={15}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none"
              />
              <Input
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search person or note..."
                aria-label="Search people or IOU notes"
                className="pl-9 h-11 sm:h-10 rounded-xl"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowSettled((prev) => !prev)}
              aria-pressed={showSettled}
              className={cn(
                "min-h-[44px] sm:min-h-[40px] px-3 rounded-xl border text-xs font-medium shrink-0 transition-colors cursor-pointer",
                showSettled
                  ? "bg-primary/12 text-primary border-primary/40"
                  : "bg-card text-muted-foreground border-border hover:text-foreground"
              )}
            >
              {showSettled ? "Showing all" : "Active only"}
            </button>
          </div>
        </div>

        {/* Empty state or Master-detail layout */}
        {filteredSummaries.length === 0 ? (
          <div
            data-testid="ious-empty-state"
            className="rounded-2xl border border-dashed border-border bg-card/50 p-10 flex flex-col items-center justify-center text-center space-y-3"
          >
            <span className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center">
              <HandCoins size={24} />
            </span>
            <div className="space-y-1 max-w-md">
              <h3 className="text-base font-semibold text-foreground">
                {searchQuery
                  ? "No matching IOUs found"
                  : activeTab === "lent"
                    ? "No one owes you right now"
                    : "You don't owe anyone right now"}
              </h3>
              <p className="text-sm text-muted-foreground">
                Track money lent to friends or short-term IOUs separately from your regular budgets and expenses.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => openNewSheet(activeTab, null)}
              className="min-h-[44px] px-5 rounded-xl bg-primary text-primary-foreground gap-1.5 cursor-pointer mt-2"
            >
              <Plus size={16} />
              Add first IOU
            </Button>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[360px_minmax(0,1fr)] gap-5 items-start">
            {/* Person cards list */}
            <div className="space-y-2.5">
              {filteredSummaries.map((summary) => {
                const isSelected = activeDetail?.person.id === summary.person.id;
                const tabOpenIous = summary.filteredIous.filter(
                  (i) => i.status === "open" || i.status === "partial"
                );
                const firstOpen = tabOpenIous[0] ?? summary.filteredIous[0];
                const primaryCurrency = firstOpen?.currency || summary.primaryCurrency;
                const sameCur = summary.filteredIous.filter(
                  (i) => i.currency === primaryCurrency
                );
                const totalPrincipal = sameCur.reduce(
                  (s, i) => s + i.principalMinor,
                  0
                );
                const totalPaid = sameCur.reduce((s, i) => s + i.paidMinor, 0);
                const totalOutstanding = sameCur.reduce(
                  (s, i) => s + (i.status === "forgiven" ? 0 : i.outstandingMinor),
                  0
                );
                const pct =
                  totalPrincipal > 0
                    ? Math.min(100, Math.round((totalPaid / totalPrincipal) * 100))
                    : 100;
                const badge = firstOpen ? getDueBadge(firstOpen) : null;
                const isSwiped = swipedPersonId === summary.person.id;

                return (
                  <div
                    key={summary.person.id}
                    className="relative overflow-hidden rounded-2xl border border-border bg-card"
                  >
                    {/* Mobile swipe-left reveal action */}
                    {firstOpen &&
                      (firstOpen.status === "open" || firstOpen.status === "partial") && (
                        <div className="lg:hidden absolute inset-y-0 right-0 flex items-center pr-2 bg-primary/10">
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => {
                              setSwipedPersonId(null);
                              setRepayTarget(firstOpen);
                            }}
                            className="min-h-[44px] rounded-xl bg-primary text-primary-foreground text-xs px-3 cursor-pointer"
                          >
                            Add repayment
                          </Button>
                        </div>
                      )}

                    <div
                      role="button"
                      tabIndex={0}
                      data-testid={`person-card-${summary.person.id}`}
                      onTouchStart={(e) => {
                        touchStartXRef.current = e.touches[0]?.clientX ?? null;
                      }}
                      onTouchEnd={(e) => {
                        const startX = touchStartXRef.current;
                        const endX = e.changedTouches[0]?.clientX ?? null;
                        if (startX !== null && endX !== null) {
                          const delta = endX - startX;
                          if (delta < -48 && firstOpen && firstOpen.outstandingMinor > 0) {
                            setSwipedPersonId(summary.person.id);
                          } else if (delta > 30) {
                            setSwipedPersonId(null);
                          }
                        }
                        touchStartXRef.current = null;
                      }}
                      onClick={() => {
                        setSelectedPersonId(summary.person.id);
                        if (typeof window !== "undefined" && window.innerWidth < 1024) {
                          setMobileDetailOpen(true);
                        }
                      }}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSelectedPersonId(summary.person.id);
                          if (typeof window !== "undefined" && window.innerWidth < 1024) {
                            setMobileDetailOpen(true);
                          }
                        }
                      }}
                      className={cn(
                        "relative bg-card p-4 transition-transform duration-200 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                        isSelected && "lg:ring-2 lg:ring-primary/50 lg:bg-primary/[0.03]",
                        isSwiped && "-translate-x-32"
                      )}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-3 min-w-0">
                          <span
                            className="w-10 h-10 rounded-full flex items-center justify-center text-xs font-semibold text-white shrink-0"
                            style={{
                              backgroundColor: summary.person.avatarColor || "#5B8CFF",
                            }}
                          >
                            {summary.person.name.slice(0, 2).toUpperCase()}
                          </span>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-foreground truncate">
                              {summary.person.name}
                            </p>
                            <p className="text-xs text-muted-foreground truncate">
                              {activeTab === "lent"
                                ? `${summary.person.name} owes you`
                                : `You owe ${summary.person.name}`}
                            </p>
                          </div>
                        </div>

                        <div className="text-right shrink-0">
                          <p
                            className={cn(
                              "text-sm font-semibold font-numbers",
                              activeTab === "lent"
                                ? "text-emerald-600 dark:text-emerald-400"
                                : "text-amber-600 dark:text-amber-400"
                            )}
                          >
                            <Money
                              cents={totalOutstanding}
                              currency={primaryCurrency}
                              absolute
                            />
                          </p>
                          {badge && (
                            <span
                              className={cn(
                                "inline-flex items-center gap-1 text-[10px] font-medium px-1.5 py-0.5 rounded-full mt-1",
                                badge.kind === "overdue"
                                  ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                  : "bg-muted text-muted-foreground"
                              )}
                            >
                              <Bell size={10} />
                              {badge.label}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 space-y-1">
                        <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                          <div
                            className="h-full rounded-full bg-primary transition-all"
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span>
                            {summary.filteredIous.length}{" "}
                            {summary.filteredIous.length === 1 ? "entry" : "entries"}
                          </span>
                          <span>{pct}% repaid</span>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Desktop detail panel */}
            <div className="hidden lg:block rounded-2xl border border-border bg-card p-6 shadow-2xs">
              {activeDetail ? renderPersonDetailBody(activeDetail) : null}
            </div>
          </div>
        )}
        </main>
      </div>

      {/* Mobile full detail drawer / bottom sheet */}
      <Sheet open={mobileDetailOpen} onOpenChange={setMobileDetailOpen}>
        <SheetContent
          side="right"
          variant="modal"
          className="w-full sm:max-w-lg flex flex-col p-0 overflow-hidden"
        >
          <SheetHeader className="sr-only">
            <SheetTitle>{activeDetail?.person.name || "Person Details"}</SheetTitle>
            <SheetDescription>IOU ledger and repayments</SheetDescription>
          </SheetHeader>
          <div className="flex-1 overflow-y-auto p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))]">
            {activeDetail ? renderPersonDetailBody(activeDetail) : null}
          </div>
        </SheetContent>
      </Sheet>

      <IouFormSheet
        open={isNewOpen}
        onOpenChange={setIsNewOpen}
        people={people}
        accounts={accounts}
        defaultDirection={newDirection}
        preselectedPersonId={newPreselectedPersonId}
        onCreated={upsertIou}
      />

      <RepaymentDialog
        iou={repayTarget}
        open={Boolean(repayTarget)}
        onOpenChange={(open) => {
          if (!open) setRepayTarget(null);
        }}
        accounts={accounts}
        onSuccess={replaceIou}
      />

      <ForgiveDialog
        iou={forgiveTarget}
        open={Boolean(forgiveTarget)}
        onOpenChange={(open) => {
          if (!open) setForgiveTarget(null);
        }}
        categories={categories}
        onSuccess={replaceIou}
      />

      <ReminderDialog
        iou={remindTarget}
        open={Boolean(remindTarget)}
        onOpenChange={(open) => {
          if (!open) setRemindTarget(null);
        }}
        onSnoozed={replaceIou}
      />

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete IOU Record?"
        description="This permanently removes the IOU and reverts any linked IOU cash transactions and account balances."
        confirmLabel="Delete"
        variant="destructive"
        onConfirm={handleConfirmDelete}
      />
    </div>
  );
}

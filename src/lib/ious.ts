import { formatMoney } from "./currency";

export type IouDirection = "lent" | "borrowed";
export type IouStatus = "open" | "partial" | "settled" | "forgiven";

export const IOU_TRANSACTION_TYPES = ["iou_lend", "iou_borrow", "iou_repayment"] as const;

export const IOU_AVATAR_PALETTE = [
  "#5B8CFF",
  "#38BDF8",
  "#818CF8",
  "#34D399",
  "#F59E0B",
  "#F472B6",
] as const;

export interface PersonRecord {
  id: string;
  userId?: string;
  name: string;
  contact?: string | null;
  avatarColor: string;
  createdAt?: string;
  updatedAt?: string;
}

export interface IouPaymentRecord {
  id: string;
  userId?: string;
  iouId: string;
  amountMinor: number;
  date: string;
  accountId?: string | null;
  transactionId?: string | null;
  note?: string | null;
  createdAt?: string;
}

export interface IouRecord {
  id: string;
  userId?: string;
  personId: string;
  direction: IouDirection;
  principalMinor: number;
  paidMinor: number;
  outstandingMinor: number;
  currency: string;
  date: string;
  dueDate?: string | null;
  note?: string | null;
  status: IouStatus;
  linkedAccountId?: string | null;
  linkedTransactionId?: string | null;
  forgivenAsExpense?: boolean;
  forgivenTransactionId?: string | null;
  snoozedUntil?: string | null;
  sourceSplitId?: string | null;
  createdAt?: string;
  updatedAt?: string;
  person: PersonRecord;
  payments: IouPaymentRecord[];
}

export interface IouOverviewData {
  people: PersonRecord[];
  ious: IouRecord[];
}

export function isIouTransactionType(type?: string | null): boolean {
  return Boolean(
    type === "iou_lend" || type === "iou_borrow" || type === "iou_repayment"
  );
}

export function pickAvatarColor(name: string): string {
  const trimmed = name.trim();
  if (!trimmed) return IOU_AVATAR_PALETTE[0];
  let hash = 0;
  for (let i = 0; i < trimmed.length; i++) {
    hash = (hash * 31 + trimmed.charCodeAt(i)) >>> 0;
  }
  return IOU_AVATAR_PALETTE[hash % IOU_AVATAR_PALETTE.length];
}

export function computeIouTotals(
  principalMinor: number,
  paidMinor: number,
  currentStatus?: IouStatus
): {
  principalMinor: number;
  paidMinor: number;
  outstandingMinor: number;
  status: IouStatus;
  progressPct: number;
} {
  const safePrincipal = Math.max(0, Math.trunc(principalMinor));
  const safePaid = Math.max(0, Math.min(safePrincipal, Math.trunc(paidMinor)));
  const outstandingMinor = Math.max(0, safePrincipal - safePaid);

  let status: IouStatus;
  if (currentStatus === "forgiven") {
    status = "forgiven";
  } else if (outstandingMinor === 0) {
    status = "settled";
  } else if (safePaid > 0) {
    status = "partial";
  } else {
    status = "open";
  }

  const progressPct =
    status === "settled" || status === "forgiven"
      ? 100
      : safePrincipal > 0
        ? Math.min(100, Math.round((safePaid / safePrincipal) * 100))
        : 0;

  return {
    principalMinor: safePrincipal,
    paidMinor: safePaid,
    outstandingMinor,
    status,
    progressPct,
  };
}

export function validateRepaymentAmount(
  amountMinor: number,
  outstandingMinor: number,
  status: IouStatus
): { valid: boolean; error?: string } {
  if (status === "settled" || status === "forgiven") {
    return { valid: false, error: "This IOU is already closed." };
  }
  if (!Number.isInteger(amountMinor) || amountMinor <= 0) {
    return { valid: false, error: "Repayment must be a positive amount." };
  }
  if (amountMinor > outstandingMinor) {
    return {
      valid: false,
      error: "Repayment cannot exceed the remaining outstanding balance.",
    };
  }
  return { valid: true };
}

export interface CurrencySummary {
  currency: string;
  owedToMeMinor: number;
  iOweMinor: number;
  netMinor: number; // positive = they owe me overall
}

export function summarizePortfolio(ious: IouRecord[]): CurrencySummary[] {
  const byCurrency = new Map<string, CurrencySummary>();

  for (const iou of ious) {
    if (iou.status === "settled" || iou.status === "forgiven") continue;
    const outstanding = Math.max(
      0,
      iou.outstandingMinor ?? iou.principalMinor - iou.paidMinor
    );
    if (outstanding <= 0) continue;

    const code = (iou.currency || "NPR").toUpperCase();
    const cur = byCurrency.get(code) ?? {
      currency: code,
      owedToMeMinor: 0,
      iOweMinor: 0,
      netMinor: 0,
    };

    if (iou.direction === "lent") {
      cur.owedToMeMinor += outstanding;
      cur.netMinor += outstanding;
    } else {
      cur.iOweMinor += outstanding;
      cur.netMinor -= outstanding;
    }
    byCurrency.set(code, cur);
  }

  return Array.from(byCurrency.values()).sort((a, b) =>
    a.currency.localeCompare(b.currency)
  );
}

export interface PersonSummary {
  person: PersonRecord;
  ious: IouRecord[];
  activeIous: IouRecord[];
  byCurrency: CurrencySummary[];
  primaryCurrency: string;
  primaryNetMinor: number; // + = person owes user, - = user owes person
  totalPrincipalPrimary: number;
  totalPaidPrimary: number;
  repaymentPct: number;
  earliestDueDate: string | null;
}

export function summarizeByPerson(
  people: PersonRecord[],
  ious: IouRecord[],
  defaultCurrency = "NPR"
): PersonSummary[] {
  const grouped = new Map<string, IouRecord[]>();
  for (const iou of ious) {
    const list = grouped.get(iou.personId) ?? [];
    list.push(iou);
    grouped.set(iou.personId, list);
  }

  return people.map((person) => {
    const personIous = grouped.get(person.id) ?? [];
    const activeIous = personIous.filter(
      (i) => i.status === "open" || i.status === "partial"
    );
    const byCurrency = summarizePortfolio(personIous);
    const primary =
      byCurrency.find((c) => c.netMinor !== 0) ??
      ({
        currency: personIous[0]?.currency || defaultCurrency,
        owedToMeMinor: 0,
        iOweMinor: 0,
        netMinor: 0,
      } satisfies CurrencySummary);

    const sameCurrencyActive = activeIous.filter(
      (i) => (i.currency || defaultCurrency).toUpperCase() === primary.currency
    );
    const totalPrincipalPrimary = sameCurrencyActive.reduce(
      (s, i) => s + i.principalMinor,
      0
    );
    const totalPaidPrimary = sameCurrencyActive.reduce(
      (s, i) => s + i.paidMinor,
      0
    );
    const repaymentPct =
      totalPrincipalPrimary > 0
        ? Math.min(100, Math.round((totalPaidPrimary / totalPrincipalPrimary) * 100))
        : personIous.length > 0
          ? 100
          : 0;

    const dueDates = activeIous
      .map((i) => i.dueDate)
      .filter((d): d is string => Boolean(d))
      .sort();

    return {
      person,
      ious: personIous,
      activeIous,
      byCurrency,
      primaryCurrency: primary.currency,
      primaryNetMinor: primary.netMinor,
      totalPrincipalPrimary,
      totalPaidPrimary,
      repaymentPct,
      earliestDueDate: dueDates[0] ?? null,
    };
  });
}

export type DueBadge =
  | { kind: "snoozed"; label: string }
  | { kind: "overdue"; label: string; daysOverdue: number }
  | { kind: "due_today"; label: string }
  | { kind: "due_soon"; label: string; daysUntil: number }
  | null;

function todayLocalISO(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function diffCalendarDaysISO(fromISO: string, toISO: string): number {
  const [fy, fm, fd] = fromISO.split("-").map(Number);
  const [ty, tm, td] = toISO.split("-").map(Number);
  const utcFrom = Date.UTC(fy, fm - 1, fd);
  const utcTo = Date.UTC(ty, tm - 1, td);
  return Math.round((utcTo - utcFrom) / 86_400_000);
}

export function getDueBadge(
  iou: Pick<IouRecord, "status" | "dueDate" | "snoozedUntil">,
  refDateStr: string = todayLocalISO()
): DueBadge {
  if (iou.status === "settled" || iou.status === "forgiven") return null;
  if (iou.snoozedUntil && iou.snoozedUntil >= refDateStr) {
    return { kind: "snoozed", label: `Snoozed until ${iou.snoozedUntil}` };
  }
  if (!iou.dueDate) return null;

  const diff = diffCalendarDaysISO(refDateStr, iou.dueDate);
  if (diff < 0) {
    const overdue = Math.abs(diff);
    return {
      kind: "overdue",
      daysOverdue: overdue,
      label: overdue === 1 ? "1 day overdue" : `${overdue} days overdue`,
    };
  }
  if (diff === 0) {
    return { kind: "due_today", label: "Due today" };
  }
  if (diff <= 3) {
    return {
      kind: "due_soon",
      daysUntil: diff,
      label: diff === 1 ? "Due tomorrow" : `Due in ${diff} days`,
    };
  }
  return null;
}

export function isIouDueAlert(
  iou: Pick<IouRecord, "status" | "dueDate" | "snoozedUntil" | "direction">,
  refDateStr: string = todayLocalISO()
): boolean {
  const badge = getDueBadge(iou, refDateStr);
  return (
    badge !== null &&
    (badge.kind === "overdue" || badge.kind === "due_today" || badge.kind === "due_soon")
  );
}

export function buildReminderMessage(params: {
  personName: string;
  amountMinor: number;
  currency: string;
  direction: IouDirection;
  dueDate?: string | null;
  note?: string | null;
  tone: "friendly" | "neutral";
  numberFormatting?: string;
  decimalPrecision?: string | number;
}): string {
  const formatted = formatMoney(params.amountMinor, {
    currency: params.currency,
    numberFormatting: params.numberFormatting,
    decimalPrecision: params.decimalPrecision,
    absolute: true,
  });
  const noteSuffix = params.note ? ` for "${params.note}"` : "";
  const dueSuffix = params.dueDate ? ` (due ${params.dueDate})` : "";

  if (params.direction === "lent") {
    if (params.tone === "friendly") {
      return `Hey ${params.personName}! Hope you're doing well 🙂 Just a quick gentle reminder about the ${formatted}${noteSuffix}${dueSuffix}. No rush — let me know whenever works best for you!`;
    }
    return `Hi ${params.personName}, sending a polite reminder regarding the open balance of ${formatted}${noteSuffix}${dueSuffix}. Please let me know once settled.`;
  }

  if (params.tone === "friendly") {
    return `Hey ${params.personName}! Quick note about the ${formatted}${noteSuffix}${dueSuffix} I owe you — I'll send it over soon!`;
  }
  return `Hi ${params.personName}, following up on the ${formatted}${noteSuffix}${dueSuffix} balance owed to you.`;
}

export function buildShareUrls(params: {
  contact?: string | null;
  message: string;
}): { smsHref: string; whatsappHref: string } {
  const encoded = encodeURIComponent(params.message);
  const digitsOnly = (params.contact || "").replace(/[^\d+]/g, "");
  const waDigits = digitsOnly.replace(/^\+/, "");
  return {
    smsHref: digitsOnly ? `sms:${digitsOnly}?body=${encoded}` : `sms:?body=${encoded}`,
    whatsappHref: waDigits
      ? `https://wa.me/${waDigits}?text=${encoded}`
      : `https://wa.me/?text=${encoded}`,
  };
}

export interface TimelineEvent {
  id: string;
  kind: "created" | "payment" | "forgiven";
  date: string;
  amountMinor: number;
  currency: string;
  direction: IouDirection;
  title: string;
  note?: string | null;
  iouId: string;
}

export function buildPersonTimeline(ious: IouRecord[]): TimelineEvent[] {
  const events: TimelineEvent[] = [];

  for (const iou of ious) {
    events.push({
      id: `iou-${iou.id}`,
      kind: "created",
      date: iou.date,
      amountMinor: iou.principalMinor,
      currency: iou.currency,
      direction: iou.direction,
      title:
        iou.direction === "lent"
          ? `Lent to ${iou.person.name}`
          : `Borrowed from ${iou.person.name}`,
      note: iou.note,
      iouId: iou.id,
    });

    for (const p of iou.payments || []) {
      events.push({
        id: `pay-${p.id}`,
        kind: "payment",
        date: p.date,
        amountMinor: p.amountMinor,
        currency: iou.currency,
        direction: iou.direction,
        title:
          iou.direction === "lent"
            ? "Repayment received"
            : "Repayment sent",
        note: p.note,
        iouId: iou.id,
      });
    }

    if (iou.status === "forgiven") {
      events.push({
        id: `forgive-${iou.id}`,
        kind: "forgiven",
        date: iou.updatedAt || iou.date,
        amountMinor: iou.outstandingMinor,
        currency: iou.currency,
        direction: iou.direction,
        title: iou.forgivenAsExpense
          ? "Forgiven & recorded as expense"
          : "Debt forgiven",
        note: iou.note,
        iouId: iou.id,
      });
    }
  }

  return events.sort(
    (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime()
  );
}

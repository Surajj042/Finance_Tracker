import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent } from "@testing-library/react";
import { PreferencesProvider, PRIVACY_STORAGE_KEY } from "@/components/providers/preferences-provider";
import { IousClient } from "@/app/(workspace)/dashboard/ious/ious-client";
import { IouRemindersCard } from "@/components/ious/iou-reminders-card";
import { SplitToIouSheet } from "@/components/ious/split-to-iou-sheet";
import type { IouRecord, PersonRecord } from "@/lib/ious";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), replace: vi.fn() }),
  usePathname: () => "/dashboard/ious",
}));

vi.mock("@/components/layout/nav-shell", () => ({
  useNavPlacement: () => ({ navPlacement: "side" }),
  useNavUser: () => ({ email: "user@example.com" }),
  useQuickActions: () => ({ openAddTransaction: vi.fn(), openAddGoal: vi.fn() }),
}));

vi.mock("@/components/layout/top-nav", () => ({ TopNav: () => <div data-testid="top-nav" /> }));
vi.mock("@/components/layout/global-search", () => ({ GlobalSearch: () => <div /> }));
vi.mock("@/components/layout/privacy-toggle", () => ({ PrivacyToggle: () => <div /> }));
vi.mock("@/components/notifications/NotificationDropdown", () => ({ NotificationDropdown: () => <div /> }));
vi.mock("@/components/layout/ProfileDropdown", () => ({ ProfileDropdown: () => <div /> }));

vi.mock("@/app/(workspace)/dashboard/actions/iou-actions", () => ({
  createIouAction: vi.fn(),
  recordIouPaymentAction: vi.fn(),
  forgiveIouAction: vi.fn(),
  snoozeIouAction: vi.fn(),
  deleteIouAction: vi.fn().mockResolvedValue(undefined),
  convertSplitToIousAction: vi.fn(),
}));

if (typeof globalThis.ResizeObserver === "undefined") {
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver;
}

if (!window.matchMedia) {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

const PERSON_RAM: PersonRecord = {
  id: "00000000-0000-0000-0000-000000000001",
  name: "Ram",
  contact: "+9779800000000",
  avatarColor: "#5B8CFF",
};

const PERSON_SITA: PersonRecord = {
  id: "00000000-0000-0000-0000-000000000002",
  name: "Sita",
  contact: null,
  avatarColor: "#34D399",
};

const LENT_IOU: IouRecord = {
  id: "00000000-0000-0000-0000-000000000101",
  personId: PERSON_RAM.id,
  direction: "lent",
  principalMinor: 500_000,
  paidMinor: 200_000,
  outstandingMinor: 300_000,
  currency: "NPR",
  date: "2026-11-20T12:00:00",
  dueDate: "2020-01-01",
  note: "Rent advance",
  status: "partial",
  person: PERSON_RAM,
  payments: [
    {
      id: "00000000-0000-0000-0000-000000000201",
      iouId: "00000000-0000-0000-0000-000000000101",
      amountMinor: 200_000,
      date: "2026-11-22T12:00:00",
      note: "Partial cash",
    },
  ],
};

const BORROWED_IOU: IouRecord = {
  id: "00000000-0000-0000-0000-000000000102",
  personId: PERSON_SITA.id,
  direction: "borrowed",
  principalMinor: 100_000,
  paidMinor: 0,
  outstandingMinor: 100_000,
  currency: "NPR",
  date: "2026-11-25T12:00:00",
  dueDate: null,
  note: "Shared cab",
  status: "open",
  person: PERSON_SITA,
  payments: [],
};

const ACCOUNTS = [{ id: "00000000-0000-0000-0000-000000000301", name: "Cash", type: "cash" }];
const CATEGORIES = [{ id: "00000000-0000-0000-0000-000000000401", name: "Gifts", type: "expense" }];

describe("People & IOUs UI components", () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it("renders empty state when there are no IOUs", () => {
    render(
      <PreferencesProvider>
        <IousClient initialPeople={[]} initialIous={[]} accounts={ACCOUNTS} categories={CATEGORIES} />
      </PreferencesProvider>
    );

    expect(screen.getByTestId("ious-empty-state")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /add first iou/i })).toBeInTheDocument();
  });

  it("displays summary, switches tabs, and enforces overpayment guard in repayment dialog", () => {
    render(
      <PreferencesProvider>
        <IousClient
          initialPeople={[PERSON_RAM, PERSON_SITA]}
          initialIous={[LENT_IOU, BORROWED_IOU]}
          accounts={ACCOUNTS}
          categories={CATEGORIES}
        />
      </PreferencesProvider>
    );

    expect(screen.getByRole("tab", { name: /owed to me \(1\)/i })).toBeInTheDocument();
    expect(screen.getByRole("tab", { name: /i owe \(1\)/i })).toBeInTheDocument();
    expect(screen.getAllByText(/Ram/i).length).toBeGreaterThan(0);

    // Open Add repayment dialog and test overpayment validation
    const repayBtn = screen.getAllByRole("button", { name: /add repayment/i })[0];
    fireEvent.click(repayBtn);

    const amountInput = screen.getByLabelText(/repayment amount/i);
    fireEvent.change(amountInput, { target: { value: "5000" } }); // > 3000 outstanding
    expect(screen.getByRole("alert")).toHaveTextContent(/cannot exceed/i);

    const submitBtn = screen.getByRole("button", { name: /record repayment/i });
    expect(submitBtn).toBeDisabled();

    // Close dialog & switch tab to I owe -> Sita appears
    fireEvent.click(screen.getByRole("button", { name: /^cancel$/i }));
    fireEvent.click(screen.getByRole("tab", { name: /i owe \(1\)/i }));
    expect(screen.getAllByText(/Sita/i).length).toBeGreaterThan(0);
  });

  it("masks all monetary amounts when privacy mode is active", () => {
    window.localStorage.setItem(PRIVACY_STORAGE_KEY, "true");
    render(
      <PreferencesProvider initialPreferences={{ currency: "NPR", privacyMask: true }}>
        <IousClient
          initialPeople={[PERSON_RAM]}
          initialIous={[LENT_IOU]}
          accounts={ACCOUNTS}
          categories={CATEGORIES}
        />
      </PreferencesProvider>
    );

    expect(screen.queryByText(/3,000/)).not.toBeInTheDocument();
    expect(screen.getAllByText("••••").length).toBeGreaterThan(0);
  });

  it("shows due reminders on Dashboard card and hides snoozed ones", () => {
    const snoozedIou: IouRecord = {
      ...LENT_IOU,
      id: "00000000-0000-0000-0000-000000000199",
      snoozedUntil: "2099-12-31",
    };

    const { rerender } = render(
      <PreferencesProvider>
        <IouRemindersCard initialIous={[LENT_IOU]} accounts={ACCOUNTS} />
      </PreferencesProvider>
    );
    expect(screen.getByLabelText(/iou reminders/i)).toBeInTheDocument();
    expect(screen.getByText(/overdue/i)).toBeInTheDocument();

    rerender(
      <PreferencesProvider>
        <IouRemindersCard initialIous={[snoozedIou]} accounts={ACCOUNTS} />
      </PreferencesProvider>
    );
    expect(screen.queryByLabelText(/iou reminders/i)).not.toBeInTheDocument();
  });

  it("computes equal split shares cleanly in SplitToIouSheet", () => {
    render(
      <PreferencesProvider>
        <SplitToIouSheet
          open={true}
          onOpenChange={vi.fn()}
          transaction={{
            id: "00000000-0000-0000-0000-000000000501",
            merchant: "Team Dinner",
            amount: 200_000,
            currency: "NPR",
            date: "2026-11-26",
          }}
          people={[PERSON_RAM]}
          defaultCurrency="NPR"
        />
      </PreferencesProvider>
    );

    expect(screen.getByText(/split bill into ious/i)).toBeInTheDocument();
    // 2,000.00 / 2 = 1,000.00 share preview
    expect(screen.getByText(/1,000\.00/)).toBeInTheDocument();
  });
});

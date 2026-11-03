/**
 * Multi-User Household Ledgers & Shared Expense Settlement Engine.
 * Supports household workspaces, role-based permissions (Admin, Member, Viewer),
 * shared vs. private envelope budgets, and automated debt settlement transfer calculation.
 */

export type HouseholdRole = 'admin' | 'member' | 'viewer';

export interface HouseholdMember {
  userId: string;
  fullName: string;
  email: string;
  role: HouseholdRole;
  joinedAt: string;
}

export interface HouseholdWorkspace {
  id: string;
  name: string;
  createdById: string;
  members: HouseholdMember[];
  currency: string;
  createdAt: string;
}

export interface SplitParticipant {
  userId: string;
  userName: string;
  paidAmountMinorUnits: number; // what this person actually paid
  owedAmountMinorUnits: number; // what this person was responsible for
}

export interface SettlementTransfer {
  fromUserId: string;
  fromUserName: string;
  toUserId: string;
  toUserName: string;
  amountMinorUnits: number; // amount to transfer to settle
}

/**
 * Calculates equal splits among participants in integer minor units (paisa / cents),
 * correctly distributing integer division remainders so the total balances to the penny.
 */
export function calculateEqualSplit(
  totalAmountMinorUnits: number,
  participants: { userId: string; userName: string; paidAmountMinorUnits: number }[]
): SplitParticipant[] {
  if (participants.length === 0) return [];
  const count = participants.length;
  const baseShare = Math.floor(totalAmountMinorUnits / count);
  let remainder = totalAmountMinorUnits % count;

  return participants.map((p) => {
    // Distribute remainder 1 cent/paisa at a time to first N participants
    const share = baseShare + (remainder > 0 ? 1 : 0);
    if (remainder > 0) remainder--;

    return {
      userId: p.userId,
      userName: p.userName,
      paidAmountMinorUnits: p.paidAmountMinorUnits,
      owedAmountMinorUnits: share,
    };
  });
}

/**
 * Calculates percentage-based splits with integer minor units rounding.
 */
export function calculatePercentageSplit(
  totalAmountMinorUnits: number,
  participants: { userId: string; userName: string; paidAmountMinorUnits: number; percentage: number }[]
): SplitParticipant[] {
  let allocated = 0;
  const result: SplitParticipant[] = [];

  for (let i = 0; i < participants.length; i++) {
    const p = participants[i];
    const isLast = i === participants.length - 1;
    // Last participant gets remainder to guarantee exact ledger balance
    const share = isLast
      ? totalAmountMinorUnits - allocated
      : Math.round((totalAmountMinorUnits * p.percentage) / 100);

    allocated += share;
    result.push({
      userId: p.userId,
      userName: p.userName,
      paidAmountMinorUnits: p.paidAmountMinorUnits,
      owedAmountMinorUnits: share,
    });
  }

  return result;
}

/**
 * Computes optimal debt settlement transfers (minimizing transaction count)
 * between household members who paid and who owe money.
 */
export function generateSettlementTransfers(
  splits: SplitParticipant[]
): SettlementTransfer[] {
  // Net balance = paid - owed
  // Positive means person is owed money (creditor)
  // Negative means person owes money (debtor)
  const creditors: { userId: string; userName: string; netCents: number }[] = [];
  const debtors: { userId: string; userName: string; netCents: number }[] = [];

  for (const s of splits) {
    const net = s.paidAmountMinorUnits - s.owedAmountMinorUnits;
    if (net > 0) {
      creditors.push({ userId: s.userId, userName: s.userName, netCents: net });
    } else if (net < 0) {
      debtors.push({ userId: s.userId, userName: s.userName, netCents: Math.abs(net) });
    }
  }

  // Sort descending by amount for greedy matching
  creditors.sort((a, b) => b.netCents - a.netCents);
  debtors.sort((a, b) => b.netCents - a.netCents);

  const transfers: SettlementTransfer[] = [];
  let cIdx = 0;
  let dIdx = 0;

  while (cIdx < creditors.length && dIdx < debtors.length) {
    const creditor = creditors[cIdx];
    const debtor = debtors[dIdx];

    const settleAmount = Math.min(creditor.netCents, debtor.netCents);

    if (settleAmount > 0) {
      transfers.push({
        fromUserId: debtor.userId,
        fromUserName: debtor.userName,
        toUserId: creditor.userId,
        toUserName: creditor.userName,
        amountMinorUnits: settleAmount,
      });

      creditor.netCents -= settleAmount;
      debtor.netCents -= settleAmount;
    }

    if (creditor.netCents === 0) cIdx++;
    if (debtor.netCents === 0) dIdx++;
  }

  return transfers;
}

/**
 * Permission check for household operations.
 */
export function canManageHousehold(role: HouseholdRole): boolean {
  return role === 'admin';
}

export function canEditTransactions(role: HouseholdRole): boolean {
  return role === 'admin' || role === 'member';
}


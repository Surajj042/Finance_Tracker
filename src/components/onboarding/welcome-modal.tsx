"use client";

import React, { useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  GraduationCap,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Trash2,
  Plus,
  Wallet,
  Building,
  CreditCard,
  Landmark,
  Tag,
  Briefcase,
  TrendingUp,
  DollarSign,
  Coffee,
  ShoppingBag,
  Car,
  Zap,
  Film,
  HeartPulse,
  RotateCcw,
  Sparkles,
  Command,
  Check,
  X,
  AlertCircle
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  trainingCreateAccount,
  trainingCreateTransaction,
  trainingDeleteTransaction,
  markWelcomeTourCompleted,
} from "@/app/welcome/actions";
import { useRouter } from "next/navigation";

// Category icons for selection
const CATEGORY_ICONS: Record<string, React.ElementType> = {
  Salary: Briefcase,
  Freelance: TrendingUp,
  Investments: DollarSign,
  Housing: Building,
  "Food & Dining": Coffee,
  Groceries: ShoppingBag,
  Transportation: Car,
  Utilities: Zap,
  Shopping: ShoppingBag,
  Entertainment: Film,
  Healthcare: HeartPulse,
  Miscellaneous: Tag,
};

interface WelcomeModalProps {
  isOpen: boolean;
  onClose: () => void;
  user?: any;
  profile?: any;
  categories?: any[];
  accounts?: any[];
  onCategoriesUpdated?: (updated: any[]) => void;
  onAccountsUpdated?: (updated: any[]) => void;
}

export function WelcomeModal({
  isOpen,
  onClose,
  user,
  profile,
  categories = [],
  accounts: initialAccounts = [],
  onAccountsUpdated,
}: WelcomeModalProps) {
  const router = useRouter();
  const [step, setStep] = useState<number>(1);

  // Local training state
  const [localAccounts, setLocalAccounts] = useState<any[]>(initialAccounts);
  const [activeAccount, setActiveAccount] = useState<any | null>(null);

  // Step 1: Add Account State
  const [accName, setAccName] = useState("Main Checking");
  const [accType, setAccType] = useState("checking");
  const [accBalance, setAccBalance] = useState("2500");
  const [accInstitution, setAccInstitution] = useState("Chase Bank");
  const [isCreatingAccount, setIsCreatingAccount] = useState(false);
  const [accountCreatedSuccess, setAccountCreatedSuccess] = useState(false);

  // Step 2: Add Transaction State
  const [txType, setTxType] = useState<"expense" | "income">("expense");
  const [txAmount, setTxAmount] = useState("65.00");
  const [txMerchant, setTxMerchant] = useState("Whole Foods Market");
  const [selectedCatId, setSelectedCatId] = useState<string>("");
  const [isRecordingTx, setIsRecordingTx] = useState(false);
  const [createdTx, setCreatedTx] = useState<any | null>(null);
  const [balanceAfterTx, setBalanceAfterTx] = useState<number | null>(null);
  const [txSuccess, setTxSuccess] = useState(false);

  // Step 3: Remove Transaction State
  const [isDeletingTx, setIsDeletingTx] = useState(false);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [txDeletedSuccess, setTxDeletedSuccess] = useState(false);
  const [restoredBalance, setRestoredBalance] = useState<number | null>(null);

  // Step 4: Finishing State
  const [isFinishing, setIsFinishing] = useState(false);

  // Sync initial accounts
  useEffect(() => {
    if (initialAccounts && initialAccounts.length > 0) {
      setLocalAccounts(initialAccounts);
      if (!activeAccount) {
        setActiveAccount(initialAccounts[0]);
      }
    }
  }, [initialAccounts]);

  // Set default category for Step 2
  useEffect(() => {
    if (categories && categories.length > 0 && !selectedCatId) {
      const defaultCat = categories.find((c) => c.name.toLowerCase().includes("groceries")) || categories[0];
      setSelectedCatId(defaultCat.id);
    }
  }, [categories, selectedCatId]);

  const displayName =
    profile?.fullName ||
    user?.user_metadata?.full_name ||
    user?.email?.split("@")[0] ||
    "Explorer";

  // Account templates
  const applyAccountTemplate = (template: { name: string; type: string; balance: string; institution: string }) => {
    setAccName(template.name);
    setAccType(template.type);
    setAccBalance(template.balance);
    setAccInstitution(template.institution);
  };

  // Transaction templates
  const applyTxTemplate = (template: { type: "expense" | "income"; amount: string; merchant: string; catName: string }) => {
    setTxType(template.type);
    setTxAmount(template.amount);
    setTxMerchant(template.merchant);
    const cat = categories.find((c) => c.name.toLowerCase().includes(template.catName.toLowerCase()));
    if (cat) setSelectedCatId(cat.id);
  };

  // Handle Step 1: Create Account
  const handleCreateAccount = async () => {
    if (!accName.trim()) {
      toast.error("Please enter an account name");
      return;
    }
    const balanceNum = parseFloat(accBalance) || 0;
    setIsCreatingAccount(true);

    try {
      const res = await trainingCreateAccount({
        name: accName.trim(),
        type: accType,
        balance: balanceNum,
        institution: accInstitution.trim() || undefined,
      });

      if (res.error) {
        toast.error(res.error);
        setIsCreatingAccount(false);
        return;
      }

      if (res.account) {
        setActiveAccount(res.account);
        setLocalAccounts((prev) => [res.account, ...prev.filter((a) => a.id !== res.account.id)]);
        if (onAccountsUpdated && res.accounts) {
          onAccountsUpdated(res.accounts);
        }
      }

      setAccountCreatedSuccess(true);
      toast.success(`Account "${accName}" created with balance $${balanceNum.toLocaleString()}!`);
    } catch (e: any) {
      toast.error(e?.message || "Failed to create account");
    } finally {
      setIsCreatingAccount(false);
    }
  };

  // Handle Step 2: Record Transaction
  const handleRecordTransaction = async () => {
    const targetAccountId = activeAccount?.id || localAccounts[0]?.id;
    if (!targetAccountId) {
      toast.error("Please create an account first in Step 1");
      setStep(1);
      return;
    }

    const amountNum = parseFloat(txAmount);
    if (isNaN(amountNum) || amountNum <= 0) {
      toast.error("Please enter a valid amount greater than 0");
      return;
    }

    setIsRecordingTx(true);
    try {
      const res = await trainingCreateTransaction({
        accountId: targetAccountId,
        amount: amountNum,
        type: txType,
        categoryId: selectedCatId || null,
        merchant: txMerchant.trim() || (txType === "expense" ? "Expense" : "Income"),
      });

      if (res.error) {
        toast.error(res.error);
        setIsRecordingTx(false);
        return;
      }

      setCreatedTx(res.transaction);
      if (res.newBalance !== undefined) {
        setBalanceAfterTx(res.newBalance / 100);
        setActiveAccount((prev: any) => (prev ? { ...prev, balance: res.newBalance } : prev));
      }

      setTxSuccess(true);
      toast.success(`Transaction logged! Account balance adjusted.`);
    } catch (e: any) {
      toast.error(e?.message || "Failed to record transaction");
    } finally {
      setIsRecordingTx(false);
    }
  };

  // Handle Step 3: Remove Transaction
  const handleDeleteTransaction = async () => {
    if (!createdTx?.id) {
      setTxDeletedSuccess(true);
      toast.success("Transaction deleted! Balance restored.");
      return;
    }

    setIsDeletingTx(true);
    try {
      const res = await trainingDeleteTransaction(createdTx.id);

      if (res.error) {
        toast.error(res.error);
        setIsDeletingTx(false);
        return;
      }

      if (res.restoredBalance !== undefined) {
        setRestoredBalance(res.restoredBalance / 100);
        setActiveAccount((prev: any) => (prev ? { ...prev, balance: res.restoredBalance } : prev));
      }

      setTxDeletedSuccess(true);
      setShowDeleteConfirm(false);
      toast.success("Transaction removed! Amount has been safely restored.");
    } catch (e: any) {
      toast.error(e?.message || "Failed to remove transaction");
    } finally {
      setIsDeletingTx(false);
    }
  };

  // Handle Finish
  const handleFinishTraining = async () => {
    setIsFinishing(true);
    try {
      await markWelcomeTourCompleted();
      if (user?.id) {
        localStorage.setItem(`finspace_welcomed_${user.id}`, "true");
      }
      toast.success("Training completed! Welcome to your workspace.");
      router.refresh();
      onClose();
    } catch (e) {
      console.error(e);
      onClose();
    } finally {
      setIsFinishing(false);
    }
  };

  // Helper format currency
  const formatMoney = (amountInDollars: number) => {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency: profile?.currency || "USD",
      minimumFractionDigits: 2,
    }).format(amountInDollars);
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => {
      if (!open) handleFinishTraining();
    }}>
      <DialogContent 
        showCloseButton={false}
        className="w-[95vw] sm:w-[92vw] md:w-[840px] lg:w-[900px] max-w-[900px] sm:max-w-[840px] lg:max-w-[900px] p-0 overflow-hidden border border-border/80 bg-background/95 backdrop-blur-2xl shadow-2xl rounded-3xl z-50 text-foreground"
      >
        <DialogTitle className="sr-only">FinSpace Interactive Training Lab</DialogTitle>
        <DialogDescription className="sr-only">Learn how to add accounts, record transactions, and remove entries</DialogDescription>

        {/* Modal Header */}
        <div className="px-6 py-4.5 border-b border-border/60 bg-card/40 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-primary/15 border border-primary/25 flex items-center justify-center text-primary shadow-xs shrink-0">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2.5">
                <span className="font-semibold text-base tracking-tight text-foreground">
                  FinSpace Training Lab
                </span>
                <span className="text-[10px] font-semibold tracking-wider uppercase px-2.5 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20 shrink-0">
                  Interactive Practice
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Master the core fundamentals: Accounts, Adding Transactions, and Removing Mistakes.
              </p>
            </div>
          </div>

          <button
            onClick={handleFinishTraining}
            className="p-2 rounded-xl text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors cursor-pointer shrink-0"
            title="Skip to Dashboard"
            aria-label="Close training"
          >
            <X size={18} />
          </button>
        </div>

        {/* Step Stepper Tabs - Desktop Spacious Bar */}
        <div className="px-6 py-2.5 border-b border-border/50 bg-accent/10 flex items-center justify-between gap-2 overflow-x-auto hide-scrollbar">
          {[
            { num: 1, label: "1. Add Account", icon: Building },
            { num: 2, label: "2. Add Transaction", icon: Plus },
            { num: 3, label: "3. Remove Transaction", icon: Trash2 },
            { num: 4, label: "4. Complete", icon: CheckCircle2 },
          ].map((s) => {
            const Icon = s.icon;
            const isCurrent = step === s.num;
            const isDone = s.num < step || (s.num === 1 && accountCreatedSuccess) || (s.num === 2 && txSuccess) || (s.num === 3 && txDeletedSuccess);

            return (
              <button
                key={s.num}
                onClick={() => setStep(s.num)}
                className={`flex-1 flex items-center justify-center gap-2 py-2 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer whitespace-nowrap ${
                  isCurrent
                    ? "bg-primary text-primary-foreground shadow-md font-semibold ring-1 ring-primary/30"
                    : isDone
                    ? "bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 hover:bg-emerald-500/20"
                    : "text-muted-foreground hover:bg-accent hover:text-foreground"
                }`}
              >
                <Icon size={15} className={isCurrent ? "text-primary-foreground" : isDone ? "text-emerald-500" : "text-muted-foreground"} />
                <span>{s.label}</span>
                {isDone && !isCurrent && <Check size={13} className="text-emerald-500 ml-1" />}
              </button>
            );
          })}
        </div>

        {/* Modal Main Body - Two Column Desktop Architecture */}
        <div className="p-6 md:p-8 min-h-[460px] max-h-[75vh] overflow-y-auto hide-scrollbar">
          <AnimatePresence mode="wait">
            {/* ================= STEP 1: ADD ACCOUNT ================= */}
            {step === 1 && (
              <motion.div
                key="step-1"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                {/* Intro Title */}
                <div>
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-xs font-semibold mb-2">
                    <span>Lesson 1 of 3</span>
                    <span>•</span>
                    <span>Creating Your Balances</span>
                  </div>
                  <h3 className="text-xl font-semibold text-foreground tracking-tight">
                    How to Add an Account
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    Every transaction in FinSpace belongs to an account (Checking, Savings, Cash, Credit Card).
                    Without an account, you cannot track where money lives or goes.
                  </p>
                </div>

                {/* 1-Click Practice Templates */}
                <div className="p-4 rounded-2xl bg-card/60 border border-border/80 space-y-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
                    ⚡ 1-Click Practice Templates
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { name: "Main Checking", type: "checking", balance: "2500", institution: "Chase Bank", label: "🏦 Checking ($2,500)" },
                      { name: "Cash Wallet", type: "cash", balance: "250", institution: "Cash on Hand", label: "💵 Cash ($250)" },
                      { name: "High-Yield Savings", type: "savings", balance: "5000", institution: "Marcus / Ally", label: "💰 Savings ($5,000)" },
                      { name: "Rewards Credit Card", type: "credit", balance: "0", institution: "Amex / Visa", label: "💳 Credit Card ($0)" },
                    ].map((tpl) => (
                      <button
                        key={tpl.label}
                        type="button"
                        onClick={() => applyAccountTemplate(tpl)}
                        className="px-3 py-2 rounded-xl text-xs font-medium bg-background/90 hover:bg-primary/15 hover:text-primary border border-border hover:border-primary/40 transition-all cursor-pointer text-center"
                      >
                        {tpl.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Two-Column Split: Form (Left) & Live Canvas (Right) */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                  {/* Left Form */}
                  <div className="md:col-span-7 p-4.5 rounded-2xl bg-accent/15 border border-border/80 space-y-3.5">
                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-foreground">Account Name</label>
                        <Input
                          value={accName}
                          onChange={(e) => setAccName(e.target.value)}
                          placeholder="e.g. Primary Checking"
                          className="h-10 text-xs bg-background/90"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-foreground">Starting Balance ($)</label>
                        <Input
                          type="number"
                          value={accBalance}
                          onChange={(e) => setAccBalance(e.target.value)}
                          placeholder="2500.00"
                          className="h-10 text-xs bg-background/90 font-mono"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-foreground">Account Type</label>
                      <div className="grid grid-cols-5 gap-1.5">
                        {[
                          { id: "checking", label: "Checking" },
                          { id: "savings", label: "Savings" },
                          { id: "credit", label: "Credit" },
                          { id: "cash", label: "Cash" },
                          { id: "investment", label: "Invest" },
                        ].map((t) => (
                          <button
                            key={t.id}
                            type="button"
                            onClick={() => setAccType(t.id)}
                            className={`py-1.5 px-1 rounded-lg text-xs font-medium transition-all border cursor-pointer text-center truncate ${
                              accType === t.id
                                ? "bg-primary text-primary-foreground border-primary shadow-xs font-semibold"
                                : "bg-background/80 text-muted-foreground border-border hover:text-foreground"
                            }`}
                          >
                            {t.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-foreground">Institution (Optional)</label>
                      <Input
                        value={accInstitution}
                        onChange={(e) => setAccInstitution(e.target.value)}
                        placeholder="e.g. Chase, Wells Fargo, Cash"
                        className="h-10 text-xs bg-background/90"
                      />
                    </div>
                  </div>

                  {/* Right Live Canvas */}
                  <div className="md:col-span-5 p-4.5 rounded-2xl bg-card/70 border border-border/80 flex flex-col justify-between min-h-[220px]">
                    <div className="space-y-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
                        <Sparkles size={13} />
                        <span>Live Account Card Preview</span>
                      </span>
                      <div className="p-4 rounded-xl bg-background/90 border border-border shadow-sm space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="w-9 h-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center font-bold">
                            <Building size={18} />
                          </div>
                          <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                            {accType}
                          </span>
                        </div>
                        <div>
                          <h4 className="text-sm font-semibold text-foreground">{accName || "Untitled Account"}</h4>
                          <p className="text-[11px] text-muted-foreground">{accInstitution || "Personal"}</p>
                        </div>
                        <div className="pt-2 border-t border-border/60 flex items-center justify-between">
                          <span className="text-[11px] text-muted-foreground">Balance</span>
                          <span className="text-base font-bold text-foreground font-mono">
                            ${parseFloat(accBalance || "0").toLocaleString("en-US", { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>
                    </div>

                    <p className="text-[11px] text-muted-foreground pt-3">
                      Balances reflect automatically across Net Worth and Analytics.
                    </p>
                  </div>
                </div>

                {/* Bottom Actions Bar */}
                <div className="pt-4 flex items-center justify-between gap-4 border-t border-border/60">
                  <p className="text-xs text-muted-foreground hidden sm:block">
                    Click &apos;Create Account&apos; to practice, then proceed to add transactions.
                  </p>
                  <div className="flex items-center gap-3 w-full sm:w-auto justify-end">
                    <Button
                      onClick={handleCreateAccount}
                      disabled={isCreatingAccount}
                      className="rounded-xl px-5 py-2.5 bg-primary text-primary-foreground font-semibold text-xs shadow-md shadow-primary/20 hover:bg-primary/90 cursor-pointer"
                    >
                      {isCreatingAccount ? "Creating..." : accountCreatedSuccess ? "Update Account" : "Create Account (Practice)"}
                    </Button>
                    <Button
                      variant={accountCreatedSuccess ? "default" : "outline"}
                      onClick={() => setStep(2)}
                      className="rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Next: Add Transaction</span>
                      <ArrowRight size={14} />
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}

            {/* ================= STEP 2: ADD TRANSACTION ================= */}
            {step === 2 && (
              <motion.div
                key="step-2"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div>
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-xs font-semibold mb-2">
                    <span>Lesson 2 of 3</span>
                    <span>•</span>
                    <span>Recording Money In & Out</span>
                  </div>
                  <h3 className="text-xl font-semibold text-foreground tracking-tight">
                    How to Add a Transaction
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    Recording expenses deducts money from your account balance, while income adds to it.
                    Tagging a category allows FinSpace to analyze your monthly spending charts.
                  </p>
                </div>

                {/* 1-Click Practice Scenarios */}
                <div className="p-4 rounded-2xl bg-card/60 border border-border/80 space-y-2.5">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground block">
                    ⚡ 1-Click Practice Scenarios
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    {[
                      { type: "expense" as const, amount: "65.00", merchant: "Whole Foods Market", catName: "Groceries", label: "🛒 Groceries (-$65.00)" },
                      { type: "expense" as const, amount: "5.50", merchant: "Blue Bottle Coffee", catName: "Food & Dining", label: "☕ Coffee (-$5.50)" },
                      { type: "expense" as const, amount: "45.00", merchant: "Uber Rides", catName: "Transportation", label: "🚗 Transport (-$45.00)" },
                      { type: "income" as const, amount: "3200.00", merchant: "Monthly Salary", catName: "Salary", label: "💰 Salary (+$3,200.00)" },
                    ].map((sc) => (
                      <button
                        key={sc.label}
                        type="button"
                        onClick={() => applyTxTemplate(sc)}
                        className="px-3 py-2 rounded-xl text-xs font-medium bg-background/90 hover:bg-primary/15 hover:text-primary border border-border hover:border-primary/40 transition-all cursor-pointer text-center"
                      >
                        {sc.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Two-Column Split: Form (Left) & Dynamic Balance Preview (Right) */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                  {/* Left Form */}
                  <div className="md:col-span-7 p-4.5 rounded-2xl bg-accent/15 border border-border/80 space-y-3.5">
                    {/* Expense / Income Toggle */}
                    <div className="grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setTxType("expense")}
                        className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer border text-center ${
                          txType === "expense"
                            ? "bg-rose-500/15 text-rose-500 border-rose-500/40 shadow-xs"
                            : "bg-background/80 text-muted-foreground border-border hover:text-foreground"
                        }`}
                      >
                        Expense (Money Out -)
                      </button>
                      <button
                        type="button"
                        onClick={() => setTxType("income")}
                        className={`py-2 px-3 rounded-xl text-xs font-semibold transition-all cursor-pointer border text-center ${
                          txType === "income"
                            ? "bg-emerald-500/15 text-emerald-500 border-emerald-500/40 shadow-xs"
                            : "bg-background/80 text-muted-foreground border-border hover:text-foreground"
                        }`}
                      >
                        Income (Money In +)
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-foreground">Target Account</label>
                        <div className="h-10 px-3 rounded-lg border border-border bg-background/90 flex items-center justify-between text-xs">
                          <span className="font-medium text-foreground truncate max-w-[120px]">
                            {activeAccount?.name || localAccounts[0]?.name || "Main Checking"}
                          </span>
                          <span className="text-[10px] text-muted-foreground font-mono">
                            ${(((activeAccount?.balance ?? localAccounts[0]?.balance) || 250000) / 100).toLocaleString()}
                          </span>
                        </div>
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-xs font-medium text-foreground">Amount ($)</label>
                        <Input
                          type="number"
                          value={txAmount}
                          onChange={(e) => setTxAmount(e.target.value)}
                          placeholder="65.00"
                          className="h-10 text-xs bg-background/90 font-mono"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-foreground">Merchant / Payee</label>
                      <Input
                        value={txMerchant}
                        onChange={(e) => setTxMerchant(e.target.value)}
                        placeholder="e.g. Trader Joe's"
                        className="h-10 text-xs bg-background/90"
                      />
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-xs font-medium text-foreground">Category</label>
                      <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto p-1.5 rounded-xl border border-border/80 bg-background/60">
                        {categories.slice(0, 10).map((cat) => {
                          const IconComp = CATEGORY_ICONS[cat.name] || Tag;
                          const isSel = selectedCatId === cat.id;
                          return (
                            <button
                              key={cat.id}
                              type="button"
                              onClick={() => setSelectedCatId(cat.id)}
                              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium transition-all cursor-pointer border ${
                                isSel
                                  ? "bg-primary text-primary-foreground border-primary shadow-xs font-semibold"
                                  : "bg-background/80 text-muted-foreground border-border hover:text-foreground"
                              }`}
                            >
                              <IconComp size={12} />
                              <span>{cat.name}</span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </div>

                  {/* Right Live Canvas */}
                  <div className="md:col-span-5 p-4.5 rounded-2xl bg-card/70 border border-border/80 flex flex-col justify-between min-h-[220px]">
                    <div className="space-y-3">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
                        <Sparkles size={13} />
                        <span>Live Real-Time Impact</span>
                      </span>

                      {/* Before / After Balance Box */}
                      <div className="p-3.5 rounded-xl bg-background/90 border border-border shadow-sm space-y-2">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">Original Balance:</span>
                          <span className="font-mono font-medium text-foreground">
                            ${(((activeAccount?.balance ?? localAccounts[0]?.balance) || 250000) / 100).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">Entry:</span>
                          <span className={`font-mono font-bold ${txType === "expense" ? "text-rose-500" : "text-emerald-500"}`}>
                            {txType === "expense" ? `-$${txAmount || "0"}` : `+$${txAmount || "0"}`}
                          </span>
                        </div>
                        <div className="pt-2 border-t border-border flex items-center justify-between">
                          <span className="text-xs font-semibold text-foreground">Updated Balance:</span>
                          <span className="text-sm font-bold text-foreground font-mono">
                            ${(
                              (((activeAccount?.balance ?? localAccounts[0]?.balance) || 250000) / 100) +
                              (txType === "expense" ? -parseFloat(txAmount || "0") : parseFloat(txAmount || "0"))
                            ).toLocaleString("en-US", { minimumFractionDigits: 2 })}
                          </span>
                        </div>
                      </div>

                      {/* Transaction item preview */}
                      <div className="p-3 rounded-xl bg-accent/20 border border-border/70 flex items-center justify-between text-xs">
                        <div className="flex items-center gap-2 min-w-0">
                          <div className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 ${txType === "expense" ? "bg-rose-500/15 text-rose-500" : "bg-emerald-500/15 text-emerald-500"}`}>
                            <ShoppingBag size={14} />
                          </div>
                          <div className="min-w-0">
                            <span className="font-medium text-foreground truncate block">{txMerchant || "Merchant"}</span>
                            <span className="text-[10px] text-muted-foreground truncate block">
                              {categories.find((c) => c.id === selectedCatId)?.name || "Category"}
                            </span>
                          </div>
                        </div>
                        <span className={`font-mono font-bold shrink-0 ${txType === "expense" ? "text-rose-500" : "text-emerald-500"}`}>
                          {txType === "expense" ? `-$${txAmount || "0"}` : `+$${txAmount || "0"}`}
                        </span>
                      </div>
                    </div>

                    <p className="text-[11px] text-muted-foreground pt-2">
                      Categorized spending feeds your monthly budget widgets.
                    </p>
                  </div>
                </div>

                {/* Bottom Actions Bar */}
                <div className="pt-4 flex items-center justify-between gap-4 border-t border-border/60">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setStep(1)}
                    className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft size={14} />
                    <span>Back</span>
                  </Button>
                  <div className="flex items-center gap-3">
                    <Button
                      onClick={handleRecordTransaction}
                      disabled={isRecordingTx}
                      className="rounded-xl px-5 py-2.5 bg-primary text-primary-foreground font-semibold text-xs shadow-md shadow-primary/20 hover:bg-primary/90 cursor-pointer"
                    >
                      {isRecordingTx ? "Recording..." : txSuccess ? "Record Another" : "Record Transaction (Practice)"}
                    </Button>
                    <Button
                      variant={txSuccess ? "default" : "outline"}
                      onClick={() => setStep(3)}
                      className="rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>Next: Remove Transaction</span>
                      <ArrowRight size={14} />
                    </Button>
                  </div>
                </div>
              </motion.div>
            )}

            {/* ================= STEP 3: REMOVE TRANSACTION ================= */}
            {step === 3 && (
              <motion.div
                key="step-3"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div>
                  <div className="inline-flex items-center gap-2 px-2.5 py-1 rounded-lg bg-primary/10 text-primary text-xs font-semibold mb-2">
                    <span>Lesson 3 of 3</span>
                    <span>•</span>
                    <span>Fixing Mistakes & Reversals</span>
                  </div>
                  <h3 className="text-xl font-semibold text-foreground tracking-tight">
                    How to Remove a Transaction
                  </h3>
                  <p className="text-xs text-muted-foreground mt-1 leading-relaxed">
                    Entered an expense twice or received a refund? Deleting a transaction in FinSpace
                    automatically reverses the deduction and restores the balance to your account.
                  </p>
                </div>

                {/* Two-Column Split: Target Item (Left) & Spring Back Balance (Right) */}
                <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-start">
                  {/* Left Column: Transaction Target */}
                  <div className="md:col-span-7 p-4.5 rounded-2xl bg-accent/15 border-2 border-primary/30 space-y-4">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
                        <Sparkles size={13} />
                        <span>Practice Target: Delete This Entry</span>
                      </span>
                      <span className="text-[10px] text-muted-foreground">
                        Click &apos;Remove&apos; below
                      </span>
                    </div>

                    {!txDeletedSuccess ? (
                      <div className="p-4 rounded-xl bg-background border border-border shadow-md flex items-center justify-between gap-4">
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl bg-rose-500/10 text-rose-500 flex items-center justify-center shrink-0">
                            <ShoppingBag className="w-5 h-5" />
                          </div>
                          <div className="min-w-0">
                            <span className="font-semibold text-sm text-foreground truncate block">
                              {createdTx?.merchant || txMerchant || "Whole Foods Market"}
                            </span>
                            <span className="text-xs text-muted-foreground truncate block">
                              {categories.find((c) => c.id === createdTx?.categoryId)?.name || "Groceries"} • Today • {activeAccount?.name || "Checking"}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          <span className="text-sm font-bold font-mono text-rose-500">
                            -${txAmount || "65.00"}
                          </span>
                          <Button
                            variant="destructive"
                            size="sm"
                            onClick={() => setShowDeleteConfirm(true)}
                            className="rounded-xl px-3 py-1.5 text-xs font-semibold flex items-center gap-1.5 shadow-sm shadow-destructive/20 cursor-pointer"
                          >
                            <Trash2 size={14} />
                            <span>Remove</span>
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <motion.div
                        initial={{ scale: 0.95, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        className="p-4 rounded-xl bg-emerald-500/10 border border-emerald-500/30 flex items-center gap-3 text-emerald-500"
                      >
                        <CheckCircle2 className="w-5 h-5 shrink-0" />
                        <div>
                          <span className="text-xs font-semibold block text-foreground">
                            Transaction Removed!
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            Entry was deleted and deduction reversed.
                          </span>
                        </div>
                      </motion.div>
                    )}

                    {/* Delete Confirmation Box */}
                    {showDeleteConfirm && !txDeletedSuccess && (
                      <motion.div
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        className="p-3.5 rounded-xl bg-rose-500/10 border border-rose-500/30 space-y-2.5"
                      >
                        <div className="flex items-start gap-2">
                          <AlertCircle className="w-4 h-4 text-rose-500 shrink-0 mt-0.5" />
                          <p className="text-xs text-foreground font-medium">
                            Confirm removing this transaction? +${txAmount || "65.00"} will be restored to your balance.
                          </p>
                        </div>
                        <div className="flex items-center justify-end gap-2">
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => setShowDeleteConfirm(false)}
                            className="text-xs h-7.5"
                          >
                            Cancel
                          </Button>
                          <Button
                            variant="destructive"
                            size="sm"
                            disabled={isDeletingTx}
                            onClick={handleDeleteTransaction}
                            className="text-xs h-7.5 px-3.5 cursor-pointer"
                          >
                            {isDeletingTx ? "Removing..." : "Confirm & Delete"}
                          </Button>
                        </div>
                      </motion.div>
                    )}
                  </div>

                  {/* Right Column: Spring-Back Balance Canvas */}
                  <div className="md:col-span-5 p-4.5 rounded-2xl bg-card/70 border border-border/80 flex flex-col justify-between min-h-[220px]">
                    <div className="space-y-3">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-primary flex items-center gap-1.5">
                        <RotateCcw size={13} />
                        <span>Spring-Back Balance Restoration</span>
                      </span>

                      <div className="p-3.5 rounded-xl bg-background/90 border border-border shadow-sm space-y-2.5">
                        <div className="flex items-center justify-between text-xs">
                          <span className="text-muted-foreground">Before Deletion:</span>
                          <span className="font-mono text-muted-foreground">
                            {formatMoney(balanceAfterTx ?? 2435)}
                          </span>
                        </div>

                        {txDeletedSuccess && (
                          <div className="flex items-center justify-between text-xs text-emerald-500">
                            <span className="font-semibold">Restored Amount:</span>
                            <span className="font-mono font-bold">
                              +${txAmount || "65.00"}
                            </span>
                          </div>
                        )}

                        <div className="pt-2 border-t border-border flex items-center justify-between">
                          <span className="text-xs font-semibold text-foreground">Active Account Balance:</span>
                          <span className={`text-sm font-bold font-mono ${txDeletedSuccess ? "text-emerald-500" : "text-foreground"}`}>
                            {formatMoney(restoredBalance ?? (txDeletedSuccess ? 2500 : (balanceAfterTx ?? 2435)))}
                          </span>
                        </div>
                      </div>

                      {txDeletedSuccess && (
                        <div className="p-2.5 rounded-lg bg-emerald-500/10 border border-emerald-500/20 text-[11px] text-emerald-500 flex items-center gap-1.5 font-medium">
                          <Check size={14} />
                          <span>Balance restored back to original starting state!</span>
                        </div>
                      )}
                    </div>

                    <p className="text-[11px] text-muted-foreground pt-2">
                      Deleting transactions preserves complete balance integrity.
                    </p>
                  </div>
                </div>

                {/* Bottom Actions Bar */}
                <div className="pt-4 flex items-center justify-between gap-4 border-t border-border/60">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setStep(2)}
                    className="text-xs text-muted-foreground hover:text-foreground flex items-center gap-1 cursor-pointer"
                  >
                    <ArrowLeft size={14} />
                    <span>Back</span>
                  </Button>
                  <Button
                    variant={txDeletedSuccess ? "default" : "outline"}
                    onClick={() => setStep(4)}
                    className="rounded-xl px-4 py-2.5 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>Next: Complete Training</span>
                    <ArrowRight size={14} />
                  </Button>
                </div>
              </motion.div>
            )}

            {/* ================= STEP 4: GRADUATION / COMPLETE ================= */}
            {step === 4 && (
              <motion.div
                key="step-4"
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -10 }}
                transition={{ duration: 0.2 }}
                className="space-y-6"
              >
                <div className="text-center max-w-lg mx-auto space-y-2">
                  <div className="w-14 h-14 rounded-2xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-500 flex items-center justify-center mx-auto shadow-lg shadow-emerald-500/10">
                    <CheckCircle2 className="w-8 h-8" />
                  </div>
                  <h3 className="text-2xl font-bold text-foreground tracking-tight">
                    Training Completed, {displayName}!
                  </h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    You have mastered the core mechanics of FinSpace. You are now ready to track and grow your wealth.
                  </p>
                </div>

                {/* 3 Core Skills Mastered Cards */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
                  {[
                    {
                      icon: Building,
                      title: "1. Account Created",
                      desc: "Understood how checking, savings, and cash accounts hold balances.",
                    },
                    {
                      icon: Plus,
                      title: "2. Transactions Logged",
                      desc: "Tagged spending to 12 default smart categories with live balance deductions.",
                    },
                    {
                      icon: Trash2,
                      title: "3. Removing Mistakes",
                      desc: "Experienced how deleting mistakes instantly restores account balances.",
                    },
                  ].map((item) => {
                    const Icon = item.icon;
                    return (
                      <div
                        key={item.title}
                        className="p-4 rounded-2xl bg-accent/20 border border-border/80 flex flex-col justify-between"
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center gap-2 text-emerald-500">
                            <CheckCircle2 size={16} />
                            <span className="text-xs font-semibold text-foreground">{item.title}</span>
                          </div>
                          <p className="text-xs text-muted-foreground leading-relaxed">
                            {item.desc}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Power User Tip Card */}
                <div className="p-4 rounded-2xl bg-card/70 border border-border/80 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3">
                    <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Command className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="text-xs font-semibold text-foreground block">
                        Power User Tip: Press ⌘K or Ctrl+K
                      </span>
                      <span className="text-xs text-muted-foreground">
                        Jump to any account, search transactions, or change preferences instantly.
                      </span>
                    </div>
                  </div>
                  <kbd className="hidden sm:inline-flex items-center gap-0.5 text-xs font-mono bg-background border border-border px-2.5 py-1 rounded text-muted-foreground shadow-xs">
                    ⌘K
                  </kbd>
                </div>

                {/* Launch Workspace CTA Bar */}
                <div className="pt-4 flex flex-col sm:flex-row items-center justify-end gap-3 border-t border-border/60">
                  <Button
                    variant="outline"
                    onClick={() => {
                      handleFinishTraining();
                      router.push("/dashboard/transactions");
                    }}
                    className="w-full sm:w-auto rounded-xl text-xs cursor-pointer"
                  >
                    View Transactions List
                  </Button>
                  <Button
                    variant="outline"
                    onClick={() => {
                      handleFinishTraining();
                      router.push("/dashboard/accounts");
                    }}
                    className="w-full sm:w-auto rounded-xl text-xs cursor-pointer"
                  >
                    Manage Accounts
                  </Button>
                  <Button
                    onClick={handleFinishTraining}
                    disabled={isFinishing}
                    className="w-full sm:w-auto rounded-xl px-6 py-2.5 bg-primary text-primary-foreground font-semibold text-xs shadow-lg shadow-primary/25 hover:bg-primary/90 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <Sparkles size={15} />
                    <span>Launch My Workspace</span>
                  </Button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </DialogContent>
    </Dialog>
  );
}

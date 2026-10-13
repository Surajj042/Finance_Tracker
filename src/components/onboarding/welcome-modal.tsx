"use client";

import React, { useState, useEffect } from "react";
import { AnimatePresence } from "framer-motion";
import {
  GraduationCap,
  Briefcase,
  TrendingUp,
  DollarSign,
  Coffee,
  ShoppingBag,
  Car,
  Zap,
  Film,
  HeartPulse,
  Tag,
  Building,
  X
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { toast } from "sonner";
import {
  trainingCreateAccount,
  trainingCreateTransaction,
  trainingDeleteTransaction,
  markWelcomeTourCompleted,
} from "@/app/welcome/actions";
import { useRouter } from "next/navigation";
import { LessonAccount } from "./lessons/lesson-account";
import { LessonTransaction } from "./lessons/lesson-transaction";
import { LessonDeleteTx } from "./lessons/lesson-delete-tx";
import { LessonCompletion } from "./lessons/lesson-completion";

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
  const [localAccounts, setLocalAccounts] = useState<any[]>(() => initialAccounts);
  const [activeAccount, setActiveAccount] = useState<any | null>(() => (initialAccounts && initialAccounts.length > 0 ? initialAccounts[0] : null));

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
  const [selectedCatId, setSelectedCatId] = useState<string>(() => {
    if (categories && categories.length > 0) {
      const defaultCat = categories.find((c) => c.name.toLowerCase().includes("groceries")) || categories[0];
      return defaultCat.id;
    }
    return "";
  });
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

  // Sync initial accounts if they change externally
  useEffect(() => {
    if (initialAccounts && initialAccounts.length > 0) {
      setLocalAccounts(initialAccounts);
      if (!activeAccount) {
        setActiveAccount(initialAccounts[0]);
      }
    }
  }, [initialAccounts, activeAccount]);

  // Set default category for Step 2 if not set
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

  const applyAccountTemplate = (template: { name: string; type: string; balance: string; institution: string }) => {
    setAccName(template.name);
    setAccType(template.type);
    setAccBalance(template.balance);
    setAccInstitution(template.institution);
  };

  const applyTxTemplate = (template: { type: "expense" | "income"; amount: string; merchant: string; catName: string }) => {
    setTxType(template.type);
    setTxAmount(template.amount);
    setTxMerchant(template.merchant);
    const cat = categories.find((c) => c.name.toLowerCase().includes(template.catName.toLowerCase()));
    if (cat) setSelectedCatId(cat.id);
  };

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

  const handleRecordTransaction = async () => {
    const targetAccountId = activeAccount?.id || localAccounts[0]?.id;
    if (!targetAccountId) {
      toast.error("Please create an account first in Step 1");
      setStep(1);
      return;
    }

    const amtNum = parseFloat(txAmount);
    if (!amtNum || amtNum <= 0) {
      toast.error("Please enter a valid transaction amount greater than $0");
      return;
    }

    if (!txMerchant.trim()) {
      toast.error("Please enter a merchant or payee name");
      return;
    }

    setIsRecordingTx(true);
    try {
      const res = await trainingCreateTransaction({
        accountId: targetAccountId,
        categoryId: selectedCatId || undefined,
        amount: amtNum,
        type: txType,
        merchant: txMerchant.trim(),
      });

      if (res.error) {
        toast.error(res.error);
        setIsRecordingTx(false);
        return;
      }

      if (res.transaction) {
        setCreatedTx(res.transaction);
      }

      if (res.newBalance !== undefined) {
        setBalanceAfterTx(res.newBalance / 100);
        if (activeAccount) {
          setActiveAccount({ ...activeAccount, balance: res.newBalance });
        }
        setLocalAccounts((prev) => prev.map((a) => (a.id === targetAccountId ? { ...a, balance: res.newBalance } : a)));
      }

      setTxSuccess(true);
      toast.success(
        `${txType === "expense" ? "Expense" : "Income"} of $${amtNum.toFixed(2)} recorded! Balance updated.`
      );
    } catch (e: any) {
      toast.error(e?.message || "Failed to record transaction");
    } finally {
      setIsRecordingTx(false);
    }
  };

  const handleDeleteTransaction = async () => {
    if (!createdTx?.id) {
      setTxDeletedSuccess(true);
      setShowDeleteConfirm(false);
      setRestoredBalance(2500);
      toast.success("Transaction simulated delete! Balance restored to $2,500.00.");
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
        if (activeAccount) {
          setActiveAccount({ ...activeAccount, balance: res.restoredBalance });
        }
        const targetAccId = createdTx?.accountId || activeAccount?.id;
        if (targetAccId) {
          setLocalAccounts((prev) => prev.map((a) => (a.id === targetAccId ? { ...a, balance: res.restoredBalance } : a)));
        }
      }

      setTxDeletedSuccess(true);
      setShowDeleteConfirm(false);
      toast.success("Transaction removed! Balance deduction restored.");
    } catch (e: any) {
      toast.error(e?.message || "Failed to delete transaction");
    } finally {
      setIsDeletingTx(false);
    }
  };

  const handleFinishTraining = async () => {
    setIsFinishing(true);
    try {
      if (user?.id) {
        localStorage.setItem(`finspace_welcomed_${user.id}`, "true");
      }
      await markWelcomeTourCompleted();
      toast.success("Interactive training completed! Welcome to your dashboard.");
      onClose();
      router.refresh();
    } catch {
      onClose();
    } finally {
      setIsFinishing(false);
    }
  };

  const formatMoney = (val: number) => {
    return `$${val.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  };

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="p-0 overflow-hidden max-w-4xl border-border bg-card/95 backdrop-blur-2xl shadow-2xl rounded-3xl max-h-[92vh] flex flex-col">
        <DialogTitle className="sr-only">FinSpace Interactive Training</DialogTitle>
        <DialogDescription className="sr-only">
          Master setting up accounts, logging real-time transactions, and balance mechanics.
        </DialogDescription>

        {/* Header Bar */}
        <div className="px-6 py-4.5 border-b border-border/80 bg-muted/20 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-primary/15 text-primary flex items-center justify-center font-bold">
              <GraduationCap className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm text-foreground">FinSpace Training Lab</span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                  Interactive Lab
                </span>
              </div>
              <p className="text-xs text-muted-foreground">
                3 practice lessons to master your financial dashboard
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={handleFinishTraining}
              className="text-xs text-muted-foreground hover:text-foreground font-medium px-2 py-1 rounded-lg hover:bg-accent/60 transition-colors cursor-pointer"
            >
              Skip Lab
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent/60 transition-colors cursor-pointer"
              title="Close"
            >
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Step Progress Tracker */}
        <div className="px-6 py-3 border-b border-border/60 bg-background/50 flex items-center justify-between gap-2 overflow-x-auto shrink-0">
          {[
            { num: 1, label: "1. Account" },
            { num: 2, label: "2. Transaction" },
            { num: 3, label: "3. Reversal" },
            { num: 4, label: "4. Ready" },
          ].map((s) => {
            const isActive = step === s.num;
            const isDone = step > s.num;
            return (
              <button
                key={s.num}
                type="button"
                onClick={() => setStep(s.num)}
                className={`flex items-center gap-2 px-3 py-1.5 rounded-xl text-xs font-semibold transition-all shrink-0 cursor-pointer border ${
                  isActive
                    ? "bg-primary text-primary-foreground border-primary shadow-xs font-bold"
                    : isDone
                    ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/30"
                    : "bg-accent/30 text-muted-foreground border-border/70 hover:text-foreground hover:bg-accent/60"
                }`}
              >
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>

        {/* Main Content Area */}
        <div className="p-6 overflow-y-auto flex-1">
          <AnimatePresence mode="wait">
            {step === 1 && (
              <LessonAccount
                accName={accName}
                setAccName={setAccName}
                accBalance={accBalance}
                setAccBalance={setAccBalance}
                accType={accType}
                setAccType={setAccType}
                accInstitution={accInstitution}
                setAccInstitution={setAccInstitution}
                isCreatingAccount={isCreatingAccount}
                accountCreatedSuccess={accountCreatedSuccess}
                onApplyTemplate={applyAccountTemplate}
                onCreateAccount={handleCreateAccount}
                onNext={() => setStep(2)}
              />
            )}

            {step === 2 && (
              <LessonTransaction
                txType={txType}
                setTxType={setTxType}
                txAmount={txAmount}
                setTxAmount={setTxAmount}
                txMerchant={txMerchant}
                setTxMerchant={setTxMerchant}
                selectedCatId={selectedCatId}
                setSelectedCatId={setSelectedCatId}
                activeAccount={activeAccount}
                localAccounts={localAccounts}
                categories={categories}
                categoryIcons={CATEGORY_ICONS}
                isRecordingTx={isRecordingTx}
                txSuccess={txSuccess}
                onApplyTemplate={applyTxTemplate}
                onRecordTransaction={handleRecordTransaction}
                onPrev={() => setStep(1)}
                onNext={() => setStep(3)}
              />
            )}

            {step === 3 && (
              <LessonDeleteTx
                txDeletedSuccess={txDeletedSuccess}
                showDeleteConfirm={showDeleteConfirm}
                setShowDeleteConfirm={setShowDeleteConfirm}
                isDeletingTx={isDeletingTx}
                createdTx={createdTx}
                txMerchant={txMerchant}
                txAmount={txAmount}
                activeAccount={activeAccount}
                categories={categories}
                balanceAfterTx={balanceAfterTx}
                restoredBalance={restoredBalance}
                formatMoney={formatMoney}
                onDeleteTransaction={handleDeleteTransaction}
                onPrev={() => setStep(2)}
                onNext={() => setStep(4)}
              />
            )}

            {step === 4 && (
              <LessonCompletion
                displayName={displayName}
                isFinishing={isFinishing}
                onFinishTraining={handleFinishTraining}
              />
            )}
          </AnimatePresence>
        </div>
      </DialogContent>
    </Dialog>
  );
}

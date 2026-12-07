"use client";

import { CompactHeader } from "@/components/layout/compact-header";

import React, { useState, useTransition } from "react";
import { motion } from "framer-motion";
import Image from "next/image";
import { toast } from "sonner";
import { saveAccount, archiveAccount, unarchiveAccount, deleteAccount } from "../actions";
import { 
  Wallet, Plus, 
  Building, CreditCard, Smartphone, Briefcase, Landmark, 
  ChevronRight, ArrowUpRight, ArrowDownRight, Archive, ArchiveRestore, Trash2
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { GlobalSearch } from "@/components/layout/global-search";
import { PrivacyToggle } from "@/components/layout/privacy-toggle";
import { Money } from "@/components/ui/money";
import { PartialLoadBanner } from "@/components/ui/partial-load-banner";
import { getCurrencyMinorScale, SUPPORTED_CURRENCIES } from "@/lib/currency";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { ConfirmDialog } from "@/components/modals/confirm-dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useNavPlacement } from "@/components/layout/nav-shell";

const iconMap: Record<string, React.ElementType> = {
  Building, Landmark, Briefcase, Wallet, CreditCard, Smartphone
};

export default function AccountsClient({ 
  initialAccounts,
  totalAssets,
  totalLiabilities,
  baseCurrency = "NPR",
  partialLoadErrors = [],
  user
}: { 
  initialAccounts: Record<string, any>[],
  totalAssets: number,
  totalLiabilities: number,
  baseCurrency?: string,
  partialLoadErrors?: string[],
  user?: any
}) {
  const baseScale = getCurrencyMinorScale(baseCurrency);
  const { navPlacement } = useNavPlacement();
  const [selectedAccount, setSelectedAccount] = useState<Record<string, any> | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isDeleteAccountOpen, setIsDeleteAccountOpen] = useState(false);
  const [showArchived, setShowArchived] = useState(false);
  const [isPending, startTransition] = useTransition();
  
  const activeAssets = initialAccounts.filter(a => a.isAsset && !a.isArchived);
  const activeLiabilities = initialAccounts.filter(a => !a.isAsset && !a.isArchived);
  const archivedAccounts = initialAccounts.filter(a => a.isArchived);
  
  const handleClose = () => {
    setIsAddOpen(false);
    setSelectedAccount(null);
  };

  const openEdit = (acc: Record<string, any>) => {
    setSelectedAccount(acc);
    setIsAddOpen(true);
  };

  return (
    <>
      <CompactHeader placement={navPlacement} className={`h-16 border-b border-border px-4 md:px-8 flex items-center justify-between max-lg:bg-background max-lg:backdrop-blur-none bg-background/80 backdrop-blur-md z-10 shrink-0 ${navPlacement === 'top' ? 'lg:hidden' : ''}`}>
          <div className="flex items-center gap-4">
            <div className="lg:hidden">
              <Image src="/brand/icon.svg" alt="FinSpace Logo" width={32} height={32} className="rounded-full shadow-[0_0_15px_rgba(37,99,255,0.4)]" />
            </div>
            <h1 className="text-lg font-medium hidden sm:block">Accounts</h1>
          </div>
          
          <div className="flex items-center gap-2 shrink-0">
            <GlobalSearch />
            <div className="hidden min-[360px]:flex">
              <PrivacyToggle />
            </div>
            <NotificationDropdown />
            <ProfileDropdown user={user} />
          </div>
      </CompactHeader>

      <main className="flex-1 overflow-y-auto w-full">
        <div className="px-4 sm:px-6 lg:px-8 pt-6 md:pt-8 pb-[calc(7rem+env(safe-area-inset-bottom))] lg:pb-12 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full">
          <PartialLoadBanner errors={partialLoadErrors} />
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-10 shrink-0 border-b border-border pb-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground mb-1">Accounts</h1>
            <p className="text-muted-foreground text-sm">Manage your cash, credit, and investment accounts.</p>
          </div>
            <div className="w-full md:w-auto flex items-center gap-3">
              {archivedAccounts.length > 0 && (
                <Button
                  variant="outline"
                  onClick={() => setShowArchived(!showArchived)}
                  className="cursor-pointer"
                >
                  <Archive size={16} className="mr-2" />
                  {showArchived ? "Hide Archived" : `Archived (${archivedAccounts.length})`}
                </Button>
              )}
              <Button 
                onClick={() => {
                  setSelectedAccount(null);
                  setIsAddOpen(true);
                }}
                className="w-full md:w-auto shadow-[0_0_15px_rgba(37,99,255,0.25)] hover:shadow-[0_0_20px_rgba(37,99,255,0.4)] transition-all bg-primary text-primary-foreground cursor-pointer"
              >
                <Plus size={16} className="mr-2" /> Add Account
              </Button>
            </div>
          </div>

          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
            className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-12"
          >
            <div className="p-4 sm:p-6 rounded-2xl bg-card/20 border border-border flex flex-col justify-between min-h-32 min-w-0">
              <div className="flex items-center gap-2 text-muted-foreground">
                <ArrowUpRight size={16} className="text-emerald-500" />
                <span className="text-xs uppercase tracking-widest font-medium">Total Assets</span>
              </div>
              <p className="text-xl sm:text-2xl xl:text-3xl 2xl:text-4xl font-medium font-numbers truncate">
                <Money cents={Math.round(totalAssets * baseScale)} currency={baseCurrency} variant="display" />
              </p>
            </div>

            <div className="p-4 sm:p-6 rounded-2xl bg-card/20 border border-border flex flex-col justify-between min-h-32 min-w-0">
              <div className="flex items-center gap-2 text-muted-foreground">
                <ArrowDownRight size={16} className="text-destructive" />
                <span className="text-xs uppercase tracking-widest font-medium">Total Liabilities</span>
              </div>
              <p className="text-xl sm:text-2xl xl:text-3xl 2xl:text-4xl font-medium font-numbers truncate">
                <Money cents={Math.round(Math.abs(totalLiabilities) * baseScale)} currency={baseCurrency} sign="-" variant="display" />
              </p>
            </div>

            <div className="p-4 sm:p-6 rounded-2xl bg-primary/10 border border-primary/20 flex flex-col justify-between min-h-32 min-w-0 relative overflow-hidden">
              <div className="absolute right-0 top-0 w-32 h-32 bg-primary/20 blur-3xl rounded-full pointer-events-none" />
              <div className="flex items-center gap-2 text-primary relative z-10">
                <Wallet size={16} />
                <span className="text-xs uppercase tracking-widest font-medium">Net Worth</span>
              </div>
              <p className="text-xl sm:text-2xl xl:text-3xl 2xl:text-4xl font-medium font-numbers relative z-10 text-primary truncate">
                <Money cents={Math.round((totalAssets - Math.abs(totalLiabilities)) * baseScale)} currency={baseCurrency} variant="display" />
              </p>
            </div>
          </motion.div>

          <motion.div 
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
            className="space-y-12"
          >
            <section>
              <h3 className="text-lg font-medium border-b border-border pb-4 mb-4 flex justify-between items-center">
                Assets <span className="text-muted-foreground font-numbers text-sm"><Money cents={Math.round(totalAssets * baseScale)} currency={baseCurrency} /></span>
              </h3>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {activeAssets.map((account) => (
                  <AccountCard key={account.id} account={account} onClick={() => openEdit(account)} />
                ))}
                {activeAssets.length === 0 && <p className="text-muted-foreground text-sm">No assets found.</p>}
              </div>
            </section>

            <section>
              <h3 className="text-lg font-medium border-b border-border pb-4 mb-4 flex justify-between items-center">
                Liabilities <span className="text-muted-foreground font-numbers text-sm"><Money cents={Math.round(Math.abs(totalLiabilities) * baseScale)} currency={baseCurrency} sign="-" /></span>
              </h3>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {activeLiabilities.map((account) => (
                  <AccountCard key={account.id} account={account} onClick={() => openEdit(account)} />
                ))}
                {activeLiabilities.length === 0 && <p className="text-muted-foreground text-sm">No liabilities found.</p>}
              </div>
            </section>

            {showArchived && archivedAccounts.length > 0 && (
              <section className="pt-6 border-t border-border">
                <h3 className="text-lg font-medium text-muted-foreground mb-4 flex items-center gap-2">
                  <Archive size={18} /> Archived Accounts ({archivedAccounts.length})
                </h3>
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 opacity-75">
                  {archivedAccounts.map((account) => (
                    <AccountCard key={account.id} account={account} onClick={() => openEdit(account)} />
                  ))}
                </div>
              </section>
            )}
          </motion.div>

        </div>
      </main>

        <Sheet open={isAddOpen} onOpenChange={(open) => !open && handleClose()}>
          <SheetContent variant="modal" className="bg-background border-l border-border sm:max-w-md w-full p-0 flex flex-col h-full overflow-hidden">
            <div className="p-6 border-b border-border">
              <SheetHeader>
                <SheetTitle>{selectedAccount ? (selectedAccount.isArchived ? 'Archived Account' : 'Edit Account') : 'Add Account'}</SheetTitle>
                <SheetDescription>
                  {selectedAccount ? 'Update or manage this financial account.' : 'Enter the details of your new account.'}
                </SheetDescription>
              </SheetHeader>
            </div>
            
            <form 
              key={selectedAccount?.id || "new"} 
              action={(formData) => {
                startTransition(async () => {
                  try {
                    if (selectedAccount) formData.append('id', selectedAccount.id as string);
                    await saveAccount(formData);
                    toast.success(selectedAccount ? "Account updated successfully" : "Account created successfully");
                    handleClose();
                  } catch (err: any) {
                    console.error("Failed to save account:", err);
                    toast.error(err?.message || "Could not save the account. Please try again.");
                  }
                });
              }} 
              className="flex-1 overflow-y-auto p-6 space-y-6"
            >
              
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Account Name</label>
                  <Input name="name" placeholder="e.g. Chase Checking" defaultValue={selectedAccount?.name as string} maxLength={100} required />
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Type</label>
                  <Select name="type" defaultValue={selectedAccount?.type as string || "Bank Account"} required>
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder="Select type" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Bank Account">Bank Account (Checking)</SelectItem>
                      <SelectItem value="Savings">Savings</SelectItem>
                      <SelectItem value="Credit Card">Credit Card</SelectItem>
                      <SelectItem value="Investment">Investment</SelectItem>
                      <SelectItem value="Cash">Cash</SelectItem>
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">Currency</label>
                  <Select name="currency" defaultValue={(selectedAccount?.currency as string) || baseCurrency}>
                    <SelectTrigger className="w-full" aria-label="Account Currency">
                      <SelectValue placeholder="Select currency" />
                    </SelectTrigger>
                    <SelectContent>
                      {Object.values(SUPPORTED_CURRENCIES).map((c) => (
                        <SelectItem key={c.code} value={c.code}>
                          {c.code} ({c.symbol})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-2">
                  <label className="text-sm font-medium">{selectedAccount ? "Current Balance" : "Starting Balance"}</label>
                  <CurrencyInput name="balance" placeholder="0.00" defaultValue={selectedAccount ? (selectedAccount.balance as number) : undefined} required />
                  {!selectedAccount && <p className="text-xs text-muted-foreground mt-1">For credit cards, enter balance as negative (e.g. -500).</p>}
                </div>
              </div>

              <div className="pt-6 mt-6 border-t border-border flex flex-col gap-3">
                {selectedAccount && (
                  <div className="flex items-center justify-between gap-2 pb-2">
                    {selectedAccount.isArchived ? (
                      <Button 
                        type="button" 
                        variant="outline" 
                        className="cursor-pointer"
                        onClick={async () => {
                          try {
                            await unarchiveAccount(selectedAccount.id as string);
                            toast.success("Account restored successfully");
                            handleClose();
                          } catch (err: any) {
                            toast.error(err?.message || "Failed to restore account");
                          }
                        }}
                      >
                        <ArchiveRestore size={16} className="mr-1.5" /> Restore Account
                      </Button>
                    ) : (
                      <Button 
                        type="button" 
                        variant="outline" 
                        className="cursor-pointer text-amber-500 hover:text-amber-600"
                        onClick={async () => {
                          try {
                            await archiveAccount(selectedAccount.id as string);
                            toast.success("Account archived successfully");
                            handleClose();
                          } catch (err: any) {
                            toast.error(err?.message || "Failed to archive account");
                          }
                        }}
                      >
                        <Archive size={16} className="mr-1.5" /> Archive
                      </Button>
                    )}

                    <Button 
                      type="button" 
                      variant="destructive" 
                      className="cursor-pointer"
                      onClick={() => setIsDeleteAccountOpen(true)}
                    >
                      <Trash2 size={16} className="mr-1.5" /> Delete
                    </Button>
                  </div>
                )}
                
                <div className="flex justify-end gap-2 ml-auto">
                  <Button type="button" variant="outline" onClick={handleClose} className="cursor-pointer">
                    Cancel
                  </Button>
                  <Button type="submit" disabled={isPending} className="cursor-pointer">
                    {isPending ? 'Saving...' : (selectedAccount ? 'Save Changes' : 'Create Account')}
                  </Button>
                </div>
              </div>
            </form>
          </SheetContent>
        </Sheet>

        <ConfirmDialog
          open={isDeleteAccountOpen}
          onOpenChange={setIsDeleteAccountOpen}
          title="Delete Account"
          description={
            <span>
              Are you sure you want to permanently delete <strong className="text-foreground">&ldquo;{selectedAccount?.name}&rdquo;</strong>? Transactions associated with this account will also be deleted.
            </span>
          }
          confirmLabel="Delete Account"
          variant="destructive"
          onConfirm={async () => {
            if (selectedAccount?.id) {
              try {
                await deleteAccount(selectedAccount.id as string);
                toast.success("Account deleted successfully");
                setIsDeleteAccountOpen(false);
                handleClose();
              } catch (err: any) {
                toast.error(err?.message || "Failed to delete account");
              }
            }
          }}
        />
      </>
  );
}

function AccountCard({ account, onClick }: { account: Record<string, any>, onClick: () => void }) {
  const IconComponent = iconMap[account.iconName] || Wallet;
  const currency = account.currency || "NPR";
  const scale = getCurrencyMinorScale(currency);
  const balanceCents = account.balanceMinor ?? Math.round((account.balance || 0) * scale);

  return (
    <div 
      onClick={onClick}
      className="p-5 border border-border bg-card/10 rounded-2xl hover:bg-card/30 hover:border-border/80 transition-all cursor-pointer group flex items-center justify-between"
    >
      <div className="flex items-center gap-4">
        <div className={`w-12 h-12 rounded-xl flex items-center justify-center transition-colors ${
          account.isAsset ? 'bg-emerald-500/10 text-emerald-500 group-hover:bg-emerald-500/20' : 'bg-destructive/10 text-destructive group-hover:bg-destructive/20'
        }`}>
          <IconComponent size={20} />
        </div>
        <div className="min-w-0">
          <h4 className="font-medium truncate max-w-[200px] sm:max-w-[280px]" title={account.name}>{account.name}</h4>
          <p className="text-xs text-muted-foreground mt-0.5">{account.type} • {currency} • {account.number}</p>
        </div>
      </div>
      <div className="text-right flex items-center gap-4">
        <div>
          <p className={`font-medium font-numbers ${account.isAsset ? 'text-foreground' : 'text-foreground'}`}>
            <Money cents={balanceCents} currency={currency} />
          </p>
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider mt-1">
            Updated {account.lastUpdated}
          </p>
        </div>
        <ChevronRight size={16} className="text-muted-foreground opacity-0 -ml-2 group-hover:opacity-100 group-hover:ml-0 transition-all" />
      </div>
    </div>
  );
}

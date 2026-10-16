"use client";

import React, { useState } from "react";
import { motion } from "framer-motion";
import Image from "next/image";
import { saveAccount, archiveAccount } from "../actions";
import { 
  Wallet, Plus, 
  Building, CreditCard, Smartphone, Briefcase, Landmark, 
  ChevronRight, ArrowUpRight, ArrowDownRight
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ProfileDropdown } from "@/components/layout/ProfileDropdown";
import { NotificationDropdown } from "@/components/notifications/NotificationDropdown";
import { GlobalSearch } from "@/components/layout/global-search";
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useNavPlacement } from "@/components/layout/nav-shell";
import { usePreferences } from "@/components/providers/preferences-provider";

const iconMap: Record<string, React.ElementType> = {
  Building, Landmark, Briefcase, Wallet, CreditCard, Smartphone
};

export default function AccountsClient({ 
  initialAccounts,
  totalAssets,
  totalLiabilities,
  user
}: { 
  initialAccounts: Record<string, any>[],
  totalAssets: number,
  totalLiabilities: number,
  user?: any
}) {
  const { navPlacement } = useNavPlacement();
  const { formatCurrency } = usePreferences();
  const [selectedAccount, setSelectedAccount] = useState<Record<string, any> | null>(null);
  const [isAddOpen, setIsAddOpen] = useState(false);
  
  const assets = initialAccounts.filter(a => a.isAsset);
  const liabilities = initialAccounts.filter(a => !a.isAsset);
  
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
      {navPlacement === 'side' && (
        <header className="h-16 border-b border-border px-4 md:px-8 flex items-center justify-between bg-background/80 backdrop-blur-md z-10 shrink-0">
          <div className="flex items-center gap-4">
            <div className="md:hidden">
              <Image src="/brand/icon.svg" alt="FinSpace Logo" width={32} height={32} className="rounded-full shadow-[0_0_15px_rgba(37,99,255,0.4)]" />
            </div>
            <h1 className="text-lg font-medium hidden sm:block">Accounts</h1>
          </div>
          
          <div className="flex items-center gap-2">
            <GlobalSearch />
            <NotificationDropdown />
            <ProfileDropdown user={user} />
          </div>
        </header>
      )}

      <div className="flex-1 overflow-y-auto w-full">
        <div className="px-4 sm:px-6 lg:px-8 py-6 md:py-8 pb-24 md:pb-12 max-w-7xl 2xl:max-w-[1600px] mx-auto w-full">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-10 shrink-0 border-b border-border pb-8">
          <div>
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground mb-1">Accounts</h1>
            <p className="text-muted-foreground text-sm">Manage your cash, credit, and investment accounts.</p>
          </div>
            <div className="w-full md:w-auto">
              <Button 
                onClick={() => {
                  setSelectedAccount(null);
                  setIsAddOpen(true);
                }}
                className="w-full shadow-[0_0_15px_rgba(37,99,255,0.25)] hover:shadow-[0_0_20px_rgba(37,99,255,0.4)] transition-all bg-primary text-primary-foreground"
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
            <div className="p-6 rounded-2xl bg-card/20 border border-border flex flex-col justify-between h-32">
              <div className="flex items-center gap-2 text-muted-foreground">
                <ArrowUpRight size={16} className="text-emerald-500" />
                <span className="text-xs uppercase tracking-widest font-medium">Total Assets</span>
              </div>
              <p className="text-3xl lg:text-4xl font-medium font-numbers">{formatCurrency(Math.round(totalAssets * 100))}</p>
            </div>
            
            <div className="p-6 rounded-2xl bg-card/20 border border-border flex flex-col justify-between h-32">
              <div className="flex items-center gap-2 text-muted-foreground">
                <ArrowDownRight size={16} className="text-destructive" />
                <span className="text-xs uppercase tracking-widest font-medium">Total Liabilities</span>
              </div>
              <p className="text-3xl lg:text-4xl font-medium font-numbers">-{formatCurrency(Math.round(Math.abs(totalLiabilities) * 100))}</p>
            </div>
            
            <div className="p-6 rounded-2xl bg-primary/10 border border-primary/20 flex flex-col justify-between h-32 relative overflow-hidden">
              <div className="absolute right-0 top-0 w-32 h-32 bg-primary/20 blur-3xl rounded-full pointer-events-none" />
              <div className="flex items-center gap-2 text-primary relative z-10">
                <Wallet size={16} />
                <span className="text-xs uppercase tracking-widest font-medium">Net Worth</span>
              </div>
              <p className="text-3xl lg:text-4xl font-medium font-numbers relative z-10 text-primary">{formatCurrency(Math.round((totalAssets + totalLiabilities) * 100))}</p>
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
                Assets <span className="text-muted-foreground font-numbers text-sm">{formatCurrency(Math.round(totalAssets * 100))}</span>
              </h3>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {assets.filter(a => !a.isArchived).map((account) => (
                  <AccountCard key={account.id} account={account} onClick={() => openEdit(account)} />
                ))}
                {assets.filter(a => !a.isArchived).length === 0 && <p className="text-muted-foreground text-sm">No assets found.</p>}
              </div>
            </section>

            <section>
              <h3 className="text-lg font-medium border-b border-border pb-4 mb-4 flex justify-between items-center">
                Liabilities <span className="text-muted-foreground font-numbers text-sm">-{formatCurrency(Math.round(Math.abs(totalLiabilities) * 100))}</span>
              </h3>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {liabilities.filter(a => !a.isArchived).map((account) => (
                  <AccountCard key={account.id} account={account} onClick={() => openEdit(account)} />
                ))}
                {liabilities.filter(a => !a.isArchived).length === 0 && <p className="text-muted-foreground text-sm">No liabilities found.</p>}
              </div>
            </section>
          </motion.div>

        </div>
      </div>

        <Sheet open={isAddOpen} onOpenChange={(open) => !open && handleClose()}>
          <SheetContent className="bg-background border-l border-border sm:max-w-md w-full p-0 flex flex-col h-full overflow-hidden">
            <div className="p-6 border-b border-border">
              <SheetHeader>
                <SheetTitle>{selectedAccount ? 'Edit Account' : 'Add Account'}</SheetTitle>
                <SheetDescription>
                  {selectedAccount ? 'Update the details of your account.' : 'Enter the details of your new account.'}
                </SheetDescription>
              </SheetHeader>
            </div>
            
            <form key={selectedAccount?.id || "new"} action={async (formData) => {
              if (selectedAccount) formData.append('id', selectedAccount.id as string);
              await saveAccount(formData);
              handleClose();
            }} className="flex-1 overflow-y-auto p-6 space-y-6">
              
              <div className="space-y-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Account Name</label>
                  <Input name="name" placeholder="e.g. Chase Checking" defaultValue={selectedAccount?.name as string} required />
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
                  <label className="text-sm font-medium">{selectedAccount ? 'Current Balance ($)' : 'Starting Balance ($)'}</label>
                  <Input name="balance" type="number" step="0.01" placeholder="0.00" defaultValue={selectedAccount ? (selectedAccount.balance as number) : undefined} required />
                  {!selectedAccount && <p className="text-xs text-muted-foreground mt-1">For credit cards, enter balance as negative (e.g. -500).</p>}
                </div>
              </div>

              <div className="pt-6 mt-6 border-t border-border flex justify-between gap-3">
                {selectedAccount && (
                  <Button type="button" variant="destructive" onClick={async () => {
                    await archiveAccount(selectedAccount.id as string);
                    handleClose();
                  }}>
                    Archive Account
                  </Button>
                )}
                {!selectedAccount && <div />}
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={handleClose}>
                    Cancel
                  </Button>
                  <Button type="submit">
                    {selectedAccount ? 'Save Changes' : 'Create Account'}
                  </Button>
                </div>
              </div>
            </form>
          </SheetContent>
        </Sheet>
      </>
  );
}

function AccountCard({ account, onClick }: { account: Record<string, any>, onClick: () => void }) {
  const IconComponent = iconMap[account.iconName] || Wallet;
  const { formatCurrency } = usePreferences();
  const balanceCents = Math.round((account.balance || 0) * 100);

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
        <div>
          <h4 className="font-medium">{account.name}</h4>
          <p className="text-xs text-muted-foreground mt-0.5">{account.type} • {account.number}</p>
        </div>
      </div>
      <div className="text-right flex items-center gap-4">
        <div>
          <p className={`font-medium font-numbers ${account.isAsset ? 'text-foreground' : 'text-foreground'}`}>
            {formatCurrency(balanceCents)}
          </p>
          <p className="text-[10px] text-muted-foreground uppercase tracking-wider mt-1 opacity-70">
            Updated {account.lastUpdated}
          </p>
        </div>
        <ChevronRight size={16} className="text-muted-foreground opacity-0 -ml-2 group-hover:opacity-100 group-hover:ml-0 transition-all" />
      </div>
    </div>
  );
}

"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Globe, Mail, Landmark, Building2, Plus, CheckCircle2, Trash2, ShieldCheck, Zap, ArrowRight, Lock } from "lucide-react";
import { signInWithProvider } from "@/app/auth/actions";
import { saveAccount, archiveAccount } from "@/app/dashboard/actions";
import { usePreferences } from "@/components/providers/preferences-provider";
import { toast } from "sonner";

interface ConnectedAccountsClientProps {
  user: any;
  identities: any[];
  userAccounts: any[];
}

const POPULAR_INSTITUTIONS = [
  "Chase Bank",
  "Bank of America",
  "Wells Fargo",
  "Citi",
  "Capital One",
  "Fidelity",
  "Revolut",
  "Nepal Rastra Bank Linked",
  "Other Institution",
];

export function ConnectedAccountsClient({
  user,
  identities,
  userAccounts,
}: ConnectedAccountsClientProps) {
  const router = useRouter();
  const { formatCurrency, currencySymbol } = usePreferences();
  const [isBankDialogOpen, setIsBankDialogOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [selectedInstitution, setSelectedInstitution] = useState("Chase Bank");

  const isConnected = (provider: string) => {
    return identities.some((identity) => identity.provider === provider);
  };

  const handleConnectProvider = async (provider: 'google' | 'github') => {
    try {
      toast.loading(`Redirecting to ${provider}...`);
      await signInWithProvider(provider);
    } catch {
      toast.error(`Failed to initiate ${provider} connection`);
    }
  };

  const handleCreateBank = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsSubmitting(true);
    try {
      const formData = new FormData(e.currentTarget);
      formData.set("institution", selectedInstitution);
      await saveAccount(formData);
      router.refresh();
      toast.success("Bank account linked successfully");
      setIsBankDialogOpen(false);
    } catch {
      toast.error("Failed to connect bank account");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handlePlaidInstantConnect = async () => {
    setIsSubmitting(true);
    try {
      toast.loading("Initiating Open Banking handshake...");
      const res = await fetch("/api/plaid/exchange-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          publicToken: `public-sandbox-${Date.now()}`,
          institutionName: selectedInstitution,
          accounts: [
            {
              name: `${selectedInstitution} Checking`,
              type: "checking",
              balance: 2450.0,
            },
          ],
        }),
      });
      const json = await res.json();
      if (json.success) {
        toast.dismiss();
        toast.success(`Successfully linked ${selectedInstitution} via Open Banking`);
        router.refresh();
        setIsBankDialogOpen(false);
      } else {
        toast.dismiss();
        toast.error(json.error || "Failed to link bank");
      }
    } catch {
      toast.dismiss();
      toast.error("Failed to connect via Open Banking");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDisconnectAccount = async (id: string, name: string) => {
    try {
      await archiveAccount(id);
      router.refresh();
      toast.success(`Archived account "${name}"`);
    } catch {
      toast.error("Failed to disconnect bank account");
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border/60">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Landmark size={20} className="text-primary" />
            <span>Connected Accounts & Integrations</span>
          </h2>
          <p className="text-muted-foreground text-xs sm:text-sm mt-0.5">
            Manage your financial institution connections, Plaid Open Banking pipelines, and OAuth credentials.
          </p>
        </div>
      </div>

      {/* Institutional Security Banner */}
      <div className="p-4 rounded-xl border border-primary/25 bg-gradient-to-r from-primary/10 via-card to-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/20 text-primary border border-primary/30 flex items-center justify-center shrink-0">
            <ShieldCheck size={20} />
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground flex items-center gap-2">
              <span>Read-Only Institutional Link</span>
              <Badge variant="outline" className="text-[10px] uppercase font-bold text-emerald-500 border-emerald-500/30 bg-emerald-500/10">
                Plaid Verified
              </Badge>
            </p>
            <p className="text-xs text-muted-foreground">
              FinSpace cannot move funds or initiate withdrawals. All connections operate in zero-trust read-only mode.
            </p>
          </div>
        </div>
      </div>

      {/* Login & Identity Providers */}
      <Card className="border-border/80 bg-card/60 backdrop-blur-md shadow-2xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-base font-semibold">Authentication Providers</CardTitle>
          <CardDescription>Single sign-on accounts used to securely access your FinSpace ledger.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 pt-1">
          {/* Email Provider */}
          <div className="flex items-center justify-between p-3.5 border border-border/80 rounded-xl bg-background/80 hover:bg-background transition-colors">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-blue-500/10 text-blue-500 border border-blue-500/20 flex items-center justify-center">
                <Mail size={18} />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <span>Email & Password</span>
                  {isConnected("email") && (
                    <Badge variant="outline" className="text-[10px] uppercase font-semibold bg-emerald-500/10 text-emerald-500 border-emerald-500/30">
                      Primary
                    </Badge>
                  )}
                </p>
                <p className="text-xs text-muted-foreground font-mono">{user?.email}</p>
              </div>
            </div>
            <Badge variant="outline" className="text-xs border-border text-muted-foreground">
              Connected
            </Badge>
          </div>

          {/* Google OAuth */}
          <div className="flex items-center justify-between p-3.5 border border-border/80 rounded-xl bg-background/80 hover:bg-background transition-colors">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-rose-500/10 text-rose-500 border border-rose-500/20 flex items-center justify-center font-bold text-sm">
                G
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <span>Google Account</span>
                  {isConnected("google") && (
                    <Badge variant="outline" className="text-[10px] uppercase font-semibold bg-emerald-500/10 text-emerald-500 border-emerald-500/30">
                      Linked
                    </Badge>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">One-click biometric and mobile sign-in.</p>
              </div>
            </div>
            <Button
              variant={isConnected("google") ? "outline" : "default"}
              size="sm"
              className="text-xs"
              onClick={() => handleConnectProvider("google")}
              disabled={isConnected("google")}
            >
              {isConnected("google") ? "Connected" : "Link Google"}
            </Button>
          </div>

          {/* GitHub OAuth */}
          <div className="flex items-center justify-between p-3.5 border border-border/80 rounded-xl bg-background/80 hover:bg-background transition-colors">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-purple-500/10 text-purple-500 border border-purple-500/20 flex items-center justify-center">
                <Globe size={18} />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground flex items-center gap-2">
                  <span>GitHub Account</span>
                  {isConnected("github") && (
                    <Badge variant="outline" className="text-[10px] uppercase font-semibold bg-emerald-500/10 text-emerald-500 border-emerald-500/30">
                      Linked
                    </Badge>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">Developer OAuth identity.</p>
              </div>
            </div>
            <Button
              variant={isConnected("github") ? "outline" : "default"}
              size="sm"
              className="text-xs"
              onClick={() => handleConnectProvider("github")}
              disabled={isConnected("github")}
            >
              {isConnected("github") ? "Connected" : "Link GitHub"}
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Connected Bank Accounts */}
      <Card className="border-border/80 bg-card/60 backdrop-blur-md shadow-2xs">
        <CardHeader className="flex flex-row items-center justify-between pb-3">
          <div>
            <div className="flex items-center gap-2">
              <Landmark size={18} className="text-primary" />
              <CardTitle className="text-base font-semibold">Bank Accounts & Institution Feeds</CardTitle>
            </div>
            <CardDescription>
              {userAccounts.length} financial account{userAccounts.length === 1 ? '' : 's'} linked to your ledger.
            </CardDescription>
          </div>

          <Dialog open={isBankDialogOpen} onOpenChange={setIsBankDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm" className="shadow-2xs text-xs gap-1.5">
                <Plus size={14} /> Link Bank
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">
                  <Landmark size={18} className="text-primary" />
                  <span>Link Financial Institution</span>
                </DialogTitle>
                <DialogDescription className="text-xs">
                  Connect your checking, savings, or credit card accounts to automatically track balances and transactions.
                </DialogDescription>
              </DialogHeader>

              <form onSubmit={handleCreateBank} className="space-y-4 pt-2">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Institution
                  </label>
                  <Select
                    value={selectedInstitution}
                    onValueChange={(val) => {
                      if (val) setSelectedInstitution(val);
                    }}
                  >
                    <SelectTrigger className="bg-background border-border">
                      <SelectValue placeholder="Select Bank" />
                    </SelectTrigger>
                    <SelectContent>
                      {POPULAR_INSTITUTIONS.map((inst) => (
                        <SelectItem key={inst} value={inst}>
                          {inst}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Account Name
                  </label>
                  <Input
                    name="name"
                    required
                    placeholder="e.g. Primary Checking"
                    defaultValue="Primary Checking"
                    className="bg-background border-border"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Account Type
                    </label>
                    <Select name="type" defaultValue="checking">
                      <SelectTrigger className="bg-background border-border">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="checking">Checking</SelectItem>
                        <SelectItem value="savings">Savings</SelectItem>
                        <SelectItem value="credit">Credit Card</SelectItem>
                        <SelectItem value="investment">Investment</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                      Starting Balance
                    </label>
                    <div className="relative">
                      <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-xs">
                        {currencySymbol}
                      </span>
                      <Input
                        name="balance"
                        type="number"
                        step="0.01"
                        placeholder="0.00"
                        defaultValue="1000.00"
                        className="pl-7 font-numbers bg-background border-border"
                        required
                      />
                    </div>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row justify-between items-center gap-2 pt-4 border-t border-border">
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    className="w-full sm:w-auto text-xs gap-1.5"
                    onClick={handlePlaidInstantConnect}
                    disabled={isSubmitting}
                  >
                    <Zap size={14} className="text-primary" />
                    Instant Open Banking Sync
                  </Button>
                  <div className="flex items-center gap-2 w-full sm:w-auto justify-end">
                    <Button
                      type="button"
                      variant="outline"
                      size="sm"
                      onClick={() => setIsBankDialogOpen(false)}
                    >
                      Cancel
                    </Button>
                    <Button type="submit" size="sm" disabled={isSubmitting}>
                      {isSubmitting ? "Linking..." : "Link Account"}
                    </Button>
                  </div>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent>
          {userAccounts.length === 0 ? (
            <div className="text-center py-8 p-6 rounded-2xl border border-dashed border-border bg-background/50">
              <div className="w-12 h-12 rounded-2xl bg-primary/10 flex items-center justify-center mx-auto mb-3 text-primary">
                <Landmark size={24} />
              </div>
              <h3 className="text-base font-semibold text-foreground mb-1">No Bank Accounts Linked</h3>
              <p className="text-muted-foreground text-xs max-w-sm mx-auto mb-4">
                Connect your depository, savings, or investment accounts to begin ledger tracking.
              </p>
              <Button size="sm" onClick={() => setIsBankDialogOpen(true)} className="gap-1.5">
                <Plus size={14} /> Link Account
              </Button>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-2.5">
              {userAccounts.map((account) => (
                <div
                  key={account.id}
                  className="flex items-center justify-between p-3.5 border border-border/80 rounded-xl bg-background/80 hover:bg-background hover:border-primary/40 transition-all shadow-2xs group"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
                      <Building2 size={18} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="text-sm font-semibold text-foreground truncate">{account.name}</p>
                        <Badge variant="outline" className="text-[10px] capitalize font-semibold border-border">
                          {account.type}
                        </Badge>
                        <Badge
                          variant="outline"
                          className="text-[9px] text-emerald-500 border-emerald-500/25 bg-emerald-500/10 flex items-center gap-1 font-semibold"
                        >
                          <CheckCircle2 size={10} /> Active
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5 truncate">
                        {account.institution || "Bank Account"} • Balance:{" "}
                        <span className="font-numbers font-semibold text-foreground">
                          {formatCurrency(account.balance || 0)}
                        </span>
                      </p>
                    </div>
                  </div>

                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-8 w-8 text-muted-foreground hover:text-destructive opacity-0 group-hover:opacity-100 transition-opacity cursor-pointer shrink-0"
                    onClick={() => handleDisconnectAccount(account.id, account.name)}
                    title={`Archive ${account.name}`}
                  >
                    <Trash2 size={14} />
                  </Button>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}

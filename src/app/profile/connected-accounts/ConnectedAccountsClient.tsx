"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Globe, Mail, Landmark, Building2, Plus, CheckCircle2, Trash2 } from "lucide-react";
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
      toast.success("Bank account connected successfully");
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
      toast.success(`Disconnected ${name}`);
    } catch {
      toast.error("Failed to disconnect bank account");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Connected Accounts</h2>
        <p className="text-muted-foreground">Manage your login providers and linked services.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Login Providers</CardTitle>
          <CardDescription>Accounts you can use to log into FinSpace.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Email */}
          <div className="flex items-center justify-between p-4 border border-border rounded-lg bg-card/50">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                <Mail size={20} className="text-slate-600 dark:text-slate-300" />
              </div>
              <div>
                <p className="font-medium flex items-center gap-2">
                  Email & Password
                  {isConnected("email") && (
                    <Badge variant="outline" className="text-[10px] uppercase bg-green-500/10 text-green-500 border-green-500/20">
                      Connected
                    </Badge>
                  )}
                </p>
                {isConnected("email") && <p className="text-xs text-muted-foreground">{user?.email}</p>}
              </div>
            </div>
            <Button variant="outline" size="sm" disabled>
              Primary
            </Button>
          </div>

          {/* Google */}
          <div className="flex items-center justify-between p-4 border border-border rounded-lg bg-card/50">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/20 flex items-center justify-center">
                <span className="font-bold text-red-600 dark:text-red-400 text-lg">G</span>
              </div>
              <div>
                <p className="font-medium flex items-center gap-2">
                  Google
                  {isConnected("google") && (
                    <Badge variant="outline" className="text-[10px] uppercase bg-green-500/10 text-green-500 border-green-500/20">
                      Connected
                    </Badge>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">Sign in securely with Google.</p>
              </div>
            </div>
            <Button
              variant={isConnected("google") ? "outline" : "default"}
              size="sm"
              onClick={() => handleConnectProvider("google")}
              disabled={isConnected("google")}
            >
              {isConnected("google") ? "Connected" : "Connect"}
            </Button>
          </div>

          {/* GitHub */}
          <div className="flex items-center justify-between p-4 border border-border rounded-lg bg-card/50">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center">
                <Globe size={20} className="text-slate-700 dark:text-slate-300" />
              </div>
              <div>
                <p className="font-medium flex items-center gap-2">
                  GitHub
                  {isConnected("github") && (
                    <Badge variant="outline" className="text-[10px] uppercase bg-green-500/10 text-green-500 border-green-500/20">
                      Connected
                    </Badge>
                  )}
                </p>
                <p className="text-xs text-muted-foreground">Sign in with your GitHub account.</p>
              </div>
            </div>
            <Button
              variant={isConnected("github") ? "outline" : "default"}
              size="sm"
              onClick={() => handleConnectProvider("github")}
              disabled={isConnected("github")}
            >
              {isConnected("github") ? "Connected" : "Connect"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Bank Connections</CardTitle>
            <CardDescription>Financial institutions linked to your account.</CardDescription>
          </div>
          <Dialog open={isBankDialogOpen} onOpenChange={setIsBankDialogOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus size={16} className="mr-1.5" /> Connect Bank
              </Button>
            </DialogTrigger>
            <DialogContent className="sm:max-w-md">
              <DialogHeader>
                <DialogTitle>Connect Financial Institution</DialogTitle>
                <DialogDescription>
                  Link a bank account to track balances and transactions in real-time.
                </DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateBank} className="space-y-4 pt-2">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Institution</label>
                  <Select
                    value={selectedInstitution}
                    onValueChange={(val) => {
                      if (val) setSelectedInstitution(val);
                    }}
                  >
                    <SelectTrigger>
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

                <div className="space-y-2">
                  <label className="text-sm font-medium">Account Name</label>
                  <Input
                    name="name"
                    required
                    placeholder="e.g. Primary Checking or Premier Savings"
                    defaultValue="Primary Checking"
                  />
                </div>

                <div className="grid grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <label className="text-sm font-medium">Account Type</label>
                    <Select name="type" defaultValue="checking">
                      <SelectTrigger>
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

                  <div className="space-y-2">
                    <label className="text-sm font-medium">Starting Balance</label>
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
                        className="pl-7 font-numbers"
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
                    <Landmark size={14} className="text-primary" />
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
                      {isSubmitting ? "Connecting..." : "Link Institution"}
                    </Button>
                  </div>
                </div>
              </form>
            </DialogContent>
          </Dialog>
        </CardHeader>
        <CardContent>
          {userAccounts.length === 0 ? (
            <div className="text-center py-8">
              <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
                <Landmark size={24} className="text-primary" />
              </div>
              <h3 className="text-lg font-medium mb-2">No banks connected</h3>
              <p className="text-muted-foreground text-sm max-w-sm mx-auto mb-6">
                Connect your bank accounts to automatically sync transactions and balances.
              </p>
              <Button onClick={() => setIsBankDialogOpen(true)}>Connect Bank</Button>
            </div>
          ) : (
            <div className="space-y-3">
              {userAccounts.map((account) => (
                <div
                  key={account.id}
                  className="flex items-center justify-between p-4 border border-border rounded-lg bg-card/50 hover:bg-card/70 transition-colors"
                >
                  <div className="flex items-center gap-4">
                    <div className="w-10 h-10 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Building2 size={20} />
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-foreground">{account.name}</p>
                        <Badge variant="outline" className="text-[10px] capitalize">
                          {account.type}
                        </Badge>
                        <Badge
                          variant="outline"
                          className="text-[10px] text-emerald-500 border-emerald-500/20 bg-emerald-500/10 flex items-center gap-1"
                        >
                          <CheckCircle2 size={10} /> Active Sync
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">
                        {account.institution || "Linked Institution"} • Balance:{" "}
                        <span className="font-numbers font-medium text-foreground">
                          {formatCurrency(account.balance || 0)}
                        </span>
                      </p>
                    </div>
                  </div>
                  <Button
                    variant="ghost"
                    size="sm"
                    className="text-muted-foreground hover:text-destructive"
                    onClick={() => handleDisconnectAccount(account.id, account.name)}
                  >
                    <Trash2 size={15} className="mr-1" /> Disconnect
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

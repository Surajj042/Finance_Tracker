"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Key, ShieldAlert, MonitorSmartphone, Trash2, ShieldCheck, Lock, CheckCircle2, AlertOctagon } from "lucide-react";
import { updatePassword, signOutOtherSessions, deleteAccount } from "../actions";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/modals/confirm-dialog";

export function PrivacySecurityForm({ 
  authProvider, 
  isEmailAuth 
}: { 
  authProvider: string;
  isEmailAuth: boolean;
}) {
  const [isLoading, setIsLoading] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);

  async function handlePasswordSubmit(formData: FormData) {
    const newPassword = formData.get("newPassword") as string;
    const confirmPassword = formData.get("confirmPassword") as string;

    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    if (newPassword.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }

    try {
      setIsLoading(true);
      await updatePassword(newPassword);
      toast.success("Password updated successfully");
      (document.getElementById('password-form') as HTMLFormElement)?.reset();
    } catch (error: any) {
      toast.error(error.message || "Failed to update password");
    } finally {
      setIsLoading(false);
    }
  }

  async function handleSignOutOther() {
    try {
      const res = await signOutOtherSessions();
      if (res?.success) {
        toast.success(res.message);
      } else {
        toast.info(res?.message || "Session update complete");
      }
    } catch {
      toast.error("Action failed");
    }
  }

  async function handleDeleteAccount() {
    try {
      setIsDeleting(true);
      await deleteAccount();
    } catch (error: any) {
      toast.error(error.message || "Failed to delete account");
      setIsDeleting(false);
    }
  }

  return (
    <div className="space-y-6">
      {/* Security Health Summary Banner */}
      <div className="p-4 rounded-xl border border-primary/25 bg-gradient-to-r from-primary/10 via-card to-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/20 text-primary border border-primary/30 flex items-center justify-center shrink-0">
            <ShieldCheck size={20} />
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground flex items-center gap-2">
              <span>Security Posture: Protected</span>
              <Badge variant="outline" className="text-[10px] uppercase font-bold text-emerald-500 border-emerald-500/30 bg-emerald-500/10">
                Active SSL / TLS
              </Badge>
            </p>
            <p className="text-xs text-muted-foreground">
              Encrypted session cookies with PKCE authentication and Row Level Security database isolation.
            </p>
          </div>
        </div>
      </div>

      {/* Password Management */}
      {isEmailAuth && (
        <form id="password-form" action={handlePasswordSubmit}>
          <Card className="border-border/80 bg-card/60 backdrop-blur-md shadow-2xs">
            <CardHeader className="pb-3">
              <div className="flex items-center gap-2">
                <Lock size={16} className="text-primary" />
                <CardTitle className="text-base font-semibold">Change Password</CardTitle>
              </div>
              <CardDescription>
                Update your account password to ensure ongoing vault security.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 max-w-md pt-1">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  New Password
                </label>
                <Input 
                  name="newPassword" 
                  type="password" 
                  placeholder="Min. 6 characters" 
                  required 
                  className="bg-background border-border" 
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Confirm New Password
                </label>
                <Input 
                  name="confirmPassword" 
                  type="password" 
                  placeholder="Repeat new password" 
                  required 
                  className="bg-background border-border" 
                />
              </div>
            </CardContent>
            <CardFooter className="border-t border-border/60 pt-4 flex justify-between items-center">
              <p className="text-xs text-muted-foreground">Requires an active email session.</p>
              <Button type="submit" disabled={isLoading} className="shadow-2xs">
                {isLoading ? "Updating..." : "Update Password"}
              </Button>
            </CardFooter>
          </Card>
        </form>
      )}

      {!isEmailAuth && (
        <Card className="border-border/80 bg-card/60 backdrop-blur-md shadow-2xs">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Key size={16} className="text-primary" />
              <CardTitle className="text-base font-semibold">Federated Authentication</CardTitle>
            </div>
            <CardDescription>Your identity is managed by external OAuth credential providers.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="p-4 bg-background/80 rounded-xl border border-border flex items-center justify-between">
              <div className="flex items-center gap-3">
                <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center">
                  <Key size={18} />
                </div>
                <div>
                  <p className="text-sm font-semibold capitalize text-foreground">{authProvider} Provider</p>
                  <p className="text-xs text-muted-foreground">Passwords and 2FA are handled securely by your identity provider.</p>
                </div>
              </div>
              <Badge variant="outline" className="border-emerald-500/30 text-emerald-500 bg-emerald-500/10 text-[10px] uppercase font-semibold">
                OAuth Active
              </Badge>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Active Sessions */}
      <Card className="border-border/80 bg-card/60 backdrop-blur-md shadow-2xs">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <MonitorSmartphone size={16} className="text-primary" />
            <CardTitle className="text-base font-semibold">Active Device Sessions</CardTitle>
          </div>
          <CardDescription>Devices and browsers currently authenticated to your account.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 pt-1">
          <div className="flex items-center justify-between p-3.5 border border-border/80 rounded-xl bg-background/80">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 flex items-center justify-center">
                <MonitorSmartphone size={18} />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <p className="text-sm font-semibold text-foreground">Current Web Browser</p>
                  <Badge variant="outline" className="text-[10px] uppercase bg-emerald-500/10 text-emerald-500 border-emerald-500/30 font-semibold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Active Now
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5">Connected via Supabase Auth Session Token</p>
              </div>
            </div>
          </div>
        </CardContent>
        <CardFooter className="border-t border-border/60 pt-4 flex justify-between items-center">
          <p className="text-xs text-muted-foreground">Revoking sessions logs out all secondary devices.</p>
          <Button variant="outline" size="sm" className="text-xs text-muted-foreground hover:text-foreground cursor-pointer" onClick={handleSignOutOther}>
            Sign Out Other Sessions
          </Button>
        </CardFooter>
      </Card>

      {/* Danger Zone */}
      <Card className="border-rose-500/30 bg-rose-500/5 shadow-2xs">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <AlertOctagon size={18} className="text-rose-500" />
            <CardTitle className="text-base font-semibold text-rose-500">Danger Zone</CardTitle>
          </div>
          <CardDescription className="text-rose-500/80">
            Irreversible actions that result in complete data deletion.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Permanently erase your account, transaction ledgers, categorized envelopes, portfolios, and historical net worth records. This operation cannot be reversed.
          </p>
          <Button 
            variant="destructive" 
            size="sm"
            className="bg-rose-500 hover:bg-rose-600 text-white cursor-pointer shadow-xs gap-1.5 text-xs" 
            onClick={() => setIsConfirmDeleteOpen(true)}
            disabled={isDeleting}
          >
            <Trash2 size={13} />
            <span>{isDeleting ? "Deleting..." : "Permanently Delete Account"}</span>
          </Button>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={isConfirmDeleteOpen}
        onOpenChange={setIsConfirmDeleteOpen}
        title="Permanently Delete Account"
        description="Are you absolutely sure you want to delete your account? All your financial data, accounts, goals, and portfolio telemetry will be permanently wiped. This action cannot be undone."
        confirmLabel="Permanently Delete Account"
        variant="destructive"
        isLoading={isDeleting}
        onConfirm={handleDeleteAccount}
      />
    </div>
  );
}

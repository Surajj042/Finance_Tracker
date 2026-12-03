"use client";

import React, { useState, useMemo } from "react";
import Link from "next/link";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { 
  Key, MonitorSmartphone, Trash2, ShieldCheck, Lock, AlertOctagon, 
  Eye, EyeOff, Loader2, Shield
} from "lucide-react";
import { updatePassword, signOutOtherSessions, deleteAccount, updatePreferences } from "@/app/profile/actions";
import { toast } from "sonner";
import { ConfirmDialog } from "@/components/modals/confirm-dialog";
import { usePreferences } from "@/components/providers/preferences-provider";
import { usePrivacy } from "@/hooks/use-privacy";

export interface PrivacySettings {
  privacyMask: boolean;
  startInPrivacyMode: boolean;
  inactivityMinutes: number;
  peekOnHold: boolean;
  blurCharts: boolean;
  telemetry: boolean;
  autoLockMinutes: number;
}

export function PrivacySecurityForm({ 
  authProvider, 
  isEmailAuth,
  userEmail = "",
  initialPrivacy = {
    privacyMask: false,
    startInPrivacyMode: false,
    inactivityMinutes: 0,
    peekOnHold: true,
    blurCharts: false,
    telemetry: true,
    autoLockMinutes: 0,
  }
}: { 
  authProvider: string;
  isEmailAuth: boolean;
  userEmail?: string;
  initialPrivacy?: Partial<PrivacySettings>;
}) {
  const { preferences, updateClientPreferences } = usePreferences();
  const { isPrivacyMode } = usePrivacy();

  // Password state
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isUpdatingPassword, setIsUpdatingPassword] = useState(false);

  // Privacy state
  const [privacyMask, setPrivacyMask] = useState(
    initialPrivacy.privacyMask ?? preferences.privacyMask ?? isPrivacyMode ?? false
  );
  const [startInPrivacyMode, setStartInPrivacyMode] = useState(
    initialPrivacy.startInPrivacyMode ?? preferences.privacy?.startInPrivacyMode ?? false
  );
  const [inactivityMinutes, setInactivityMinutes] = useState(
    initialPrivacy.inactivityMinutes ?? preferences.privacy?.inactivityMinutes ?? 0
  );
  const [peekOnHold, setPeekOnHold] = useState(
    initialPrivacy.peekOnHold ?? preferences.privacy?.peekOnHold ?? true
  );
  const [blurCharts, setBlurCharts] = useState(
    initialPrivacy.blurCharts ?? preferences.privacy?.blurCharts ?? false
  );
  const [telemetry, setTelemetry] = useState(initialPrivacy.telemetry ?? true);
  const [autoLockMinutes, setAutoLockMinutes] = useState(initialPrivacy.autoLockMinutes ?? 0);
  const [isSavingPrivacy, setIsSavingPrivacy] = useState(false);
  const [prevPrivacyMode, setPrevPrivacyMode] = useState(isPrivacyMode);

  if (prevPrivacyMode !== isPrivacyMode) {
    setPrevPrivacyMode(isPrivacyMode);
    setPrivacyMask(isPrivacyMode);
  }

  // Session state
  const [isRevoking, setIsRevoking] = useState(false);

  // Account deletion state
  const [isDeleting, setIsDeleting] = useState(false);
  const [isConfirmDeleteOpen, setIsConfirmDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  const passwordStrength = useMemo(() => {
    if (!newPassword) return { score: 0, label: "", color: "" };
    let score = 0;
    if (newPassword.length >= 6) score += 1;
    if (newPassword.length >= 8) score += 1;
    if (/[A-Z]/.test(newPassword) && /[a-z]/.test(newPassword)) score += 1;
    if (/\d/.test(newPassword)) score += 1;
    if (/[^A-Za-z0-9]/.test(newPassword)) score += 1;

    if (score <= 2) return { score: 1, label: "Weak", color: "bg-rose-500 text-rose-500" };
    if (score <= 3) return { score: 2, label: "Fair", color: "bg-amber-500 text-amber-500" };
    return { score: 3, label: "Strong", color: "bg-emerald-500 text-emerald-500" };
  }, [newPassword]);

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword !== confirmPassword) {
      toast.error("Passwords do not match");
      return;
    }

    if (newPassword.length < 6) {
      toast.error("Password must be at least 6 characters");
      return;
    }

    try {
      setIsUpdatingPassword(true);
      await updatePassword(newPassword);
      toast.success("Password updated successfully");
      setNewPassword("");
      setConfirmPassword("");
    } catch (error: any) {
      toast.error(error.message || "Failed to update password");
    } finally {
      setIsUpdatingPassword(false);
    }
  }

  async function handleSavePrivacy() {
    try {
      setIsSavingPrivacy(true);
      const privacyConfig = {
        privacyMask,
        startInPrivacyMode,
        inactivityMinutes,
        peekOnHold,
        blurCharts,
        telemetry,
        autoLockMinutes,
      };
      await updatePreferences({
        privacy: privacyConfig,
      });
      updateClientPreferences({
        privacyMask,
        privacy: privacyConfig,
      });
      toast.success("Privacy preferences saved successfully");
    } catch {
      toast.error("Failed to save privacy settings");
    } finally {
      setIsSavingPrivacy(false);
    }
  }

  async function handleSignOutOther() {
    try {
      setIsRevoking(true);
      const res = await signOutOtherSessions();
      if (res?.success) {
        toast.success(res.message);
      } else {
        toast.info(res?.message || "Session update complete");
      }
    } catch (err: any) {
      toast.error(err?.message || "Action failed");
    } finally {
      setIsRevoking(false);
    }
  }

  async function handleDeleteAccount() {
    if (deleteConfirmText.trim().toUpperCase() !== "DELETE") {
      toast.error("Please type DELETE to confirm account removal");
      return;
    }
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
      <div className="p-5 rounded-xl border border-border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
            <ShieldCheck size={20} />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-medium text-foreground flex flex-wrap items-center gap-2">
              <span>Security Posture: Protected</span>
              <Badge variant="secondary" className="text-[10px] uppercase font-semibold text-emerald-800 dark:text-emerald-400">
                Active SSL / TLS
              </Badge>
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Encrypted session cookies with PKCE authentication and Row Level Security database isolation.
            </p>
          </div>
        </div>
      </div>

      {/* Privacy & Data Governance Card */}
      <Card className="border-border bg-card shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <EyeOff size={16} className="text-primary" />
            <CardTitle className="text-base font-semibold">Privacy & Data Governance</CardTitle>
          </div>
          <CardDescription>
            Configure financial balance masking, telemetry opt-out, and session safeguards.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 pt-1">
          {/* Private Mode Toggle */}
          <div className="flex items-center justify-between py-3 border-b border-border/60 gap-4">
            <div className="space-y-0.5 min-w-0 flex-1">
              <h4 className="text-sm font-semibold text-foreground flex flex-wrap items-center gap-2">
                <span>Private Mode (Mask Financial Balances)</span>
                {privacyMask && (
                  <Badge variant="outline" className="text-[10px] uppercase font-semibold text-primary border-primary/30">
                    Active
                  </Badge>
                )}
              </h4>
              <p className="text-xs text-muted-foreground">
                Conceal balances, transactions, and chart values across every page<span className="hidden md:inline"> (shortcut: Shift+P)</span>.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={privacyMask}
              onClick={() => setPrivacyMask(!privacyMask)}
              className={`w-10 h-5 rounded-full p-0.5 cursor-pointer transition-colors shrink-0 ${privacyMask ? 'bg-primary' : 'bg-muted border border-border'}`}
              aria-label="Toggle private mode balance mask"
            >
              <div className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${privacyMask ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </div>

          {/* Start in Privacy Mode */}
          <div className="flex items-center justify-between py-3 border-b border-border/60 gap-4">
            <div className="space-y-0.5 min-w-0 flex-1">
              <h4 className="text-sm font-semibold text-foreground">
                Start in Privacy Mode
              </h4>
              <p className="text-xs text-muted-foreground">
                Automatically mask all monetary figures when starting a new browser session.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={startInPrivacyMode}
              onClick={() => setStartInPrivacyMode(!startInPrivacyMode)}
              className={`w-10 h-5 rounded-full p-0.5 cursor-pointer transition-colors shrink-0 ${startInPrivacyMode ? 'bg-primary' : 'bg-muted border border-border'}`}
              aria-label="Toggle start in privacy mode"
            >
              <div className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${startInPrivacyMode ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </div>

          {/* Hover / Hold to Peek */}
          <div className="flex items-center justify-between py-3 border-b border-border/60 gap-4">
            <div className="space-y-0.5 min-w-0 flex-1">
              <h4 className="text-sm font-semibold text-foreground">
                Hover / Hold to Peek (3s)
              </h4>
              <p className="text-xs text-muted-foreground">
                Hover or tap-and-hold a single masked figure to briefly reveal it for 3 seconds.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={peekOnHold}
              onClick={() => setPeekOnHold(!peekOnHold)}
              className={`w-10 h-5 rounded-full p-0.5 cursor-pointer transition-colors shrink-0 ${peekOnHold ? 'bg-primary' : 'bg-muted border border-border'}`}
              aria-label="Toggle hover or hold to peek"
            >
              <div className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${peekOnHold ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </div>

          {/* Blur Charts Completely */}
          <div className="flex items-center justify-between py-3 border-b border-border/60 gap-4">
            <div className="space-y-0.5 min-w-0 flex-1">
              <h4 className="text-sm font-semibold text-foreground">
                Blur Charts Completely
              </h4>
              <p className="text-xs text-muted-foreground">
                Apply full blur over chart visuals in addition to hiding numeric axis ticks and tooltips.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={blurCharts}
              onClick={() => setBlurCharts(!blurCharts)}
              className={`w-10 h-5 rounded-full p-0.5 cursor-pointer transition-colors shrink-0 ${blurCharts ? 'bg-primary' : 'bg-muted border border-border'}`}
              aria-label="Toggle blur charts completely"
            >
              <div className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${blurCharts ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </div>

          {/* Auto-Enable Privacy Mode After Inactivity */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between py-3 border-b border-border/60 gap-3">
            <div className="space-y-0.5 min-w-0 flex-1">
              <h4 className="text-sm font-semibold text-foreground">
                Auto-Enable Privacy After Inactivity
              </h4>
              <p className="text-xs text-muted-foreground">
                Automatically switch on Privacy Mode after N minutes without input.
              </p>
            </div>
            <Select value={String(inactivityMinutes)} onValueChange={(val) => setInactivityMinutes(Number(val))}>
              <SelectTrigger className="w-full sm:w-44 bg-background border-border shrink-0" aria-label="Auto-Enable Privacy After Inactivity">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Disabled (Default)</SelectItem>
                <SelectItem value="1">1 Minute</SelectItem>
                <SelectItem value="3">3 Minutes</SelectItem>
                <SelectItem value="5">5 Minutes</SelectItem>
                <SelectItem value="15">15 Minutes</SelectItem>
                <SelectItem value="30">30 Minutes</SelectItem>
              </SelectContent>
            </Select>
          </div>

          {/* Telemetry Toggle */}
          <div className="flex items-center justify-between py-3 border-b border-border/60 gap-4">
            <div className="space-y-0.5 min-w-0 flex-1">
              <h4 className="text-sm font-semibold text-foreground">
                Anonymous Diagnostic Telemetry
              </h4>
              <p className="text-xs text-muted-foreground">
                Transmit anonymized performance metrics and error traces to help improve system stability. Zero personal wealth data is ever sent.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={telemetry}
              onClick={() => setTelemetry(!telemetry)}
              className={`w-10 h-5 rounded-full p-0.5 cursor-pointer transition-colors shrink-0 ${telemetry ? 'bg-primary' : 'bg-muted border border-border'}`}
              aria-label="Toggle diagnostic telemetry"
            >
              <div className={`w-4 h-4 rounded-full bg-white shadow-xs transition-transform ${telemetry ? 'translate-x-5' : 'translate-x-0'}`} />
            </button>
          </div>

          {/* Inactivity Auto-Lock */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between py-3 gap-3">
            <div className="space-y-0.5 min-w-0 flex-1">
              <h4 className="text-sm font-semibold text-foreground">
                Session Inactivity Timeout
              </h4>
              <p className="text-xs text-muted-foreground">
                Automatically prompt re-authentication when browser remains idle.
              </p>
            </div>
            <Select value={String(autoLockMinutes)} onValueChange={(val) => setAutoLockMinutes(Number(val))}>
              <SelectTrigger className="w-full sm:w-44 bg-background border-border shrink-0" aria-label="Session Inactivity Timeout">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="0">Disabled (Default)</SelectItem>
                <SelectItem value="15">15 Minutes</SelectItem>
                <SelectItem value="30">30 Minutes</SelectItem>
                <SelectItem value="60">1 Hour</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
        <CardFooter className="border-t border-border/60 pt-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <Link
            href="/privacy"
            className="text-xs text-primary hover:underline inline-flex items-center gap-1 font-medium"
          >
            <Shield size={13} />
            <span>Read Institutional Privacy Charter</span>
          </Link>
          <Button 
            size="sm" 
            onClick={handleSavePrivacy} 
            disabled={isSavingPrivacy}
            className="shadow-xs cursor-pointer"
          >
            {isSavingPrivacy ? "Saving..." : "Save Privacy Settings"}
          </Button>
        </CardFooter>
      </Card>

      {/* Password Management */}
      {isEmailAuth && (
        <form onSubmit={handlePasswordSubmit}>
          <Card className="border-border bg-card shadow-xs">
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
                <div className="relative">
                  <Input 
                    name="newPassword" 
                    type={showPassword ? "text" : "password"} 
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Min. 6 characters" 
                    required 
                    className="bg-background border-border pr-10" 
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    aria-label="Toggle new password visibility"
                  >
                    {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>

                {newPassword && (
                  <div className="space-y-1 pt-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-muted-foreground">Password strength:</span>
                      <span className={`font-semibold ${passwordStrength.color.split(" ")[1]}`}>
                        {passwordStrength.label}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-1.5 h-1">
                      <div className={`rounded-full h-full ${passwordStrength.score >= 1 ? passwordStrength.color.split(" ")[0] : "bg-muted"}`} />
                      <div className={`rounded-full h-full ${passwordStrength.score >= 2 ? passwordStrength.color.split(" ")[0] : "bg-muted"}`} />
                      <div className={`rounded-full h-full ${passwordStrength.score >= 3 ? passwordStrength.color.split(" ")[0] : "bg-muted"}`} />
                    </div>
                  </div>
                )}
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Confirm New Password
                </label>
                <div className="relative">
                  <Input 
                    name="confirmPassword" 
                    type={showConfirmPassword ? "text" : "password"} 
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Repeat new password" 
                    required 
                    className="bg-background border-border pr-10" 
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground cursor-pointer"
                    aria-label="Toggle confirm password visibility"
                  >
                    {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
                {confirmPassword && newPassword !== confirmPassword && (
                  <p className="text-[11px] text-rose-500">
                    Passwords do not match
                  </p>
                )}
              </div>
            </CardContent>
            <CardFooter className="border-t border-border/60 pt-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <p className="text-xs text-muted-foreground">Requires an active email session.</p>
              <Button type="submit" disabled={isUpdatingPassword} className="shadow-2xs cursor-pointer">
                {isUpdatingPassword ? (
                  <>
                    <Loader2 size={13} className="animate-spin mr-1.5" />
                    Updating...
                  </>
                ) : (
                  "Update Password"
                )}
              </Button>
            </CardFooter>
          </Card>
        </form>
      )}

      {!isEmailAuth && (
        <Card className="border-border/80 bg-card shadow-2xs">
          <CardHeader className="pb-3">
            <div className="flex items-center gap-2">
              <Key size={16} className="text-primary" />
              <CardTitle className="text-base font-semibold">Federated Authentication</CardTitle>
            </div>
            <CardDescription>Your identity is managed by external OAuth credential providers.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="p-4 bg-background/80 rounded-xl border border-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                  <Key size={18} />
                </div>
                <div className="min-w-0">
                  <p className="text-sm font-semibold capitalize text-foreground">{authProvider} Provider</p>
                  <p className="text-xs text-muted-foreground">Passwords and 2FA are handled securely by your identity provider.</p>
                </div>
              </div>
              <Badge variant="outline" className="border-emerald-500/30 text-emerald-500 bg-emerald-500/10 text-[10px] uppercase font-semibold self-start sm:self-auto shrink-0">
                OAuth Active
              </Badge>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Active Sessions */}
      <Card className="border-border bg-card shadow-xs">
        <CardHeader className="pb-3">
          <div className="flex items-center gap-2">
            <MonitorSmartphone size={16} className="text-primary" />
            <CardTitle className="text-base font-semibold">Active Device Sessions</CardTitle>
          </div>
          <CardDescription>Devices and browsers currently authenticated to your account.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 pt-1">
          <div className="flex items-center justify-between p-3.5 border border-border/80 rounded-xl bg-background/80">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 rounded-xl bg-emerald-500/10 text-emerald-500 border border-emerald-500/20 flex items-center justify-center shrink-0">
                <MonitorSmartphone size={18} />
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-semibold text-foreground">Current Web Browser</p>
                  <Badge variant="outline" className="text-[10px] uppercase bg-emerald-500/10 text-emerald-500 border-emerald-500/30 font-semibold flex items-center gap-1 shrink-0">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                    Active Now
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-0.5 break-all">
                  {userEmail ? `${userEmail} • ` : ""}Connected via Supabase Auth Session Token
                </p>
              </div>
            </div>
          </div>
        </CardContent>
        <CardFooter className="border-t border-border/60 pt-4 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <p className="text-xs text-muted-foreground">Revoking sessions logs out all secondary devices.</p>
          <Button 
            variant="outline" 
            size="sm" 
            className="text-xs text-muted-foreground hover:text-foreground cursor-pointer" 
            onClick={handleSignOutOther}
            disabled={isRevoking}
          >
            {isRevoking ? (
              <>
                <Loader2 size={12} className="animate-spin mr-1.5" />
                Revoking...
              </>
            ) : (
              "Sign Out Other Sessions"
            )}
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
            onClick={() => {
              setDeleteConfirmText("");
              setIsConfirmDeleteOpen(true);
            }}
            disabled={isDeleting}
          >
            <Trash2 size={13} />
            <span>{isDeleting ? "Deleting..." : "Permanently Delete Account"}</span>
          </Button>
        </CardContent>
      </Card>

      <ConfirmDialog
        open={isConfirmDeleteOpen}
        onOpenChange={(open) => {
          setIsConfirmDeleteOpen(open);
          if (!open) setDeleteConfirmText("");
        }}
        title="Permanently Delete Account"
        description={
          <div className="space-y-3">
            <p>
              Are you absolutely sure you want to delete your account? All your financial data, accounts, goals, and portfolio telemetry will be permanently wiped. This action cannot be undone.
            </p>
            <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs text-rose-500 space-y-2">
              <p className="font-semibold">
                To confirm permanent deletion, type <span className="font-mono bg-rose-500/20 px-1 py-0.5 rounded font-bold">DELETE</span> below:
              </p>
              <Input
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="Type DELETE"
                className="bg-background border-rose-500/30 text-foreground text-xs"
                autoFocus
              />
            </div>
          </div>
        }
        confirmLabel="Permanently Delete Account"
        variant="destructive"
        isLoading={isDeleting}
        confirmDisabled={deleteConfirmText.trim().toUpperCase() !== "DELETE"}
        onConfirm={handleDeleteAccount}
      />
    </div>
  );
}

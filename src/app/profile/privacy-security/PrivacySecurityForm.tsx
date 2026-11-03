"use client";

import React, { useState } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Key, ShieldAlert, MonitorSmartphone, Trash2 } from "lucide-react";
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
      (document.getElementById('password-form') as HTMLFormElement).reset();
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
      {isEmailAuth && (
        <form id="password-form" action={handlePasswordSubmit}>
          <Card>
            <CardHeader>
              <CardTitle>Password</CardTitle>
              <CardDescription>Change your password to keep your account secure.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4 max-w-md">
              <div className="space-y-2">
                <label className="text-sm font-medium">New Password</label>
                <Input name="newPassword" type="password" required />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Confirm New Password</label>
                <Input name="confirmPassword" type="password" required />
              </div>
            </CardContent>
            <CardFooter className="border-t border-border/50 pt-4 flex justify-end">
              <Button type="submit" disabled={isLoading}>
                {isLoading ? "Updating..." : "Update Password"}
              </Button>
            </CardFooter>
          </Card>
        </form>
      )}

      {!isEmailAuth && (
        <Card>
          <CardHeader>
            <CardTitle>Authentication</CardTitle>
            <CardDescription>Your account security is managed by {authProvider}.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="p-4 bg-muted/50 rounded-lg border border-border/50 flex items-center justify-between">
              <div className="flex items-center gap-3">
                <Key className="text-muted-foreground" />
                <div>
                  <p className="font-medium capitalize">{authProvider} Login</p>
                  <p className="text-sm text-muted-foreground">Password changes are handled by your provider.</p>
                </div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <Card>
        <CardHeader>
          <CardTitle>Active Sessions</CardTitle>
          <CardDescription>Devices currently signed in to your account.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex items-center justify-between p-4 border border-border rounded-lg bg-card/50">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                <MonitorSmartphone size={20} />
              </div>
              <div>
                <p className="font-medium flex items-center gap-2">
                  Current Session
                  <Badge variant="outline" className="text-[10px] uppercase bg-green-500/10 text-green-500 border-green-500/20">Active Now</Badge>
                </p>
                <p className="text-xs text-muted-foreground">Managed by Supabase Auth</p>
              </div>
            </div>
          </div>
        </CardContent>
        <CardFooter className="border-t border-border/50 pt-4">
          <Button variant="outline" className="w-full sm:w-auto text-muted-foreground" onClick={handleSignOutOther}>
            Sign out of all other sessions
          </Button>
        </CardFooter>
      </Card>

      <Card className="border-red-500/20">
        <CardHeader>
          <CardTitle className="text-red-500 flex items-center gap-2">
            <ShieldAlert size={20} />
            Danger Zone
          </CardTitle>
          <CardDescription>Irreversible and destructive actions.</CardDescription>
        </CardHeader>
        <CardContent>
          <p className="text-sm text-muted-foreground mb-4">
            Once you delete your account, there is no going back. Please be certain.
            All your financial data, transactions, and categories will be permanently erased.
          </p>
          <Button 
            variant="destructive" 
            className="bg-red-500 hover:bg-red-600 cursor-pointer" 
            onClick={() => setIsConfirmDeleteOpen(true)}
            disabled={isDeleting}
          >
            <Trash2 className="w-4 h-4 mr-2" />
            {isDeleting ? "Deleting..." : "Delete Account"}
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

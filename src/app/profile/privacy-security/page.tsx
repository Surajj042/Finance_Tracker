import React from "react";
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, CardFooter } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Key, ShieldAlert, MonitorSmartphone, Trash2 } from "lucide-react";
import Link from "next/link";

export const instant = false;

export default async function PrivacySecurityPage() {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) redirect('/login');

  const authProvider = user.app_metadata?.provider || 'email';
  const isEmailAuth = authProvider === 'email';

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Privacy & Security</h2>
        <p className="text-muted-foreground">Manage your password, sessions, and security settings.</p>
      </div>

      {isEmailAuth && (
        <Card>
          <CardHeader>
            <CardTitle>Password</CardTitle>
            <CardDescription>Change your password to keep your account secure.</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 max-w-md">
            <div className="space-y-2">
              <label className="text-sm font-medium">Current Password</label>
              <Input type="password" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">New Password</label>
              <Input type="password" />
            </div>
            <div className="space-y-2">
              <label className="text-sm font-medium">Confirm New Password</label>
              <Input type="password" />
            </div>
          </CardContent>
          <CardFooter className="border-t border-border/50 pt-4 flex justify-end">
            <Button>Update Password</Button>
          </CardFooter>
        </Card>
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
                <p className="text-xs text-muted-foreground">Mac OS • Chrome • Kathmandu, NP</p>
              </div>
            </div>
          </div>
        </CardContent>
        <CardFooter className="border-t border-border/50 pt-4">
          <Button variant="outline" className="w-full sm:w-auto text-muted-foreground">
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
          <Button variant="destructive" className="bg-red-500 hover:bg-red-600">
            <Trash2 className="w-4 h-4 mr-2" />
            Delete Account
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}

import React from "react";
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Globe, Mail, Smartphone } from "lucide-react";

export const instant = false;

export default async function ConnectedAccountsPage() {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) redirect('/login');

  const identities = user.identities || [];
  
  const isConnected = (provider: string) => {
    return identities.some(identity => identity.provider === provider);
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
          <div className="flex items-center justify-between p-4 border border-border rounded-lg bg-card/50">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-slate-100 dark:bg-slate-800 flex items-center justify-center">
                <Mail size={20} className="text-slate-600 dark:text-slate-300" />
              </div>
              <div>
                <p className="font-medium flex items-center gap-2">
                  Email & Password
                  {isConnected('email') && <Badge variant="outline" className="text-[10px] uppercase bg-green-500/10 text-green-500 border-green-500/20">Connected</Badge>}
                </p>
                {isConnected('email') && <p className="text-xs text-muted-foreground">{user.email}</p>}
              </div>
            </div>
            <Button variant={isConnected('email') ? "outline" : "default"} size="sm" disabled={isConnected('email')}>
              {isConnected('email') ? "Disconnect" : "Connect"}
            </Button>
          </div>

          <div className="flex items-center justify-between p-4 border border-border rounded-lg bg-card/50">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-red-100 dark:bg-red-900/20 flex items-center justify-center">
                <span className="font-bold text-red-600 dark:text-red-400 text-lg">G</span>
              </div>
              <div>
                <p className="font-medium flex items-center gap-2">
                  Google
                  {isConnected('google') && <Badge variant="outline" className="text-[10px] uppercase bg-green-500/10 text-green-500 border-green-500/20">Connected</Badge>}
                </p>
                <p className="text-xs text-muted-foreground">Sign in securely with Google.</p>
              </div>
            </div>
            <Button variant={isConnected('google') ? "outline" : "default"} size="sm" disabled={isConnected('google')}>
              {isConnected('google') ? "Disconnect" : "Connect"}
            </Button>
          </div>

          <div className="flex items-center justify-between p-4 border border-border rounded-lg bg-card/50">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-slate-200 dark:bg-slate-800 flex items-center justify-center">
                <Globe size={20} className="text-slate-700 dark:text-slate-300" />
              </div>
              <div>
                <p className="font-medium flex items-center gap-2">
                  GitHub
                  {isConnected('github') && <Badge variant="outline" className="text-[10px] uppercase bg-green-500/10 text-green-500 border-green-500/20">Connected</Badge>}
                </p>
                <p className="text-xs text-muted-foreground">Sign in with your GitHub account.</p>
              </div>
            </div>
            <Button variant={isConnected('github') ? "outline" : "default"} size="sm" disabled={isConnected('github')}>
              {isConnected('github') ? "Disconnect" : "Connect"}
            </Button>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Bank Connections</CardTitle>
          <CardDescription>Financial institutions linked to your account.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="text-center py-8">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mx-auto mb-4">
              <Smartphone size={24} className="text-primary" />
            </div>
            <h3 className="text-lg font-medium mb-2">No banks connected</h3>
            <p className="text-muted-foreground text-sm max-w-sm mx-auto mb-6">
              Connect your bank accounts to automatically sync transactions and balances.
            </p>
            <Button>Connect Bank</Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

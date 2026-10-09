import React from "react";
import { connection } from 'next/server';
import { createClient } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Download, FileText, Database } from "lucide-react";

export const instant = false;

export default async function DataExportPage() {
  await connection();
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  
  if (!user) redirect('/login');

  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold tracking-tight">Data & Export</h2>
        <p className="text-muted-foreground">Download your financial data and manage your privacy.</p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Export Transactions</CardTitle>
          <CardDescription>Download all your transactions as a CSV file.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 border border-border rounded-lg bg-card/50">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center text-primary">
                <FileText size={20} />
              </div>
              <div>
                <p className="font-medium">CSV Format</p>
                <p className="text-xs text-muted-foreground">Compatible with Excel, Numbers, and Google Sheets.</p>
              </div>
            </div>
            <form action="/api/export/transactions" method="POST">
              <Button type="submit" variant="outline">
                <Download className="w-4 h-4 mr-2" />
                Export CSV
              </Button>
            </form>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Full Account Archive</CardTitle>
          <CardDescription>Request a complete archive of all your personal and financial data.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 p-4 border border-border rounded-lg bg-card/50">
            <div className="flex items-center gap-4">
              <div className="w-10 h-10 rounded-full bg-indigo-500/10 flex items-center justify-center text-indigo-500">
                <Database size={20} />
              </div>
              <div>
                <p className="font-medium">JSON Archive</p>
                <p className="text-xs text-muted-foreground">Contains profiles, accounts, categories, and transactions.</p>
              </div>
            </div>
            <form action="/api/export/archive" method="POST">
              <Button type="submit" variant="outline">
                <Download className="w-4 h-4 mr-2" />
                Request Archive
              </Button>
            </form>
          </div>
          <p className="text-xs text-muted-foreground mt-4">
            Archives may take a few minutes to generate. We'll email you a secure download link when it's ready.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}

import React from "react";
import { getCurrentUser } from "@/utils/supabase/server";
import { redirect } from "next/navigation";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, FileText, Database, HardDrive, Lock } from "lucide-react";

export default async function SettingsDataExportPage() {
  const user = await getCurrentUser();
  if (!user) redirect("/login");

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-stretch">
        <Card className="flex flex-col justify-between">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between mb-1">
              <div className="size-9 rounded-lg bg-accent/70 text-foreground flex items-center justify-center">
                <FileText size={17} className="text-muted-foreground" />
              </div>
              <Badge variant="secondary" className="text-[10px] font-mono">
                CSV
              </Badge>
            </div>
            <CardTitle className="text-base">Transactions Ledger (.csv)</CardTitle>
            <CardDescription className="text-xs leading-relaxed">
              Spreadsheet-ready export of all income, expense, and transfer records with categories, accounts, merchants, and notes.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            <form action="/api/export/transactions" method="POST">
              <Button type="submit" className="w-full gap-2 cursor-pointer">
                <Download size={14} />
                Download CSV Ledger
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="flex flex-col justify-between">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between mb-1">
              <div className="size-9 rounded-lg bg-accent/70 text-foreground flex items-center justify-center">
                <Database size={17} className="text-muted-foreground" />
              </div>
              <Badge variant="secondary" className="text-[10px] font-mono">
                JSON
              </Badge>
            </div>
            <CardTitle className="text-base">Complete Account Archive (.json)</CardTitle>
            <CardDescription className="text-xs leading-relaxed">
              Full portable backup including your profile preferences, accounts, categories, recurring rules, goals, and historical transactions.
            </CardDescription>
          </CardHeader>
          <CardContent className="pt-2">
            <form action="/api/export/archive" method="POST">
              <Button type="submit" variant="outline" className="w-full gap-2 cursor-pointer">
                <HardDrive size={14} />
                Download JSON Archive
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      <div className="p-4 rounded-xl border border-border bg-card/60 text-xs text-muted-foreground flex items-start gap-2.5">
        <Lock size={14} className="text-muted-foreground shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Exports are generated on demand and streamed directly to your browser. Store downloaded statements securely on your personal device.
        </p>
      </div>
    </div>
  );
}

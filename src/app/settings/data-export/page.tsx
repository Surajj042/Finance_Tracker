import React from "react";
import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, FileText, Database, ShieldCheck, Lock, HardDrive } from "lucide-react";

export default async function SettingsDataExportPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  return (
    <div className="space-y-6">
      {/* Standard FinSpace Page Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-end gap-6 mb-8 shrink-0 border-b border-border pb-6">
        <div>
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-foreground mb-1">
            Data Vault & Ledger Export
          </h1>
          <p className="text-muted-foreground text-sm">
            Download your financial records, immutable ledger snapshots, and portable machine-readable archives.
          </p>
        </div>
      </div>

      {/* Compliance & Security Guarantee Banner */}
      <div className="p-5 rounded-xl border border-border bg-card flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/10 text-primary border border-primary/20 flex items-center justify-center shrink-0">
            <ShieldCheck size={20} />
          </div>
          <div>
            <p className="text-sm font-medium text-foreground flex items-center gap-2">
              <span>Client-Owned Financial Data</span>
              <Badge variant="secondary" className="text-[10px] uppercase font-semibold text-emerald-800 dark:text-emerald-400">
                Immutable
              </Badge>
            </p>
            <p className="text-xs text-muted-foreground mt-0.5">
              Your financial data is never locked in. Export comprehensive ledger snapshots at any time with complete data fidelity.
            </p>
          </div>
        </div>
      </div>

      {/* Export Options Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* CSV Transaction Ledger */}
        <Card className="border-border bg-card hover:border-primary/50 transition-all hover-lift rounded-xl shadow-xs flex flex-col justify-between">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between mb-2">
              <div className="p-2.5 rounded-lg bg-primary/10 text-primary border border-primary/20">
                <FileText size={20} />
              </div>
              <Badge variant="secondary" className="text-[10px] font-mono text-muted-foreground">
                RFC-4180 CSV
              </Badge>
            </div>
            <CardTitle className="text-base font-medium">Transactions Ledger (.CSV)</CardTitle>
            <CardDescription className="text-xs text-muted-foreground leading-relaxed">
              Export all cleared, pending, income, and expense records with category envelopes, merchant details, and date stamps.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-1">
            <div className="p-3 rounded-lg bg-background border border-border text-[11px] text-muted-foreground space-y-1 font-mono">
              <div className="flex justify-between">
                <span>Compatibility:</span>
                <span className="text-foreground">Excel, Apple Numbers, Sheets</span>
              </div>
              <div className="flex justify-between">
                <span>Formula Defense:</span>
                <span className="text-emerald-800 dark:text-emerald-400 font-medium">Active Sanitization</span>
              </div>
            </div>

            <form action="/api/export/transactions" method="POST">
              <Button type="submit" className="w-full shadow-xs gap-2 cursor-pointer">
                <Download size={14} />
                Download CSV Ledger
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Full-State JSON Archive */}
        <Card className="border-border bg-card hover:border-primary/50 transition-all hover-lift rounded-xl shadow-xs flex flex-col justify-between">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between mb-2">
              <div className="p-2.5 rounded-lg bg-primary/10 text-primary border border-primary/20">
                <Database size={20} />
              </div>
              <Badge variant="secondary" className="text-[10px] font-mono text-muted-foreground">
                SCHEMA JSON
              </Badge>
            </div>
            <CardTitle className="text-base font-medium">Complete Account Archive (.JSON)</CardTitle>
            <CardDescription className="text-xs text-muted-foreground leading-relaxed">
              Full machine-readable backup containing profiles, bank accounts, categories, recurring schedules, and historical cash flows.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-1">
            <div className="p-3 rounded-lg bg-background border border-border text-[11px] text-muted-foreground space-y-1 font-mono">
              <div className="flex justify-between">
                <span>Structure:</span>
                <span className="text-foreground">Full Database Entity Hierarchy</span>
              </div>
              <div className="flex justify-between">
                <span>Encryption:</span>
                <span className="text-emerald-800 dark:text-emerald-400 font-medium">HTTPS / TLS 1.3 Transport</span>
              </div>
            </div>

            <form action="/api/export/archive" method="POST">
              <Button type="submit" variant="secondary" className="w-full gap-2 border border-border shadow-xs cursor-pointer">
                <HardDrive size={14} className="text-muted-foreground" />
                Request Complete JSON Snapshot
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Audit & Compliance Disclaimer */}
      <div className="p-4 rounded-xl border border-border bg-muted/30 text-xs text-muted-foreground flex items-start gap-2.5">
        <Lock size={15} className="text-muted-foreground shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Exported files are generated on-the-fly and streamed directly to your browser without storing cached copies on intermediate servers. Ensure downloaded files containing financial statements are stored securely on your personal storage device.
        </p>
      </div>
    </div>
  );
}

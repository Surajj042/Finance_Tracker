import React from "react";
import { getCurrentUser } from '@/utils/supabase/server';
import { redirect } from 'next/navigation';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Download, FileText, Database, ShieldCheck, CheckCircle2, Lock, Sparkles, HardDrive } from "lucide-react";

export default async function SettingsDataExportPage() {
  const user = await getCurrentUser();
  if (!user) redirect('/login');

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2 border-b border-border/60">
        <div>
          <h2 className="text-xl sm:text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Download size={20} className="text-primary" />
            <span>Data Vault & Ledger Export</span>
          </h2>
          <p className="text-muted-foreground text-xs sm:text-sm mt-0.5">
            Download your financial records, immutable ledger snapshots, and portable machine-readable archives.
          </p>
        </div>
      </div>

      {/* Compliance & Security Guarantee Banner */}
      <div className="p-4 rounded-xl border border-primary/25 bg-gradient-to-r from-primary/10 via-card to-card flex flex-col sm:flex-row sm:items-center justify-between gap-4 shadow-2xs">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-primary/20 text-primary border border-primary/30 flex items-center justify-center shrink-0">
            <ShieldCheck size={20} />
          </div>
          <div>
            <p className="text-sm font-semibold text-foreground flex items-center gap-2">
              <span>Client-Owned Financial Data</span>
              <Badge variant="outline" className="text-[10px] uppercase font-bold text-emerald-500 border-emerald-500/30 bg-emerald-500/10">
                Immutable
              </Badge>
            </p>
            <p className="text-xs text-muted-foreground">
              Your financial data is never locked in. Export comprehensive ledger snapshots at any time with complete data fidelity.
            </p>
          </div>
        </div>
      </div>

      {/* Export Options Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* CSV Transaction Ledger */}
        <Card className="border-border/80 bg-card/60 hover:bg-card hover:border-primary/40 transition-all shadow-2xs flex flex-col justify-between">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between mb-2">
              <div className="p-2.5 rounded-xl bg-blue-500/10 text-blue-500 border border-blue-500/20">
                <FileText size={20} />
              </div>
              <Badge variant="outline" className="text-[10px] font-mono border-blue-500/30 text-blue-500 bg-blue-500/5">
                RFC-4180 CSV
              </Badge>
            </div>
            <CardTitle className="text-base">Transactions Ledger (.CSV)</CardTitle>
            <CardDescription className="text-xs leading-relaxed">
              Export all cleared, pending, income, and expense records with category envelopes, merchant details, and date stamps.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-1">
            <div className="p-3 rounded-lg bg-background/80 border border-border/60 text-[11px] text-muted-foreground space-y-1 font-mono">
              <div className="flex justify-between">
                <span>Compatibility:</span>
                <span className="text-foreground">Excel, Apple Numbers, Sheets</span>
              </div>
              <div className="flex justify-between">
                <span>Formula Defense:</span>
                <span className="text-emerald-500 font-semibold">Active Sanitization</span>
              </div>
            </div>

            <form action="/api/export/transactions" method="POST">
              <Button type="submit" className="w-full shadow-xs gap-2">
                <Download size={14} />
                Download CSV Ledger
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Full-State Encrypted JSON Archive */}
        <Card className="border-border/80 bg-card/60 hover:bg-card hover:border-primary/40 transition-all shadow-2xs flex flex-col justify-between">
          <CardHeader className="pb-3">
            <div className="flex items-center justify-between mb-2">
              <div className="p-2.5 rounded-xl bg-purple-500/10 text-purple-500 border border-purple-500/20">
                <Database size={20} />
              </div>
              <Badge variant="outline" className="text-[10px] font-mono border-purple-500/30 text-purple-500 bg-purple-500/5">
                SCHEMA JSON
              </Badge>
            </div>
            <CardTitle className="text-base">Complete Account Archive (.JSON)</CardTitle>
            <CardDescription className="text-xs leading-relaxed">
              Full machine-readable backup containing profiles, bank accounts, categories, recurring schedules, and historical cash flows.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4 pt-1">
            <div className="p-3 rounded-lg bg-background/80 border border-border/60 text-[11px] text-muted-foreground space-y-1 font-mono">
              <div className="flex justify-between">
                <span>Structure:</span>
                <span className="text-foreground">Full Database Entity Hierarchy</span>
              </div>
              <div className="flex justify-between">
                <span>Encryption:</span>
                <span className="text-emerald-500 font-semibold">HTTPS / TLS 1.3 Transport</span>
              </div>
            </div>

            <form action="/api/export/archive" method="POST">
              <Button type="submit" variant="secondary" className="w-full gap-2 border border-border shadow-2xs">
                <HardDrive size={14} className="text-purple-500" />
                Request Complete JSON Snapshot
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Audit & Compliance Disclaimer */}
      <div className="p-4 rounded-xl border border-border/60 bg-muted/20 text-xs text-muted-foreground flex items-start gap-2.5">
        <Lock size={15} className="text-muted-foreground shrink-0 mt-0.5" />
        <p className="leading-relaxed">
          Exported files are generated on-the-fly and streamed directly to your browser without storing cached copies on intermediate servers. Ensure downloaded files containing financial statements are stored securely on your personal storage device.
        </p>
      </div>
    </div>
  );
}

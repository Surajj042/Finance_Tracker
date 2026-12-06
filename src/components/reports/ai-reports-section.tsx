"use client";

/**
 * Feature 5 — AI Reports: generate (monthly/quarterly/custom), browse saved
 * reports, read them, and export as Markdown or PDF. Generation always
 * recomputes exact metrics first; saved reports replay at zero LLM cost.
 */

import React, { useEffect, useState, useTransition } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Download, FileText, Loader2, Plus, Sparkles } from "lucide-react";
import { toast } from "sonner";
import {
  exportAiReport,
  generateAiReport,
  getAiReport,
  getAiReports,
  type AiReportFull,
  type AiReportSummary,
} from "@/app/(workspace)/dashboard/actions/ai-actions";
import { usePrivacy } from "@/hooks/use-privacy";
import { redactMonetaryText } from "@/lib/currency";

export function AiReportsSection() {
  const { isPrivacyMode } = usePrivacy();
  const [reports, setReports] = useState<AiReportSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [periodType, setPeriodType] = useState<"monthly" | "quarterly" | "custom">("monthly");
  const [startDate, setStartDate] = useState("");
  const [endDate, setEndDate] = useState("");
  const [generating, startGenerate] = useTransition();
  const [viewing, setViewing] = useState<AiReportFull | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;
    getAiReports()
      .then(data => alive && setReports(data.reports))
      .catch(() => alive && toast.error("Could not load saved reports"))
      .finally(() => alive && setLoading(false));
    return () => {
      alive = false;
    };
  }, []);

  const handleGenerate = () => {
    if (periodType === "custom" && (!startDate || !endDate)) {
      toast.error("Pick a start and end date for a custom report");
      return;
    }
    startGenerate(async () => {
      try {
        const report = await generateAiReport(periodType, startDate || undefined, endDate || undefined);
        setReports(prev => [report, ...prev.filter(r => r.id !== report.id)]);
        setViewing(report);
        toast.success(report.aiGenerated ? "AI report generated" : "Report generated (deterministic mode)");
      } catch (err: unknown) {
        toast.error(err instanceof Error ? err.message : "Report generation failed");
      }
    });
  };

  const openReport = async (id: string) => {
    try {
      setViewing(await getAiReport(id));
    } catch {
      toast.error("Could not open the report");
    }
  };

  const handleExport = async (id: string, format: "md" | "pdf") => {
    setExportingId(id);
    try {
      const file = await exportAiReport(id, format);
      const bytes = Uint8Array.from(atob(file.dataBase64), ch => ch.charCodeAt(0));
      const blob = new Blob([bytes], { type: file.mime });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.setAttribute("download", file.filename);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch {
      toast.error("Export failed");
    } finally {
      setExportingId(null);
    }
  };

  return (
    <section className="mb-10 bg-card/20 border border-border rounded-2xl p-6 relative overflow-hidden">
      <div className="flex items-center gap-2 mb-2">
        <Sparkles className="w-4 h-4 text-primary" />
        <h3 className="text-sm font-medium uppercase tracking-widest text-primary">AI Financial Reports</h3>
      </div>
      <p className="text-sm text-muted-foreground mb-5">
        Executive reports over an exact, SQL-computed metrics table — saved so you never re-pay to read them.
      </p>

      <div className="flex flex-col sm:flex-row sm:items-end gap-3 mb-6">
        <div className="space-y-1.5 w-full sm:w-44">
          <label htmlFor="ai-report-period" className="text-xs font-medium text-muted-foreground">Period</label>
          <Select value={periodType} onValueChange={val => setPeriodType(val as typeof periodType)}>
            <SelectTrigger id="ai-report-period" className="w-full h-10 rounded-xl bg-background/80"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="monthly" label="Last month">Last month</SelectItem>
              <SelectItem value="quarterly" label="Last quarter">Last quarter</SelectItem>
              <SelectItem value="custom" label="Custom range">Custom range</SelectItem>
            </SelectContent>
          </Select>
        </div>
        {periodType === "custom" && (
          <>
            <div className="space-y-1.5 w-full sm:w-40">
              <label htmlFor="ai-report-start" className="text-xs font-medium text-muted-foreground">Start</label>
              <Input id="ai-report-start" type="date" value={startDate} onChange={e => setStartDate(e.target.value)} className="h-10 rounded-xl bg-background/80 px-3 text-sm dark:[color-scheme:dark]" />
            </div>
            <div className="space-y-1.5 w-full sm:w-40">
              <label htmlFor="ai-report-end" className="text-xs font-medium text-muted-foreground">End</label>
              <Input id="ai-report-end" type="date" value={endDate} onChange={e => setEndDate(e.target.value)} className="h-10 rounded-xl bg-background/80 px-3 text-sm dark:[color-scheme:dark]" />
            </div>
          </>
        )}
        <Button
          onClick={handleGenerate}
          disabled={generating}
          className="h-10 rounded-xl px-4 w-full sm:w-auto bg-primary text-primary-foreground shadow-[0_0_15px_rgba(37,99,255,0.25)] cursor-pointer font-medium shrink-0 flex items-center justify-center"
        >
          {generating ? <Loader2 size={14} className="mr-2 animate-spin" /> : <Plus size={14} className="mr-2" />}
          {generating ? "Generating…" : "Generate report"}
        </Button>
      </div>

      {loading ? (
        <p className="text-sm text-muted-foreground flex items-center gap-2">
          <Loader2 size={14} className="animate-spin" /> Loading saved reports…
        </p>
      ) : reports.length === 0 ? (
        <p className="text-sm text-muted-foreground">No reports yet — generate your first one above.</p>
      ) : (
        <div className="space-y-2">
          {reports.map(r => (
            <div key={r.id} className="flex items-center justify-between gap-3 rounded-xl border border-border/50 bg-background/50 p-3">
              <button type="button" onClick={() => openReport(r.id)} className="text-left min-w-0 flex-1 cursor-pointer group">
                <p className="text-sm font-medium truncate group-hover:text-primary transition-colors">{r.title}</p>
                <p className="text-xs text-muted-foreground">
                  {r.periodStart} → {r.periodEnd} · {r.periodType}
                  {r.createdAt ? ` · generated ${new Date(r.createdAt).toLocaleString()}` : ""}
                </p>
              </button>
              <div className="flex items-center gap-1 shrink-0">
                <Button variant="ghost" size="sm" onClick={() => handleExport(r.id, "md")} disabled={exportingId === r.id} className="cursor-pointer">
                  <FileText size={14} className="mr-1" /> MD
                </Button>
                <Button variant="ghost" size="sm" onClick={() => handleExport(r.id, "pdf")} disabled={exportingId === r.id} className="cursor-pointer">
                  {exportingId === r.id ? <Loader2 size={14} className="mr-1 animate-spin" /> : <Download size={14} className="mr-1" />} PDF
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      <Dialog open={!!viewing} onOpenChange={val => !val && setViewing(null)}>
        <DialogContent className="sm:max-w-2xl bg-background border border-border text-foreground">
          <DialogHeader>
            <DialogTitle>{viewing?.title}</DialogTitle>
            <DialogDescription>
              {viewing ? `${viewing.periodStart} → ${viewing.periodEnd}` : ""}
            </DialogDescription>
          </DialogHeader>
          <div className="max-h-[60vh] overflow-y-auto pr-2 text-sm leading-relaxed">
            {viewing && <Markdownish content={isPrivacyMode ? redactMonetaryText(viewing.content) : viewing.content} />}
          </div>
          {viewing && (
            <div className="flex gap-2 justify-end">
              <Button variant="outline" onClick={() => handleExport(viewing.id, "md")} className="cursor-pointer">Export MD</Button>
              <Button variant="outline" onClick={() => handleExport(viewing.id, "pdf")} className="cursor-pointer">Export PDF</Button>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}

/** Tiny renderer for the report markdown we generate ourselves (headings,
 * bullets, numbered items, pipe tables, **bold**) — no external dependency. */
function Markdownish({ content }: { content: string }) {
  const blocks: React.ReactNode[] = [];
  const lines = content.split("\n");
  let table: string[][] | null = null;
  let listKey = 0;

  const flushTable = () => {
    if (!table || table.length === 0) return;
    const [head, ...rows] = table.filter(r => !r.every(c => /^[-\s]*$/.test(c)));
    blocks.push(
      <div key={`tblwrap-${listKey}`} className="overflow-x-auto -mx-1 px-1 mb-4">
        <table className="w-full min-w-[420px] text-xs border border-border/50 rounded-lg overflow-hidden">
          <thead className="bg-card/60">
            <tr>{head.map((c, i) => <th key={i} className="px-3 py-2 text-left font-medium whitespace-nowrap">{c}</th>)}</tr>
          </thead>
          <tbody>
            {rows.map((row, ri) => (
              <tr key={ri} className="border-t border-border/40">
                {row.map((c, ci) => <td key={ci} className="px-3 py-2 text-muted-foreground">{inline(c)}</td>)}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    );
    listKey++;
    table = null;
  };

  for (const raw of lines) {
    const line = raw.trimEnd();
    if (line.startsWith("|")) {
      table ??= [];
      table.push(line.split("|").slice(1, -1).map(c => c.trim()));
      continue;
    }
    flushTable();
    if (!line.trim()) continue;
    if (line.startsWith("### ")) {
      blocks.push(<h4 key={listKey++} className="font-medium mt-3 mb-1">{inline(line.slice(4))}</h4>);
    } else if (line.startsWith("## ")) {
      blocks.push(
        <h3 key={listKey++} className="text-sm font-medium uppercase tracking-widest text-primary mt-5 mb-2">
          {inline(line.slice(3))}
        </h3>
      );
    } else if (line.startsWith("# ")) {
      blocks.push(<h2 key={listKey++} className="text-lg font-semibold mb-2">{inline(line.slice(2))}</h2>);
    } else if (line.startsWith("- ")) {
      blocks.push(
        <li key={listKey++} className="ml-4 list-disc text-muted-foreground">{inline(line.slice(2))}</li>
      );
    } else if (/^\d+\. /.test(line)) {
      blocks.push(
        <li key={listKey++} className="ml-4 list-decimal text-foreground/90">{inline(line.replace(/^\d+\. /, ""))}</li>
      );
    } else if (line.startsWith("_") && line.endsWith("_")) {
      blocks.push(<p key={listKey++} className="text-xs italic text-muted-foreground mt-3">{line.replaceAll("_", "")}</p>);
    } else {
      blocks.push(<p key={listKey++} className="text-foreground/90">{inline(line)}</p>);
    }
  }
  flushTable();
  return <div className="space-y-1">{blocks}</div>;
}

function inline(text: string): React.ReactNode {
  const parts = text.split(/(\*\*[^*]+\*\*)/g);
  return parts.map((part, i) =>
    part.startsWith("**") && part.endsWith("**") ? (
      <strong key={i} className="font-medium text-foreground">{part.slice(2, -2)}</strong>
    ) : (
      <React.Fragment key={i}>{part}</React.Fragment>
    )
  );
}

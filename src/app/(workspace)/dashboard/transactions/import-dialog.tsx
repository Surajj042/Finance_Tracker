"use client";

import React, { useState, useRef } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Upload, AlertCircle, CheckCircle2, FileText, ChevronRight } from "lucide-react";
import { importTransactions } from "../import-actions";
import { dateOnlyToLocalNoonISO, parseUserAmount } from "@/lib/financial";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

export function ImportDialog({ open, onOpenChange, accounts }: { open: boolean, onOpenChange: (open: boolean) => void, accounts: any[], categories?: any[] }) {
  const [step, setStep] = useState(1);
  const [file, setFile] = useState<File | null>(null);
  const [csvData, setCsvData] = useState<string[][]>([]);
  const [headers, setHeaders] = useState<string[]>([]);
  const [mapping, setMapping] = useState<Record<string, string>>({});
  const [isUploading, setIsUploading] = useState(false);
  const [importResult, setImportResult] = useState<{success: boolean, count?: number, skipped?: number, error?: string} | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  function parseCsv(text: string): string[][] {
    const rows: string[][] = [];
    let currentRow: string[] = [];
    let currentField = '';
    let insideQuotes = false;

    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      const nextChar = text[i + 1];

      if (insideQuotes) {
        if (char === '"') {
          if (nextChar === '"') {
            currentField += '"';
            i++;
          } else {
            insideQuotes = false;
          }
        } else {
          currentField += char;
        }
      } else {
        if (char === '"') {
          insideQuotes = true;
        } else if (char === ',') {
          currentRow.push(currentField.trim());
          currentField = '';
        } else if (char === '\r') {
          if (nextChar === '\n') {
            i++;
          }
          currentRow.push(currentField.trim());
          if (currentRow.some(cell => cell.length > 0)) {
            rows.push(currentRow);
          }
          currentRow = [];
          currentField = '';
        } else if (char === '\n') {
          currentRow.push(currentField.trim());
          if (currentRow.some(cell => cell.length > 0)) {
            rows.push(currentRow);
          }
          currentRow = [];
          currentField = '';
        } else {
          currentField += char;
        }
      }
    }

    if (currentField.length > 0 || currentRow.length > 0) {
      currentRow.push(currentField.trim());
      if (currentRow.some(cell => cell.length > 0)) {
        rows.push(currentRow);
      }
    }

    return rows;
  }

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selectedFile = e.target.files[0];
      if (selectedFile.type !== "text/csv" && !selectedFile.name.endsWith(".csv")) {
        alert("Please select a valid CSV file.");
        return;
      }
      setFile(selectedFile);
      const reader = new FileReader();
      reader.onload = (evt) => {
        const text = evt.target?.result as string;
        const rows = parseCsv(text);
        
        if (rows.length > 0) {
          setHeaders(rows[0]);
          setCsvData(rows.slice(1));
          
          // Auto-map based on common header names
          const initialMap: Record<string, string> = {};
          rows[0].forEach((h, i) => {
            const lower = h.toLowerCase();
            if (lower.includes("date")) initialMap["date"] = i.toString();
            else if (lower.includes("amount") || lower.includes("price")) initialMap["amount"] = i.toString();
            else if (lower.includes("merchant") || lower.includes("description") || lower.includes("payee")) initialMap["merchant"] = i.toString();
            else if (lower.includes("type")) initialMap["type"] = i.toString();
          });
          if (accounts.length > 0 && !initialMap["accountId"]) {
            initialMap["accountId"] = accounts[0].id;
          }
          setMapping(initialMap);
          setStep(2);
        }
      };
      reader.readAsText(selectedFile);
    }
  };

  const handleImport = async () => {
    setIsUploading(true);
    try {
      const dateIdx = parseInt(mapping["date"] ?? "-1", 10);
      const amountIdx = parseInt(mapping["amount"] ?? "-1", 10);
      const merchantIdx = parseInt(mapping["merchant"] ?? "-1", 10);
      const typeIdx = (mapping["type"] && !mapping["type"].startsWith("default_")) ? parseInt(mapping["type"], 10) : -1;
      const targetAccountId = mapping["accountId"] || accounts[0]?.id;

      if (dateIdx < 0 || amountIdx < 0 || merchantIdx < 0 || !targetAccountId) {
        setImportResult({ success: false, error: "Please map Date, Amount, Merchant and Destination Account." });
        setStep(3);
        return;
      }

      const parsedRows = csvData.map(row => {
        const rawDate = row[dateIdx] || "";
        // Strip leading CSV formula-injection guard apostrophe while keeping commas/dots/currency symbols for parseUserAmount
        const rawAmountCell = row[amountIdx] ? String(row[amountIdx]).trim().replace(/^'+/, "") : "";
        const parsedAmount = parseUserAmount(rawAmountCell);
        const rawMerchant = merchantIdx >= 0 ? (row[merchantIdx] || "") : "";
        
        let txType = "expense";
        if (mapping["type"] === "default_income") {
          txType = "income";
        } else if (typeIdx >= 0 && row[typeIdx]) {
          const tVal = String(row[typeIdx]).toLowerCase();
          if (tVal.includes("income") || tVal.includes("credit") || tVal.includes("deposit")) {
            txType = "income";
          } else {
            txType = "expense";
          }
        } else if (mapping["type"] === "default_expense") {
          txType = "expense";
        } else if (Number.isFinite(parsedAmount) && parsedAmount < 0) {
          txType = "expense";
        }

        const isValidAmount = Number.isFinite(parsedAmount) && parsedAmount !== 0;
        return {
          date: dateOnlyToLocalNoonISO(rawDate),
          amount: isValidAmount ? String(Math.abs(parsedAmount)) : "",
          merchant: rawMerchant,
          type: txType,
          accountId: targetAccountId,
          categoryId: mapping["categoryId"] || undefined,
          notes: mapping["notes"] && row[parseInt(mapping["notes"])] ? row[parseInt(mapping["notes"])] : "",
          _valid: Boolean(rawDate.trim()) && isValidAmount,
        };
      });
      const records = parsedRows
        .filter(r => r._valid)
        .map(({ _valid: _, ...rest }) => rest);
      const skipped = parsedRows.length - records.length;

      if (records.length === 0) {
        setImportResult({ success: false, error: "No valid rows found to import. Verify your column mappings." });
        setStep(3);
        return;
      }

      const res = await importTransactions(records);
      setImportResult({ ...res, skipped });
      setStep(3);
    } catch (err: unknown) {
      setImportResult({ success: false, error: err instanceof Error ? err.message : "Unknown error" });
      setStep(3);
    } finally {
      setIsUploading(false);
    }
  };

  const reset = () => {
    setStep(1);
    setFile(null);
    setCsvData([]);
    setHeaders([]);
    setMapping({});
    setImportResult(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  return (
    <Dialog open={open} onOpenChange={(val) => {
      if (!val) reset();
      onOpenChange(val);
    }}>
      <DialogContent className="sm:max-w-xl bg-background border border-border text-foreground">
        <DialogHeader>
          <DialogTitle>Import Transactions</DialogTitle>
          <DialogDescription>
            Upload a CSV file to bulk import your historical transactions.
          </DialogDescription>
        </DialogHeader>

        {step === 1 && (
          <div className="py-8 flex flex-col items-center justify-center border-2 border-dashed border-border rounded-xl bg-card/10">
            <input type="file" accept=".csv" className="hidden" ref={fileInputRef} onChange={handleFileChange} />
            <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mb-4">
              <Upload className="w-8 h-8 text-primary" />
            </div>
            <p className="font-medium mb-1">Select a CSV file to upload</p>
            <p className="text-xs text-muted-foreground mb-6 text-center max-w-[250px]">
              Files should contain transaction date, amount, description, and type.
            </p>
            <Button onClick={() => fileInputRef.current?.click()} className="bg-primary text-primary-foreground shadow-[0_0_15px_rgba(37,99,255,0.25)]">
              Browse Files
            </Button>
          </div>
        )}

        {step === 2 && (
          <div className="space-y-6">
            <div className="flex items-center gap-3 p-3 bg-card/30 border border-border rounded-lg">
              <FileText className="text-primary w-5 h-5" />
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">{file?.name}</p>
                <p className="text-xs text-muted-foreground">{csvData.length} rows detected</p>
              </div>
            </div>

            <div className="space-y-4 max-h-[300px] overflow-y-auto pr-2">
              <p className="text-sm font-medium">Map your CSV columns</p>
              
              <div className="grid grid-cols-2 gap-4 items-center">
                <label className="text-sm">Date *</label>
                <Select value={mapping["date"]} onValueChange={(v) => setMapping({...mapping, date: v || ""})}>
                  <SelectTrigger className="h-9"><SelectValue placeholder="Select column" /></SelectTrigger>
                  <SelectContent>
                    {headers.map((h, i) => <SelectItem key={i} value={i.toString()}>{h}</SelectItem>)}
                  </SelectContent>
                </Select>

                <label className="text-sm">Amount *</label>
                <Select value={mapping["amount"]} onValueChange={(v) => setMapping({...mapping, amount: v || ""})}>
                  <SelectTrigger className="h-9"><SelectValue placeholder="Select column" /></SelectTrigger>
                  <SelectContent>
                    {headers.map((h, i) => <SelectItem key={i} value={i.toString()}>{h}</SelectItem>)}
                  </SelectContent>
                </Select>

                <label className="text-sm">Merchant / Description *</label>
                <Select value={mapping["merchant"]} onValueChange={(v) => setMapping({...mapping, merchant: v || ""})}>
                  <SelectTrigger className="h-9"><SelectValue placeholder="Select column" /></SelectTrigger>
                  <SelectContent>
                    {headers.map((h, i) => <SelectItem key={i} value={i.toString()}>{h}</SelectItem>)}
                  </SelectContent>
                </Select>
                
                <label className="text-sm">Type (Income/Expense)</label>
                <Select value={mapping["type"]} onValueChange={(v) => setMapping({...mapping, type: v || ""})}>
                  <SelectTrigger className="h-9"><SelectValue placeholder="Select column" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="default_expense">All are Expenses</SelectItem>
                    <SelectItem value="default_income">All are Income</SelectItem>
                    {headers.map((h, i) => <SelectItem key={i} value={i.toString()}>{h}</SelectItem>)}
                  </SelectContent>
                </Select>

                <label className="text-sm text-primary">Destination Account *</label>
                <Select value={mapping["accountId"]} onValueChange={(v) => setMapping({...mapping, accountId: v || ""})}>
                  <SelectTrigger className="h-9 border-primary/50"><SelectValue placeholder="Select account" /></SelectTrigger>
                  <SelectContent>
                    {accounts.map((a) => <SelectItem key={a.id} value={a.id}>{a.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <DialogFooter>
              <Button variant="outline" onClick={reset}>Cancel</Button>
              <Button 
                onClick={handleImport} 
                disabled={!mapping["date"] || !mapping["amount"] || !mapping["merchant"] || !mapping["accountId"] || isUploading}
                className="bg-primary text-primary-foreground"
              >
                {isUploading ? "Importing..." : "Run Import"} <ChevronRight className="ml-2 w-4 h-4" />
              </Button>
            </DialogFooter>
          </div>
        )}

        {step === 3 && importResult && (
          <div className="py-8 flex flex-col items-center justify-center text-center space-y-4">
            {importResult.success ? (
              <>
                <div className="w-16 h-16 bg-emerald-500/10 rounded-full flex items-center justify-center">
                  <CheckCircle2 className="w-8 h-8 text-emerald-500" />
                </div>
                <div>
                  <h3 className="text-lg font-medium">Import Successful</h3>
                  <p className="text-muted-foreground text-sm mt-1">
                    Successfully imported {importResult.count} transactions{importResult.skipped ? ` (${importResult.skipped} skipped)` : ""}.
                  </p>
                </div>
                <Button onClick={() => onOpenChange(false)} className="mt-4">Done</Button>
              </>
            ) : (
              <>
                <div className="w-16 h-16 bg-destructive/10 rounded-full flex items-center justify-center">
                  <AlertCircle className="w-8 h-8 text-destructive" />
                </div>
                <div>
                  <h3 className="text-lg font-medium">Import Failed</h3>
                  <p className="text-muted-foreground text-sm mt-1 max-w-[300px]">
                    {importResult.error}
                  </p>
                </div>
                <Button variant="outline" onClick={reset} className="mt-4">Try Again</Button>
              </>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}

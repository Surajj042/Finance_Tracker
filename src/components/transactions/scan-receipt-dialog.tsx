"use client";

/**
 * Feature 1 — Scan Bill / Receipt: upload an image or PDF bill, the backend
 * extracts a draft transaction (OCR + LLM), and the user reviews/edits it
 * before saving. Nothing hits the ledger without explicit confirmation.
 */

import React, { useRef, useState } from "react";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { CurrencyInput } from "@/components/ui/currency-input";
import { Badge } from "@/components/ui/badge";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ScanLine, Upload, Loader2, FileText, RotateCcw, Camera } from "lucide-react";
import { toast } from "sonner";
import { scanReceipt, type ScanReceiptDraft } from "@/app/dashboard/actions/ai-actions";
import { saveTransaction } from "@/app/dashboard/actions";

interface ScanReceiptDialogProps {
  open: boolean;
  onClose: () => void;
  accounts: any[];
  categories: any[];
}

const ACCEPTED = "image/jpeg,image/png,image/webp,application/pdf";
const CAMERA_ACCEPTED = "image/*";
const MAX_BYTES = 10 * 1024 * 1024;

export function ScanReceiptDialog({ open, onClose, accounts, categories }: ScanReceiptDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState<ScanReceiptDraft | null>(null);

  const reset = () => {
    setFile(null);
    setPreviewUrl(null);
    setDraft(null);
    setAnalyzing(false);
    setSaving(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const pickFile = (selected: File | null) => {
    if (!selected) return;
    if (selected.size > MAX_BYTES) {
      toast.error("File too large — 10 MB maximum");
      return;
    }
    setFile(selected);
    setDraft(null);
    setPreviewUrl(selected.type.startsWith("image/") ? URL.createObjectURL(selected) : null);
  };

  const analyze = async () => {
    if (!file) return;
    setAnalyzing(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const result = await scanReceipt(formData);
      setDraft(result);
      toast.success(`Extracted ${result.merchantName} — review and save`);
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Receipt scan failed");
    } finally {
      setAnalyzing(false);
    }
  };

  const handleSave = async (formData: FormData) => {
    setSaving(true);
    try {
      await saveTransaction(formData);
      toast.success("Transaction saved from receipt");
      handleClose();
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Could not save transaction");
    } finally {
      setSaving(false);
    }
  };

  const formatMoney = (minor: number) => (minor / 100).toFixed(2);

  return (
    <Dialog open={open} onOpenChange={(val) => !val && handleClose()}>
      <DialogContent className="sm:max-w-xl bg-background border border-border text-foreground">
        <DialogHeader>
          <DialogTitle>Scan Bill / Receipt</DialogTitle>
          <DialogDescription>
            Upload a receipt or bill — AI extracts the details, you review and save.
          </DialogDescription>
        </DialogHeader>

        {!draft ? (
          <div
            className="py-8 flex flex-col items-center justify-center border-2 border-dashed border-border rounded-xl bg-card/10"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              pickFile(e.dataTransfer.files?.[0] ?? null);
            }}
          >
            <input
              type="file"
              accept={ACCEPTED}
              className="hidden"
              ref={fileInputRef}
              onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
            />
            {/* Dedicated camera input: opens the rear camera directly on phones */}
            <input
              type="file"
              accept={CAMERA_ACCEPTED}
              capture="environment"
              className="hidden"
              ref={cameraInputRef}
              onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
            />
            {previewUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={previewUrl} alt="Receipt preview" className="max-h-40 rounded-lg border border-border mb-4 object-contain" />
            ) : (
              <div className="w-16 h-16 bg-primary/10 rounded-full flex items-center justify-center mb-4">
                {file ? <FileText className="w-8 h-8 text-primary" /> : <Upload className="w-8 h-8 text-primary" />}
              </div>
            )}
            <p className="font-medium mb-1 truncate max-w-[280px]">{file ? file.name : "Drop a receipt or bill here"}</p>
            <p className="text-xs text-muted-foreground mb-6 text-center max-w-[260px]">
              JPG, PNG, WEBP images or PDF invoices — 10 MB max.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto sm:justify-center px-4 sm:px-0">
              {/* Camera capture is only shown on phones/tablets without a pointer */}
              <Button variant="outline" onClick={() => cameraInputRef.current?.click()} className="cursor-pointer hidden [@media(pointer:coarse)]:inline-flex">
                <Camera size={14} className="mr-2" /> Take Photo
              </Button>
              <Button variant="outline" onClick={() => fileInputRef.current?.click()} className="cursor-pointer w-full sm:w-auto justify-center">
                <RotateCcw size={14} className="mr-2" /> {file ? "Change file" : "Browse Files"}
              </Button>
              <Button
                onClick={analyze}
                disabled={!file || analyzing}
                className="bg-primary text-primary-foreground shadow-[0_0_15px_rgba(37,99,255,0.25)] cursor-pointer w-full sm:w-auto justify-center"
              >
                {analyzing ? <Loader2 size={16} className="mr-2 animate-spin" /> : <ScanLine size={16} className="mr-2" />}
                {analyzing ? "Extracting…" : "Extract Details"}
              </Button>
            </div>
          </div>
        ) : (
          <form
            action={handleSave}
            className="flex flex-col min-h-0 max-h-[65vh]"
          >
            <div className="flex-1 overflow-y-auto pr-1 space-y-5 min-h-0">
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <Badge variant="outline" className="font-normal">
                {Math.round(draft.confidence * 100)}% confidence
              </Badge>
              <span>{draft.currency}</span>
            </div>

            <div className="space-y-2">
              <label className="text-sm font-medium">Merchant / Payee</label>
              <Input name="merchant" defaultValue={draft.merchantName} placeholder="Merchant / Payee (optional)" />
            </div>

            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Amount</label>
                <CurrencyInput name="amount" defaultValue={draft.totalAmount ? (draft.totalAmount / 100).toFixed(2) : ""} required />
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Date</label>
                <Input name="date" defaultValue={draft.date} type="date" required className="dark:[color-scheme:dark]" />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Account</label>
                <Select name="accountId" defaultValue={accounts[0]?.id} required>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Account">{(val: any) => !val ? 'Account' : accounts.find(a => a.id === val)?.name || val}</SelectValue></SelectTrigger>
                  <SelectContent>{accounts.map(a => <SelectItem key={a.id} value={a.id} label={a.name}>{a.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Category</label>
                <Select name="categoryId" defaultValue={draft.suggestedCategoryId || categories[0]?.id} required>
                  <SelectTrigger className="w-full"><SelectValue placeholder="Category">{(val: any) => !val ? 'Category' : categories.find(c => c.id === val)?.name || val}</SelectValue></SelectTrigger>
                  <SelectContent>{categories.map(c => <SelectItem key={c.id} value={c.id} label={c.name}>{c.name}</SelectItem>)}</SelectContent>
                </Select>
              </div>
            </div>

            {draft.lineItems.length > 0 && (
              <div className="space-y-2">
                <label className="text-sm font-medium">Line Items (optional — saved to notes)</label>
                <Input
                  name="notes"
                  defaultValue={draft.lineItems.map(li => `${li.name} x${li.qty} (${formatMoney(li.price)})`).join(", ")}
                  placeholder="Line items"
                />
              </div>
            )}
            </div>

            <div className="shrink-0 flex items-center justify-between gap-3 pt-4 mt-4 border-t border-border">
              <Button type="button" variant="outline" onClick={reset} className="cursor-pointer">
                <RotateCcw size={14} className="mr-2" /> Scan another
              </Button>
              <Button type="submit" disabled={saving} className="bg-primary text-primary-foreground shadow-lg shadow-primary/25 cursor-pointer">
                {saving ? <Loader2 size={14} className="mr-2 animate-spin" /> : null}
                {saving ? "Saving…" : "Save Transaction"}
              </Button>
            </div>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}

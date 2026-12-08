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
import { scanReceipt, type ScanReceiptDraft } from "@/app/(workspace)/dashboard/actions/ai-actions";
import { saveTransaction } from "@/app/(workspace)/dashboard/actions";
import { usePrivacy } from "@/hooks/use-privacy";
import { formatMoney as formatCurrencyMoney } from "@/lib/currency";

interface ScanReceiptDialogProps {
  open: boolean;
  onClose: () => void;
  accounts: any[];
  categories: any[];
}

const ACCEPTED = "image/*,application/pdf";
const CAMERA_ACCEPTED = "image/*";
const MAX_BYTES = 10 * 1024 * 1024;

/** Scales down large mobile/camera photos to a fast, clean ~250-400KB JPEG for OCR */
async function prepareImageForScan(file: File): Promise<File> {
  if (file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf")) {
    return file;
  }

  return new Promise((resolve) => {
    if (typeof window === "undefined" || !window.FileReader) {
      resolve(file);
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const img = new Image();
      img.onload = () => {
        try {
          const MAX_DIM = 1600;
          let { width, height } = img;
          if (width > MAX_DIM || height > MAX_DIM) {
            if (width > height) {
              height = Math.round((height * MAX_DIM) / width);
              width = MAX_DIM;
            } else {
              width = Math.round((width * MAX_DIM) / height);
              height = MAX_DIM;
            }
          }
          const canvas = document.createElement("canvas");
          canvas.width = width;
          canvas.height = height;
          const ctx = canvas.getContext("2d");
          if (!ctx) {
            resolve(file);
            return;
          }
          ctx.drawImage(img, 0, 0, width, height);
          canvas.toBlob(
            (blob) => {
              if (blob) {
                const optimizedFile = new File(
                  [blob],
                  file.name.replace(/\.[^.]+$/, ".jpg") || "receipt.jpg",
                  {
                    type: "image/jpeg",
                    lastModified: Date.now(),
                  }
                );
                resolve(optimizedFile);
              } else {
                resolve(file);
              }
            },
            "image/jpeg",
            0.85
          );
        } catch {
          resolve(file);
        }
      };
      img.onerror = () => resolve(file);
      img.src = e.target?.result as string;
    };
    reader.onerror = () => resolve(file);
    reader.readAsDataURL(file);
  });
}

export function ScanReceiptDialog({ open, onClose, accounts, categories }: ScanReceiptDialogProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isProcessingFile, setIsProcessingFile] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  const { isPrivacyMode } = usePrivacy();
  const [draft, setDraft] = useState<ScanReceiptDraft | null>(null);

  const reset = () => {
    setFile(null);
    setPreviewUrl(null);
    setDraft(null);
    setAnalyzing(false);
    setSaving(false);
    setErrorMsg(null);
    setIsProcessingFile(false);
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (cameraInputRef.current) cameraInputRef.current.value = "";
  };

  const handleClose = () => {
    reset();
    onClose();
  };

  const pickFile = async (selected: File | null) => {
    if (!selected) return;
    setErrorMsg(null);
    setIsProcessingFile(true);
    try {
      const processed = await prepareImageForScan(selected);
      if (processed.size > MAX_BYTES) {
        const msg = "File too large — 10 MB maximum";
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }
      setFile(processed);
      setDraft(null);
      setPreviewUrl(processed.type.startsWith("image/") ? URL.createObjectURL(processed) : null);
    } catch {
      setFile(selected);
      setDraft(null);
      setPreviewUrl(selected.type.startsWith("image/") ? URL.createObjectURL(selected) : null);
    } finally {
      setIsProcessingFile(false);
    }
  };

  const analyze = async () => {
    if (!file) {
      const msg = "Please select or take a photo of a bill first";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }
    setErrorMsg(null);
    setAnalyzing(true);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const result = await scanReceipt(formData);
      setDraft(result);
      toast.success(`Extracted ${result.merchantName} — review and save`);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Receipt scan failed";
      setErrorMsg(msg);
      toast.error(msg);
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

  const formatItemPrice = (minor: number, currency?: string) =>
    formatCurrencyMoney(minor, { currency: currency || "NPR", privacy: isPrivacyMode });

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
            {/* Hidden via sr-only so iOS Safari reliably fires onChange on camera capture / file pick */}
            <input
              type="file"
              accept={ACCEPTED}
              className="sr-only"
              ref={fileInputRef}
              onChange={(e) => {
                const selected = e.target.files?.[0] ?? null;
                e.target.value = "";
                pickFile(selected);
              }}
            />
            {/* Dedicated camera input: opens the rear camera directly on phones */}
            <input
              type="file"
              accept={CAMERA_ACCEPTED}
              capture="environment"
              className="sr-only"
              ref={cameraInputRef}
              onChange={(e) => {
                const selected = e.target.files?.[0] ?? null;
                e.target.value = "";
                pickFile(selected);
              }}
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
            {file ? (
              <p className="text-xs text-muted-foreground mb-4">
                {Math.round(file.size / 1024)} KB • Ready to extract
              </p>
            ) : (
              <p className="text-xs text-muted-foreground mb-6 text-center max-w-[260px]">
                JPG, PNG, WEBP images or PDF invoices — 10 MB max.
              </p>
            )}

            {errorMsg && (
              <div className="text-xs text-destructive bg-destructive/10 border border-destructive/20 rounded-md p-2.5 text-center max-w-[320px] mb-4">
                {errorMsg}
              </div>
            )}

            <div className="flex flex-col sm:flex-row gap-3 w-full sm:w-auto sm:justify-center px-4 sm:px-0">
              <Button
                type="button"
                variant="outline"
                onClick={() => cameraInputRef.current?.click()}
                className="cursor-pointer"
              >
                <Camera size={14} className="mr-2" /> Take Photo
              </Button>
              <Button
                type="button"
                variant="outline"
                onClick={() => fileInputRef.current?.click()}
                className="cursor-pointer w-full sm:w-auto justify-center"
              >
                <RotateCcw size={14} className="mr-2" /> {file ? "Change file" : "Browse Files"}
              </Button>
              <Button
                type="button"
                onClick={analyze}
                disabled={!file || analyzing || isProcessingFile}
                className="bg-primary text-primary-foreground shadow-[0_0_15px_rgba(37,99,255,0.25)] cursor-pointer w-full sm:w-auto justify-center"
              >
                {analyzing || isProcessingFile ? (
                  <Loader2 size={16} className="mr-2 animate-spin" />
                ) : (
                  <ScanLine size={16} className="mr-2" />
                )}
                {analyzing ? "Extracting…" : isProcessingFile ? "Preparing…" : "Extract Details"}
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

            {draft.reconciliationWarning && (
              <div
                role="alert"
                className="text-xs text-amber-900 dark:text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-md p-2.5"
              >
                {draft.reconciliationWarning}
              </div>
            )}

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
                  defaultValue={draft.lineItems.map(li => `${li.name} x${li.qty} (${formatItemPrice(li.price, draft.currency)})`).join(", ")}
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

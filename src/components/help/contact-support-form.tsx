"use client";

import React, { useState, useEffect } from "react";
import {
  Mail,
  Copy,
  Check,
  Send,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Clock,
  ShieldCheck,
  SlidersHorizontal,
  Timer,
} from "lucide-react";
import { toast } from "sonner";

interface ContactSupportFormProps {
  initialSubject?: string;
  user?: {
    id?: string;
    email?: string;
    name?: string;
  } | null;
}

export function ContactSupportForm({ initialSubject = "", user }: ContactSupportFormProps) {
  const [name, setName] = useState(user?.name || "");
  const [email, setEmail] = useState(user?.email || "");
  const [category, setCategory] = useState("transactions");
  const [subject, setSubject] = useState(initialSubject);
  const [description, setDescription] = useState("");
  const [includeDiagnostics, setIncludeDiagnostics] = useState(true);
  const [copiedEmail, setCopiedEmail] = useState(false);

  // Anti-spam honeypot and client mount timestamp
  const [honeypot, setHoneypot] = useState("");
  const [mountedAt] = useState<number>(() => Date.now());

  // Rate limiting countdown timer
  const [retryAfterSeconds, setRetryAfterSeconds] = useState<number | null>(null);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string[]>>({});
  const [successTicket, setSuccessTicket] = useState<{
    referenceId: string;
    message: string;
  } | null>(null);

  // Countdown timer for 429 rate limit
  useEffect(() => {
    if (retryAfterSeconds === null || retryAfterSeconds <= 0) return;

    const timer = setInterval(() => {
      setRetryAfterSeconds((prev) => {
        if (prev === null || prev <= 1) {
          clearInterval(timer);
          setError(null);
          return null;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [retryAfterSeconds]);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText("support@finspace.com");
      setCopiedEmail(true);
      toast.success("Support email copied to clipboard");
      setTimeout(() => setCopiedEmail(false), 2000);
    } catch {
      toast.error("Could not copy email");
    }
  };

  const getClientDiagnostics = () => {
    if (typeof window === "undefined") return undefined;
    return {
      appVersion: "2.1.0",
      userAgent: navigator.userAgent,
      screenResolution: `${window.innerWidth}x${window.innerHeight}`,
      timestamp: new Date().toISOString(),
      theme: document.documentElement.classList.contains("dark") ? "dark" : "light",
      locale: navigator.language,
    };
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setFieldErrors({});

    if (!name.trim()) {
      setError("Please enter your name.");
      return;
    }
    if (!email.trim() || !email.includes("@")) {
      setError("Please enter a valid email address.");
      return;
    }
    if (!subject.trim() || subject.trim().length < 3) {
      setError("Subject must be at least 3 characters long.");
      return;
    }
    if (!description.trim() || description.trim().length < 10) {
      setError("Please describe your issue or inquiry with at least 10 characters.");
      return;
    }

    setLoading(true);

    try {
      const res = await fetch("/api/support", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          email: email.trim(),
          category,
          subject: subject.trim(),
          description: description.trim(),
          website: honeypot, // Silent honeypot trap
          _mountedAt: mountedAt, // Anti-bot submission speed check
          diagnostics: includeDiagnostics ? getClientDiagnostics() : undefined,
        }),
      });

      const data = await res.json();

      if (!res.ok) {
        if (res.status === 429) {
          const retrySec = data.retryAfterSeconds || 60;
          setRetryAfterSeconds(retrySec);
          const minutes = Math.ceil(retrySec / 60);
          const limitMsg =
            data.error ||
            `You've reached the submission limit. Please wait ${minutes} minute${
              minutes === 1 ? "" : "s"
            } before sending another request.`;
          setError(limitMsg);
          toast.error(limitMsg);
          return;
        }

        if (data.details) {
          setFieldErrors(data.details);
        }
        throw new Error(data.error || "Failed to submit request.");
      }

      setSuccessTicket({
        referenceId: data.referenceId,
        message: data.message,
      });
      toast.success(`Support request submitted. Reference: ${data.referenceId}`);
    } catch (err) {
      const msg = err instanceof Error ? err.message : "An unexpected error occurred.";
      setError(msg);
      toast.error(msg);
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setSuccessTicket(null);
    setSubject("");
    setDescription("");
    setError(null);
    setFieldErrors({});
    setRetryAfterSeconds(null);
  };

  return (
    <section id="contact-support" className="scroll-mt-24 space-y-8">
      {/* Section Header */}
      <div className="space-y-2 border-b border-border/60 pb-6">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-medium bg-primary/10 text-primary border border-primary/20">
          <Mail size={12} />
          <span>Concierge Inquiries</span>
        </div>
        <h2 className="text-2xl sm:text-3xl font-serif font-normal tracking-tight text-foreground">
          Contact Concierge Support
        </h2>
        <p className="text-sm text-muted-foreground font-light leading-relaxed max-w-2xl">
          Need personalized help with ledger reconciliations, portfolio math, or account settings? Our team is at your service.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-start">
        {/* Left Column: Context & Expectations */}
        <div className="lg:col-span-5 space-y-6">
          <div className="p-6 rounded-2xl border border-border/80 bg-card/60 backdrop-blur-sm space-y-5">
            <div className="flex items-center gap-3">
              <div className="size-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                <Clock className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-foreground">Rapid Human Response</h3>
                <p className="text-xs text-muted-foreground font-light">We typically respond within 24 hours</p>
              </div>
            </div>

            <p className="text-xs text-muted-foreground font-light leading-relaxed">
              Every inquiry is reviewed directly by our core engineering and product team. No canned robotic responses or dead-end ticket queues.
            </p>

            <div className="pt-3 border-t border-border/60">
              <span className="text-[11px] font-semibold text-muted-foreground uppercase tracking-wider block mb-2">
                Direct Email Channel
              </span>
              <div className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-muted/40 border border-border text-xs">
                <span className="font-mono text-foreground font-medium select-all">support@finspace.com</span>
                <button
                  type="button"
                  onClick={handleCopyEmail}
                  className="min-h-11 min-w-11 px-3 py-2 rounded-lg text-muted-foreground hover:text-foreground hover:bg-background transition-colors flex items-center gap-1 text-[11px] cursor-pointer"
                  title="Copy email address"
                  aria-label="Copy email address"
                >
                  {copiedEmail ? (
                    <>
                      <Check size={14} className="text-emerald-500" />
                      <span className="text-emerald-500 font-medium">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy size={14} />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Issue Resolution Checklist Card */}
          <div className="p-6 rounded-2xl border border-border/80 bg-card/60 space-y-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              What Helps Us Resolve Issues Faster
            </h4>
            <ul className="space-y-3 text-xs text-muted-foreground font-light">
              <li className="flex items-start gap-2.5">
                <div className="size-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                <span>Specify which feature or section you were using (e.g. Budgets, NEPSE Portfolios, Receipt Scan).</span>
              </li>
              <li className="flex items-start gap-2.5">
                <div className="size-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                <span>Mention any error messages or unexpected ledger amounts you observed.</span>
              </li>
              <li className="flex items-start gap-2.5">
                <div className="size-1.5 rounded-full bg-primary mt-1.5 shrink-0" />
                <span>Keep diagnostic telemetry enabled so our engineers see your environment specs.</span>
              </li>
            </ul>

            <div className="pt-2 flex items-center gap-2 text-[11px] text-muted-foreground/80 border-t border-border/40">
              <ShieldCheck size={14} className="text-primary shrink-0" />
              <span>We never ask for your passwords, 2FA tokens, or banking PINs.</span>
            </div>
          </div>
        </div>

        {/* Right Column: Support Form */}
        <div className="lg:col-span-7">
          <div className="p-6 sm:p-8 rounded-2xl border border-border/80 bg-card shadow-sm">
            {successTicket ? (
              <div className="text-center py-8 space-y-5 animate-in fade-in duration-300">
                <div className="size-14 rounded-2xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto border border-emerald-500/20">
                  <CheckCircle2 className="size-7" />
                </div>
                <div className="space-y-2">
                  <span className="text-xs uppercase tracking-widest font-mono text-primary font-semibold">
                    Ticket #{successTicket.referenceId}
                  </span>
                  <h3 className="text-2xl font-serif font-normal text-foreground">
                    Inquiry Received
                  </h3>
                  <p className="text-sm text-muted-foreground font-light max-w-md mx-auto leading-relaxed">
                    {successTicket.message} A confirmation has been sent to your email with your reference ID.
                  </p>
                </div>

                <div className="pt-4 flex flex-col sm:flex-row items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={handleReset}
                    className="px-6 py-2.5 rounded-xl border border-border bg-background hover:bg-muted/50 text-xs font-medium text-foreground transition-colors w-full sm:w-auto cursor-pointer"
                  >
                    Submit Another Request
                  </button>
                  <a
                    href={`mailto:support@finspace.com?subject=Inquiry [${successTicket.referenceId}]`}
                    className="px-6 py-2.5 rounded-xl bg-primary text-primary-foreground hover:bg-primary/90 text-xs font-semibold transition-all hover-lift w-full sm:w-auto text-center cursor-pointer"
                  >
                    Follow up via Email &rarr;
                  </a>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} noValidate className="space-y-5">
                {/* Honeypot anti-spam trap (invisible to human visitors) */}
                <div
                  style={{
                    position: "absolute",
                    overflow: "hidden",
                    clip: "rect(0 0 0 0)",
                    height: "1px",
                    width: "1px",
                    margin: "-1px",
                    padding: 0,
                    border: 0,
                  }}
                  aria-hidden="true"
                >
                  <label htmlFor="support-website">Leave this field blank</label>
                  <input
                    id="support-website"
                    type="text"
                    name="website"
                    tabIndex={-1}
                    autoComplete="off"
                    className="w-px h-px"
                    value={honeypot}
                    onChange={(e) => setHoneypot(e.target.value)}
                  />
                </div>

                {/* Rate Limit Alert Banner */}
                {retryAfterSeconds !== null && retryAfterSeconds > 0 && (
                  <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/20 text-amber-700 dark:text-amber-400 text-xs flex items-start gap-3">
                    <Timer size={18} className="shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <p className="font-semibold">Submission Limit Reached</p>
                      <p className="leading-relaxed">
                        Please wait{" "}
                        <strong>
                          {Math.floor(retryAfterSeconds / 60)}m {retryAfterSeconds % 60}s
                        </strong>{" "}
                        before submitting another inquiry.
                      </p>
                    </div>
                  </div>
                )}

                {error && retryAfterSeconds === null && (
                  <div className="p-3.5 rounded-xl bg-destructive/10 border border-destructive/20 text-destructive text-xs flex items-start gap-2.5">
                    <AlertCircle size={16} className="shrink-0 mt-0.5" />
                    <span className="font-medium">{error}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="support-name" className="text-xs font-medium text-foreground">
                      Your Name <span className="text-destructive">*</span>
                    </label>
                    <input
                      id="support-name"
                      type="text"
                      required
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="e.g. Alex Morgan"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition-all"
                    />
                    {fieldErrors.name && (
                      <p className="text-[11px] text-destructive">{fieldErrors.name[0]}</p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="support-email" className="text-xs font-medium text-foreground">
                      Email Address <span className="text-destructive">*</span>
                    </label>
                    <input
                      id="support-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="alex@example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition-all"
                    />
                    {fieldErrors.email && (
                      <p className="text-[11px] text-destructive">{fieldErrors.email[0]}</p>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div className="space-y-1.5">
                    <label htmlFor="support-category" className="text-xs font-medium text-foreground">
                      Inquiry Topic
                    </label>
                    <select
                      id="support-category"
                      value={category}
                      onChange={(e) => setCategory(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm text-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition-all cursor-pointer"
                    >
                      <option value="transactions">Transactions & Categorization</option>
                      <option value="account">Account Access & Authentication</option>
                      <option value="bug">Technical Bug or Display Issue</option>
                      <option value="feature">Feature Request or Feedback</option>
                      <option value="privacy">Privacy & Data Sovereignty</option>
                      <option value="other">Other Inquiry</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="support-subject" className="text-xs font-medium text-foreground">
                      Subject <span className="text-destructive">*</span>
                    </label>
                    <input
                      id="support-subject"
                      type="text"
                      required
                      value={subject}
                      onChange={(e) => setSubject(e.target.value)}
                      placeholder="Summary of your inquiry"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition-all"
                    />
                    {fieldErrors.subject && (
                      <p className="text-[11px] text-destructive">{fieldErrors.subject[0]}</p>
                    )}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <label htmlFor="support-description" className="text-xs font-medium text-foreground">
                      Detailed Description <span className="text-destructive">*</span>
                    </label>
                    <span className="text-[11px] text-muted-foreground font-mono">
                      {description.length} / 3000
                    </span>
                  </div>
                  <textarea
                    id="support-description"
                    required
                    rows={5}
                    maxLength={3000}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe what occurred, any specific numbers or accounts involved, and the steps to reproduce..."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-border bg-background text-sm text-foreground placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-primary/40 transition-all resize-y min-h-[120px]"
                  />
                  {fieldErrors.description && (
                    <p className="text-[11px] text-destructive">{fieldErrors.description[0]}</p>
                  )}
                </div>

                {/* Diagnostics Toggle */}
                <div className="pt-2 border-t border-border/50">
                  <label className="flex items-start gap-3 cursor-pointer group">
                    <input
                      type="checkbox"
                      checked={includeDiagnostics}
                      onChange={(e) => setIncludeDiagnostics(e.target.checked)}
                      className="mt-1 size-4 rounded border-border text-primary focus:ring-primary/40 cursor-pointer"
                    />
                    <div className="space-y-0.5">
                      <span className="text-xs font-medium text-foreground group-hover:text-primary transition-colors flex items-center gap-1.5">
                        <SlidersHorizontal size={13} />
                        Include non-sensitive technical diagnostics
                      </span>
                      <p className="text-[11px] text-muted-foreground font-light leading-relaxed">
                        Appends your current browser client, app version (v2.1), theme mode, and screen dimensions. Zero ledger or monetary data is included.
                      </p>
                    </div>
                  </label>
                </div>

                {/* Submit Button */}
                <div className="pt-2">
                  <button
                    type="submit"
                    disabled={loading || (retryAfterSeconds !== null && retryAfterSeconds > 0)}
                    className="w-full sm:w-auto min-h-11 px-8 py-3 rounded-xl bg-primary text-primary-foreground font-semibold text-xs uppercase tracking-wider hover:bg-primary/90 transition-all hover-lift shadow-md shadow-primary/20 flex items-center justify-center gap-2 disabled:opacity-50 disabled:pointer-events-none cursor-pointer"
                  >
                    {loading ? (
                      <>
                        <Loader2 size={16} className="animate-spin" />
                        <span>Sending Request...</span>
                      </>
                    ) : retryAfterSeconds !== null && retryAfterSeconds > 0 ? (
                      <>
                        <Timer size={15} />
                        <span>Wait {retryAfterSeconds}s</span>
                      </>
                    ) : (
                      <>
                        <Send size={15} />
                        <span>Submit Support Request</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}

"use client";

import React, { useState, useTransition } from "react";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Shield,
  Lock,
  Eye,
  EyeOff,
  Check,
  UserCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { toast } from "sonner";
import { tutorialSignUp, tutorialSignIn } from "../actions";

interface StepAuthProps {
  currentUser: { id: string; email?: string; name: string } | null;
  onAuthSuccess: (user: any, categories?: any[], currency?: string) => void;
  onNext: () => void;
  onBack: () => void;
}

export function StepAuth({ currentUser, onAuthSuccess, onNext, onBack }: StepAuthProps) {
  const [authMode, setAuthMode] = useState<"signup" | "signin">("signup");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Password requirements calculation
  const hasMinLength = password.length >= 6;
  const hasNumber = /\d/.test(password);
  const passwordsMatch = authMode === "signin" || !confirmPassword || password === confirmPassword;

  // Handle Tutorial Account Creation / Sign In
  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);

    if (authMode === "signup") {
      if (!hasMinLength) {
        setAuthError("Password must be at least 6 characters.");
        return;
      }
      if (password !== confirmPassword) {
        setAuthError("Passwords do not match.");
        return;
      }
    }

    startTransition(async () => {
      const formData = new FormData();
      formData.set("email", email);
      formData.set("password", password);
      if (fullName) formData.set("name", fullName);

      if (authMode === "signup") {
        const res = await tutorialSignUp(formData);
        if (res.error) {
          setAuthError(res.error);
          toast.error(res.error);
        } else {
          onAuthSuccess(res.user, res.categories);
          toast.success("Account created! Default smart categories provisioned.");
          onNext();
        }
      } else {
        const res = await tutorialSignIn(formData);
        if (res.error) {
          setAuthError(res.error);
          toast.error(res.error);
        } else {
          onAuthSuccess(res.user, res.categories, res.currency);
          toast.success("Welcome back! Continuing your tour.");
          onNext();
        }
      }
    });
  };

  return (
    <motion.div
      key="step-3"
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -15 }}
      transition={{ duration: 0.3 }}
      className="space-y-6 max-w-xl mx-auto w-full"
    >
      <div className="text-center space-y-2">
        <div className="text-xs font-semibold tracking-wider uppercase text-primary">
          Step 3 of 5 • Account Creation
        </div>
        <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-foreground">
          {currentUser ? "You're already authenticated!" : "Create your private vault"}
        </h2>
        <p className="text-xs md:text-sm text-muted-foreground max-w-md mx-auto">
          {currentUser
            ? "Your account is linked. Let's proceed to customize your currency and inspect your default categories."
            : "Create your account right here in the tutorial. We'll automatically seed 12 smart categories into your account."}
        </p>
      </div>

      {currentUser ? (
        /* Already Signed In Card */
        <div className="p-6 rounded-2xl border border-border/80 bg-card/60 backdrop-blur-sm text-center space-y-5">
          <div className="w-12 h-12 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center mx-auto">
            <UserCheck className="w-6 h-6" />
          </div>
          <div>
            <h3 className="font-semibold text-base">Active Account Detected</h3>
            <p className="text-xs text-muted-foreground mt-1">
              Signed in as <span className="font-medium text-foreground">{currentUser.email}</span>
            </p>
          </div>
          <div className="p-3.5 rounded-xl bg-primary/5 border border-primary/20 text-xs text-muted-foreground text-left flex items-start gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-primary shrink-0 mt-0.5" />
            <span>
              Smart default categories are ready. Click continue to review your categories and personalize preferences.
            </span>
          </div>
          <div className="flex items-center justify-between pt-2">
            <Button variant="outline" size="sm" onClick={onBack} className="rounded-xl text-xs gap-1.5 cursor-pointer">
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </Button>
            <Button onClick={onNext} size="default" className="rounded-xl text-xs gap-1.5 cursor-pointer">
              <span>Personalize Categories</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Button>
          </div>
        </div>
      ) : (
        /* Auth Form Card */
        <div className="p-6 md:p-8 rounded-2xl border border-border/80 bg-card/60 backdrop-blur-sm space-y-6">
          {/* Mode Selector */}
          <div className="flex items-center justify-center gap-2 p-1 bg-muted/40 rounded-xl max-w-xs mx-auto">
            <button
              type="button"
              onClick={() => {
                setAuthMode("signup");
                setAuthError(null);
              }}
              className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                authMode === "signup"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              New Account
            </button>
            <button
              type="button"
              onClick={() => {
                setAuthMode("signin");
                setAuthError(null);
              }}
              className={`flex-1 py-1.5 rounded-lg text-xs font-medium transition-all cursor-pointer ${
                authMode === "signin"
                  ? "bg-background text-foreground shadow-xs"
                  : "text-muted-foreground hover:text-foreground"
              }`}
            >
              Existing User
            </button>
          </div>

          {authError && (
            <div className="p-3.5 rounded-xl text-xs text-destructive bg-destructive/10 border border-destructive/25 flex items-start gap-2">
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleAuthSubmit} className="space-y-4">
            {authMode === "signup" && (
              <div className="space-y-1.5">
                <label className="text-xs uppercase tracking-wider font-medium text-muted-foreground block">
                  Full Name
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="e.g. Alex Morgan"
                  className="w-full h-11 rounded-xl border border-border/80 bg-background px-3.5 text-xs text-foreground placeholder:text-muted-foreground/60 transition-all focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-wider font-medium text-muted-foreground block">
                Email Address
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@domain.com"
                className="w-full h-11 rounded-xl border border-border/80 bg-background px-3.5 text-xs text-foreground placeholder:text-muted-foreground/60 transition-all focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs uppercase tracking-wider font-medium text-muted-foreground block">
                Password
              </label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full h-11 rounded-xl border border-border/80 bg-background px-3.5 pr-10 text-xs text-foreground placeholder:text-muted-foreground/60 transition-all focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(!showPassword)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            {authMode === "signup" && (
              <>
                <div className="space-y-1.5">
                  <label className="text-xs uppercase tracking-wider font-medium text-muted-foreground block">
                    Confirm Password
                  </label>
                  <input
                    type={showPassword ? "text" : "password"}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Re-enter password"
                    className="w-full h-11 rounded-xl border border-border/80 bg-background px-3.5 text-xs text-foreground placeholder:text-muted-foreground/60 transition-all focus:outline-none focus:border-primary focus:ring-2 focus:ring-primary/20"
                  />
                </div>

                {/* Password Requirement Badges */}
                <div className="flex flex-wrap items-center gap-2 pt-1 text-[11px] text-muted-foreground">
                  <span
                    className={`inline-flex items-center gap-1 ${
                      hasMinLength ? "text-emerald-500 font-medium" : "text-muted-foreground/70"
                    }`}
                  >
                    <Check className="w-3 h-3" /> 6+ characters
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 ${
                      hasNumber ? "text-emerald-500 font-medium" : "text-muted-foreground/70"
                    }`}
                  >
                    <Check className="w-3 h-3" /> includes digit
                  </span>
                  {confirmPassword && (
                    <span
                      className={`inline-flex items-center gap-1 ${
                        passwordsMatch ? "text-emerald-500 font-medium" : "text-destructive font-medium"
                      }`}
                    >
                      <Check className="w-3 h-3" /> {passwordsMatch ? "passwords match" : "mismatch"}
                    </span>
                  )}
                </div>
              </>
            )}

            <div className="pt-2">
              <Button
                type="submit"
                disabled={isPending}
                className="w-full h-11 rounded-xl text-xs font-medium tracking-wide shadow-md shadow-primary/20 hover:shadow-primary/30 cursor-pointer"
              >
                {isPending
                  ? "Securing your vault & seeding categories..."
                  : authMode === "signup"
                  ? "Create Account & Provision Categories"
                  : "Sign In & Continue Tour"}
              </Button>
            </div>
          </form>

          <div className="flex items-center justify-between pt-2 border-t border-border/50">
            <Button variant="outline" size="sm" onClick={onBack} className="rounded-xl text-xs gap-1.5 cursor-pointer">
              <ArrowLeft className="w-3.5 h-3.5" /> Back
            </Button>
            <span className="text-[11px] text-muted-foreground flex items-center gap-1">
              <Shield className="w-3 h-3 text-emerald-500" /> Bank-grade encryption
            </span>
          </div>
        </div>
      )}
    </motion.div>
  );
}

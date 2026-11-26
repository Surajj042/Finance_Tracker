"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { toast } from "sonner";
import {
  tutorialUpdatePreferences,
  tutorialAddCategory,
} from "./actions";
import {
  StepIntro,
  StepTour,
  StepAuth,
  StepPreferences,
  StepCompletion,
} from "./components";

interface WelcomeClientProps {
  initialState: {
    isAuthenticated: boolean;
    user: { id: string; email?: string; name: string } | null;
    categories: any[];
    currency: string;
  };
}

export default function WelcomeClient({ initialState }: WelcomeClientProps) {
  const router = useRouter();
  const [step, setStep] = useState<number>(1);
  const [currentUser, setCurrentUser] = useState<{ id: string; email?: string; name: string } | null>(initialState.user);
  const [categoriesList, setCategoriesList] = useState<any[]>(initialState.categories);
  const [selectedCurrency, setSelectedCurrency] = useState(initialState.currency || "USD");

  // Custom category addition state (Step 4)
  const [newCatName, setNewCatName] = useState("");
  const [newCatType, setNewCatType] = useState<"expense" | "income" | "transfer">("expense");
  const [isAddingCat, setIsAddingCat] = useState(false);

  const totalSteps = 5;

  const nextStep = () => {
    if (step < totalSteps) setStep((s) => s + 1);
  };

  const prevStep = () => {
    if (step > 1) setStep((s) => s - 1);
  };

  // Handle Auth success in Step 3
  const handleAuthSuccess = (
    user: { id: string; email?: string; name: string } | null,
    categories?: any[],
    currency?: string
  ) => {
    if (user) setCurrentUser(user);
    if (categories && categories.length > 0) setCategoriesList(categories);
    if (currency) setSelectedCurrency(currency);
  };

  // Save currency and preferences in Step 4
  const handleCurrencySelect = async (curr: string) => {
    setSelectedCurrency(curr);
    if (currentUser?.id) {
      await tutorialUpdatePreferences({ currency: curr });
      toast.success(`Currency set to ${curr}`);
    }
  };

  // Add custom category in Step 4
  const handleAddCustomCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCatName.trim()) return;

    setIsAddingCat(true);
    const formData = new FormData();
    formData.set("name", newCatName.trim());
    formData.set("type", newCatType);
    formData.set("icon", "Tag");
    formData.set("color", newCatType === "income" ? "#10B981" : newCatType === "transfer" ? "#64748B" : "#2563FF");

    const res = await tutorialAddCategory(formData);
    setIsAddingCat(false);

    if (res.error) {
      toast.error(res.error);
    } else {
      if (res.categories) {
        setCategoriesList(res.categories);
      }
      setNewCatName("");
      toast.success(`Category "${newCatName}" added!`);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col justify-between selection:bg-primary/20 selection:text-primary">
      {/* Top Header */}
      <header className="border-b border-border/60 bg-card/40 backdrop-blur-md sticky top-0 z-40">
        <div className="max-w-6xl mx-auto px-6 h-16 flex items-center justify-between">
          {/* Logo */}
          <Link href="/" className="flex items-center gap-2.5 group">
            <div className="w-8 h-8 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary group-hover:scale-105 transition-transform">
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="flex flex-col">
              <span className="font-semibold text-sm tracking-tight leading-none text-foreground">
                FinSpace
              </span>
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground font-medium mt-0.5">
                Guided Onboarding
              </span>
            </div>
          </Link>

          {/* Stepper Dots & Label */}
          <div className="hidden sm:flex items-center gap-3">
            {[1, 2, 3, 4, 5].map((s) => (
              <button
                key={s}
                onClick={() => {
                  // Allow jumping back to earlier steps or to next step if authorized
                  if (s <= step || (s === 4 && currentUser)) {
                    setStep(s);
                  }
                }}
                disabled={s > step && !(s === 4 && currentUser)}
                className={`flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-medium transition-all ${
                  step === s
                    ? "bg-primary text-primary-foreground shadow-xs"
                    : s < step
                    ? "bg-muted text-foreground/80 hover:bg-muted/80"
                    : "bg-muted/30 text-muted-foreground/50 cursor-not-allowed"
                }`}
              >
                <span>{s}</span>
                <span className="hidden md:inline">
                  {s === 1 && "Discover"}
                  {s === 2 && "Interactive Tour"}
                  {s === 3 && "Account Setup"}
                  {s === 4 && "Categories & Config"}
                  {s === 5 && "Launch"}
                </span>
              </button>
            ))}
          </div>

          {/* Actions & Theme */}
          <div className="flex items-center gap-3">
            <ThemeToggle />
            {currentUser ? (
              <Button
                variant="outline"
                size="sm"
                onClick={() => router.push("/dashboard")}
                className="text-xs rounded-lg"
              >
                Go to Dashboard
              </Button>
            ) : (
              <Link
                href="/login"
                className="text-xs text-muted-foreground hover:text-foreground font-medium transition-colors"
              >
                Sign In
              </Link>
            )}
          </div>
        </div>
      </header>

      {/* Main Content Area */}
      <main className="flex-1 max-w-5xl w-full mx-auto px-4 py-8 md:py-12 flex flex-col justify-center">
        <AnimatePresence mode="wait">
          {step === 1 && (
            <StepIntro
              onNext={nextStep}
              onSkipToAuth={() => setStep(3)}
            />
          )}

          {step === 2 && (
            <StepTour
              onNext={nextStep}
              onBack={prevStep}
            />
          )}

          {step === 3 && (
            <StepAuth
              currentUser={currentUser}
              onAuthSuccess={handleAuthSuccess}
              onNext={nextStep}
              onBack={prevStep}
            />
          )}

          {step === 4 && (
            <StepPreferences
              selectedCurrency={selectedCurrency}
              onCurrencySelect={handleCurrencySelect}
              categoriesList={categoriesList}
              onAddCategory={handleAddCustomCategory}
              newCatName={newCatName}
              setNewCatName={setNewCatName}
              newCatType={newCatType}
              setNewCatType={setNewCatType}
              isAddingCat={isAddingCat}
              onBack={prevStep}
              onNext={nextStep}
            />
          )}

          {step === 5 && (
            <StepCompletion
              categoriesCount={categoriesList.length}
              selectedCurrency={selectedCurrency}
              onLaunch={() => router.push("/dashboard")}
            />
          )}
        </AnimatePresence>
      </main>

      {/* Footer */}
      <footer className="border-t border-border/50 py-4 text-center text-xs text-muted-foreground">
        <div className="max-w-6xl mx-auto px-6 flex flex-col sm:flex-row items-center justify-between gap-2">
          <span>© {new Date().getFullYear()} FinSpace Wealth OS. All rights reserved.</span>
          <div className="flex items-center gap-4">
            <Link href="/help" className="hover:text-foreground transition-colors">
              Help Concierge
            </Link>
            <Link href="/settings/categories" className="hover:text-foreground transition-colors">
              Category Settings
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

"use client";

import React, { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import {
  Sparkles,
  ArrowRight,
  ArrowLeft,
  CheckCircle2,
  Shield,
  Lock,
  Wallet,
  LayoutDashboard,
  Target,
  PieChart,
  Tag,
  Briefcase,
  TrendingUp,
  DollarSign,
  Home,
  Coffee,
  Utensils,
  Car,
  Zap,
  ShoppingBag,
  Film,
  HeartPulse,
  Plus,
  Eye,
  EyeOff,
  Check,
  Globe,
  Coins,
  ChevronRight,
  HelpCircle,
  BarChart3,
  Flame,
  KeyRound,
  UserCheck
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ThemeToggle } from "@/components/theme-toggle";
import { toast } from "sonner";
import {
  tutorialSignUp,
  tutorialSignIn,
  tutorialUpdatePreferences,
  tutorialAddCategory,
} from "./actions";

// Icon mapping helper for categories
const ICON_COMPONENTS: Record<string, React.ElementType> = {
  Briefcase,
  TrendingUp,
  DollarSign,
  Wallet,
  Home,
  Coffee,
  Utensils,
  Car,
  Zap,
  ShoppingBag,
  Film,
  HeartPulse,
  Tag,
};

const POPULAR_CURRENCIES = [
  { code: "USD", symbol: "$", label: "US Dollar", flag: "🇺🇸" },
  { code: "EUR", symbol: "€", label: "Euro", flag: "🇪🇺" },
  { code: "GBP", symbol: "£", label: "British Pound", flag: "🇬🇧" },
  { code: "CAD", symbol: "$", label: "Canadian Dollar", flag: "🇨🇦" },
  { code: "AUD", symbol: "$", label: "Australian Dollar", flag: "🇦🇺" },
  { code: "JPY", symbol: "¥", label: "Japanese Yen", flag: "🇯🇵" },
  { code: "INR", symbol: "₹", label: "Indian Rupee", flag: "🇮🇳" },
  { code: "NPR", symbol: "Rs.", label: "Nepalese Rupee", flag: "🇳🇵" },
  { code: "CHF", symbol: "Fr", label: "Swiss Franc", flag: "🇨🇭" },
  { code: "SGD", symbol: "$", label: "Singapore Dollar", flag: "🇸🇬" },
];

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
  
  // Interactive Tour State (Step 2)
  const [activeTourTab, setActiveTourTab] = useState<"dashboard" | "categories" | "goals" | "security">("dashboard");
  const [tourTimeframe, setTourTimeframe] = useState<"monthly" | "weekly">("monthly");

  // Account creation form state (Step 3)
  const [authMode, setAuthMode] = useState<"signup" | "signin">("signup");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isPending, startTransition] = useTransition();

  // Custom category addition state (Step 4)
  const [newCatName, setNewCatName] = useState("");
  const [newCatType, setNewCatType] = useState<"expense" | "income">("expense");
  const [newCatIcon, setNewCatIcon] = useState("Tag");
  const [isAddingCat, setIsAddingCat] = useState(false);
  const [activeCategoryTab, setActiveCategoryTab] = useState<"all" | "expense" | "income">("all");

  const totalSteps = 5;

  const nextStep = () => {
    if (step < totalSteps) setStep((s) => s + 1);
  };

  const prevStep = () => {
    if (step > 1) setStep((s) => s - 1);
  };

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
          if (res.user) {
            setCurrentUser(res.user);
          }
          if (res.categories && res.categories.length > 0) {
            setCategoriesList(res.categories);
          }
          toast.success("Account created! Default smart categories provisioned.");
          nextStep();
        }
      } else {
        const res = await tutorialSignIn(formData);
        if (res.error) {
          setAuthError(res.error);
          toast.error(res.error);
        } else {
          if (res.user) {
            setCurrentUser(res.user);
          }
          if (res.categories && res.categories.length > 0) {
            setCategoriesList(res.categories);
          }
          if (res.currency) {
            setSelectedCurrency(res.currency);
          }
          toast.success("Welcome back! Continuing your tour.");
          nextStep();
        }
      }
    });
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
    formData.set("icon", newCatIcon);
    formData.set("color", newCatType === "income" ? "#10B981" : "#2563FF");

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
          {/* STEP 1: WELCOME & DISCOVER FINSPACE */}
          {step === 1 && (
            <motion.div
              key="step-1"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.3 }}
              className="space-y-8 max-w-4xl mx-auto"
            >
              {/* Hero Banner */}
              <div className="text-center space-y-4">
                <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold tracking-wider uppercase bg-primary/10 text-primary border border-primary/20">
                  <Sparkles className="w-3.5 h-3.5" />
                  Your Modern Wealth OS
                </div>
                <h1 className="text-3xl md:text-5xl font-semibold tracking-tight text-foreground max-w-2xl mx-auto leading-tight">
                  Welcome to <span className="text-primary">FinSpace</span>. Total clarity over your money.
                </h1>
                <p className="text-muted-foreground text-sm md:text-base max-w-xl mx-auto font-light leading-relaxed">
                  A high-aesthetic command center designed to give you effortless command over your net worth, 
                  smart categories, accounts, and financial milestones.
                </p>
              </div>

              {/* Four Feature Highlight Pillars */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2">
                <div className="p-5 rounded-2xl border border-border/80 bg-card/50 hover:bg-card/80 transition-all hover:border-primary/40 group">
                  <div className="w-10 h-10 rounded-xl bg-blue-500/10 text-blue-500 flex items-center justify-center mb-3.5 group-hover:scale-110 transition-transform">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <h3 className="font-semibold text-base mb-1.5">Multi-Account Aggregation</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Track checking, high-yield savings, credit limits, crypto, and cash in one unified net worth timeline.
                  </p>
                </div>

                <div className="p-5 rounded-2xl border border-border/80 bg-card/50 hover:bg-card/80 transition-all hover:border-emerald-500/40 group">
                  <div className="w-10 h-10 rounded-xl bg-emerald-500/10 text-emerald-500 flex items-center justify-center mb-3.5 group-hover:scale-110 transition-transform">
                    <Tag className="w-5 h-5" />
                  </div>
                  <h3 className="font-semibold text-base mb-1.5">Default Smart Categories</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Zero setup required. 12 pre-loaded smart categories sort your income and expenses the moment you join.
                  </p>
                </div>

                <div className="p-5 rounded-2xl border border-border/80 bg-card/50 hover:bg-card/80 transition-all hover:border-purple-500/40 group">
                  <div className="w-10 h-10 rounded-xl bg-purple-500/10 text-purple-500 flex items-center justify-center mb-3.5 group-hover:scale-110 transition-transform">
                    <LayoutDashboard className="w-5 h-5" />
                  </div>
                  <h3 className="font-semibold text-base mb-1.5">Modular Dynamic Widgets</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Drag, toggle, and personalize your dashboard widgets with donut spending charts and cash flow trends.
                  </p>
                </div>

                <div className="p-5 rounded-2xl border border-border/80 bg-card/50 hover:bg-card/80 transition-all hover:border-amber-500/40 group">
                  <div className="w-10 h-10 rounded-xl bg-amber-500/10 text-amber-500 flex items-center justify-center mb-3.5 group-hover:scale-110 transition-transform">
                    <Target className="w-5 h-5" />
                  </div>
                  <h3 className="font-semibold text-base mb-1.5">Savings Goals & Budgets</h3>
                  <p className="text-xs text-muted-foreground leading-relaxed">
                    Set target deadlines for dream vacations, emergency reserves, or debt payoff with visual milestone rings.
                  </p>
                </div>
              </div>

              {/* Bottom Actions */}
              <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-4">
                <Button
                  onClick={nextStep}
                  size="lg"
                  className="w-full sm:w-auto px-8 h-12 rounded-xl text-sm font-medium tracking-wide shadow-lg shadow-primary/20 hover:shadow-primary/30 gap-2 cursor-pointer"
                >
                  <span>Start the Interactive Tour</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
                <button
                  type="button"
                  onClick={() => setStep(3)}
                  className="text-xs text-muted-foreground hover:text-foreground font-medium py-2 px-4 transition-colors"
                >
                  Skip tour & jump directly to account setup →
                </button>
              </div>
            </motion.div>
          )}

          {/* STEP 2: INTERACTIVE TOUR & TEST DRIVE */}
          {step === 2 && (
            <motion.div
              key="step-2"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.3 }}
              className="space-y-6 max-w-4xl mx-auto"
            >
              <div className="text-center space-y-2">
                <div className="text-xs font-semibold tracking-wider uppercase text-primary">
                  Interactive Preview
                </div>
                <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-foreground">
                  See how FinSpace works in action
                </h2>
                <p className="text-xs md:text-sm text-muted-foreground max-w-lg mx-auto">
                  Click through the interactive capabilities below to explore the dashboard, smart categories, and goals.
                </p>
              </div>

              {/* Interactive Tabs */}
              <div className="flex flex-wrap items-center justify-center gap-2 p-1.5 bg-card/60 border border-border/80 rounded-2xl max-w-xl mx-auto">
                <button
                  type="button"
                  onClick={() => setActiveTourTab("dashboard")}
                  className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
                    activeTourTab === "dashboard"
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                  }`}
                >
                  <LayoutDashboard className="w-3.5 h-3.5" />
                  Command Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTourTab("categories")}
                  className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
                    activeTourTab === "categories"
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                  }`}
                >
                  <Tag className="w-3.5 h-3.5" />
                  Smart Categories
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTourTab("goals")}
                  className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
                    activeTourTab === "goals"
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                  }`}
                >
                  <Target className="w-3.5 h-3.5" />
                  Milestones & Goals
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTourTab("security")}
                  className={`px-3.5 py-2 rounded-xl text-xs font-medium transition-all flex items-center gap-1.5 cursor-pointer ${
                    activeTourTab === "security"
                      ? "bg-primary text-primary-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground hover:bg-muted/40"
                  }`}
                >
                  <Shield className="w-3.5 h-3.5" />
                  Security
                </button>
              </div>

              {/* Tour Tab Content Preview */}
              <div className="p-6 md:p-8 rounded-2xl border border-border/80 bg-card/40 backdrop-blur-sm relative overflow-hidden min-h-[340px] flex flex-col justify-between">
                {activeTourTab === "dashboard" && (
                  <div className="space-y-6 animate-in fade-in-50 duration-300">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-border/50">
                      <div>
                        <div className="text-xs uppercase tracking-wider text-muted-foreground font-medium">
                          Live Financial Metric Demo
                        </div>
                        <div className="text-2xl font-bold text-foreground flex items-baseline gap-2 mt-0.5">
                          <span>$142,850.00</span>
                          <span className="text-xs font-semibold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                            +12.4% this quarter
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 bg-muted/40 p-1 rounded-xl text-xs">
                        <button
                          type="button"
                          onClick={() => setTourTimeframe("monthly")}
                          className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                            tourTimeframe === "monthly" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
                          }`}
                        >
                          Monthly
                        </button>
                        <button
                          type="button"
                          onClick={() => setTourTimeframe("weekly")}
                          className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                            tourTimeframe === "weekly" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
                          }`}
                        >
                          Weekly
                        </button>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      {/* Income Card */}
                      <div className="p-4 rounded-xl border border-border/60 bg-card/60">
                        <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                          <span>Inflow</span>
                          <TrendingUp className="w-4 h-4 text-emerald-500" />
                        </div>
                        <div className="text-lg font-semibold text-emerald-500">
                          +$8,450.00
                        </div>
                        <div className="text-[11px] text-muted-foreground mt-1">Salary & Freelance</div>
                      </div>

                      {/* Outflow Card */}
                      <div className="p-4 rounded-xl border border-border/60 bg-card/60">
                        <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                          <span>Outflow</span>
                          <BarChart3 className="w-4 h-4 text-rose-500" />
                        </div>
                        <div className="text-lg font-semibold text-rose-500">
                          -$3,180.00
                        </div>
                        <div className="text-[11px] text-muted-foreground mt-1">Under 40% threshold</div>
                      </div>

                      {/* Free Cashflow Card */}
                      <div className="p-4 rounded-xl border border-border/60 bg-card/60">
                        <div className="flex items-center justify-between text-xs text-muted-foreground mb-1">
                          <span>Net Cashflow</span>
                          <Sparkles className="w-4 h-4 text-primary" />
                        </div>
                        <div className="text-lg font-semibold text-foreground">
                          +$5,270.00
                        </div>
                        <div className="text-[11px] text-primary mt-1 font-medium">Ready for savings goals</div>
                      </div>
                    </div>

                    <div className="p-3.5 rounded-xl bg-primary/5 border border-primary/20 text-xs text-muted-foreground flex items-center gap-2.5">
                      <Sparkles className="w-4 h-4 text-primary shrink-0" />
                      <span>
                        Widgets on your dashboard can be reordered, hidden, or added in 1 click to match your daily workflow.
                      </span>
                    </div>
                  </div>
                )}

                {activeTourTab === "categories" && (
                  <div className="space-y-4 animate-in fade-in-50 duration-300">
                    <div>
                      <h4 className="text-base font-semibold mb-1">Automatic Category Intelligence</h4>
                      <p className="text-xs text-muted-foreground">
                        Every transaction is paired with a clear, colorful category. Default categories are populated the moment you register!
                      </p>
                    </div>

                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2">
                      <div className="p-3 rounded-xl border border-border/60 bg-card/60 flex items-center gap-2.5">
                        <div className="p-2 rounded-lg bg-emerald-500/10 text-emerald-500">
                          <Briefcase className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-medium">Salary & Wages</div>
                          <div className="text-[10px] text-emerald-500 uppercase tracking-wider font-semibold">Income</div>
                        </div>
                      </div>

                      <div className="p-3 rounded-xl border border-border/60 bg-card/60 flex items-center gap-2.5">
                        <div className="p-2 rounded-lg bg-blue-500/10 text-blue-500">
                          <Home className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-medium">Housing & Rent</div>
                          <div className="text-[10px] text-rose-500 uppercase tracking-wider font-semibold">Expense</div>
                        </div>
                      </div>

                      <div className="p-3 rounded-xl border border-border/60 bg-card/60 flex items-center gap-2.5">
                        <div className="p-2 rounded-lg bg-sky-500/10 text-sky-500">
                          <Coffee className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-medium">Groceries & Food</div>
                          <div className="text-[10px] text-rose-500 uppercase tracking-wider font-semibold">Expense</div>
                        </div>
                      </div>

                      <div className="p-3 rounded-xl border border-border/60 bg-card/60 flex items-center gap-2.5">
                        <div className="p-2 rounded-lg bg-purple-500/10 text-purple-500">
                          <TrendingUp className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-xs font-medium">Investments</div>
                          <div className="text-[10px] text-emerald-500 uppercase tracking-wider font-semibold">Income</div>
                        </div>
                      </div>
                    </div>

                    <div className="p-4 rounded-xl border border-border/60 bg-muted/20 text-xs space-y-1.5">
                      <div className="font-medium text-foreground flex items-center gap-1.5">
                        <CheckCircle2 className="w-3.5 h-3.5 text-primary" />
                        <span>Instant Category Breakdown in Reports</span>
                      </div>
                      <p className="text-muted-foreground text-[11px] leading-relaxed">
                        Donut charts, percentage bars, and spending trends reflect your categories in real-time. You can also customize, rename, or add new categories anytime in your profile.
                      </p>
                    </div>
                  </div>
                )}

                {activeTourTab === "goals" && (
                  <div className="space-y-4 animate-in fade-in-50 duration-300">
                    <div>
                      <h4 className="text-base font-semibold mb-1">Financial Milestones & Savings Goals</h4>
                      <p className="text-xs text-muted-foreground">
                        Transform long-term aspirations into tangible weekly and monthly targets.
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                      {/* Goal 1 */}
                      <div className="p-4 rounded-xl border border-border/60 bg-card/60 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                            <Shield className="w-4 h-4 text-emerald-500" />
                            Emergency Safety Vault
                          </div>
                          <span className="text-[10px] font-semibold text-emerald-500 bg-emerald-500/10 px-2 py-0.5 rounded-full">
                            82% Reached
                          </span>
                        </div>
                        <div className="w-full bg-muted/60 h-2 rounded-full overflow-hidden">
                          <div className="bg-emerald-500 h-full rounded-full w-[82%]" />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span>$12,400 saved</span>
                          <span className="font-medium text-foreground">$15,000 target</span>
                        </div>
                      </div>

                      {/* Goal 2 */}
                      <div className="p-4 rounded-xl border border-border/60 bg-card/60 space-y-3">
                        <div className="flex items-center justify-between">
                          <div className="font-semibold text-xs text-foreground flex items-center gap-1.5">
                            <Flame className="w-4 h-4 text-amber-500" />
                            Summer Alpine Expedition
                          </div>
                          <span className="text-[10px] font-semibold text-amber-500 bg-amber-500/10 px-2 py-0.5 rounded-full">
                            70% Reached
                          </span>
                        </div>
                        <div className="w-full bg-muted/60 h-2 rounded-full overflow-hidden">
                          <div className="bg-amber-500 h-full rounded-full w-[70%]" />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-muted-foreground">
                          <span>$3,500 saved</span>
                          <span className="font-medium text-foreground">$5,000 target</span>
                        </div>
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-card/60 border border-border/60 text-xs text-muted-foreground flex items-center gap-2">
                      <Target className="w-4 h-4 text-primary shrink-0" />
                      <span>Goals automatically calculate estimated completion dates based on your savings pace.</span>
                    </div>
                  </div>
                )}

                {activeTourTab === "security" && (
                  <div className="space-y-4 animate-in fade-in-50 duration-300">
                    <div>
                      <h4 className="text-base font-semibold mb-1">Uncompromising Privacy & Architecture</h4>
                      <p className="text-xs text-muted-foreground">
                        Your finances are nobody else's business. Here is how FinSpace protects your vault:
                      </p>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2">
                      <div className="p-4 rounded-xl border border-border/60 bg-card/60 space-y-1.5">
                        <Lock className="w-5 h-5 text-primary mb-2" />
                        <div className="text-xs font-semibold">Row-Level Security (RLS)</div>
                        <p className="text-[11px] text-muted-foreground">
                          PostgreSQL row-level isolation guarantees only you can query your records.
                        </p>
                      </div>

                      <div className="p-4 rounded-xl border border-border/60 bg-card/60 space-y-1.5">
                        <Shield className="w-5 h-5 text-emerald-500 mb-2" />
                        <div className="text-xs font-semibold">Zero Ads & Tracking</div>
                        <p className="text-[11px] text-muted-foreground">
                          We never monetize or sell your financial habits. Clean, private, respectful.
                        </p>
                      </div>

                      <div className="p-4 rounded-xl border border-border/60 bg-card/60 space-y-1.5">
                        <KeyRound className="w-5 h-5 text-purple-500 mb-2" />
                        <div className="text-xs font-semibold">Encrypted Sessions</div>
                        <p className="text-[11px] text-muted-foreground">
                          Tokens are stored in secure httpOnly server cookies to prevent client-side hijacking.
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Step 2 Bottom Navigation */}
                <div className="pt-6 border-t border-border/50 flex items-center justify-between">
                  <Button
                    variant="outline"
                    onClick={prevStep}
                    size="sm"
                    className="rounded-xl text-xs gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back
                  </Button>

                  <Button
                    onClick={nextStep}
                    size="default"
                    className="rounded-xl text-xs font-medium gap-2 shadow-md shadow-primary/20 hover:shadow-primary/30 cursor-pointer"
                  >
                    <span>Create Your Account</span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </div>
              </div>
            </motion.div>
          )}

          {/* STEP 3: CREATE ACCOUNT (INTEGRATED IN TUTORIAL) */}
          {step === 3 && (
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
                    <Button variant="outline" size="sm" onClick={prevStep} className="rounded-xl text-xs gap-1.5 cursor-pointer">
                      <ArrowLeft className="w-3.5 h-3.5" /> Back
                    </Button>
                    <Button onClick={nextStep} size="default" className="rounded-xl text-xs gap-1.5 cursor-pointer">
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
                    <Button variant="outline" size="sm" onClick={prevStep} className="rounded-xl text-xs gap-1.5 cursor-pointer">
                      <ArrowLeft className="w-3.5 h-3.5" /> Back
                    </Button>
                    <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                      <Shield className="w-3 h-3 text-emerald-500" /> Bank-grade encryption
                    </span>
                  </div>
                </div>
              )}
            </motion.div>
          )}

          {/* STEP 4: PERSONALIZATION & DEFAULT CATEGORIES PREVIEW */}
          {step === 4 && (
            <motion.div
              key="step-4"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              transition={{ duration: 0.3 }}
              className="space-y-6 max-w-4xl mx-auto w-full"
            >
              <div className="text-center space-y-2">
                <div className="text-xs font-semibold tracking-wider uppercase text-primary">
                  Step 4 of 5 • Tailor Preferences
                </div>
                <h2 className="text-2xl md:text-3xl font-semibold tracking-tight text-foreground">
                  Default Categories & Currency
                </h2>
                <p className="text-xs md:text-sm text-muted-foreground max-w-lg mx-auto">
                  We've automatically provisioned default smart categories for your account. You can inspect them, pick your preferred currency, or add custom tags below.
                </p>
              </div>

              {/* Currency Picker */}
              <div className="p-5 rounded-2xl border border-border/80 bg-card/60 backdrop-blur-sm space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Globe className="w-4 h-4 text-primary" />
                    <span className="text-xs font-semibold text-foreground uppercase tracking-wider">
                      Select Base Display Currency
                    </span>
                  </div>
                  <span className="text-xs font-semibold text-primary">
                    Current: {selectedCurrency}
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 pt-1">
                  {POPULAR_CURRENCIES.map((curr) => (
                    <button
                      key={curr.code}
                      type="button"
                      onClick={() => handleCurrencySelect(curr.code)}
                      className={`p-2.5 rounded-xl border text-left transition-all cursor-pointer flex items-center justify-between ${
                        selectedCurrency === curr.code
                          ? "border-primary bg-primary/10 text-primary shadow-xs"
                          : "border-border/60 bg-background/50 hover:border-primary/40 text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-base">{curr.flag}</span>
                        <div>
                          <div className="text-xs font-semibold leading-tight">{curr.code}</div>
                          <div className="text-[10px] opacity-75">{curr.label}</div>
                        </div>
                      </div>
                      <span className="text-xs font-semibold opacity-75">{curr.symbol}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Ready-to-Use Categories Section */}
              <div className="p-5 md:p-6 rounded-2xl border border-border/80 bg-card/60 backdrop-blur-sm space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="font-semibold text-sm flex items-center gap-2">
                      <Tag className="w-4 h-4 text-primary" />
                      <span>Your Pre-Loaded Categories ({categoriesList.length})</span>
                    </h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Ready immediately for transactions, budgets, and spending charts.
                    </p>
                  </div>

                  {/* Filter pill */}
                  <div className="flex items-center gap-1.5 bg-muted/40 p-1 rounded-xl text-xs self-start sm:self-auto">
                    <button
                      type="button"
                      onClick={() => setActiveCategoryTab("all")}
                      className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                        activeCategoryTab === "all" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
                      }`}
                    >
                      All
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveCategoryTab("expense")}
                      className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                        activeCategoryTab === "expense" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
                      }`}
                    >
                      Expenses
                    </button>
                    <button
                      type="button"
                      onClick={() => setActiveCategoryTab("income")}
                      className={`px-2.5 py-1 rounded-lg font-medium transition-colors ${
                        activeCategoryTab === "income" ? "bg-background text-foreground shadow-xs" : "text-muted-foreground"
                      }`}
                    >
                      Income
                    </button>
                  </div>
                </div>

                {/* Categories Grid */}
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 max-h-[260px] overflow-y-auto pr-1">
                  {categoriesList
                    .filter((cat) => {
                      if (activeCategoryTab === "expense") return cat.type === "expense";
                      if (activeCategoryTab === "income") return cat.type === "income";
                      return true;
                    })
                    .map((cat, idx) => {
                      const IconComponent = ICON_COMPONENTS[cat.icon] || Tag;
                      const isIncome = cat.type === "income";

                      return (
                        <div
                          key={cat.id || idx}
                          className="p-3 rounded-xl border border-border/60 bg-background/60 flex items-center justify-between hover:border-border transition-colors"
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                              style={{
                                backgroundColor: `${cat.color || (isIncome ? "#10B981" : "#2563FF")}15`,
                                color: cat.color || (isIncome ? "#10B981" : "#2563FF"),
                              }}
                            >
                              <IconComponent className="w-4 h-4" />
                            </div>
                            <div className="truncate">
                              <div className="text-xs font-medium text-foreground truncate">{cat.name}</div>
                              <div className="text-[10px] text-muted-foreground capitalize">{cat.type}</div>
                            </div>
                          </div>
                          <span
                            className="text-[9px] uppercase tracking-wider font-semibold px-1.5 py-0.5 rounded-full"
                            style={{
                              backgroundColor: `${cat.color || (isIncome ? "#10B981" : "#2563FF")}15`,
                              color: cat.color || (isIncome ? "#10B981" : "#2563FF"),
                            }}
                          >
                            Ready
                          </span>
                        </div>
                      );
                    })}
                </div>

                {/* Inline Add Custom Category */}
                <form
                  onSubmit={handleAddCustomCategory}
                  className="pt-3 border-t border-border/50 flex flex-col sm:flex-row items-center gap-2.5"
                >
                  <input
                    type="text"
                    value={newCatName}
                    onChange={(e) => setNewCatName(e.target.value)}
                    placeholder="Add a custom category (e.g. Pet Care, Gaming)..."
                    className="flex-1 h-10 rounded-xl border border-border/80 bg-background px-3 text-xs text-foreground placeholder:text-muted-foreground/60 transition-all focus:outline-none focus:border-primary w-full"
                  />
                  <div className="flex items-center gap-2 w-full sm:w-auto">
                    <select
                      value={newCatType}
                      onChange={(e) => setNewCatType(e.target.value as any)}
                      className="h-10 rounded-xl border border-border/80 bg-background px-3 text-xs text-foreground focus:outline-none"
                    >
                      <option value="expense">Expense</option>
                      <option value="income">Income</option>
                    </select>
                    <Button
                      type="submit"
                      disabled={isAddingCat || !newCatName.trim()}
                      size="sm"
                      className="h-10 rounded-xl text-xs gap-1.5 shrink-0 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Tag
                    </Button>
                  </div>
                </form>
              </div>

              {/* Bottom Nav */}
              <div className="flex items-center justify-between pt-2">
                <Button variant="outline" size="sm" onClick={prevStep} className="rounded-xl text-xs gap-1.5 cursor-pointer">
                  <ArrowLeft className="w-3.5 h-3.5" /> Back
                </Button>
                <Button onClick={nextStep} size="default" className="rounded-xl text-xs gap-1.5 cursor-pointer">
                  <span>Continue to Final Step</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </Button>
              </div>
            </motion.div>
          )}

          {/* STEP 5: READY FOR LAUNCH & CELEBRATION */}
          {step === 5 && (
            <motion.div
              key="step-5"
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.3 }}
              className="space-y-6 max-w-xl mx-auto w-full text-center"
            >
              <div className="w-16 h-16 rounded-3xl bg-primary/10 border border-primary/20 text-primary flex items-center justify-center mx-auto shadow-xl shadow-primary/20">
                <Sparkles className="w-8 h-8" />
              </div>

              <div className="space-y-2">
                <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-500 border border-emerald-500/20">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  Setup Complete
                </div>
                <h2 className="text-3xl font-bold tracking-tight text-foreground">
                  You're all set! Welcome to FinSpace.
                </h2>
                <p className="text-xs md:text-sm text-muted-foreground max-w-md mx-auto">
                  Your private wealth operating system is primed. Here is a quick snapshot of what is ready:
                </p>
              </div>

              {/* Summary Checklist */}
              <div className="p-5 rounded-2xl border border-border/80 bg-card/60 backdrop-blur-sm text-left space-y-3">
                <div className="flex items-center gap-3 text-xs">
                  <div className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="font-semibold text-foreground">Vault Secured</span>
                    <span className="text-muted-foreground ml-1.5">— Encrypted profile & credentials active.</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <div className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="font-semibold text-foreground">Smart Categories Ready</span>
                    <span className="text-muted-foreground ml-1.5">— {categoriesList.length} categories loaded for instant tagging.</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <div className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="font-semibold text-foreground">Currency Configured</span>
                    <span className="text-muted-foreground ml-1.5">— All balances formatted in {selectedCurrency}.</span>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-xs">
                  <div className="w-6 h-6 rounded-full bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
                    <Check className="w-3.5 h-3.5" />
                  </div>
                  <div>
                    <span className="font-semibold text-foreground">Dashboard Personalized</span>
                    <span className="text-muted-foreground ml-1.5">— Modular layout ready for your first account & transaction.</span>
                  </div>
                </div>
              </div>

              {/* Next Steps Quick Guide */}
              <div className="p-4 rounded-xl border border-border/60 bg-muted/20 text-left text-xs space-y-2">
                <div className="font-semibold text-foreground text-[11px] uppercase tracking-wider">
                  Recommended First 3 Steps:
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-muted-foreground text-[11px]">
                  <div className="p-2 rounded-lg bg-background/50 border border-border/40">
                    <span className="font-medium text-foreground block">1. Add an Account</span>
                    Set up your checking or cash stash.
                  </div>
                  <div className="p-2 rounded-lg bg-background/50 border border-border/40">
                    <span className="font-medium text-foreground block">2. Log First Tx</span>
                    Tap "+ Add Transaction" in the sidebar.
                  </div>
                  <div className="p-2 rounded-lg bg-background/50 border border-border/40">
                    <span className="font-medium text-foreground block">3. Set a Goal</span>
                    Pick a savings milestone to track.
                  </div>
                </div>
              </div>

              {/* Launch CTA */}
              <div className="pt-2">
                <Button
                  onClick={() => router.push("/dashboard")}
                  size="lg"
                  className="w-full h-12 rounded-xl text-sm font-semibold tracking-wide shadow-xl shadow-primary/25 hover:shadow-primary/35 gap-2 cursor-pointer"
                >
                  <span>Launch FinSpace Command Center</span>
                  <ArrowRight className="w-4 h-4" />
                </Button>
              </div>
            </motion.div>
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
            <Link href="/profile/categories" className="hover:text-foreground transition-colors">
              Category Settings
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
}

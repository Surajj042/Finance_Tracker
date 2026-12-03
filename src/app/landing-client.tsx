"use client";

import { useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import {
  motion,
  useScroll,
  useMotionValueEvent,
  useReducedMotion,
  AnimatePresence,
} from "framer-motion";
import {
  ArrowRight,
  ArrowRightLeft,
  ArrowUpRight,
  Calculator,
  Download,
  EyeOff,
  Globe,
  Lock,
  Menu,
  Shield,
  X,
} from "lucide-react";
import { Playfair_Display } from "next/font/google";
import { Button } from "@/components/ui/button";
import { BrandLogo } from "@/components/brand-logo";
import { ThemeToggle } from "@/components/theme-toggle";

const playfair = Playfair_Display({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
});

const WORKSPACE_VIEWS = [
  {
    id: "nepse",
    label: "NEPSE Suite",
    title: "Live Nepal Stock Exchange & portfolio valuation",
    description:
      "Track the NEPSE Composite Index, sector breadth, multiple equity portfolios, weighted average cost basis, and unrealized P&L.",
    lightSrc: "/images/screenshots/investments-light.webp",
    darkSrc: "/images/screenshots/investments-dark.webp",
    alt: "FinSpace NEPSE investments view with composite index, market breadth, and portfolio holdings table",
  },
  {
    id: "budgets",
    label: "Budgets & Cycles",
    title: "Salary-aligned budget cycles and daily pace",
    description:
      "Monitor category envelopes against your real payday cycle with live safe-to-spend daily limits and threshold warnings.",
    lightSrc: "/images/screenshots/budgets-light.webp",
    darkSrc: "/images/screenshots/budgets-dark.webp",
    alt: "FinSpace Budgets screen with overall cycle pace bar and category spending progress bars",
  },
  {
    id: "goals",
    label: "Savings Goals",
    title: "Milestone targets with clear deposit momentum",
    description:
      "Track emergency reserves, down payments, and travel funds with completion rings, remaining targets, and target dates.",
    lightSrc: "/images/screenshots/goals-light.webp",
    darkSrc: "/images/screenshots/goals-dark.webp",
    alt: "FinSpace Savings Goals screen showing target totals and progress rings for individual goals",
  },
  {
    id: "overview",
    label: "Overview",
    title: "Modular 12-column financial cockpit",
    description:
      "Customize KPI cards, 6-month cash flow curves, live NEPSE tickers, category donuts, and recent ledger activity in one view.",
    lightSrc: "/images/screenshots/dashboard-light.webp",
    darkSrc: "/images/screenshots/dashboard-dark.webp",
    alt: "FinSpace Overview dashboard showing balance KPIs, cash flow chart, live NEPSE ticker, and category breakdown",
  },
] as const;

type WorkspaceId = (typeof WORKSPACE_VIEWS)[number]["id"];

function ThemeAwareScreenshot({
  lightSrc,
  darkSrc,
  alt,
  priority = false,
  sizes,
  className = "object-cover object-top",
}: {
  lightSrc: string;
  darkSrc: string;
  alt: string;
  priority?: boolean;
  sizes: string;
  className?: string;
}) {
  return (
    <>
      <Image
        src={lightSrc}
        alt={alt}
        fill
        priority={priority}
        sizes={sizes}
        className={`${className} dark:hidden`}
      />
      <Image
        src={darkSrc}
        alt={alt}
        fill
        loading={priority ? "eager" : "lazy"}
        sizes={sizes}
        className={`${className} hidden dark:block`}
      />
    </>
  );
}

function Navigation() {
  const [scrolled, setScrolled] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const { scrollY } = useScroll();

  useMotionValueEvent(scrollY, "change", (latest) => {
    const next = latest > 24;
    if (next !== scrolled) setScrolled(next);
  });

  return (
    <>
      <header
        className={`fixed top-0 left-0 right-0 z-50 transition-colors duration-300 ${
          scrolled
            ? "bg-background/85 backdrop-blur-md border-b border-border/80"
            : "bg-background/40 backdrop-blur-sm border-b border-transparent"
        }`}
      >
        <div className="max-w-7xl mx-auto px-3 min-[360px]:px-4 sm:px-6 lg:px-10 h-16 md:h-[72px] flex items-center justify-between gap-2 sm:gap-4">
          <div className="flex items-center shrink-0 z-50 min-w-0">
            <BrandLogo className="h-8 min-[360px]:h-9 md:h-10 w-auto" href="/" />
          </div>

          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-4 lg:gap-8 text-sm font-medium text-muted-foreground"
          >
            <Link
              href="#experience"
              className="hover:text-foreground transition-colors whitespace-nowrap"
            >
              Experience
            </Link>
            <Link
              href="#features"
              className="hover:text-foreground transition-colors whitespace-nowrap"
            >
              Capabilities
            </Link>
            <Link
              href="#security"
              className="hover:text-foreground transition-colors whitespace-nowrap"
            >
              Security
            </Link>
            <Link
              href="/help"
              className="hover:text-foreground transition-colors whitespace-nowrap"
            >
              Help
            </Link>
          </nav>

          <div className="hidden md:flex items-center gap-2 lg:gap-3 shrink-0">
            <Link
              href="/login"
              className="px-2.5 lg:px-3 py-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors whitespace-nowrap"
            >
              Log in
            </Link>
            <Link href="/signup">
              <Button className="h-9 lg:h-10 px-4 lg:px-5 rounded-xl bg-foreground text-background hover:bg-foreground/90 text-sm font-medium whitespace-nowrap cursor-pointer transition-transform active:scale-[0.98]">
                Get started
              </Button>
            </Link>
            <ThemeToggle className="text-foreground hover:bg-accent" />
          </div>

          <div className="flex md:hidden items-center gap-1.5 z-50">
            <ThemeToggle className="text-foreground hover:bg-accent" />
            <button
              type="button"
              className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-foreground hover:bg-accent transition-colors"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-label={mobileMenuOpen ? "Close navigation menu" : "Open navigation menu"}
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>
      </header>

      <AnimatePresence>
        {mobileMenuOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.25 }}
            className="fixed inset-0 z-40 bg-background flex flex-col pt-24 pb-8 px-6 md:hidden"
          >
            <nav className="flex flex-col gap-5 text-2xl">
              <a
                href="#experience"
                onClick={() => setMobileMenuOpen(false)}
                className={`${playfair.className} text-foreground py-1`}
              >
                Experience
              </a>
              <a
                href="#features"
                onClick={() => setMobileMenuOpen(false)}
                className={`${playfair.className} text-foreground py-1`}
              >
                Capabilities
              </a>
              <a
                href="#security"
                onClick={() => setMobileMenuOpen(false)}
                className={`${playfair.className} text-foreground py-1`}
              >
                Security
              </a>
              <Link
                href="/help"
                onClick={() => setMobileMenuOpen(false)}
                className={`${playfair.className} text-foreground py-1`}
              >
                Help
              </Link>
              <div className="h-px bg-border my-2" />
              <Link
                href="/login"
                onClick={() => setMobileMenuOpen(false)}
                className="text-base font-medium text-muted-foreground hover:text-foreground py-2"
              >
                Log in
              </Link>
              <Link href="/signup" onClick={() => setMobileMenuOpen(false)}>
                <Button className="w-full h-12 rounded-xl bg-foreground text-background hover:bg-foreground/90 text-sm font-medium whitespace-nowrap">
                  Get started
                </Button>
              </Link>
            </nav>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

function RevealBlock({
  children,
  delay = 0,
  className = "",
}: {
  children: React.ReactNode;
  delay?: number;
  className?: string;
}) {
  const reduceMotion = useReducedMotion();
  const ref = useRef<HTMLDivElement>(null);

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      ref={ref}
      initial={{ opacity: 0, y: 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.05 }}
      transition={{ duration: 0.45, delay, ease: [0.16, 1, 0.3, 1] }}
      className={className}
    >
      {children}
    </motion.div>
  );
}

export default function LandingPageClient() {
  const reduceMotion = useReducedMotion();
  const [activeWorkspace, setActiveWorkspace] = useState<WorkspaceId>("nepse");

  const currentView =
    WORKSPACE_VIEWS.find((v) => v.id === activeWorkspace) ?? WORKSPACE_VIEWS[0];

  return (
    <main className="min-h-[100dvh] bg-background text-foreground selection:bg-primary/20 overflow-x-hidden">
      <Navigation />

      {/* 1. Asymmetric Split Hero with Real FinSpace App Screenshot */}
      <section className="relative min-h-[100dvh] flex items-center pt-24 pb-14 lg:pt-24 lg:pb-16">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute top-16 right-[8%] w-[36rem] h-[28rem] rounded-full bg-primary/[0.08] dark:bg-primary/[0.14] blur-[110px]"
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10 w-full relative z-10">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 18 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-5 space-y-6"
            >
              <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
                Personal Wealth &amp; NEPSE Intelligence
              </p>

              <h1
                className={`${playfair.className} text-4xl sm:text-5xl xl:text-[3.5rem] font-normal tracking-tight leading-[1.08] text-foreground`}
              >
                Wealth clarity,
                <br />
                without the noise.
              </h1>

              <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-md">
                Track accounts, run custom budget cycles, monitor live NEPSE
                portfolios, and turn financial plans into steady progress.
              </p>

              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Link href="/signup">
                  <Button className="h-12 px-6 rounded-xl bg-foreground text-background hover:bg-foreground/90 text-sm font-medium whitespace-nowrap inline-flex items-center gap-2 cursor-pointer transition-transform active:scale-[0.98]">
                    <span>Get started</span>
                    <ArrowRight className="w-4 h-4" />
                  </Button>
                </Link>
                <Link href="#experience">
                  <Button
                    variant="outline"
                    className="h-12 px-6 rounded-xl border-border bg-card/60 hover:bg-card text-foreground text-sm font-medium whitespace-nowrap cursor-pointer transition-transform active:scale-[0.98]"
                  >
                    Explore workspace
                  </Button>
                </Link>
              </div>
            </motion.div>

            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 24 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-7"
            >
              <div className="rounded-2xl border border-border bg-card p-1.5 sm:p-2.5 shadow-[0_24px_70px_-24px_rgba(23,25,30,0.18)] dark:shadow-[0_28px_80px_-24px_rgba(0,0,0,0.85)]">
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-border/60 bg-background">
                  <ThemeAwareScreenshot
                    lightSrc="/images/screenshots/dashboard-light.webp"
                    darkSrc="/images/screenshots/dashboard-dark.webp"
                    alt="FinSpace Overview workspace with net worth KPIs, cash flow curve, live NEPSE ticker, and category breakdown"
                    priority
                    sizes="(max-width: 1024px) 100vw, 58vw"
                  />
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* 2. Interactive Workspace Tour (Tabbed Real Screenshots) */}
      <section
        id="experience"
        className="scroll-mt-20 py-20 md:py-28 border-t border-border/70 bg-secondary/25 dark:bg-card/20"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10">
          <RevealBlock className="max-w-2xl mx-auto text-center space-y-4 mb-10 md:mb-12">
            <h2
              className={`${playfair.className} text-3xl sm:text-4xl md:text-5xl font-normal tracking-tight leading-[1.12] text-foreground`}
            >
              Every corner of your finances, in one calm space.
            </h2>
            <p className="text-base sm:text-lg text-muted-foreground leading-relaxed">
              Switch through FinSpace screens to see how daily cash flow,
              NEPSE holdings, budgets, and goals stay connected.
            </p>
          </RevealBlock>

          <div className="flex justify-center mb-8">
            <div
              role="tablist"
              aria-label="FinSpace workspace views"
              className="inline-flex flex-wrap justify-center gap-1 p-1.5 rounded-2xl border border-border bg-card/80 shadow-xs"
            >
              {WORKSPACE_VIEWS.map((view) => {
                const isActive = view.id === activeWorkspace;
                return (
                  <button
                    key={view.id}
                    type="button"
                    role="tab"
                    aria-selected={isActive}
                    onClick={() => setActiveWorkspace(view.id)}
                    className={`relative px-4 py-2 rounded-xl text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      isActive
                        ? "text-foreground"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {isActive && (
                      <motion.span
                        layoutId="activeWorkspaceTab"
                        transition={
                          reduceMotion
                            ? { duration: 0 }
                            : { type: "spring", stiffness: 320, damping: 28 }
                        }
                        className="absolute inset-0 rounded-xl bg-secondary dark:bg-secondary/90 border border-border/80 -z-0"
                      />
                    )}
                    <span className="relative z-10">{view.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="max-w-6xl mx-auto">
            <div className="rounded-2xl border border-border bg-card p-1.5 sm:p-2.5 shadow-[0_20px_60px_-24px_rgba(23,25,30,0.14)] dark:shadow-[0_24px_70px_-24px_rgba(0,0,0,0.8)]">
              <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-border/60 bg-background">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={currentView.id}
                    initial={reduceMotion ? false : { opacity: 0 }}
                    animate={{ opacity: 1 }}
                    exit={reduceMotion ? undefined : { opacity: 0 }}
                    transition={{ duration: 0.25 }}
                    className="absolute inset-0"
                  >
                    <ThemeAwareScreenshot
                      lightSrc={currentView.lightSrc}
                      darkSrc={currentView.darkSrc}
                      alt={currentView.alt}
                      sizes="(max-width: 1280px) 100vw, 1152px"
                    />
                  </motion.div>
                </AnimatePresence>
              </div>
            </div>

            <div className="mt-6 flex flex-col sm:flex-row sm:items-baseline sm:justify-between gap-2 px-1">
              <h3 className="text-base sm:text-lg font-medium text-foreground">
                {currentView.title}
              </h3>
              <p className="text-sm text-muted-foreground max-w-xl">
                {currentView.description}
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Asymmetric Bento Grid: Core Capabilities + Real Product Screens */}
      <section id="features" className="scroll-mt-20 py-20 md:py-28 border-t border-border/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10">
          <RevealBlock className="max-w-2xl mb-12 md:mb-16 space-y-4">
            <h2
              className={`${playfair.className} text-3xl sm:text-4xl md:text-5xl font-normal tracking-tight leading-[1.12] text-foreground`}
            >
              Built for precision, speed, and real life.
            </h2>
            <p className="text-base sm:text-lg text-muted-foreground leading-relaxed">
              Every surface combines editorial restraint with institutional
              accounting rules and AI-assisted insights.
            </p>
          </RevealBlock>

          <div className="grid grid-cols-1 md:grid-cols-12 gap-6">
            {/* Bento Cell 1 (7 cols): Transactions + Quick Add + Anomaly Alerts */}
            <RevealBlock className="md:col-span-7">
              <div className="h-full rounded-2xl border border-border bg-card p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-2 max-w-lg">
                  <h3 className="text-xl font-medium tracking-tight text-foreground">
                    Transactions, Quick Add &amp; Receipt Scan
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Enter expenses in natural language, scan bills into
                    reviewable drafts, link double-entry transfers, and surface
                    flagged charges automatically.
                  </p>
                </div>
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-border/80 bg-background">
                  <ThemeAwareScreenshot
                    lightSrc="/images/screenshots/transactions-light.webp"
                    darkSrc="/images/screenshots/transactions-dark.webp"
                    alt="FinSpace Transactions ledger with Quick Add, Scan Bill, and anomaly warning indicators"
                    sizes="(max-width: 768px) 100vw, 58vw"
                  />
                </div>
              </div>
            </RevealBlock>

            {/* Bento Cell 2 (5 cols): Accounting Engine */}
            <RevealBlock delay={0.08} className="md:col-span-5">
              <div className="h-full rounded-2xl border border-border bg-secondary/45 dark:bg-card/85 p-6 sm:p-8 flex flex-col justify-between gap-8 relative overflow-hidden">
                <div
                  aria-hidden="true"
                  className="pointer-events-none -top-16 -right-16 absolute w-56 h-56 rounded-full bg-primary/[0.08] blur-2xl"
                />
                <div className="space-y-2 relative z-10">
                  <h3 className="text-xl font-medium tracking-tight text-foreground">
                    Deterministic Ledger Math
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Designed so account balances, transfers, and portfolio cost
                    basis never drift by a single cent or paisa.
                  </p>
                </div>

                <div className="space-y-5 relative z-10">
                  <div className="flex items-start gap-3.5 pt-4 border-t border-border/70">
                    <Calculator
                      className="w-5 h-5 text-primary shrink-0 mt-0.5"
                      strokeWidth={1.6}
                    />
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        Integer minor-unit precision
                      </p>
                      <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">
                        All amounts compute in integer cents and paisa to avoid
                        floating-point rounding errors.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5 pt-4 border-t border-border/70">
                    <ArrowRightLeft
                      className="w-5 h-5 text-primary shrink-0 mt-0.5"
                      strokeWidth={1.6}
                    />
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        Atomic double-entry transfers
                      </p>
                      <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">
                        Moving money between accounts updates both legs inside a
                        single database transaction.
                      </p>
                    </div>
                  </div>

                  <div className="flex items-start gap-3.5 pt-4 border-t border-border/70">
                    <Globe
                      className="w-5 h-5 text-primary shrink-0 mt-0.5"
                      strokeWidth={1.6}
                    />
                    <div>
                      <p className="text-sm font-medium text-foreground">
                        Global &amp; Lakh/Crore formatting
                      </p>
                      <p className="text-xs text-muted-foreground leading-relaxed mt-0.5">
                        Configure USD, NPR, EUR, or GBP with US, European, or
                        Indian/Nepali number grouping.
                      </p>
                    </div>
                  </div>
                </div>
              </div>
            </RevealBlock>

            {/* Bento Cell 3 (5 cols): Dual Theme + Privacy Mask */}
            <RevealBlock delay={0.12} className="md:col-span-5">
              <div className="h-full rounded-2xl border border-border bg-secondary/45 dark:bg-card/85 p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-2">
                  <h3 className="text-xl font-medium tracking-tight text-foreground">
                    Light Linen, Dark Obsidian &amp; Privacy Mode
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Work in warm editorial paper by day or obsidian slate at
                    night, and mask every balance or chart with one tap.
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="rounded-xl border border-border/80 bg-background overflow-hidden">
                    <div className="relative aspect-[16/10] w-full">
                      <Image
                        src="/images/screenshots/budgets-light.webp"
                        alt="FinSpace Budgets in Light Linen theme"
                        fill
                        sizes="(max-width: 768px) 50vw, 20vw"
                        className="object-cover object-top"
                      />
                    </div>
                    <p className="px-3 py-2 text-xs font-medium text-foreground border-t border-border/60">
                      Editorial Light
                    </p>
                  </div>
                  <div className="rounded-xl border border-border/80 bg-[#080A0F] overflow-hidden">
                    <div className="relative aspect-[16/10] w-full">
                      <Image
                        src="/images/screenshots/budgets-dark.webp"
                        alt="FinSpace Budgets in Dark Obsidian theme"
                        fill
                        sizes="(max-width: 768px) 50vw, 20vw"
                        className="object-cover object-top"
                      />
                    </div>
                    <p className="px-3 py-2 text-xs font-medium text-[#F5F5F2] border-t border-white/10">
                      Dark Obsidian
                    </p>
                  </div>
                </div>
              </div>
            </RevealBlock>

            {/* Bento Cell 4 (7 cols): Analytics & AI Intelligence */}
            <RevealBlock delay={0.16} className="md:col-span-7">
              <div className="h-full rounded-2xl border border-border bg-card p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-2 max-w-lg">
                  <h3 className="text-xl font-medium tracking-tight text-foreground">
                    Analytics, Forecasts &amp; AI Finance Assistant
                  </h3>
                  <p className="text-sm text-muted-foreground leading-relaxed">
                    Inspect 12-month net worth curves, savings velocity,
                    quantitative expense projections, and chat with your own
                    verified ledger history.
                  </p>
                </div>
                <div className="relative aspect-[16/10] w-full overflow-hidden rounded-xl border border-border/80 bg-background">
                  <ThemeAwareScreenshot
                    lightSrc="/images/screenshots/reports-light.webp"
                    darkSrc="/images/screenshots/reports-dark.webp"
                    alt="FinSpace Financial Reports showing net income, savings rate, financial intelligence insights, and income vs expenses chart"
                    sizes="(max-width: 768px) 100vw, 58vw"
                  />
                </div>
              </div>
            </RevealBlock>
          </div>
        </div>
      </section>

      {/* 4. Security & Data Sovereignty (Editorial Hairline Columns) */}
      <section
        id="security"
        className="scroll-mt-20 py-20 md:py-28 border-t border-border/70 bg-secondary/25 dark:bg-card/20"
      >
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10">
          <RevealBlock className="max-w-2xl mb-14 md:mb-16 space-y-4">
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
              Privacy &amp; Data Sovereignty
            </p>
            <h2
              className={`${playfair.className} text-3xl sm:text-4xl md:text-5xl font-normal tracking-tight leading-[1.12] text-foreground`}
            >
              Your finances are personal.
              <br />
              Your architecture reflects it.
            </h2>
            <p className="text-base sm:text-lg text-muted-foreground leading-relaxed">
              Clarity starts with knowing who controls your records. FinSpace is
              built around tenant isolation, clear defaults, and portable
              exports.
            </p>
          </RevealBlock>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-10 lg:gap-14">
            <RevealBlock delay={0.05}>
              <div className="border-t border-border pt-7 space-y-3">
                <Shield className="w-5 h-5 text-primary" strokeWidth={1.6} />
                <h3 className="text-lg font-medium text-foreground">
                  Tenant isolation &amp; RLS
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Every query and PostgreSQL table enforces strict per-user
                  ownership with Row Level Security and verified session tokens.
                </p>
              </div>
            </RevealBlock>

            <RevealBlock delay={0.1}>
              <div className="border-t border-border pt-7 space-y-3">
                <EyeOff className="w-5 h-5 text-primary" strokeWidth={1.6} />
                <h3 className="text-lg font-medium text-foreground">
                  Instant Privacy Mode
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Mask balances, blur charts, and redact monetary text across
                  the interface whenever you open FinSpace in public.
                </p>
              </div>
            </RevealBlock>

            <RevealBlock delay={0.15}>
              <div className="border-t border-border pt-7 space-y-3">
                <Download className="w-5 h-5 text-primary" strokeWidth={1.6} />
                <h3 className="text-lg font-medium text-foreground">
                  Full data portability
                </h3>
                <p className="text-sm text-muted-foreground leading-relaxed">
                  Download sanitized RFC-4180 CSV transaction ledgers or a
                  complete JSON archive of your accounts, budgets, and goals.
                </p>
                <Link
                  href="/privacy"
                  className="inline-flex items-center gap-1 text-xs font-medium uppercase tracking-wider text-primary hover:underline pt-1"
                >
                  <span>Read Privacy Policy</span>
                  <ArrowUpRight className="w-3.5 h-3.5" />
                </Link>
              </div>
            </RevealBlock>
          </div>
        </div>
      </section>

      {/* 5. Closing Architectural CTA */}
      <section className="py-20 md:py-28 border-t border-border/70">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10">
          <RevealBlock>
            <div className="relative overflow-hidden rounded-3xl border border-border bg-card p-8 sm:p-12 md:p-16">
              <div
                aria-hidden="true"
                className="pointer-events-none hidden dark:block absolute inset-0 opacity-20"
              >
                <Image
                  src="/images/cta-cinematic.jpg"
                  alt=""
                  fill
                  sizes="100vw"
                  className="object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-r from-card via-card/90 to-card/60" />
              </div>
              <div
                aria-hidden="true"
                className="pointer-events-none absolute -bottom-24 -right-24 w-96 h-96 rounded-full bg-primary/[0.08] dark:bg-primary/[0.14] blur-[90px]"
              />

              <div className="relative z-10 max-w-2xl space-y-6">
                <div className="inline-flex items-center gap-2 text-xs font-medium text-muted-foreground">
                  <Lock className="w-3.5 h-3.5 text-primary" />
                  <span>Private workspace, ready in minutes</span>
                </div>
                <h2
                  className={`${playfair.className} text-3xl sm:text-5xl font-normal tracking-tight leading-[1.1] text-foreground`}
                >
                  Bring calm clarity to your next financial chapter.
                </h2>
                <p className="text-base sm:text-lg text-muted-foreground leading-relaxed max-w-lg">
                  Set up your accounts, tailor your dashboard widgets, and track
                  every budget cycle and NEPSE holding in one place.
                </p>
                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <Link href="/signup">
                    <Button className="h-12 px-7 rounded-xl bg-foreground text-background hover:bg-foreground/90 text-sm font-medium whitespace-nowrap inline-flex items-center gap-2 cursor-pointer transition-transform active:scale-[0.98]">
                      <span>Get started</span>
                      <ArrowRight className="w-4 h-4" />
                    </Button>
                  </Link>
                  <Link
                    href="/login"
                    className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors px-2 py-2 whitespace-nowrap"
                  >
                    Log in to existing account
                  </Link>
                </div>
              </div>
            </div>
          </RevealBlock>
        </div>
      </section>

      {/* 6. Footer */}
      <footer className="border-t border-border/70 py-16 bg-background">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-10 lg:gap-16 mb-14">
            <div className="md:col-span-2 space-y-4">
              <BrandLogo className="h-10 w-auto" href="/" />
              <p className="text-sm text-muted-foreground max-w-sm leading-relaxed">
                Personal wealth, cash-flow intelligence, custom budget cycles,
                and NEPSE portfolio tracking designed for lasting clarity.
              </p>
            </div>

            <div>
              <h3 className="font-medium mb-4 text-xs uppercase tracking-widest text-foreground">
                Platform
              </h3>
              <ul className="space-y-3 text-sm text-muted-foreground">
                <li>
                  <Link
                    href="#experience"
                    className="hover:text-foreground transition-colors"
                  >
                    Experience
                  </Link>
                </li>
                <li>
                  <Link
                    href="#features"
                    className="hover:text-foreground transition-colors"
                  >
                    Capabilities
                  </Link>
                </li>
                <li>
                  <Link
                    href="#security"
                    className="hover:text-foreground transition-colors"
                  >
                    Security
                  </Link>
                </li>
                <li>
                  <Link
                    href="/help"
                    className="hover:text-foreground transition-colors"
                  >
                    Help &amp; Support
                  </Link>
                </li>
                <li>
                  <Link
                    href="/login"
                    className="hover:text-foreground transition-colors"
                  >
                    Log in
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="font-medium mb-4 text-xs uppercase tracking-widest text-foreground">
                Legal &amp; Access
              </h3>
              <ul className="space-y-3 text-sm text-muted-foreground">
                <li>
                  <Link
                    href="/signup"
                    className="hover:text-foreground transition-colors"
                  >
                    Get started
                  </Link>
                </li>
                <li>
                  <Link
                    href="/privacy"
                    className="hover:text-foreground transition-colors"
                  >
                    Privacy Policy
                  </Link>
                </li>
                <li>
                  <Link
                    href="/terms"
                    className="hover:text-foreground transition-colors"
                  >
                    Terms of Service
                  </Link>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-8 border-t border-border/60 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-muted-foreground">
            <p>© 2026 FinSpace. All rights reserved.</p>
            <p>Personal Wealth, Cash Flow &amp; NEPSE Intelligence</p>
          </div>
        </div>
      </footer>
    </main>
  );
}

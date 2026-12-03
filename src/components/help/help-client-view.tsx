"use client";

import React, { useState, useRef, useEffect, useMemo } from "react";
import Link from "next/link";
import {
  HELP_CATEGORIES,
  FAQS,
  QUICK_GUIDES,
  QuickGuide,
} from "@/lib/data/help-content";
import { FaqAccordion } from "./faq-accordion";
import { QuickGuidesDialog } from "./quick-guides-dialog";
import { ContactSupportForm } from "./contact-support-form";
import {
  Search,
  X,
  Compass,
  ArrowRightLeft,
  Target,
  TrendingUp,
  Sparkles,
  Shield,
  Clock,
  BookOpen,
  ArrowRight,
  LifeBuoy,
  FileQuestion,
  ShieldCheck,
  Settings,
} from "lucide-react";

interface HelpClientViewProps {
  user?: {
    id?: string;
    email?: string;
    name?: string;
  } | null;
}

export function HelpClientView({ user }: HelpClientViewProps) {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [activeGuide, setActiveGuide] = useState<QuickGuide | null>(null);
  const [contactSubject, setContactSubject] = useState("");

  const searchInputRef = useRef<HTMLInputElement>(null);
  const faqSectionRef = useRef<HTMLDivElement>(null);

  // Keyboard shortcut: '/' focuses search input
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (
        e.key === "/" &&
        !["INPUT", "TEXTAREA", "SELECT"].includes(
          (e.target as HTMLElement)?.tagName || ""
        )
      ) {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
      if (e.key === "Escape" && document.activeElement === searchInputRef.current) {
        setSearchQuery("");
        searchInputRef.current?.blur();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, []);

  // Filter FAQs based on query and category
  const filteredFaqs = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    return FAQS.filter((faq) => {
      // Category filter
      if (selectedCategory !== "all" && faq.categoryId !== selectedCategory) {
        return false;
      }

      // Search filter
      if (!query) return true;

      const matchesQuestion = faq.question.toLowerCase().includes(query);
      const matchesAnswer = faq.answer.toLowerCase().includes(query);
      const matchesTags = faq.tags.some((tag) => tag.toLowerCase().includes(query));

      return matchesQuestion || matchesAnswer || matchesTags;
    });
  }, [searchQuery, selectedCategory]);

  // Filter Quick Guides for search
  const filteredGuides = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    if (!query) return QUICK_GUIDES;

    return QUICK_GUIDES.filter((guide) => {
      const matchesTitle = guide.title.toLowerCase().includes(query);
      const matchesSummary = guide.summary.toLowerCase().includes(query);
      const matchesSteps = guide.steps.some(
        (s) =>
          s.title.toLowerCase().includes(query) ||
          s.detail.toLowerCase().includes(query)
      );
      return matchesTitle || matchesSummary || matchesSteps;
    });
  }, [searchQuery]);

  const handleSelectCategory = (categoryId: string) => {
    setSelectedCategory(categoryId);
    // Smooth scroll down to FAQ section
    if (faqSectionRef.current) {
      faqSectionRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const handleClearSearch = () => {
    setSearchQuery("");
    searchInputRef.current?.focus();
  };

  const handlePrefillContact = (subject: string) => {
    setContactSubject(subject);
    const el = document.getElementById("contact-support");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  const getCategoryIcon = (iconName: string) => {
    switch (iconName) {
      case "Compass":
        return <Compass className="w-5 h-5 text-primary" />;
      case "ArrowRightLeft":
        return <ArrowRightLeft className="w-5 h-5 text-primary" />;
      case "Target":
        return <Target className="w-5 h-5 text-primary" />;
      case "TrendingUp":
        return <TrendingUp className="w-5 h-5 text-primary" />;
      case "Sparkles":
        return <Sparkles className="w-5 h-5 text-primary" />;
      case "Shield":
        return <Shield className="w-5 h-5 text-primary" />;
      default:
        return <LifeBuoy className="w-5 h-5 text-primary" />;
    }
  };

  return (
    <div className="space-y-16 sm:space-y-24">
      {/* 1. Calm Hero Header & Instant Live Search */}
      <section className="text-center space-y-6 max-w-3xl mx-auto pt-6 sm:pt-10">
        <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-medium bg-primary/10 text-primary border border-primary/20">
          <LifeBuoy size={13} />
          <span>FinSpace Concierge & Knowledge Base</span>
        </div>

        <h1 className="text-3xl sm:text-5xl font-serif font-normal tracking-tight text-foreground">
          Help & Support
        </h1>

        <p className="text-sm sm:text-base text-muted-foreground font-light leading-relaxed max-w-xl mx-auto">
          Find clear answers, explore step-by-step guides, or reach out directly when you need a hand with your accounts or ledger.
        </p>

        {/* Live Search Input */}
        <div className="pt-2 max-w-xl mx-auto relative">
          <div className="relative flex items-center">
            <Search
              size={18}
              className="absolute left-4 text-muted-foreground pointer-events-none"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search questions, ledger math, NEPSE, guides, or privacy..."
              className="w-full pl-11 pr-24 py-3.5 sm:py-4 rounded-2xl border border-border/80 bg-card text-foreground placeholder:text-muted-foreground text-sm shadow-sm focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary transition-all"
              aria-label="Search help articles and FAQs"
            />
            <div className="absolute right-3.5 flex items-center gap-2">
              {searchQuery ? (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  className="p-1 rounded-full text-muted-foreground hover:text-foreground hover:bg-muted transition-colors cursor-pointer"
                  title="Clear search"
                  aria-label="Clear search"
                >
                  <X size={15} />
                </button>
              ) : (
                <kbd className="hidden sm:inline-flex items-center gap-0.5 px-2 py-0.5 text-[10px] font-mono text-muted-foreground bg-muted/60 border border-border rounded-md pointer-events-none">
                  /
                </kbd>
              )}
            </div>
          </div>

          {/* Search Result Counter or Notice */}
          {searchQuery && (
            <div className="mt-3 flex items-center justify-between text-xs text-muted-foreground px-2">
              <span>
                Found <strong className="text-foreground">{filteredFaqs.length}</strong> matching FAQ{filteredFaqs.length === 1 ? "" : "s"}
                {filteredGuides.length > 0 && ` and ${filteredGuides.length} guide${filteredGuides.length === 1 ? "" : "s"}`}
              </span>
              <button
                type="button"
                onClick={handleClearSearch}
                className="text-primary hover:underline font-medium text-xs cursor-pointer"
              >
                Reset search
              </button>
            </div>
          )}
        </div>
      </section>

      {/* 2. Quick-Access Topic Categories (Bento Grid) */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-border/60 pb-4">
          <div>
            <span className="text-xs font-semibold text-primary uppercase tracking-wider block font-mono">
              Explore by Topic
            </span>
            <h2 className="text-xl sm:text-2xl font-serif font-normal text-foreground mt-1">
              Knowledge Categories
            </h2>
          </div>
          <span className="text-xs text-muted-foreground font-light">
            Select a topic to filter Q&As below
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {HELP_CATEGORIES.map((category) => {
            const isSelected = selectedCategory === category.id;
            const faqCount = FAQS.filter((f) => f.categoryId === category.id).length;

            return (
              <button
                key={category.id}
                type="button"
                onClick={() => handleSelectCategory(category.id)}
                className={`text-left p-5 sm:p-6 rounded-2xl border transition-all duration-200 cursor-pointer flex flex-col justify-between group ${
                  isSelected
                    ? "border-primary bg-primary/5 ring-1 ring-primary/30 shadow-sm"
                    : "border-border/80 bg-card/60 hover:bg-card hover:border-border hover:shadow-sm"
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="size-10 rounded-xl bg-primary/10 flex items-center justify-center transition-transform group-hover:scale-105">
                      {getCategoryIcon(category.iconName)}
                    </div>
                    {category.badge && (
                      <span className="text-[10px] uppercase font-mono font-semibold tracking-wider px-2 py-0.5 rounded-full bg-muted/60 text-muted-foreground">
                        {category.badge}
                      </span>
                    )}
                  </div>
                  <div>
                    <h3 className="text-base font-medium text-foreground tracking-tight group-hover:text-primary transition-colors">
                      {category.label}
                    </h3>
                    <p className="text-xs text-muted-foreground font-light mt-1.5 leading-relaxed">
                      {category.description}
                    </p>
                  </div>
                </div>

                <div className="pt-4 mt-2 border-t border-border/40 flex items-center justify-between text-xs text-muted-foreground group-hover:text-foreground transition-colors">
                  <span>{faqCount} Articles</span>
                  <span className="text-primary font-medium flex items-center gap-1 group-hover:translate-x-0.5 transition-transform text-[11px]">
                    Browse <ArrowRight size={12} />
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. Essential Quick Guides / Walkthrough Cards */}
      {filteredGuides.length > 0 && (
        <section className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-border/60 pb-4">
            <div>
              <span className="text-xs font-semibold text-primary uppercase tracking-wider block font-mono">
                Step-by-Step
              </span>
              <h2 className="text-xl sm:text-2xl font-serif font-normal text-foreground mt-1">
                Essential Walkthroughs
              </h2>
            </div>
            <span className="text-xs text-muted-foreground font-light">
              Clear visual guides to high-impact workflows
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {filteredGuides.map((guide) => (
              <div
                key={guide.id}
                className="p-5 rounded-2xl border border-border/80 bg-card flex flex-col justify-between hover:border-primary/40 hover:shadow-sm transition-all group"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="size-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                      <BookOpen size={16} />
                    </div>
                    <span className="text-[10px] font-mono text-muted-foreground flex items-center gap-1">
                      <Clock size={11} />
                      {guide.readTime}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-sm font-semibold text-foreground tracking-tight leading-snug group-hover:text-primary transition-colors">
                      {guide.title}
                    </h3>
                    <p className="text-xs text-muted-foreground font-light mt-1.5 line-clamp-3 leading-relaxed">
                      {guide.summary}
                    </p>
                  </div>
                </div>

                <div className="pt-4 mt-3 border-t border-border/50">
                  <button
                    type="button"
                    onClick={() => setActiveGuide(guide)}
                    className="w-full min-h-11 py-2.5 px-3 rounded-xl bg-secondary/80 hover:bg-secondary text-foreground text-xs font-medium transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <span>Read Guide</span>
                    <ArrowRight size={12} className="text-primary" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* 4. Interactive FAQ Accordion */}
      <section ref={faqSectionRef} className="scroll-mt-24 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2 border-b border-border/60 pb-4">
          <div>
            <span className="text-xs font-semibold text-primary uppercase tracking-wider block font-mono">
              Frequently Asked Questions
            </span>
            <h2 className="text-xl sm:text-2xl font-serif font-normal text-foreground mt-1">
              Answers to Common Questions
            </h2>
          </div>
          {selectedCategory !== "all" && (
            <button
              type="button"
              onClick={() => setSelectedCategory("all")}
              className="text-xs text-primary hover:underline font-medium cursor-pointer self-start sm:self-auto"
            >
              Reset to All Topics
            </button>
          )}
        </div>

        {filteredFaqs.length > 0 ? (
          <FaqAccordion
            faqs={filteredFaqs}
            categories={HELP_CATEGORIES}
            selectedCategory={selectedCategory}
            onSelectCategory={setSelectedCategory}
            onContactPrefill={handlePrefillContact}
          />
        ) : (
          /* Empty Search State */
          <div className="text-center py-16 px-6 rounded-2xl border border-dashed border-border/80 bg-card/40 space-y-4">
            <div className="size-12 rounded-2xl bg-muted text-muted-foreground flex items-center justify-center mx-auto">
              <FileQuestion size={24} />
            </div>
            <div className="space-y-1.5 max-w-md mx-auto">
              <h3 className="text-base font-medium text-foreground">
                No matching answers found
              </h3>
              <p className="text-xs sm:text-sm text-muted-foreground font-light leading-relaxed">
                We couldn&apos;t find an existing article for &ldquo;<strong className="text-foreground">{searchQuery}</strong>&rdquo;. Ask our concierge support team directly below.
              </p>
            </div>
            <div className="pt-2">
              <button
                type="button"
                onClick={() => handlePrefillContact(`Inquiry regarding: ${searchQuery}`)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-primary text-primary-foreground text-xs font-semibold hover:bg-primary/90 transition-all hover-lift shadow-sm shadow-primary/20 cursor-pointer"
              >
                <span>Ask Concierge Support</span>
                <ArrowRight size={13} />
              </button>
            </div>
          </div>
        )}
      </section>

      {/* 5. Contact Support / Submit a Request Form */}
      <ContactSupportForm
        key={contactSubject || "default-contact"}
        initialSubject={contactSubject}
        user={user}
      />

      {/* 6. Trust, Legal & System Status Footer Strip */}
      <section className="pt-8 border-t border-border/60">
        <div className="p-6 rounded-2xl bg-card/50 border border-border/80 flex flex-col md:flex-row items-center justify-between gap-6">
          <div className="flex items-center gap-3">
            <div className="size-8 rounded-full bg-emerald-500/10 text-emerald-500 flex items-center justify-center shrink-0">
              <span className="size-2 rounded-full bg-emerald-500 animate-pulse" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-xs font-semibold text-foreground">All Systems Operational</span>
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded bg-emerald-500/10 text-emerald-700 dark:text-emerald-400 font-medium">
                  Active
                </span>
              </div>
              <p className="text-[11px] text-muted-foreground font-light mt-0.5">
                NEPSE feeds, Supabase Auth SSR, and ledger calculation engine running normally.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-6 text-xs text-muted-foreground">
            <Link
              href="/privacy"
              className="hover:text-foreground transition-colors flex items-center gap-1.5"
            >
              <ShieldCheck size={14} className="text-primary" />
              <span>Privacy Policy</span>
            </Link>
            <Link
              href="/terms"
              className="hover:text-foreground transition-colors"
            >
              Terms of Service
            </Link>
            {user && (
              <Link
                href="/settings"
                className="hover:text-foreground transition-colors flex items-center gap-1.5"
              >
                <Settings size={14} />
                <span>Account Settings</span>
              </Link>
            )}
          </div>
        </div>
      </section>

      {/* Quick Guide Modal Dialog */}
      <QuickGuidesDialog
        guide={activeGuide}
        open={!!activeGuide}
        onOpenChange={(open) => !open && setActiveGuide(null)}
      />
    </div>
  );
}

"use client";

import React, { useState } from "react";
import { FaqItem, HelpCategory } from "@/lib/data/help-content";
import {
  ChevronDown,
  ThumbsUp,
  ThumbsDown,
  Check,
  Tag,
  ArrowRight,
} from "lucide-react";

interface FaqAccordionProps {
  faqs: FaqItem[];
  categories: HelpCategory[];
  selectedCategory: string;
  onSelectCategory: (categoryId: string) => void;
  onContactPrefill?: (subject: string) => void;
}

export function FaqAccordion({
  faqs,
  categories,
  selectedCategory,
  onSelectCategory,
  onContactPrefill,
}: FaqAccordionProps) {
  const [expandedIds, setExpandedIds] = useState<Set<string>>(new Set());
  const [feedbackState, setFeedbackState] = useState<Record<string, "yes" | "no">>({});

  const toggleItem = (id: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleFeedback = (faqId: string, rating: "yes" | "no") => {
    setFeedbackState((prev) => ({ ...prev, [faqId]: rating }));
  };

  const handleNoFeedbackHelp = (faqQuestion: string) => {
    if (onContactPrefill) {
      onContactPrefill(`Question regarding: ${faqQuestion}`);
    }
    const el = document.getElementById("contact-support");
    if (el) {
      el.scrollIntoView({ behavior: "smooth" });
    }
  };

  return (
    <div className="space-y-6">
      {/* Category Filter Pills Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none -mx-2 px-2">
        <button
          type="button"
          onClick={() => onSelectCategory("all")}
          className={`min-h-11 px-4 py-2 rounded-full text-xs font-medium transition-all whitespace-nowrap cursor-pointer shrink-0 ${
            selectedCategory === "all"
              ? "bg-primary text-primary-foreground shadow-sm shadow-primary/25"
              : "border border-border/80 bg-card/60 text-muted-foreground hover:text-foreground hover:bg-muted/40"
          }`}
        >
          All Topics ({faqs.length})
        </button>

        {categories.map((cat) => {
          const count = faqs.filter((f) => f.categoryId === cat.id).length;
          const active = selectedCategory === cat.id;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => onSelectCategory(cat.id)}
              className={`min-h-11 px-4 py-2 rounded-full text-xs font-medium transition-all whitespace-nowrap cursor-pointer shrink-0 ${
                active
                  ? "bg-primary text-primary-foreground shadow-sm shadow-primary/25"
                  : "border border-border/80 bg-card/60 text-muted-foreground hover:text-foreground hover:bg-muted/40"
              }`}
            >
              {cat.label} ({count})
            </button>
          );
        })}
      </div>

      {/* Accordion Container */}
      <div className="space-y-3">
        {faqs.map((faq) => {
          const isExpanded = expandedIds.has(faq.id);
          const feedback = feedbackState[faq.id];
          const categoryObj = categories.find((c) => c.id === faq.categoryId);

          return (
            <div
              key={faq.id}
              className={`rounded-2xl border transition-all duration-200 overflow-hidden ${
                isExpanded
                  ? "border-primary/40 bg-card shadow-sm"
                  : "border-border/80 bg-card/50 hover:bg-card hover:border-border"
              }`}
            >
              {/* Trigger Button */}
              <button
                type="button"
                onClick={() => toggleItem(faq.id)}
                aria-expanded={isExpanded}
                aria-controls={`faq-answer-${faq.id}`}
                className="w-full text-left p-5 sm:p-6 flex items-start justify-between gap-4 cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/40"
              >
                <div className="space-y-1.5 flex-1 min-w-0">
                  {categoryObj && (
                    <span className="text-[10px] uppercase tracking-wider font-semibold text-primary font-mono block">
                      {categoryObj.label}
                    </span>
                  )}
                  <h3 className="text-sm sm:text-base font-medium text-foreground tracking-tight leading-snug">
                    {faq.question}
                  </h3>
                </div>

                <div
                  className={`size-8 rounded-full border border-border/80 flex items-center justify-center shrink-0 text-muted-foreground transition-transform duration-300 ${
                    isExpanded ? "rotate-180 bg-primary/10 text-primary border-primary/30" : "bg-muted/30"
                  }`}
                >
                  <ChevronDown size={16} />
                </div>
              </button>

              {/* Expandable Content Panel */}
              {isExpanded && (
                <div
                  id={`faq-answer-${faq.id}`}
                  className="px-5 sm:px-6 pb-6 pt-1 border-t border-border/40 space-y-4 animate-in fade-in-50 duration-200"
                >
                  <p className="text-xs sm:text-sm text-muted-foreground font-light leading-relaxed">
                    {faq.answer}
                  </p>

                  {/* Tags */}
                  {faq.tags && faq.tags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-2">
                      <Tag size={12} className="text-muted-foreground/60 mr-1" />
                      {faq.tags.slice(0, 4).map((tag) => (
                        <span
                          key={tag}
                          className="px-2 py-0.5 rounded-md bg-muted/50 text-[10px] text-muted-foreground font-mono"
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}

                  {/* Helpful Micro-Interaction */}
                  <div className="pt-3 border-t border-border/40 flex flex-wrap items-center justify-between gap-3 text-xs">
                    <span className="text-[11px] text-muted-foreground font-light">
                      Was this answer helpful?
                    </span>

                    {!feedback ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleFeedback(faq.id, "yes")}
                          className="px-2.5 py-1 rounded-lg border border-border bg-background hover:bg-muted/50 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <ThumbsUp size={12} />
                          <span>Yes</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleFeedback(faq.id, "no")}
                          className="px-2.5 py-1 rounded-lg border border-border bg-background hover:bg-muted/50 text-[11px] font-medium text-muted-foreground hover:text-foreground transition-colors flex items-center gap-1.5 cursor-pointer"
                        >
                          <ThumbsDown size={12} />
                          <span>No</span>
                        </button>
                      </div>
                    ) : feedback === "yes" ? (
                      <span className="text-[11px] text-emerald-500 font-medium flex items-center gap-1">
                        <Check size={12} />
                        Thank you for your feedback!
                      </span>
                    ) : (
                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                        <span>Need further assistance?</span>
                        <button
                          type="button"
                          onClick={() => handleNoFeedbackHelp(faq.question)}
                          className="text-primary hover:underline font-medium inline-flex items-center gap-0.5"
                        >
                          Contact Support <ArrowRight size={11} />
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

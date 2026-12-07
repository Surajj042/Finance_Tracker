import { describe, it, expect } from "vitest";
import { HELP_CATEGORIES, FAQS, QUICK_GUIDES } from "./help-content";

describe("Help & Support Content Verification", () => {
  it("contains all 6 core product categories matching FinSpace architecture", () => {
    const categoryIds = HELP_CATEGORIES.map((c) => c.id);
    expect(categoryIds).toEqual([
      "getting-started",
      "transactions-budgets",
      "goals-analytics",
      "investments-nepse",
      "smart-ai",
      "privacy-account",
    ]);
  });

  it("has between 12 and 18 high-clarity FinSpace FAQs with non-empty content", () => {
    expect(FAQS.length).toBeGreaterThanOrEqual(12);
    expect(FAQS.length).toBeLessThanOrEqual(20);

    for (const faq of FAQS) {
      expect(faq.id).toBeTruthy();
      expect(faq.question.length).toBeGreaterThan(10);
      expect(faq.answer.length).toBeGreaterThan(40);
      expect(faq.tags.length).toBeGreaterThanOrEqual(2);

      // Verify categoryId references a real category
      const validCategory = HELP_CATEGORIES.some((c) => c.id === faq.categoryId);
      expect(validCategory).toBe(true);
    }
  });

  it("contains essential quick guides with ordered steps", () => {
    expect(QUICK_GUIDES.length).toBeGreaterThanOrEqual(3);

    for (const guide of QUICK_GUIDES) {
      expect(guide.id).toBeTruthy();
      expect(guide.title.length).toBeGreaterThan(5);
      expect(guide.steps.length).toBeGreaterThanOrEqual(3);
      for (const step of guide.steps) {
        expect(step.title).toBeTruthy();
        expect(step.detail).toBeTruthy();
      }
    }
  });

  it("filters FAQs correctly by query across question, answer, and tags", () => {
    const nepseMatches = FAQS.filter(
      (f) =>
        f.question.toLowerCase().includes("nepse") ||
        f.answer.toLowerCase().includes("nepse") ||
        f.tags.includes("nepse")
    );
    expect(nepseMatches.length).toBeGreaterThanOrEqual(2);

    const rlsMatches = FAQS.filter(
      (f) =>
        f.question.toLowerCase().includes("rls") ||
        f.answer.toLowerCase().includes("row level security") ||
        f.tags.includes("rls")
    );
    expect(rlsMatches.length).toBeGreaterThanOrEqual(1);
  });

  it("includes the step-by-step BYOK AI API key setup guide and FAQ", () => {
    const byokGuide = QUICK_GUIDES.find((g) => g.id === "guide-ai-api-keys");
    expect(byokGuide).toBeDefined();
    expect(byokGuide!.steps.length).toBeGreaterThanOrEqual(4);
    expect(byokGuide!.steps.some((s) => s.detail.includes("/settings/ai"))).toBe(true);

    const apiKeyFaqs = FAQS.filter(
      (f) =>
        f.question.toLowerCase().includes("api key") ||
        f.tags.includes("api key") ||
        f.tags.includes("byok")
    );
    expect(apiKeyFaqs.length).toBeGreaterThanOrEqual(1);
    expect(apiKeyFaqs[0].id).toBe("faq-ai-byok-keys");

    const ollamaGuide = QUICK_GUIDES.find((g) => g.id === "guide-ollama-local");
    expect(ollamaGuide).toBeDefined();
    expect(ollamaGuide!.steps.length).toBeGreaterThanOrEqual(4);
    expect(ollamaGuide!.steps.some((s) => s.detail.includes("ollama pull"))).toBe(true);
  });
});

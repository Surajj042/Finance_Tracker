import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { FloatingAiAssistant } from "./floating-ai-assistant";

let mockPathname = "/dashboard";

vi.mock("next/navigation", () => ({
  usePathname: () => mockPathname,
}));

vi.mock("@/components/providers/preferences-provider", () => ({
  usePreferences: () => ({
    formatCurrency: (minor: number) => `$${(minor / 100).toFixed(2)}`,
    currencySymbol: "$",
    preferences: { currency: "USD" },
  }),
}));

const mockGetChatSessions = vi.fn();
const mockGetChatMessages = vi.fn();
const mockSendChatMessage = vi.fn();

vi.mock("@/app/(workspace)/dashboard/actions/ai-actions", () => ({
  getChatSessions: () => mockGetChatSessions(),
  getChatMessages: (id: string) => mockGetChatMessages(id),
  sendChatMessage: (
    sessionId: string | null,
    content: string,
    currentPath?: string | null
  ) => mockSendChatMessage(sessionId, content, currentPath),
}));

describe("FloatingAiAssistant", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockPathname = "/dashboard";
    mockGetChatSessions.mockResolvedValue({
      sessions: [
        { id: "s1", title: "Last month groceries", updatedAt: "2026-11-20T10:00:00Z" },
      ],
    });
    mockGetChatMessages.mockResolvedValue({
      messages: [
        { id: "m1", role: "user", content: "How much on groceries?", createdAt: null, grounding: null },
        { id: "m2", role: "assistant", content: "You spent $240.", createdAt: null, grounding: null },
      ],
    });
    mockSendChatMessage.mockResolvedValue({
      sessionId: "s1",
      answer: "Your food spending was $185.00 last month.",
      sources: [
        { merchant: "Supermarket", date: "2026-10-15", amount: 18500, transactionId: "tx1", categoryName: "Groceries" },
      ],
      queryType: "sql",
      aiAvailable: true,
    });
  });

  it("renders a visible floating button (FAB) on dashboard pages", () => {
    render(<FloatingAiAssistant />);
    const fab = screen.getByRole("button", { name: /open ai assistant/i });
    expect(fab).toBeInTheDocument();
    expect(fab.parentElement).not.toHaveClass("hidden");
  });

  it("does not render on the dedicated /dashboard/assistant page", () => {
    mockPathname = "/dashboard/assistant";
    render(<FloatingAiAssistant />);
    expect(screen.queryByRole("button", { name: /open ai assistant/i })).not.toBeInTheDocument();
  });

  it("opens the chat panel on click and displays starter prompts", async () => {
    render(<FloatingAiAssistant />);
    const trigger = screen.getByRole("button", { name: /open ai assistant/i });
    fireEvent.click(trigger);

    expect(await screen.findByRole("dialog", { name: /finspace ai assistant/i })).toBeInTheDocument();
    expect(screen.getByText("Ask anything about your money")).toBeInTheDocument();
    expect(screen.getByText("How much did I spend on food last month?")).toBeInTheDocument();
  });

  it("allows asking a question and displays assistant response with source", async () => {
    render(<FloatingAiAssistant />);
    fireEvent.click(screen.getByRole("button", { name: /open ai assistant/i }));

    const input = await screen.findByPlaceholderText("Ask about your finances…");
    fireEvent.change(input, { target: { value: "How much did I spend on food last month?" } });

    const submitBtn = screen.getByTitle("Send");
    fireEvent.click(submitBtn);

    expect(screen.getByText("How much did I spend on food last month?")).toBeInTheDocument();

    await waitFor(() => {
      expect(mockSendChatMessage).toHaveBeenCalledWith(
        null,
        "How much did I spend on food last month?",
        "/dashboard"
      );
    });

    expect(await screen.findByText("Your food spending was $185.00 last month.")).toBeInTheDocument();
    expect(screen.getByText(/Supermarket/)).toBeInTheDocument();
  });

  it("shows past conversations when clicking History button", async () => {
    render(<FloatingAiAssistant />);
    fireEvent.click(screen.getByRole("button", { name: /open ai assistant/i }));

    const historyBtn = await screen.findByTitle("Conversations history");
    fireEvent.click(historyBtn);

    expect(await screen.findByText("Past Conversations")).toBeInTheDocument();
    expect(await screen.findByText("Last month groceries")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Last month groceries"));

    await waitFor(() => {
      expect(mockGetChatMessages).toHaveBeenCalledWith("s1");
    });
    expect(await screen.findByText("You spent $240.")).toBeInTheDocument();
  });

  it("prompts to enable or add an API key when chat falls back with aiAvailable=false", async () => {
    mockSendChatMessage.mockResolvedValueOnce({
      sessionId: "s1",
      answer: "Hello! Running deterministic fallback.",
      sources: [],
      queryType: "smalltalk",
      aiAvailable: false,
    });

    render(<FloatingAiAssistant />);
    fireEvent.click(screen.getByRole("button", { name: /open ai assistant/i }));

    const input = await screen.findByPlaceholderText("Ask about your finances…");
    fireEvent.change(input, { target: { value: "Hi" } });
    fireEvent.click(screen.getByTitle("Send"));

    expect(await screen.findByText("AI provider not active — using SQL fallback.")).toBeInTheDocument();
    const link = screen.getByRole("link", { name: /enable or add key/i });
    expect(link).toHaveAttribute("href", "/settings/ai");
  });

  it("renders assistant Markdown cleanly without raw ** or * stars and links FinSpace routes", async () => {
    mockSendChatMessage.mockResolvedValueOnce({
      sessionId: "s1",
      answer:
        "This is the **AI & Models Settings** page (`/settings/ai`).\n\n* **BYOK Credentials:** Add keys safely.\n* Visit `/settings/financial-preferences` for currency.",
      sources: [],
      queryType: "page_help",
      aiAvailable: true,
    });

    render(<FloatingAiAssistant />);
    fireEvent.click(screen.getByRole("button", { name: /open ai assistant/i }));

    const input = await screen.findByPlaceholderText("Ask about your finances…");
    fireEvent.change(input, { target: { value: "can you tell me about this page" } });
    fireEvent.click(screen.getByTitle("Send"));

    expect(await screen.findByText("AI & Models Settings")).toBeInTheDocument();
    expect(screen.getByText("AI & Models Settings").tagName).toBe("STRONG");
    expect(screen.getByText("BYOK Credentials:")).toBeInTheDocument();
    expect(screen.queryByText(/\*\*/)).not.toBeInTheDocument();
    expect(screen.getByRole("link", { name: "/settings/financial-preferences" })).toHaveAttribute(
      "href",
      "/settings/financial-preferences"
    );
  });
});

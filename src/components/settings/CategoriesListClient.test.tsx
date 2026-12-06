import { describe, it, expect, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { CategoriesListClient } from "./CategoriesListClient";

// Mock next/navigation useRouter
vi.mock("next/navigation", () => ({
  useRouter: () => ({
    refresh: vi.fn(),
  }),
}));

// Mock saveCategory & deleteCategory
const mockSaveCategory = vi.fn().mockResolvedValue({ id: "cat-1", name: "Groceries & Dining", type: "expense" });
const mockDeleteCategory = vi.fn().mockResolvedValue(undefined);

vi.mock("@/app/(workspace)/dashboard/actions", () => ({
  saveCategory: (...args: any[]) => mockSaveCategory(...args),
  deleteCategory: (...args: any[]) => mockDeleteCategory(...args),
}));

describe("CategoriesListClient", () => {
  const categories = [
    { id: "cat-1", name: "Food", type: "expense", color: "#EF4444" },
    { id: "cat-2", name: "Salary", type: "income", color: "#10B981" },
  ];

  it("renders categories and opens edit dialog when edit button is clicked", async () => {
    render(<CategoriesListClient categories={categories} />);

    expect(screen.getByText("Food")).toBeInTheDocument();
    expect(screen.getByText("Salary")).toBeInTheDocument();

    // Edit button for Food
    const editBtn = screen.getByRole("button", { name: "Edit Food" });
    expect(editBtn).toBeInTheDocument();

    fireEvent.click(editBtn);

    // Dialog title & description
    expect(screen.getByText("Edit Category")).toBeInTheDocument();
    expect(screen.getByText("Modify category name, envelope type, or tag color.")).toBeInTheDocument();

    // Category name input should have the current name pre-filled
    const input = screen.getByRole("textbox", { name: /Category Name/i });
    expect(input).toHaveValue("Food");

    // Change category name and save
    fireEvent.change(input, { target: { value: "Groceries & Dining" } });
    expect(input).toHaveValue("Groceries & Dining");

    const saveBtn = screen.getByRole("button", { name: "Save Changes" });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(mockSaveCategory).toHaveBeenCalledWith(
        expect.objectContaining({
          id: "cat-1",
          name: "Groceries & Dining",
          type: "expense",
        })
      );
    });
  });
});

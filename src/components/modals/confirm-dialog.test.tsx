import { describe, it, expect, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, act } from "@testing-library/react";
import { ConfirmDialog } from "./confirm-dialog";

describe("ConfirmDialog", () => {
  it("renders title, description, and action buttons when open", () => {
    const onOpenChange = vi.fn();
    const onConfirm = vi.fn();

    render(
      <ConfirmDialog
        open={true}
        onOpenChange={onOpenChange}
        title="Remove Holding"
        description="Are you sure you want to remove SOHL from this portfolio?"
        confirmLabel="Remove Holding"
        cancelLabel="Cancel"
        variant="destructive"
        onConfirm={onConfirm}
      />
    );

    expect(screen.getAllByText("Remove Holding")).toHaveLength(2);
    expect(screen.getByText("Are you sure you want to remove SOHL from this portfolio?")).toBeInTheDocument();
    expect(screen.getByText("Cancel")).toBeInTheDocument();
  });

  it("calls onOpenChange(false) when Cancel button is clicked", () => {
    const onOpenChange = vi.fn();
    const onConfirm = vi.fn();

    render(
      <ConfirmDialog
        open={true}
        onOpenChange={onOpenChange}
        title="Remove Holding"
        description="Are you sure?"
        confirmLabel="Confirm Delete"
        onConfirm={onConfirm}
      />
    );

    fireEvent.click(screen.getByText("Cancel"));
    expect(onOpenChange).toHaveBeenCalledWith(false);
    expect(onConfirm).not.toHaveBeenCalled();
  });

  it("calls onConfirm when Confirm button is clicked", async () => {
    const onOpenChange = vi.fn();
    const onConfirm = vi.fn();

    render(
      <ConfirmDialog
        open={true}
        onOpenChange={onOpenChange}
        title="Remove Holding"
        description="Are you sure?"
        confirmLabel="Confirm Delete"
        onConfirm={onConfirm}
      />
    );

    await act(async () => {
      fireEvent.click(screen.getByText("Confirm Delete"));
    });
    expect(onConfirm).toHaveBeenCalled();
  });
});

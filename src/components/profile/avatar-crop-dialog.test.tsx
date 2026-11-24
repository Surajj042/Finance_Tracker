import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { AvatarCropDialog } from "./avatar-crop-dialog";

describe("AvatarCropDialog", () => {
  const mockImageSrc = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
  const mockOnOpenChange = vi.fn();
  const mockOnApply = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("does not render dialog content when open is false", () => {
    render(
      <AvatarCropDialog
        open={false}
        onOpenChange={mockOnOpenChange}
        imageSrc={mockImageSrc}
        onApply={mockOnApply}
      />
    );

    expect(screen.queryByText("Adjust Profile Picture")).not.toBeInTheDocument();
  });

  it("renders crop viewport and controls when open", () => {
    render(
      <AvatarCropDialog
        open={true}
        onOpenChange={mockOnOpenChange}
        imageSrc={mockImageSrc}
        onApply={mockOnApply}
      />
    );

    expect(screen.getByText("Adjust Profile Picture")).toBeInTheDocument();
    expect(screen.getByTestId("avatar-crop-viewport")).toBeInTheDocument();
    expect(screen.getByLabelText("Zoom photo")).toBeInTheDocument();
    expect(screen.getByTitle("Zoom in")).toBeInTheDocument();
    expect(screen.getByTitle("Zoom out")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Reset/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Cancel/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Apply/i })).toBeInTheDocument();
  });

  it("handles pointer drag interaction on the crop viewport", () => {
    render(
      <AvatarCropDialog
        open={true}
        onOpenChange={mockOnOpenChange}
        imageSrc={mockImageSrc}
        onApply={mockOnApply}
      />
    );

    const viewport = screen.getByTestId("avatar-crop-viewport");
    
    // Zoom in first to allow drag room
    const zoomInBtn = screen.getByTitle("Zoom in");
    fireEvent.click(zoomInBtn);
    fireEvent.click(zoomInBtn);

    // Simulate pointer down, move, and up
    fireEvent.pointerDown(viewport, { clientX: 100, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(viewport, { clientX: 80, clientY: 70, pointerId: 1 });
    fireEvent.pointerUp(viewport, { pointerId: 1 });

    const img = screen.getByAltText("Crop preview");
    expect(img).toBeInTheDocument();
  });

  it("resets position and zoom when Reset button is clicked", () => {
    render(
      <AvatarCropDialog
        open={true}
        onOpenChange={mockOnOpenChange}
        imageSrc={mockImageSrc}
        onApply={mockOnApply}
      />
    );

    const zoomSlider = screen.getByLabelText("Zoom photo") as HTMLInputElement;
    fireEvent.change(zoomSlider, { target: { value: "2.5" } });
    expect(zoomSlider.value).toBe("2.5");

    const resetBtn = screen.getByRole("button", { name: /Reset/i });
    fireEvent.click(resetBtn);

    expect(zoomSlider.value).toBe("1");
  });

  it("calls onOpenChange(false) when Cancel is clicked", () => {
    render(
      <AvatarCropDialog
        open={true}
        onOpenChange={mockOnOpenChange}
        imageSrc={mockImageSrc}
        onApply={mockOnApply}
      />
    );

    const cancelBtn = screen.getByRole("button", { name: /Cancel/i });
    fireEvent.click(cancelBtn);

    expect(mockOnOpenChange).toHaveBeenCalledWith(false);
  });

  it("calls onApply and closes when Apply is clicked", async () => {
    render(
      <AvatarCropDialog
        open={true}
        onOpenChange={mockOnOpenChange}
        imageSrc={mockImageSrc}
        onApply={mockOnApply}
      />
    );

    const applyBtn = screen.getByRole("button", { name: /Apply/i });
    fireEvent.click(applyBtn);

    await waitFor(() => {
      expect(mockOnApply).toHaveBeenCalled();
      expect(mockOnOpenChange).toHaveBeenCalledWith(false);
    });
  });
});

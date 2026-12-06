import { describe, it, expect, beforeEach, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, waitFor, within } from "@testing-library/react";
import { PreferencesProvider } from "@/components/providers/preferences-provider";
import { PrivacySecurityForm } from "./PrivacySecurityForm";
import * as profileActions from "@/app/(workspace)/profile/actions";

vi.mock("@/app/(workspace)/profile/actions", () => ({
  updatePassword: vi.fn().mockResolvedValue({ success: true }),
  signOutOtherSessions: vi.fn().mockResolvedValue({ success: true, message: "Signed out other sessions" }),
  deleteAccount: vi.fn().mockResolvedValue({ success: true }),
  updatePreferences: vi.fn().mockResolvedValue({ success: true }),
}));

describe("PrivacySecurityForm Component", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders privacy governance, password change, and danger zone", () => {
    render(
      <PreferencesProvider>
        <PrivacySecurityForm authProvider="email" isEmailAuth={true} userEmail="test@example.com" />
      </PreferencesProvider>
    );

    expect(screen.getByText("Privacy & Data Governance")).toBeInTheDocument();
    expect(screen.getByText("Private Mode (Mask Financial Balances)")).toBeInTheDocument();
    expect(screen.getByText("Change Password")).toBeInTheDocument();
    expect(screen.getByText("Active Device Sessions")).toBeInTheDocument();
    expect(screen.getByText("Danger Zone")).toBeInTheDocument();
  });

  it("calculates live password strength and validates password match", () => {
    render(
      <PreferencesProvider>
        <PrivacySecurityForm authProvider="email" isEmailAuth={true} />
      </PreferencesProvider>
    );

    const newPwdInput = screen.getByPlaceholderText("Min. 6 characters");
    const confirmPwdInput = screen.getByPlaceholderText("Repeat new password");

    // Enter short password
    fireEvent.change(newPwdInput, { target: { value: "pass" } });
    expect(screen.getByText("Password strength:")).toBeInTheDocument();
    expect(screen.getByText("Weak")).toBeInTheDocument();

    // Enter mismatch confirm password
    fireEvent.change(confirmPwdInput, { target: { value: "different" } });
    expect(screen.getByText("Passwords do not match")).toBeInTheDocument();

    // Enter strong password
    fireEvent.change(newPwdInput, { target: { value: "SecureP@ssw0rd123" } });
    expect(screen.getByText("Strong")).toBeInTheDocument();
  });

  it("toggles password visibility with eye icons", () => {
    render(
      <PreferencesProvider>
        <PrivacySecurityForm authProvider="email" isEmailAuth={true} />
      </PreferencesProvider>
    );

    const newPwdInput = screen.getByPlaceholderText("Min. 6 characters");
    expect(newPwdInput).toHaveAttribute("type", "password");

    const toggleBtn = screen.getByRole("button", { name: "Toggle new password visibility" });
    fireEvent.click(toggleBtn);
    expect(newPwdInput).toHaveAttribute("type", "text");
  });

  it("saves privacy preferences when clicking save", async () => {
    render(
      <PreferencesProvider>
        <PrivacySecurityForm authProvider="email" isEmailAuth={true} />
      </PreferencesProvider>
    );

    const saveBtn = screen.getByRole("button", { name: /save privacy settings/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(profileActions.updatePreferences).toHaveBeenCalledWith({
        privacy: expect.objectContaining({
          privacyMask: false,
          telemetry: true,
          autoLockMinutes: 0,
        }),
      });
    });
  });

  it("guards account deletion requiring typed DELETE confirmation", async () => {
    render(
      <PreferencesProvider>
        <PrivacySecurityForm authProvider="email" isEmailAuth={true} />
      </PreferencesProvider>
    );

    const openDeleteBtn = screen.getByRole("button", { name: /permanently delete account/i });
    fireEvent.click(openDeleteBtn);

    // Modal opens
    const dialog = await screen.findByRole("dialog");
    const dialogConfirmBtn = within(dialog).getByRole("button", { name: /permanently delete account/i });
    expect(dialogConfirmBtn).toBeDisabled();

    // Type partial or wrong text
    const confirmInput = within(dialog).getByPlaceholderText("Type DELETE");
    fireEvent.change(confirmInput, { target: { value: "del" } });
    expect(dialogConfirmBtn).toBeDisabled();

    // Type DELETE
    fireEvent.change(confirmInput, { target: { value: "DELETE" } });
    expect(dialogConfirmBtn).not.toBeDisabled();

    // Click confirm
    fireEvent.click(dialogConfirmBtn);
    await waitFor(() => {
      expect(profileActions.deleteAccount).toHaveBeenCalled();
    });
  });
});

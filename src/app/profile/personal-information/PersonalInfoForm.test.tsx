import { describe, it, expect, vi, beforeEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { PersonalInfoForm } from "./PersonalInfoForm";
import * as actions from "../actions";
import { toast } from "sonner";

const mockPush = vi.fn();
const mockRefresh = vi.fn();

vi.mock("next/navigation", () => ({
  useRouter: () => ({
    push: mockPush,
    refresh: mockRefresh,
  }),
}));

vi.mock("sonner", () => ({
  toast: {
    success: vi.fn(),
    error: vi.fn(),
    info: vi.fn(),
  },
}));

vi.mock("../actions", () => ({
  updatePersonalInfo: vi.fn().mockResolvedValue({ success: true }),
}));

describe("PersonalInfoForm", () => {
  const initialData = {
    fullName: "Suraj Gurung",
    email: "suraj.gurung.sg98@gmail.com",
    phone: "9814118473",
    country: "np",
    bio: "Test bio",
    avatarUrl: "",
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("renders with initial data populated", () => {
    render(<PersonalInfoForm initialData={initialData} />);

    expect(screen.getByDisplayValue("Suraj Gurung")).toBeInTheDocument();
    expect(screen.getByDisplayValue("suraj.gurung.sg98@gmail.com")).toBeInTheDocument();
    expect(screen.getByDisplayValue("9814118473")).toBeInTheDocument();
    expect(screen.getByDisplayValue("Test bio")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Cancel/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Save Changes/i })).toBeInTheDocument();
  });

  it("navigates back to /profile when Cancel is clicked", () => {
    render(<PersonalInfoForm initialData={initialData} />);

    const cancelButton = screen.getByRole("button", { name: /Cancel/i });
    fireEvent.click(cancelButton);

    expect(mockPush).toHaveBeenCalledWith("/profile");
  });

  it("submits changes and navigates back to /profile with success toast", async () => {
    render(<PersonalInfoForm initialData={initialData} />);

    const nameInput = screen.getByDisplayValue("Suraj Gurung");
    fireEvent.change(nameInput, { target: { value: "Suraj G." } });

    const submitButton = screen.getByRole("button", { name: /Save Changes/i });
    fireEvent.click(submitButton);

    await waitFor(() => {
      expect(actions.updatePersonalInfo).toHaveBeenCalled();
      expect(toast.success).toHaveBeenCalledWith("Profile updated successfully");
      expect(mockPush).toHaveBeenCalledWith("/profile");
      expect(mockRefresh).toHaveBeenCalled();
    });
  });

  it("shows error toast when uploaded image exceeds 4MB", () => {
    const { container } = render(<PersonalInfoForm initialData={initialData} />);

    const oversizedFile = new File(["x".repeat(100)], "avatar.png", { type: "image/png" });
    Object.defineProperty(oversizedFile, "size", { value: 5 * 1024 * 1024 });

    const input = container.querySelector("input[type='file']")!;
    fireEvent.change(input, { target: { files: [oversizedFile] } });

    expect(toast.error).toHaveBeenCalledWith("Image file size must be less than 4MB");
    expect(actions.updatePersonalInfo).not.toHaveBeenCalled();
  });

  it("opens the adjust crop dialog when clicking the avatar with an existing picture", () => {
    const dataWithAvatar = {
      ...initialData,
      avatarUrl: "data:image/png;base64,sampleavatar",
    };
    render(<PersonalInfoForm initialData={dataWithAvatar} />);

    const avatarBtn = screen.getByRole("button", { name: "Click to adjust profile photo" });
    fireEvent.click(avatarBtn);

    expect(screen.getByText("Adjust Profile Picture")).toBeInTheDocument();
  });

  it("shows unsaved changes warning dialog when cancelling with dirty fields", () => {
    render(<PersonalInfoForm initialData={initialData} />);

    const nameInput = screen.getByDisplayValue("Suraj Gurung");
    fireEvent.change(nameInput, { target: { value: "Changed Name" } });

    const cancelBtn = screen.getByRole("button", { name: /Cancel/i });
    fireEvent.click(cancelBtn);

    expect(screen.getByText("Unsaved Changes")).toBeInTheDocument();
    expect(mockPush).not.toHaveBeenCalled();
  });

  it("navigates away when confirming leave without saving", () => {
    render(<PersonalInfoForm initialData={initialData} />);

    const nameInput = screen.getByDisplayValue("Suraj Gurung");
    fireEvent.change(nameInput, { target: { value: "Changed Name" } });

    const cancelBtn = screen.getByRole("button", { name: /Cancel/i });
    fireEvent.click(cancelBtn);

    const leaveBtn = screen.getByRole("button", { name: /Leave without saving/i });
    fireEvent.click(leaveBtn);

    expect(mockPush).toHaveBeenCalledWith("/profile");
  });

  it("does not upload photo on crop apply until Save Changes is clicked", async () => {
    const dataWithAvatar = {
      ...initialData,
      avatarUrl: "data:image/png;base64,originalphoto",
    };
    render(<PersonalInfoForm initialData={dataWithAvatar} />);

    // Open crop dialog via avatar
    const avatarBtn = screen.getByRole("button", { name: "Click to adjust profile photo" });
    fireEvent.click(avatarBtn);

    // Click Apply in crop dialog
    const applyBtn = screen.getByRole("button", { name: /Apply/i });
    fireEvent.click(applyBtn);

    // Wait for crop dialog to close
    await waitFor(() => {
      expect(screen.queryByText("Adjust Profile Picture")).not.toBeInTheDocument();
    });

    // Verification: updatePersonalInfo must NOT have been called yet
    expect(actions.updatePersonalInfo).not.toHaveBeenCalled();

    // Now click Save Changes
    const saveBtn = screen.getByRole("button", { name: /Save Changes/i });
    fireEvent.click(saveBtn);

    await waitFor(() => {
      expect(actions.updatePersonalInfo).toHaveBeenCalledTimes(1);
    });
  });
});

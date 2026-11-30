import { describe, it, expect, vi } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen } from "@testing-library/react";
import { ProfileDropdown } from "./ProfileDropdown";
import { NavShell } from "./nav-shell";

vi.mock("next/navigation", () => ({
  usePathname: () => "/dashboard",
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
}));

vi.mock("next-themes", () => ({
  useTheme: () => ({ theme: "dark", setTheme: vi.fn() }),
}));

vi.mock("@/app/auth/actions", () => ({
  signout: vi.fn(),
}));

vi.mock("./sidebar", () => ({
  Sidebar: () => null,
}));

vi.mock("./top-nav", () => ({
  TopNav: () => null,
}));

vi.mock("./mobile-nav", () => ({
  MobileNav: () => null,
}));

vi.mock("@/components/transactions/transaction-form-sheet", () => ({
  TransactionFormSheet: () => null,
}));

vi.mock("@/components/modals/add-goal-sheet", () => ({
  AddGoalSheet: () => null,
}));

vi.mock("@/components/ai/floating-ai-assistant", () => ({
  FloatingAiAssistant: () => null,
}));

vi.mock("@/components/ui/avatar", () => ({
  Avatar: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  AvatarImage: ({ src }: { src?: string }) => <img data-testid="profile-avatar-img" src={src} alt="" />,
  AvatarFallback: ({ children }: { children: React.ReactNode }) => <span>{children}</span>,
}));

describe("ProfileDropdown", () => {
  it("uses NavShell's enriched avatar_url when the page user prop lacks it", () => {
    const rawUser = {
      email: "suraj@example.com",
      user_metadata: { full_name: "Suraj Gurung", avatar_url: null },
    };
    const enrichedUser = {
      email: "suraj@example.com",
      user_metadata: {
        full_name: "Suraj Gurung",
        avatar_url: "data:image/png;base64,avatar123",
      },
    };

    render(
      <NavShell user={enrichedUser}>
        <ProfileDropdown user={rawUser} />
      </NavShell>
    );

    expect(screen.getByTestId("profile-avatar-img")).toHaveAttribute(
      "src",
      "data:image/png;base64,avatar123"
    );
  });

  it("falls back to the direct user prop when rendered outside NavShell", () => {
    const user = {
      email: "suraj@example.com",
      user_metadata: { full_name: "Suraj Gurung", avatar_url: "https://example.com/a.png" },
    };

    render(<ProfileDropdown user={user} />);

    expect(screen.getByTestId("profile-avatar-img")).toHaveAttribute(
      "src",
      "https://example.com/a.png"
    );
  });
});

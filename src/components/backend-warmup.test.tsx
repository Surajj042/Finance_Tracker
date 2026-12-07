import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import "@testing-library/jest-dom/vitest";
import React from "react";
import { render, screen, act, cleanup } from "@testing-library/react";
import {
  BackendWarmup,
  SlowWakeNotice,
  WARMUP_INTERVAL_MS,
  WARMUP_STORAGE_KEY,
} from "./backend-warmup";

describe("BackendWarmup", () => {
  const fetchMock = vi.fn();

  beforeEach(() => {
    window.sessionStorage.clear();
    fetchMock.mockReset().mockResolvedValue(new Response());
    vi.stubGlobal("fetch", fetchMock);
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("pings /api/v1/healthz with no-cors on mount and strips trailing slashes", () => {
    render(<BackendWarmup apiUrl="https://api.example.com///" />);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith("https://api.example.com/api/v1/healthz", {
      mode: "no-cors",
      cache: "no-store",
      keepalive: true,
    });
  });

  it("skips duplicate pings within WARMUP_INTERVAL_MS and pings again after it elapses", () => {
    const nowSpy = vi.spyOn(Date, "now");
    nowSpy.mockReturnValue(1_000_000);

    const { unmount } = render(<BackendWarmup apiUrl="https://api.example.com" />);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    unmount();

    nowSpy.mockReturnValue(1_000_000 + WARMUP_INTERVAL_MS - 1);
    const second = render(<BackendWarmup apiUrl="https://api.example.com" />);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    second.unmount();

    nowSpy.mockReturnValue(1_000_000 + WARMUP_INTERVAL_MS);
    render(<BackendWarmup apiUrl="https://api.example.com" />);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it("swallows sessionStorage errors and rejected fetch promises", async () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    fetchMock.mockRejectedValueOnce(new Error("network down"));

    expect(() => render(<BackendWarmup apiUrl="https://api.example.com" />)).not.toThrow();
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await Promise.resolve();
  });

  it("does nothing when apiUrl is blank", () => {
    render(<BackendWarmup apiUrl="   " />);
    expect(fetchMock).not.toHaveBeenCalled();
    expect(window.sessionStorage.getItem(WARMUP_STORAGE_KEY)).toBeNull();
  });
});

describe("SlowWakeNotice", () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it("stays hidden before delayMs and renders status notice once delayMs elapses", () => {
    render(<SlowWakeNotice />);

    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(2999);
    });
    expect(screen.queryByRole("status")).not.toBeInTheDocument();

    act(() => {
      vi.advanceTimersByTime(1);
    });
    const status = screen.getByRole("status");
    expect(status).toHaveTextContent(/waking up server/i);
  });

  it("renders compact variant after delay", () => {
    render(<SlowWakeNotice delayMs={1500} compact />);

    act(() => {
      vi.advanceTimersByTime(1500);
    });

    const status = screen.getByRole("status");
    expect(status.tagName).toBe("P");
    expect(status).toHaveTextContent(/waking up from sleep/i);
  });
});

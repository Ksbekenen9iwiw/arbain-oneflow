import { render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Page } from "../../types";

const mockSubmit = vi.fn().mockResolvedValue(undefined);
let currentPage: Page;

vi.mock("../../router", () => ({
  useApp: () => ({
    page: currentPage,
    busy: false,
    error: "",
    issue: null,
    requestKind: "read" as const,
    refreshing: false,
    revision: 0,
    updateQuery: vi.fn(),
    markDirty: vi.fn(),
    clearDirty: vi.fn(),
    leaveAndSubmit: vi.fn(),
    navigate: vi.fn(),
    submit: mockSubmit,
  }),
}));

import Team from "../../routes/dashboard/Team";

function makeTeamPage(overrides: Record<string, unknown> = {}): Page {
  return {
    screen: "team",
    url: "/team/",
    csrf: "test-csrf",
    role: "MANAGER",
    user: { id: "1", name: "Arif Manajer" },
    messages: [],
    demo: false,
    today: "2026-12-19",
    data: {
      members: [
        {
          id: "1",
          name: "Arif Manajer",
          username: "manajer",
          role: "Manajer",
          active: true,
          is_me: true,
          last_login: "2026-12-19T12:00:00Z",
        },
        {
          id: "2",
          name: "Nadia Sales",
          username: "nadia",
          role: "Sales",
          active: true,
          is_me: false,
          last_login: "",
        },
      ],
      secret: null,
      ...overrides,
    },
  };
}

describe("Team", () => {
  beforeEach(() => {
    mockSubmit.mockClear();
  });

  it("renders backup as a native download link", () => {
    currentPage = makeTeamPage();
    render(<Team />);
    const link = screen.getByRole("link", { name: "Unduh cadangan data" });
    expect(link).toHaveAttribute("href", "/team/backup/");
    expect(link).toHaveAttribute("download");
  });

  it("requires confirmation for password reset and warns on self-reset", async () => {
    const user = userEvent.setup();
    currentPage = makeTeamPage();
    render(<Team />);

    const resetButtons = screen.getAllByRole("button", {
      name: "Buat ulang password",
    });
    await user.click(resetButtons[0]);
    expect(mockSubmit).not.toHaveBeenCalled();

    const dialog = screen.getByRole("dialog", {
      name: "Buat ulang password Arif Manajer?",
    });
    expect(within(dialog).getByText("Ini akunmu sendiri")).toBeInTheDocument();

    await user.click(within(dialog).getByRole("button", { name: "Batal" }));
    expect(mockSubmit).not.toHaveBeenCalled();

    await user.click(resetButtons[0]);
    const reopen = screen.getByRole("dialog", {
      name: "Buat ulang password Arif Manajer?",
    });
    await user.click(
      within(reopen).getByRole("button", { name: "Buat ulang password" }),
    );
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit).toHaveBeenCalledWith(
      "/team/1/reset/",
      expect.any(FormData),
    );
  });

  it("requires confirmation before deactivating a member", async () => {
    const user = userEvent.setup();
    currentPage = makeTeamPage();
    render(<Team />);

    await user.click(screen.getByRole("button", { name: "Nonaktifkan" }));
    expect(mockSubmit).not.toHaveBeenCalled();

    const dialog = screen.getByRole("dialog", {
      name: "Nonaktifkan Nadia Sales?",
    });
    await user.click(within(dialog).getByRole("button", { name: "Nonaktifkan" }));
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit).toHaveBeenCalledWith(
      "/team/2/active/",
      expect.any(FormData),
    );
  });

  it("shows fallback when clipboard fails and resets copied state on new secret", async () => {
    const user = userEvent.setup();
    const writeText = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error("denied"));
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    currentPage = makeTeamPage({
      secret: {
        name: "Nadia Sales",
        username: "nadia",
        password: "aaaa-bbbb-cccc",
        created: false,
      },
    });
    const { rerender } = render(<Team />);

    await user.click(screen.getByRole("button", { name: "Salin untuk dikirim" }));
    expect(screen.getByRole("button", { name: "Tersalin" })).toBeInTheDocument();

    currentPage = makeTeamPage({
      secret: {
        name: "Dewi Gudang",
        username: "gudang",
        password: "dddd-eeee-ffff",
        created: false,
      },
    });
    rerender(<Team />);

    const resetCopyBtn = screen.getByRole("button", {
      name: "Salin untuk dikirim",
    });
    await user.click(resetCopyBtn);
    expect(
      screen.getByText(
        "Salin otomatis tidak tersedia. Salin manual nama pengguna dan password di atas.",
      ),
    ).toBeInTheDocument();
  });
});

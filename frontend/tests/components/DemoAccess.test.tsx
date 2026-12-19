import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { Row } from "../../types";

vi.mock("../../router", () => ({
  useApp: () => ({
    busy: false,
    clearDirty: vi.fn(),
    page: {
      screen: "login",
      url: "/login/",
      csrf: "test-csrf",
      role: null,
      user: null,
      messages: [],
      demo: true,
      today: "2026-12-19",
      data: {},
    },
  }),
}));

import { DemoAccess } from "../../DemoAccess";

const ACCOUNTS: Row[] = [
  {
    username: "nadia",
    password: "demo-password-nadia",
    name: "Nadia",
    role: "Sales",
    description: "Kelola pelanggan dan pesanan.",
  },
  {
    username: "gudang",
    password: "demo-password-gudang",
    name: "Dewi",
    role: "Gudang",
    description: "Penerimaan stok dan pengiriman.",
  },
];

describe("DemoAccess", () => {
  it("opens account picker, switches selection, and returns chosen account", async () => {
    const user = userEvent.setup();
    const onSelect = vi.fn();

    render(<DemoAccess accounts={ACCOUNTS} onSelect={onSelect} disabled={false} />);

    await user.click(screen.getByRole("button", { name: "Akses demo untuk juri" }));
    expect(screen.getByRole("dialog", { name: "Pilih akun demo" })).toBeInTheDocument();
    expect(screen.getByText("demo-password-nadia")).toBeInTheDocument();

    await user.click(screen.getByText("@gudang"));
    expect(screen.getByText("demo-password-gudang")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Gunakan akun gudang" }));
    expect(onSelect).toHaveBeenCalledTimes(1);
    expect(onSelect).toHaveBeenCalledWith(ACCOUNTS[1]);
    expect(screen.queryByRole("dialog", { name: "Pilih akun demo" })).not.toBeInTheDocument();
  });

  it("shows copy confirmation when clipboard succeeds and fallback text on failure", async () => {
    const user = userEvent.setup();
    const writeText = vi.fn().mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error("denied"));
    Object.defineProperty(navigator, "clipboard", {
      value: { writeText },
      configurable: true,
    });

    render(<DemoAccess accounts={ACCOUNTS} onSelect={() => {}} disabled={false} />);
    await user.click(screen.getByRole("button", { name: "Akses demo untuk juri" }));

    await user.click(screen.getByRole("button", { name: "Salin sandi" }));
    expect(writeText).toHaveBeenCalledWith("demo-password-nadia");
    expect(screen.getByRole("button", { name: "Tersalin" })).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Tersalin" }));
    expect(
      screen.getByText("Salin manual teks sandi di atas jika salin otomatis tidak tersedia."),
    ).toBeInTheDocument();
  });
});

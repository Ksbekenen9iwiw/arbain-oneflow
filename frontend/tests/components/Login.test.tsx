import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ThemeModeProvider } from "../../ThemeSwitch";
import type { Page } from "../../types";

const mockSubmit = vi.fn().mockResolvedValue(undefined);
const mockClearDirty = vi.fn();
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
    clearDirty: mockClearDirty,
    leaveAndSubmit: vi.fn(),
    navigate: vi.fn(),
    submit: mockSubmit,
  }),
}));

import Login from "../../routes/auth/Login";

function makeLoginPage(overrides: Partial<Page> = {}): Page {
  return {
    screen: "login",
    url: "/login/",
    csrf: "test-csrf",
    role: null,
    user: null,
    messages: [],
    demo: true,
    today: "2026-12-19",
    data: {
      next: "/",
      form: {
        fields: [{ name: "username", value: "" }],
        errors: [],
      },
      demo_accounts: [
        {
          username: "nadia",
          password: "demo-secret-password",
          name: "Nadia",
          role: "Sales",
          description: "Akses pelanggan dan pesanan.",
        },
      ],
    },
    ...overrides,
  };
}

function renderLogin(page: Page = makeLoginPage()) {
  currentPage = page;
  return render(
    <ThemeModeProvider>
      <Login />
    </ThemeModeProvider>,
  );
}

describe("Login", () => {
  beforeEach(() => {
    mockSubmit.mockClear();
    mockClearDirty.mockClear();
  });

  it("shows validation error when submitting empty username", async () => {
    const user = userEvent.setup();
    renderLogin();

    await user.click(screen.getByRole("button", { name: "Masuk" }));
    expect(screen.getByText("Masukkan nama pengguna Anda.")).toBeInTheDocument();
    expect(mockSubmit).not.toHaveBeenCalled();
  });

  it("advances from username step to password step after server check", async () => {
    const user = userEvent.setup();
    vi.spyOn(globalThis, "fetch").mockResolvedValueOnce(
      new Response(JSON.stringify({ username: "nadia" }), {
        status: 200,
        headers: { "content-type": "application/json" },
      }),
    );

    renderLogin();
    await user.type(screen.getByLabelText("Nama pengguna"), "nadia");
    await user.click(screen.getByRole("button", { name: "Masuk" }));

    expect(await screen.findByText("Masuk sebagai")).toBeInTheDocument();
    expect(screen.getByText("nadia")).toBeInTheDocument();

    const passwordInput = screen.getByLabelText("Sandi");
    expect(passwordInput).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("button", { name: "Tampilkan sandi" }));
    expect(passwordInput).toHaveAttribute("type", "text");

    await user.click(screen.getByRole("button", { name: "Ganti akun" }));
    expect(mockClearDirty).toHaveBeenCalledTimes(1);
    expect(screen.getByLabelText("Nama pengguna")).toBeInTheDocument();
  });

  it("deduplicates repeated server error wording and fills demo credentials", async () => {
    const user = userEvent.setup();
    renderLogin(
      makeLoginPage({
        data: {
          next: "/",
          form: {
            fields: [{ name: "username", value: "nadia" }],
            errors: ["Periksa nama pengguna nama pengguna dan sandi."],
          },
          demo_accounts: [
            {
              username: "nadia",
              password: "demo-secret-password",
              name: "Nadia",
              role: "Sales",
              description: "Akses pelanggan dan pesanan.",
            },
          ],
        },
      }),
    );

    expect(
      screen.getByText("Periksa nama pengguna dan sandi."),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Akses demo untuk juri" }));
    await user.click(screen.getByRole("button", { name: "Gunakan akun nadia" }));

    expect(screen.getByLabelText("Sandi")).toHaveValue("demo-secret-password");
    expect(
      screen.queryByText("Periksa nama pengguna dan sandi."),
    ).not.toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Masuk" }));
    expect(mockSubmit).toHaveBeenCalledTimes(1);
    expect(mockSubmit).toHaveBeenCalledWith("/login/", expect.any(FormData));
  });
});

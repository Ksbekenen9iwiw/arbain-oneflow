import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ThemeModeProvider, ThemeSwitch, useThemeMode } from "../../ThemeSwitch";
import { THEME_STORAGE_KEY } from "../../themeMode";

function ModeProbe() {
  const { mode, resolvedMode, isDark } = useThemeMode();
  return (
    <output data-testid="theme-probe">
      {`${mode}:${resolvedMode}:${String(isDark)}`}
    </output>
  );
}

describe("ThemeSwitch and ThemeModeProvider", () => {
  it("throws when useThemeMode is used outside ThemeModeProvider", () => {
    const spy = vi.spyOn(console, "error").mockImplementation(() => {});
    expect(() => render(<ModeProbe />)).toThrow(
      "useThemeMode must be used within ThemeModeProvider",
    );
    spy.mockRestore();
  });

  it("applies persisted preference and toggles mode with switch", async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");

    render(
      <ThemeModeProvider>
        <ModeProbe />
        <ThemeSwitch />
      </ThemeModeProvider>,
    );

    expect(screen.getByTestId("theme-probe")).toHaveTextContent("dark:dark:true");
    expect(document.documentElement).toHaveClass("dark");
    expect(document.documentElement).toHaveAttribute("data-theme", "dark");
    expect(document.documentElement.style.colorScheme).toBe("dark");

    const toggle = screen.getByRole("switch", { name: "Tema gelap" });
    expect(toggle).toBeChecked();

    await user.click(toggle);
    expect(screen.getByTestId("theme-probe")).toHaveTextContent("light:light:false");
    expect(document.documentElement).not.toHaveClass("dark");
    expect(document.documentElement).toHaveAttribute("data-theme", "light");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
  });

  it("toggles via compact icon button and updates accessible label", async () => {
    const user = userEvent.setup();

    render(
      <ThemeModeProvider>
        <ThemeSwitch compact />
      </ThemeModeProvider>,
    );

    const toDark = screen.getByRole("button", { name: "Beralih ke tema gelap" });
    await user.click(toDark);

    expect(document.documentElement).toHaveClass("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(
      screen.getByRole("button", { name: "Beralih ke tema terang" }),
    ).toBeInTheDocument();
  });
});

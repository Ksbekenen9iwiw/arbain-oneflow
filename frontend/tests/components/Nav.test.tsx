import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { IconOrders } from "@/icons";
import { NavItem, NavSection } from "@/kit";

describe("NavItem and NavSection", () => {
  it("renders selected link with aria-current and capped count badge", () => {
    render(
      <NavItem
        label="Pesanan"
        hint="Daftar pesanan"
        icon={IconOrders}
        href="/orders/"
        isSelected
        count={120}
      />,
    );

    const link = screen.getByRole("link", { name: "Pesanan, 120" });
    expect(link).toHaveAttribute("href", "/orders/");
    expect(link).toHaveAttribute("aria-current", "page");
    expect(screen.getByText("99+")).toBeInTheDocument();
  });

  it("hides badge when count is zero and blocks click when disabled", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    render(
      <>
        <NavItem
          label="Pesanan"
          hint="Daftar pesanan"
          icon={IconOrders}
          count={0}
          isDisabled
          onClick={onClick}
        />
        <NavSection>Operasional</NavSection>
      </>,
    );

    const button = screen.getByRole("button", { name: "Pesanan" });
    expect(button).toHaveAttribute("aria-disabled", "true");
    expect(screen.queryByText("0")).not.toBeInTheDocument();
    expect(screen.getByText("Operasional")).toBeInTheDocument();

    await user.click(button);
    expect(onClick).not.toHaveBeenCalled();
  });

  it("calls onClick for enabled button rows and hides count text when collapsed", async () => {
    const user = userEvent.setup();
    const onClick = vi.fn();

    render(
      <NavItem
        label="Perlu perhatian"
        hint="Cek daftar"
        icon={IconOrders}
        count={4}
        collapsed
        onClick={onClick}
      />,
    );

    const button = screen.getByRole("button", { name: "Perlu perhatian, 4" });
    expect(screen.queryByText("4")).not.toBeInTheDocument();
    await user.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});

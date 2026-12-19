import { useState } from "react";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { QuantityInput } from "../../QuantityInput";

function ControlledQuantity(props: {
  initial?: string;
  min?: string;
  max?: string;
  isDisabled?: boolean;
}) {
  const [value, setValue] = useState(props.initial ?? "5");
  return (
    <QuantityInput
      label="Jumlah"
      value={value}
      min={props.min}
      max={props.max}
      isDisabled={props.isDisabled}
      onChange={setValue}
    />
  );
}

describe("QuantityInput", () => {
  it("steps value with minus and plus buttons", async () => {
    const user = userEvent.setup();
    render(<ControlledQuantity initial="5" min="1" max="10" />);

    const input = screen.getByRole("textbox", { name: "Jumlah" });
    const minus = screen.getByRole("button", { name: "Kurangi jumlah" });
    const plus = screen.getByRole("button", { name: "Tambah jumlah" });

    expect(input).toHaveValue("5");
    await user.click(plus);
    expect(input).toHaveValue("6");
    await user.click(minus);
    await user.click(minus);
    expect(input).toHaveValue("4");
  });

  it("disables decrement at min and increment at max", () => {
    const { rerender } = render(
      <QuantityInput label="Jumlah" value="1" min="1" max="3" onChange={() => {}} />,
    );
    expect(screen.getByRole("button", { name: "Kurangi jumlah" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Tambah jumlah" })).toBeEnabled();

    rerender(
      <QuantityInput label="Jumlah" value="3" min="1" max="3" onChange={() => {}} />,
    );
    expect(screen.getByRole("button", { name: "Kurangi jumlah" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Tambah jumlah" })).toBeDisabled();
  });

  it("supports ArrowUp and ArrowDown keys and ignores modified arrows", async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <QuantityInput label="Jumlah" value="4" min="1" max="10" onChange={onChange} />,
    );

    const input = screen.getByRole("textbox", { name: "Jumlah" });
    await user.click(input);
    await user.keyboard("{ArrowUp}");
    expect(onChange).toHaveBeenCalledWith("5");

    await user.keyboard("{ArrowDown}");
    expect(onChange).toHaveBeenCalledWith("3");

    onChange.mockClear();
    await user.keyboard("{Control>}{ArrowUp}{/Control}");
    await user.keyboard("{Alt>}{ArrowDown}{/Alt}");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("disables input and both step buttons when isDisabled is true", () => {
    render(
      <QuantityInput label="Jumlah" value="5" min="1" max="10" isDisabled onChange={() => {}} />,
    );
    expect(screen.getByRole("textbox", { name: "Jumlah" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Kurangi jumlah" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Tambah jumlah" })).toBeDisabled();
  });
});

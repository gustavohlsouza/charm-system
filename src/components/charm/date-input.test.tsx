import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { DateInput } from "./date-input";
describe("Brazilian date entry", () => {
  it("accepts a Brazilian date and sends its ISO value to period filtering", () => {
    const onChange = vi.fn();
    render(<DateInput aria-label="Data" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Data"), { target: { value: "02/12/2026" } });
    expect(onChange).toHaveBeenCalledWith({ target: { value: "2026-12-02" } });
  });
  it("rejects impossible dates instead of silently rolling into another month", () => {
    const onChange = vi.fn();
    render(<DateInput aria-label="Data" onChange={onChange} />);
    fireEvent.change(screen.getByLabelText("Data"), { target: { value: "31/02/2026" } });
    expect(onChange).not.toHaveBeenCalled();
    expect((screen.getByLabelText("Data") as HTMLInputElement).validity.valid).toBe(false);
  });
});

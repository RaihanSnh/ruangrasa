import { describe, expect, it } from "vitest";
import { isValidTableSelection } from "./table-selection";

describe("table selection", () => {
  const combinations = [
    { table_ids: ["a1", "a2", "a3"] },
    { table_ids: ["b1", "b2"] },
  ];

  it("allows a single configured table", () => {
    expect(isValidTableSelection(["a1"], combinations)).toBe(true);
  });

  it("allows only tables from the same configured combination", () => {
    expect(isValidTableSelection(["a1", "a3"], combinations)).toBe(true);
    expect(isValidTableSelection(["a1", "b1"], combinations)).toBe(false);
  });

  it("rejects empty and duplicate selections", () => {
    expect(isValidTableSelection([], combinations)).toBe(false);
    expect(isValidTableSelection(["a1", "a1"], combinations)).toBe(false);
  });
});

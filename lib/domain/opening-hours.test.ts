import { describe, expect, it } from "vitest";
import { parseOpeningHoursPayload } from "./opening-hours";

describe("parseOpeningHoursPayload", () => {
  it("accepts 7 open days using snake_case or camelCase closed flags", () => {
    const days = Array.from({ length: 7 }, (_, weekday) => ({
      weekday,
      opens: "08:00",
      closes: "22:00",
      is_closed: false,
    }));
    const result = parseOpeningHoursPayload({ days });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.days).toHaveLength(7);
      expect(result.days.every((day) => !day.is_closed && day.opens === "08:00" && day.closes === "22:00")).toBe(true);
    }
  });

  it("accepts fewer than 7 open days and fills omitted weekdays as closed", () => {
    const result = parseOpeningHoursPayload({
      days: [
        { weekday: 1, opens: "09:00:00", closes: "17:00:00", isClosed: false },
        { weekday: 2, opens: "09:00", closes: "17:00", isClosed: false },
        { weekday: 3, opens: "09:00", closes: "17:00", isClosed: false },
        { weekday: 4, opens: "09:00", closes: "17:00", isClosed: false },
      ],
    });
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.days).toHaveLength(7);
      expect(result.days[0]).toEqual({ weekday: 0, opens: null, closes: null, is_closed: true });
      expect(result.days[1]).toEqual({ weekday: 1, opens: "09:00", closes: "17:00", is_closed: false });
      expect(result.days[5]).toEqual({ weekday: 5, opens: null, closes: null, is_closed: true });
    }
  });

  it("ignores time values for closed days and rejects invalid open intervals", () => {
    const validClosed = parseOpeningHoursPayload({
      days: [{ weekday: 0, opens: "", closes: "", isClosed: true }],
    });
    expect(validClosed.ok).toBe(true);

    const invalidInterval = parseOpeningHoursPayload({
      days: [{ weekday: 0, opens: "18:00", closes: "09:00", isClosed: false }],
    });
    expect(invalidInterval.ok).toBe(false);
    if (!invalidInterval.ok) {
      expect(invalidInterval.error).toContain("Jam buka harus lebih awal");
    }
  });
});

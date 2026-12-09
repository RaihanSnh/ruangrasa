import { z } from "zod";

const TIME_PATTERN = /^([01]\d|2[0-3]):[0-5]\d(?::[0-5]\d)?$/;

const rawDaySchema = z.object({
  weekday: z.number().int().min(0).max(6),
  opens: z.string().nullable().optional(),
  closes: z.string().nullable().optional(),
  isClosed: z.boolean().optional(),
  is_closed: z.boolean().optional(),
});

const payloadSchema = z.object({
  days: z.array(rawDaySchema).min(1).max(7),
});

export type NormalizedOpeningHourRow = {
  weekday: number;
  opens: string | null;
  closes: string | null;
  is_closed: boolean;
};

function normalizeTime(value: string | null | undefined): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  if (!trimmed || !TIME_PATTERN.test(trimmed)) return null;
  return trimmed.slice(0, 5);
}

/**
 * Normalizes a 1-to-7 day opening-hours payload into all 7 weekday rows (0..6),
 * filling any omitted weekday as closed and accepting both `isClosed` and `is_closed`.
 */
export function parseOpeningHoursPayload(
  body: unknown,
): { ok: true; days: NormalizedOpeningHourRow[] } | { ok: false; error: string } {
  const parsed = payloadSchema.safeParse(body);
  if (!parsed.success) {
    return { ok: false, error: "Format jadwal buka kafe tidak valid." };
  }

  const byWeekday = new Map<number, NormalizedOpeningHourRow>();

  for (const item of parsed.data.days) {
    if (byWeekday.has(item.weekday)) {
      return { ok: false, error: "Setiap hari hanya boleh muncul sekali." };
    }

    const isClosed = item.isClosed ?? item.is_closed;
    if (typeof isClosed !== "boolean") {
      return { ok: false, error: "Status buka atau tutup setiap hari harus diisi." };
    }

    if (isClosed) {
      byWeekday.set(item.weekday, {
        weekday: item.weekday,
        opens: null,
        closes: null,
        is_closed: true,
      });
      continue;
    }

    const opens = normalizeTime(item.opens);
    const closes = normalizeTime(item.closes);
    if (!opens || !closes) {
      return { ok: false, error: "Isi jam buka dan jam tutup yang valid untuk hari yang buka." };
    }
    if (opens >= closes) {
      return { ok: false, error: "Jam buka harus lebih awal daripada jam tutup." };
    }

    byWeekday.set(item.weekday, {
      weekday: item.weekday,
      opens,
      closes,
      is_closed: false,
    });
  }

  const normalized: NormalizedOpeningHourRow[] = [];
  for (let weekday = 0; weekday < 7; weekday += 1) {
    normalized.push(
      byWeekday.get(weekday) ?? {
        weekday,
        opens: null,
        closes: null,
        is_closed: true,
      },
    );
  }

  return { ok: true, days: normalized };
}

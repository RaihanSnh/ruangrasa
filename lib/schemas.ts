import { z } from "zod";

export const reservationSchema = z.object({
  cafeId: z.uuid(), roomId: z.uuid(), startsAt: z.iso.datetime(), guestCount: z.number().int().min(1).max(100),
  privateRoom: z.boolean().default(false), tableIds: z.array(z.uuid()).max(12).default([]), name: z.string().trim().min(2).max(100), phone: z.string().trim().min(8).max(30), notes: z.string().max(500).default(""),
});
export const reservationStatusSchema = z.object({ status: z.enum(["PENDING_CONFIRMATION", "CONFIRMED", "SEATED", "COMPLETED", "CANCELLED", "REJECTED"]) });

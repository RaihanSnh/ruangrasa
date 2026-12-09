import { createClient as createServiceClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const schema = z
  .object({
    type: z.enum(["MODIFY", "CANCEL"]),
    reason: z.string().trim().min(3, "Alasan minimal 3 karakter.").max(500),
    proposed: z
      .object({
        startsAt: z.iso.datetime().optional(),
        guestCount: z.number().int().min(1).max(100).optional(),
        roomId: z.uuid().optional(),
      })
      .optional(),
  })
  .refine((value) => value.type === "CANCEL" || Boolean(value.proposed && Object.keys(value.proposed).length > 0), {
    message: "Detail perubahan harus diisi.",
  });

export async function GET(_request: Request, context: RouteContext<"/api/reservations/[id]/change-requests">) {
  try {
    const { id } = await context.params;
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { data, error } = await supabase
      .from("reservation_change_requests")
      .select("id,request_type,reason,previous_details,proposed_details,status,reviewed_at,created_at")
      .eq("reservation_id", id)
      .eq("requested_by", user.id)
      .order("created_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({ data });
  } catch {
    return NextResponse.json({ error: "Permintaan perubahan belum dapat dimuat." }, { status: 503 });
  }
}

export async function POST(request: Request, context: RouteContext<"/api/reservations/[id]/change-requests">) {
  try {
    const { id } = await context.params;
    const input = schema.safeParse(await request.json());
    if (!input.success) {
      const firstIssue = input.error.issues[0]?.message;
      return NextResponse.json({ error: firstIssue || "Permintaan perubahan tidak valid." }, { status: 400 });
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

    const { data: reservation, error: reservationError } = await supabase
      .from("reservations")
      .select("id,cafe_id,room_id,guest_count,starts_at,ends_at,status")
      .eq("id", id)
      .eq("customer_id", user.id)
      .single();

    if (reservationError || !reservation) {
      return NextResponse.json({ error: "Reservasi tidak ditemukan." }, { status: 404 });
    }
    if (!["PENDING_PAYMENT", "PENDING_CONFIRMATION", "CONFIRMED"].includes(reservation.status)) {
      return NextResponse.json({ error: "Reservasi tidak dapat diubah lagi." }, { status: 409 });
    }
    if (input.data.type === "MODIFY" && reservation.status === "PENDING_PAYMENT") {
      return NextResponse.json(
        { error: "Selesaikan pembayaran atau ajukan pembatalan sebelum mengubah reservasi." },
        { status: 409 },
      );
    }

    const { data: existingPending } = await supabase
      .from("reservation_change_requests")
      .select("id")
      .eq("reservation_id", id)
      .eq("requested_by", user.id)
      .eq("request_type", input.data.type)
      .eq("status", "PENDING")
      .maybeSingle();

    if (existingPending) {
      return NextResponse.json({ error: "Permintaan serupa sedang menunggu tinjauan kafe." }, { status: 409 });
    }

    if (input.data.type === "MODIFY") {
      const nextGuests = input.data.proposed?.guestCount;
      const nextStartsAt = input.data.proposed?.startsAt;
      const nextRoomId = input.data.proposed?.roomId;

      if (nextGuests !== undefined && nextGuests === reservation.guest_count && !nextStartsAt && !nextRoomId) {
        return NextResponse.json(
          { error: "Jumlah tamu baru harus berbeda dari jumlah tamu saat ini." },
          { status: 400 },
        );
      }

      if (nextGuests !== undefined) {
        const targetRoomId = nextRoomId ?? reservation.room_id;
        const { data: room } = await supabase
          .from("rooms")
          .select("capacity")
          .eq("id", targetRoomId)
          .eq("cafe_id", reservation.cafe_id)
          .maybeSingle();
        if (room && nextGuests > room.capacity) {
          return NextResponse.json(
            { error: `Jumlah tamu melebihi kapasitas ruang (${room.capacity} orang).` },
            { status: 409 },
          );
        }
      }
    }

    const previous = {
      room_id: reservation.room_id,
      guest_count: reservation.guest_count,
      starts_at: reservation.starts_at,
      ends_at: reservation.ends_at,
      status: reservation.status,
    };
    const proposed = {
      ...(input.data.proposed?.startsAt ? { starts_at: input.data.proposed.startsAt } : {}),
      ...(input.data.proposed?.guestCount ? { guest_count: input.data.proposed.guestCount } : {}),
      ...(input.data.proposed?.roomId ? { room_id: input.data.proposed.roomId } : {}),
    };

    const { data, error } = await supabase
      .from("reservation_change_requests")
      .insert({
        cafe_id: reservation.cafe_id,
        reservation_id: id,
        requested_by: user.id,
        request_type: input.data.type,
        reason: input.data.reason,
        previous_details: previous,
        proposed_details: proposed,
      })
      .select()
      .single();

    if (error) throw error;

    // Best-effort notification to cafe operators if service role key is available.
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const secret = process.env.SUPABASE_SECRET_KEY;
    if (url && secret) {
      try {
        const service = createServiceClient(url, secret, {
          auth: { autoRefreshToken: false, persistSession: false },
        });
        const { data: members } = await service
          .from("cafe_memberships")
          .select("user_id")
          .eq("cafe_id", reservation.cafe_id)
          .in("role", ["ADMIN", "STAFF"]);
        if (members?.length) {
          await service.from("notifications").insert(
            members.map((member) => ({
              cafe_id: reservation.cafe_id,
              user_id: member.user_id,
              title: input.data.type === "CANCEL" ? "Permintaan pembatalan" : "Permintaan ubah reservasi",
              body:
                input.data.type === "CANCEL"
                  ? "Pelanggan mengajukan pembatalan reservasi."
                  : "Pelanggan mengajukan perubahan jumlah tamu.",
              event_type: "RESERVATION_CHANGE_REQUESTED",
              related_reservation_id: id,
            })),
          );
        }
      } catch {
        // Non-blocking notification failure.
      }
    }

    return NextResponse.json({ data }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "Permintaan perubahan belum dapat disimpan." }, { status: 503 });
  }
}

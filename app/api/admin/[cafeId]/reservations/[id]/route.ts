import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const schema = z.object({ status: z.enum(["PENDING_CONFIRMATION", "CONFIRMED", "SEATED", "COMPLETED", "CANCELLED", "REJECTED"]) });
const transitions: Record<string, string[]> = {
  PENDING_CONFIRMATION: ["CONFIRMED", "REJECTED", "CANCELLED"], PENDING_PAYMENT: ["CANCELLED", "EXPIRED"],
  CONFIRMED: ["SEATED", "CANCELLED"], SEATED: ["COMPLETED"], COMPLETED: [], CANCELLED: [], REJECTED: [], EXPIRED: [],
};

export async function PATCH(request: Request, context: RouteContext<"/api/admin/[cafeId]/reservations/[id]">) {
  try {
    const { cafeId, id } = await context.params;
    const body = schema.safeParse(await request.json());
    if (!body.success) return NextResponse.json({ error: "Status tidak valid." }, { status: 400 });
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    const { data: membership } = await supabase.from("cafe_memberships").select("role").eq("cafe_id", cafeId).eq("user_id", user.id).maybeSingle();
    if (!membership) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    const { data: reservation, error: readError } = await supabase.from("reservations").select("id,status").eq("id", id).eq("cafe_id", cafeId).single();
    if (readError || !reservation) return NextResponse.json({ error: "Reservasi tidak ditemukan." }, { status: 404 });
    if (!transitions[reservation.status]?.includes(body.data.status)) return NextResponse.json({ error: "Perubahan status tidak diizinkan." }, { status: 409 });
    const { data, error } = await supabase.rpc("transition_reservation", { p_cafe_id:cafeId, p_reservation_id:id, p_status:body.data.status });
    if (error) throw error;
    return NextResponse.json({ data });
  } catch { return NextResponse.json({ error: "Gagal memperbarui reservasi." }, { status: 500 }); }
}

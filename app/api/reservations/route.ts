import { NextResponse } from "next/server";
import { reservationSchema } from "@/lib/schemas";
import { createClient } from "@/lib/supabase/server";

export async function GET() {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Silakan masuk terlebih dahulu." }, { status: 401 });
    const { data, error } = await supabase.from("reservations").select("*,cafes(name,slug,city),rooms(name,room_type)").order("starts_at", { ascending: false });
    if (error) throw error;
    return NextResponse.json({ data });
  } catch { return NextResponse.json({ error: "Layanan database belum dikonfigurasi." }, { status: 503 }); }
}

export async function POST(request: Request) {
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (!user) return NextResponse.json({ error: "Silakan masuk untuk membuat reservasi." }, { status: 401 });
    const input = reservationSchema.safeParse(await request.json());
    if (!input.success) return NextResponse.json({ error: "Data reservasi tidak valid.", details: input.error.flatten() }, { status: 400 });
    const value = input.data;
    const { data, error } = await supabase.rpc("reserve_tables_selected", {
      p_cafe_id: value.cafeId, p_room_id: value.roomId, p_starts_at: value.startsAt, p_guest_count: value.guestCount,
      p_private: value.privateRoom, p_name: value.name, p_phone: value.phone, p_notes: value.notes, p_table_ids: value.tableIds,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 409 });
    const { data: allocation } = await supabase.from("reservation_tables").select("cafe_tables(label)").eq("reservation_id", data.id);
    return NextResponse.json({ data: { ...data, table_labels: (allocation ?? []).map((row) => (row.cafe_tables as unknown as { label: string } | null)?.label).filter(Boolean) } }, { status: 201 });
  } catch { return NextResponse.json({ error: "Tidak dapat membuat reservasi saat ini." }, { status: 503 }); }
}

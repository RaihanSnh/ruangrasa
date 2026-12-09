import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const querySchema = z.object({ roomId: z.uuid(), startsAt: z.iso.datetime() });

export async function GET(request: NextRequest, context: RouteContext<"/api/cafes/[slug]/availability">) {
  const input = querySchema.safeParse(Object.fromEntries(request.nextUrl.searchParams));
  if (!input.success) return NextResponse.json({ error: "Tanggal, waktu, atau ruang tidak valid." }, { status: 400 });

  try {
    const { slug } = await context.params;
    const supabase = await createClient();
    const { data: cafe } = await supabase.from("cafes").select("id").eq("slug", slug).eq("is_active", true).eq("is_public", true).single();
    if (!cafe) return NextResponse.json({ error: "Kafe tidak ditemukan." }, { status: 404 });

    const [availability, combinations] = await Promise.all([
      supabase.rpc("get_room_availability", { p_cafe_id: cafe.id, p_room_id: input.data.roomId, p_starts_at: input.data.startsAt }),
      supabase.rpc("get_room_table_combinations", { p_cafe_id: cafe.id, p_room_id: input.data.roomId }),
    ]);
    if (availability.error) throw availability.error;
    if (combinations.error) throw combinations.error;
    return NextResponse.json({ data: availability.data ?? [], combinations: combinations.data ?? [] });
  } catch {
    return NextResponse.json({ error: "Ketersediaan belum dapat dimuat." }, { status: 503 });
  }
}

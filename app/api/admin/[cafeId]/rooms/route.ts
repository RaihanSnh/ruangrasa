import { NextResponse } from "next/server";
import { z } from "zod";
import { requireCafeMembership } from "@/lib/authz";

const schema = z.object({
  floorId: z.uuid({ message: "Pilih lantai terlebih dahulu." }),
  name: z.string().trim().min(2, "Nama ruang minimal 2 karakter.").max(80),
  roomType: z.enum(["INDOOR", "OUTDOOR", "PRIVATE", "SMOKING", "NON_SMOKING", "OTHER"]),
  description: z.string().max(1000).nullish().transform((value) => value ?? ""),
  capacity: z.number().int().min(1, "Kapasitas minimal 1 orang.").max(200),
  smokingPolicy: z.string().max(80).nullish().transform((value) => value?.trim() || "NON_SMOKING"),
  rules: z.array(z.string().max(150)).max(20).default([]),
  amenities: z.array(z.string().max(60)).max(30).default([]),
});

export async function GET(_request: Request, context: RouteContext<"/api/admin/[cafeId]/rooms">) {
  const { cafeId } = await context.params;
  const access = await requireCafeMembership(cafeId);
  if (access.status !== 200) return NextResponse.json({ error: "Akses ditolak." }, { status: access.status });
  const { data, error } = await access.supabase
    .from("rooms")
    .select("*,cafe_floors(name,floor_number,accessibility)")
    .eq("cafe_id", cafeId)
    .order("name");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

export async function POST(request: Request, context: RouteContext<"/api/admin/[cafeId]/rooms">) {
  const { cafeId } = await context.params;
  const access = await requireCafeMembership(cafeId, ["ADMIN"]);
  if (access.status !== 200) {
    return NextResponse.json({ error: "Hanya Admin kafe yang dapat mengelola ruang." }, { status: access.status });
  }
  const input = schema.safeParse(await request.json());
  if (!input.success) {
    const firstIssue = input.error.issues[0]?.message;
    return NextResponse.json(
      { error: firstIssue || "Data ruang tidak valid.", details: input.error.flatten() },
      { status: 400 },
    );
  }
  const v = input.data;
  const { data, error } = await access.supabase
    .from("rooms")
    .insert({
      cafe_id: cafeId,
      floor_id: v.floorId,
      name: v.name,
      room_type: v.roomType,
      description: v.description,
      capacity: v.capacity,
      smoking_policy: v.smokingPolicy,
      rules: v.rules,
      amenities: v.amenities,
    })
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 409 });
  return NextResponse.json({ data }, { status: 201 });
}

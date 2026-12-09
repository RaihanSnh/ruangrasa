import { NextResponse } from "next/server";
import { requireCafeMembership } from "@/lib/authz";
import { parseOpeningHoursPayload } from "@/lib/domain/opening-hours";

export async function GET(_request: Request, context: RouteContext<"/api/admin/[cafeId]/hours">) {
  const { cafeId } = await context.params;
  const access = await requireCafeMembership(cafeId, ["ADMIN"]);
  if (access.status !== 200) return NextResponse.json({ error: "Akses ditolak." }, { status: access.status });
  const { data, error } = await access.supabase
    .from("cafe_opening_hours")
    .select("weekday,opens,closes,is_closed")
    .eq("cafe_id", cafeId)
    .order("weekday");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ data });
}

export async function PUT(request: Request, context: RouteContext<"/api/admin/[cafeId]/hours">) {
  const { cafeId } = await context.params;
  const access = await requireCafeMembership(cafeId, ["ADMIN"]);
  if (access.status !== 200) return NextResponse.json({ error: "Akses ditolak." }, { status: access.status });

  const parsed = parseOpeningHoursPayload(await request.json());
  if (!parsed.ok) {
    return NextResponse.json({ error: parsed.error }, { status: 400 });
  }

  const rows = parsed.days.map((day) => ({
    cafe_id: cafeId,
    weekday: day.weekday,
    opens: day.opens,
    closes: day.closes,
    is_closed: day.is_closed,
  }));

  const { data, error } = await access.supabase
    .from("cafe_opening_hours")
    .upsert(rows, { onConflict: "cafe_id,weekday" })
    .select();

  if (error) return NextResponse.json({ error: error.message }, { status: 409 });
  return NextResponse.json({ data });
}

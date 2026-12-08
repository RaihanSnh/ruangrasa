import { NextResponse } from "next/server";
import { getCafe } from "@/lib/data/cafes";

export async function GET(_request: Request, context: RouteContext<"/api/cafes/[slug]">) {
  const { slug } = await context.params;
  const cafe = await getCafe(slug);
  if (!cafe) return NextResponse.json({ error: "Kafe tidak ditemukan." }, { status: 404 });
  return NextResponse.json({ data: cafe });
}

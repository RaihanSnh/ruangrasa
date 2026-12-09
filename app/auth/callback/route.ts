import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: NextRequest) {
  const requested = request.nextUrl.searchParams.get("next") ?? "/dashboard";
  const destination = requested.startsWith("/") && !requested.startsWith("//") ? requested : "/dashboard";
  const code = request.nextUrl.searchParams.get("code");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(destination, request.url));
  }

  const loginUrl = new URL("/login", request.url);
  loginUrl.searchParams.set("auth", "confirmation-failed");
  return NextResponse.redirect(loginUrl);
}

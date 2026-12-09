import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DashboardClient } from "@/components/dashboard-client";
import type { ChangeRequestItem } from "@/components/reservation-actions";
import { Suspense } from "react";
import { connection } from "next/server";

export default function DashboardPage() {
  return (
    <Suspense fallback={<main className="dashboard-page"><div className="page-loading">Membuka dashboard...</div></main>}>
      <DashboardContent />
    </Suspense>
  );
}

async function DashboardContent() {
  await connection();
  let name = "";
  let email = "";
  let reservations: Parameters<typeof DashboardClient>[0]["reservations"] = [];
  let cafes: Parameters<typeof DashboardClient>[0]["cafes"] = [];
  let changeRequestsByReservation: Record<string, ChangeRequestItem[]> = {};
  let error = "";

  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    return <DashboardClient name="" email="" reservations={[]} cafes={[]} isMember={false} error="config" />;
  }

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login?next=%2Fdashboard");

  name = String(user.user_metadata?.full_name ?? "");
  email = user.email ?? "";

  const [reservationData, membershipData, changeRequestData] = await Promise.all([
    supabase
      .from("reservations")
      .select(
        "id,cafe_id,guest_count,starts_at,status,customer_name,customer_phone,deposit_amount,cafes(name,slug,city),rooms(name,room_type),reservation_tables(cafe_tables(label))",
      )
      .order("starts_at", { ascending: false })
      .limit(20),
    supabase.from("cafe_memberships").select("cafe_id,role,cafes(id,slug,name)").eq("user_id", user.id),
    supabase
      .from("reservation_change_requests")
      .select("id,reservation_id,request_type,reason,proposed_details,status,created_at")
      .eq("requested_by", user.id)
      .order("created_at", { ascending: false })
      .limit(50),
  ]);

  if (reservationData.error || membershipData.error) error = "data";
  reservations = (reservationData.data ?? []) as unknown as typeof reservations;
  cafes = (membershipData.data ?? []).flatMap((m) => {
    const c = m.cafes as unknown as { id: string; slug: string; name: string } | null;
    return c ? [{ ...c, role: m.role }] : [];
  });

  changeRequestsByReservation = {};
  for (const row of (changeRequestData.data ?? []) as ChangeRequestItem[]) {
    if (!changeRequestsByReservation[row.reservation_id]) {
      changeRequestsByReservation[row.reservation_id] = [];
    }
    changeRequestsByReservation[row.reservation_id].push(row);
  }

  return (
    <DashboardClient
      name={name}
      email={email}
      reservations={reservations}
      cafes={cafes}
      changeRequestsByReservation={changeRequestsByReservation}
      isMember={cafes.length > 0}
      error={error || undefined}
    />
  );
}

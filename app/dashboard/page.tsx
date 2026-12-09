import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DashboardClient } from "@/components/dashboard-client";
import { Suspense } from "react";
import { connection } from "next/server";

export default function DashboardPage(){
  return <Suspense fallback={<main className="dashboard-page"><div className="page-loading">Membuka dashboard...</div></main>}><DashboardContent/></Suspense>;
}

async function DashboardContent(){
  await connection();
  let name="",email="",reservations:Parameters<typeof DashboardClient>[0]["reservations"]=[],cafes:Parameters<typeof DashboardClient>[0]["cafes"]=[],error="";
  if(!process.env.NEXT_PUBLIC_SUPABASE_URL||!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY)return <DashboardClient name="" email="" reservations={[]} cafes={[]} isMember={false} error="config"/>;
  {
    const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect("/login?next=%2Fdashboard");
    name=String(user.user_metadata?.full_name??"");email=user.email??"";
    const [reservationData,membershipData]=await Promise.all([
      supabase.from("reservations").select("id,cafe_id,guest_count,starts_at,status,customer_name,customer_phone,deposit_amount,cafes(name,slug,city),rooms(name,room_type),reservation_tables(cafe_tables(label))").order("starts_at",{ascending:false}).limit(20),
      supabase.from("cafe_memberships").select("cafe_id,role,cafes(id,slug,name)").eq("user_id",user.id),
    ]);
    if(reservationData.error||membershipData.error)error="data";
    reservations=(reservationData.data??[]) as unknown as typeof reservations;
    cafes=(membershipData.data??[]).flatMap((m)=>{const c=m.cafes as unknown as {id:string;slug:string;name:string}|null;return c?[{...c,role:m.role}]:[];});
  }
  return <DashboardClient name={name} email={email} reservations={reservations} cafes={cafes} isMember={cafes.length>0} error={error||undefined}/>;
}

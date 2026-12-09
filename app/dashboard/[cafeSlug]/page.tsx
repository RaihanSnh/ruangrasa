import Link from "next/link";
import {redirect,notFound} from "next/navigation";
import {Armchair,CalendarDays,Coffee,Settings2,Utensils} from "lucide-react";
import {Suspense} from "react";
import {connection} from "next/server";
import {createClient} from "@/lib/supabase/server";
import {CafeReservationsLive} from "@/components/cafe-reservations-live";
import {CafeAdminManager} from "@/components/cafe-admin-manager";
import {ChangeRequestQueue} from "@/components/change-request-queue";
import {CafeScheduleManager} from "@/components/cafe-schedule-manager";
import {CafeInventoryManager} from "@/components/cafe-inventory-manager";
import {CafeOrderQueue} from "@/components/cafe-order-queue";
import {CafeRefundQueue} from "@/components/cafe-refund-queue";
import {CafeBrandingManager} from "@/components/cafe-branding-manager";
import {CafeFloorMap} from "@/components/cafe-floor-map";

export default function CafeDashboardPage({params}:PageProps<"/dashboard/[cafeSlug]">){
 return <Suspense fallback={<main className="dashboard-page"><div className="page-loading">Membuka operasional kafe...</div></main>}><CafeDashboard params={params}/></Suspense>;
}

async function CafeDashboard({params}:{params:Promise<{cafeSlug:string}>}){
 await connection();
 const {cafeSlug}=await params;const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)redirect(`/login?next=${encodeURIComponent(`/dashboard/${cafeSlug}`)}`);
 const {data:cafe}=await supabase.from("cafes").select("id,name,slug,description,address,city,timezone,reservation_duration_minutes,buffer_minutes,deposit_type,deposit_value,auto_confirm,primary_color,secondary_color,logo_url,cover_url").eq("slug",cafeSlug).single();if(!cafe)notFound();
 const {data:membership}=await supabase.from("cafe_memberships").select("role,can_manage_orders,can_manage_reservations").eq("cafe_id",cafe.id).eq("user_id",user.id).maybeSingle();if(!membership)notFound();
 const {data:reservations}=await supabase.from("reservations").select("id,guest_count,starts_at,status,customer_name,customer_phone,rooms(name)").eq("cafe_id",cafe.id).order("starts_at",{ascending:true}).limit(50);
 const rows=(reservations??[]) as unknown as {id:string;guest_count:number;starts_at:string;status:string;customer_name:string;customer_phone:string;rooms:{name:string}|null}[];
 const today=new Date().toLocaleDateString("en-CA",{timeZone:cafe.timezone});const todays=rows.filter(row=>new Intl.DateTimeFormat("en-CA",{timeZone:cafe.timezone,year:"numeric",month:"2-digit",day:"2-digit"}).format(new Date(row.starts_at))===today);
 const orderData=membership.role==="ADMIN"||membership.can_manage_orders?await supabase.from("pre_orders").select("id,status,subtotal,reservations(customer_name,starts_at),pre_order_items(item_name,quantity)").eq("cafe_id",cafe.id).order("created_at",{ascending:false}).limit(30):null;
 const canManageReservations=membership.role==="ADMIN"||membership.can_manage_reservations;
 const changeRequestsData=canManageReservations?await supabase.from("reservation_change_requests").select("id,request_type,reason,proposed_details,created_at,reservations(customer_name,starts_at,guest_count)").eq("cafe_id",cafe.id).eq("status","PENDING").order("created_at",{ascending:true}):null;
 const now=new Date().toISOString();
 const [mapRooms,mapTables,currentBookings]=await Promise.all([
  supabase.from("rooms").select("id,name,room_type").eq("cafe_id",cafe.id).eq("is_active",true),
  supabase.from("cafe_tables").select("id,label,capacity,status,room_id").eq("cafe_id",cafe.id),
  supabase.from("reservations").select("id,room_id,allocation,status,hold_expires_at").eq("cafe_id",cafe.id).in("status",["PENDING_PAYMENT","PENDING_CONFIRMATION","CONFIRMED","SEATED"]).lte("starts_at",now).gt("ends_at",now),
 ]);
 const activeBookings=(currentBookings.data??[]).filter(booking=>booking.status!=="PENDING_PAYMENT"||(booking.hold_expires_at!==null&&booking.hold_expires_at>now));
 const bookingIds=activeBookings.map(booking=>booking.id);const assignments=bookingIds.length?await supabase.from("reservation_tables").select("reservation_id,table_id").eq("cafe_id",cafe.id).in("reservation_id",bookingIds):{data:[]};
 const heldBookingIds=new Set(activeBookings.filter(booking=>booking.status==="PENDING_PAYMENT").map(booking=>booking.id));
 const occupiedTables=(assignments.data??[]).filter(item=>!heldBookingIds.has(item.reservation_id)).map(item=>item.table_id);
 const heldTables=(assignments.data??[]).filter(item=>heldBookingIds.has(item.reservation_id)).map(item=>item.table_id);
 const privateRooms=activeBookings.filter(booking=>booking.allocation==="PRIVATE_ROOM").map(booking=>({room_id:booking.room_id,status:booking.status}));
 const adminData=membership.role==="ADMIN"?await Promise.all([
  supabase.from("cafe_floors").select("id,name,floor_number,accessibility").eq("cafe_id",cafe.id).order("floor_number"),
  supabase.from("rooms").select("id,name,capacity,room_type").eq("cafe_id",cafe.id),
  supabase.from("cafe_tables").select("id,room_id,label,capacity,status,rooms(name)").eq("cafe_id",cafe.id),
  supabase.from("menu_categories").select("id,name").eq("cafe_id",cafe.id).order("sort_order"),
  supabase.from("cafe_opening_hours").select("weekday,opens,closes,is_closed").eq("cafe_id",cafe.id).order("weekday"),
  supabase.from("cafe_closures").select("id,closed_on,reason").eq("cafe_id",cafe.id).gte("closed_on",new Date().toISOString().slice(0,10)).order("closed_on"),
  supabase.from("menu_items").select("id,name,price,stock,is_available,menu_categories(name)").eq("cafe_id",cafe.id).order("name"),
  supabase.from("refunds").select("id,status,requested_amount,reason,transaction_reference,created_at,reservations(customer_name,starts_at),payments(provider)").eq("cafe_id",cafe.id).in("status",["REQUESTED","APPROVED","PROCESSING"]).order("created_at",{ascending:true}),
 ]):null;

 return <main className="dashboard-page">
  <nav className="topbar wrap"><Link className="brand" href="/"><span className="brand-mark"><Coffee size={19}/></span> ruang<span>rasa</span></Link><Link className="login-link" href="/dashboard">← Dashboard pelanggan</Link></nav>
  <div className="dashboard-shell"><aside className="dashboard-sidebar"><small>{membership.role} · OPERASIONAL</small><nav className="dashboard-nav"><Link className="active" href={`/dashboard/${cafeSlug}`}><Coffee size={15}/> Ringkasan</Link><a href="#jadwal"><CalendarDays size={15}/> Reservasi</a><a href="#ruang"><Armchair size={15}/> Ruang dan meja</a><a href="#pesanan"><Utensils size={15}/> Pre-order</a>{canManageReservations&&<a href="#permintaan"><CalendarDays size={15}/> Permintaan</a>}{membership.role==="ADMIN"&&<a href="#pengaturan"><Settings2 size={15}/> Pengaturan kafe</a>}</nav></aside>
   <section className="dashboard-content"><div className="dashboard-heading"><div><span className="eyebrow">OPERASIONAL KAFE</span><h1>{cafe.name}</h1><p>Reservasi, meja, dan pesanan aktif.</p></div><Link className="button button-dark" href={`/cafes/${cafeSlug}`} target="_blank">Halaman publik ↗</Link></div>
    <div className="stats-grid"><div className="stat-card"><span>Reservasi hari ini</span><strong>{todays.length}</strong></div><div className="stat-card"><span>Perlu konfirmasi</span><strong>{rows.filter(row=>row.status==="PENDING_CONFIRMATION").length}</strong></div><div className="stat-card"><span>Dikonfirmasi</span><strong>{rows.filter(row=>row.status==="CONFIRMED").length}</strong></div><div className="stat-card"><span>Total tamu hari ini</span><strong>{todays.reduce((sum,row)=>sum+row.guest_count,0)}</strong></div></div>
    <section className="dashboard-section" id="jadwal"><h2>Jadwal reservasi</h2><CafeReservationsLive cafeId={cafe.id} initial={rows}/></section>
    <div id="ruang"><CafeFloorMap rooms={(mapRooms.data??[]) as unknown as React.ComponentProps<typeof CafeFloorMap>["rooms"]} tables={(mapTables.data??[]) as unknown as React.ComponentProps<typeof CafeFloorMap>["tables"]} occupiedTables={occupiedTables} heldTables={heldTables} privateRooms={privateRooms}/></div>
    {orderData&&<div id="pesanan"><CafeOrderQueue cafeId={cafe.id} initial={(orderData.data??[]) as unknown as React.ComponentProps<typeof CafeOrderQueue>["initial"]}/></div>}
    {changeRequestsData&&<div id="permintaan"><ChangeRequestQueue cafeId={cafe.id} requests={(changeRequestsData.data??[]) as unknown as React.ComponentProps<typeof ChangeRequestQueue>["requests"]}/></div>}
    {adminData&&<><CafeRefundQueue cafeId={cafe.id} refunds={(adminData[7].data??[]) as unknown as React.ComponentProps<typeof CafeRefundQueue>["refunds"]}/><div className="setup-note"><h2>Status pembayaran</h2><p>Status pembayaran diperbarui setelah provider memverifikasi transaksi. Refund harus diproses melalui provider sebelum nomor referensinya dicatat.</p></div><div id="pengaturan"><CafeAdminManager cafeId={cafe.id} cafe={cafe} floors={adminData[0].data??[]} rooms={adminData[1].data??[]} tables={adminData[2].data??[]} categories={adminData[3].data??[]}/><CafeInventoryManager cafeId={cafe.id} tables={(adminData[2].data??[]) as unknown as React.ComponentProps<typeof CafeInventoryManager>["tables"]} items={(adminData[6].data??[]) as unknown as React.ComponentProps<typeof CafeInventoryManager>["items"]}/><CafeScheduleManager cafeId={cafe.id} hours={adminData[4].data??[]} closures={adminData[5].data??[]}/><CafeBrandingManager cafeId={cafe.id} logoUrl={cafe.logo_url} coverUrl={cafe.cover_url}/></div></>}
   </section></div>
 </main>;
}

"use client";

import { useEffect,useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2,Clock3 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { NotificationInbox } from "@/components/notification-inbox";

type Reservation={id:string;guest_count:number;starts_at:string;status:string;customer_name:string;customer_phone:string;rooms:{name:string}|null};
const nextAction:Record<string,{status:string,label:string}|undefined>={PENDING_CONFIRMATION:{status:"CONFIRMED",label:"Konfirmasi"},CONFIRMED:{status:"SEATED",label:"Tandai hadir"},SEATED:{status:"COMPLETED",label:"Selesaikan"}};
export function CafeReservationsLive({cafeId,initial}:{cafeId:string;initial:Reservation[]}){
 const rows=initial;const [busy,setBusy]=useState("");const [notice,setNotice]=useState("");const router=useRouter();
 useEffect(()=>{let active=true;let client:ReturnType<typeof createClient>|undefined;try{client=createClient();const channel=client.channel(`cafe-${cafeId}-reservations`).on("postgres_changes",{event:"*",schema:"public",table:"reservations",filter:`cafe_id=eq.${cafeId}`},()=>{if(active)router.refresh()}).subscribe();return()=>{active=false;void client?.removeChannel(channel)}}catch{return()=>{active=false}}},[cafeId,router]);
 async function update(id:string,status:string){setBusy(id);setNotice("");try{const response=await fetch(`/api/admin/${cafeId}/reservations/${id}`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({status})});const result=await response.json();if(!response.ok)throw new Error(result.error??"Perubahan status ditolak.");setNotice("Status reservasi diperbarui.");router.refresh()}catch(error){setNotice(error instanceof Error?error.message:"Gagal memperbarui reservasi.")}finally{setBusy("")}}
 return <><div className="live-indicator"><span/> Pembaruan langsung aktif <NotificationInbox/></div>{notice&&<p role="status" className="form-message">{notice}</p>}{rows.length===0?<div className="dashboard-empty">Belum ada reservasi. Pesanan baru akan tampil di sini secara langsung.</div>:rows.map(r=><div className="reservation-row operational-row" key={r.id}><div><strong>{r.customer_name}</strong><small>{r.customer_phone} · {r.guest_count} tamu</small></div><div><strong>{new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Jakarta"}).format(new Date(r.starts_at))}</strong><small>{r.rooms?.name??"Ruang"}</small></div><span className={`status-pill ${r.status.toLowerCase()}`}>{r.status.replaceAll("_"," ")}</span>{nextAction[r.status]?<button className="reservation-operation" disabled={busy===r.id} onClick={()=>update(r.id,nextAction[r.status]!.status)}>{busy===r.id?"Menyimpan...":nextAction[r.status]!.label}</button>:r.status==="PENDING_PAYMENT"?<span className="reservation-action-note"><Clock3 size={14}/> Menunggu pembayaran</span>:r.status==="COMPLETED"?<span className="reservation-action-note"><CheckCircle2 size={14}/> Selesai</span>:<span className="reservation-action-note"><Clock3 size={14}/> {r.status}</span>}</div>)}</>;
}

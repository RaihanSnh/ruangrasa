"use client";

import { useEffect,useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { rupiah } from "@/lib/format";

type Order={id:string;status:string;subtotal:number;reservations:{customer_name:string;starts_at:string}|null;pre_order_items:{item_name:string;quantity:number}[]};
const next:Record<string,{status:string;label:string}|undefined>={SUBMITTED:{status:"PREPARING",label:"Mulai siapkan"},PREPARING:{status:"READY",label:"Tandai siap"},READY:{status:"SERVED",label:"Tandai disajikan"}};
export function CafeOrderQueue({cafeId,initial}:{cafeId:string;initial:Order[]}){
 const router=useRouter();const [busy,setBusy]=useState("");const [message,setMessage]=useState("");
 useEffect(()=>{const supabase=createClient();const channel=supabase.channel(`cafe-${cafeId}-orders`).on("postgres_changes",{event:"*",schema:"public",table:"pre_orders",filter:`cafe_id=eq.${cafeId}`},()=>router.refresh()).subscribe();return()=>{void supabase.removeChannel(channel)}},[cafeId,router]);
 async function update(id:string,status:string){setBusy(id);setMessage("");try{const response=await fetch(`/api/admin/${cafeId}/pre-orders/${id}`,{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({status})});const result=await response.json();if(!response.ok)throw new Error(result.error??"Status pesanan tidak berubah.");setMessage("Status pre-order diperbarui.");router.refresh()}catch(error){setMessage(error instanceof Error?error.message:"Status pesanan tidak berubah.")}finally{setBusy("")}}
 return <section className="dashboard-section order-queue"><div className="section-heading"><div><span className="eyebrow">DAPUR</span><h2>Pre-order masuk</h2></div><span className="queue-count">{initial.filter(order=>!['SERVED','CANCELLED'].includes(order.status)).length}</span></div>{initial.length===0?<p className="dashboard-empty">Belum ada pre-order masuk.</p>:initial.map(order=><article className="order-card" key={order.id}><div className="order-card-heading"><div><strong>{order.reservations?.customer_name??"Pelanggan"}</strong><small>{order.reservations?new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Jakarta"}).format(new Date(order.reservations.starts_at)):""}</small></div><span className={`status-pill ${order.status.toLowerCase()}`}>{order.status}</span></div><ul>{order.pre_order_items.map((item,index)=><li key={`${item.item_name}-${index}`}>{item.quantity} × {item.item_name}</li>)}</ul><div className="order-card-footer"><strong>{rupiah(Number(order.subtotal))}</strong>{next[order.status]&&<button disabled={busy===order.id} onClick={()=>void update(order.id,next[order.status]!.status)}>{busy===order.id?"Menyimpan...":next[order.status]!.label}</button>}</div></article>)}{message&&<p role="status" className="action-message">{message}</p>}</section>;
}

"use client";

import { useCallback,useEffect,useState } from "react";
import { Bell,Check } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Notice={id:string;title:string;body:string;event_type:string;related_reservation_id:string|null;read_at:string|null;created_at:string};
export function NotificationInbox(){
 const [items,setItems]=useState<Notice[]>([]);const [open,setOpen]=useState(false);
 const refresh=useCallback(async()=>{const response=await fetch("/api/notifications");if(response.ok){const result=await response.json();setItems(result.data??[])}},[]);
 useEffect(()=>{let client:ReturnType<typeof createClient>|undefined;let channel:ReturnType<ReturnType<typeof createClient>["channel"]>|undefined;let active=true;void fetch("/api/notifications").then(async response=>response.ok?response.json():null).then(result=>{if(active&&result)setItems(result.data??[])});try{client=createClient();void client.auth.getUser().then(({data:{user}})=>{if(!active||!user)return;channel=client!.channel(`user-${user.id}-notifications`).on("postgres_changes",{event:"INSERT",schema:"public",table:"notifications",filter:`user_id=eq.${user.id}`},()=>{if(active)void refresh()}).subscribe()});return()=>{active=false;if(channel&&client)void client.removeChannel(channel)}}catch{return()=>{active=false}}},[refresh]);
 async function markRead(id:string){await fetch("/api/notifications",{method:"PATCH",headers:{"content-type":"application/json"},body:JSON.stringify({id,read:true})});setItems(list=>list.map(item=>item.id===id?{...item,read_at:new Date().toISOString()}:item))}
 const unread=items.filter(item=>!item.read_at).length;
 return <div className="notification-wrap"><button className="notification-button" aria-label={`Notifikasi${unread?`, ${unread} belum dibaca`:""}`} onClick={()=>setOpen(value=>!value)}><Bell size={16}/>{unread>0&&<span>{unread>9?"9+":unread}</span>}</button>{open&&<div className="notification-popover"><div className="notification-heading"><strong>Notifikasi</strong><small>{unread} belum dibaca</small></div>{items.length===0?<p className="notification-empty">Belum ada kabar baru.</p>:items.slice(0,10).map(item=><button className={`notification-item ${item.read_at?"read":"unread"}`} key={item.id} onClick={()=>void markRead(item.id)}><span><b>{item.title}</b><small>{item.body}</small><time>{new Intl.DateTimeFormat("id-ID",{dateStyle:"medium",timeStyle:"short",timeZone:"Asia/Jakarta"}).format(new Date(item.created_at))}</time></span>{!item.read_at&&<Check size={14}/>}</button>)}</div>}</div>;
}

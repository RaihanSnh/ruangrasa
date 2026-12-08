"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

export function ReservationActions({id,guests,status}:{id:string;guests:number;status:string}){
 const router=useRouter();const [mode,setMode]=useState<""|"modify"|"cancel">("");const [message,setMessage]=useState("");const [pending,setPending]=useState(false);
 async function submit(form:FormData){setPending(true);setMessage("");try{const type=mode==="cancel"?"CANCEL":"MODIFY";const proposed=type==="MODIFY"?{guestCount:Number(form.get("guestCount"))}:undefined;const response=await fetch(`/api/reservations/${id}/change-requests`,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({type,reason:String(form.get("reason")??""),...(proposed?{proposed}:{})})});const result=await response.json();if(!response.ok)throw new Error(result.error??"Permintaan belum tersimpan.");setMessage("Permintaan terkirim. Kafe akan meninjau perubahan ini.");setMode("");router.refresh()}catch(error){setMessage(error instanceof Error?error.message:"Permintaan belum tersimpan.")}finally{setPending(false)}}
 if(!["PENDING_PAYMENT","PENDING_CONFIRMATION","CONFIRMED"].includes(status))return null;
 return <div className="reservation-actions"><div className="reservation-action-buttons"><button type="button" onClick={()=>setMode(mode==="modify"?"":"modify")}>Ubah jumlah tamu</button><button type="button" onClick={()=>setMode(mode==="cancel"?"":"cancel")}>Minta pembatalan</button></div>{mode&&<form action={submit} className="reservation-request-form"><strong>{mode==="cancel"?"Pembatalan reservasi":"Ubah jumlah tamu"}</strong>{mode==="modify"&&<label>Jumlah tamu<input name="guestCount" type="number" min="1" max="100" defaultValue={guests} required/></label>}<label>Alasan<input name="reason" minLength={3} maxLength={500} placeholder={mode==="cancel"?"Tulis alasan pembatalan":"Tulis alasan perubahan"} required/></label><button className="button button-dark button-small" disabled={pending}>{pending?"Mengirim...":"Kirim permintaan"}</button></form>}{message&&<p role="status" className="action-message">{message}</p>}</div>;
}

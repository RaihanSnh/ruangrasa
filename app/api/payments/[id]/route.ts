import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
export async function GET(_request:Request,context:RouteContext<"/api/payments/[id]">){
 try{const {id}=await context.params;const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return NextResponse.json({error:"Unauthorized"},{status:401});const {data,error}=await supabase.from("payments").select("id,amount,currency,provider,status,paid_at,created_at,reservation_id").eq("id",id).eq("customer_id",user.id).single();if(error||!data)return NextResponse.json({error:"Pembayaran tidak ditemukan."},{status:404});return NextResponse.json({data});}catch{return NextResponse.json({error:"Pembayaran belum dapat dimuat."},{status:503});}
}

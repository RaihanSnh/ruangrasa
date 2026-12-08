import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
const schema=z.object({paymentId:z.uuid(),amount:z.number().positive(),reason:z.string().trim().min(3).max(500)});
export async function POST(request:Request){try{const input=schema.safeParse(await request.json());if(!input.success)return NextResponse.json({error:"Data refund tidak valid."},{status:400});const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return NextResponse.json({error:"Unauthorized"},{status:401});const {data,error}=await supabase.rpc("request_refund",{p_payment_id:input.data.paymentId,p_amount:input.data.amount,p_reason:input.data.reason});if(error)return NextResponse.json({error:error.message},{status:409});return NextResponse.json({data},{status:201});}catch{return NextResponse.json({error:"Permintaan refund gagal."},{status:503});}}

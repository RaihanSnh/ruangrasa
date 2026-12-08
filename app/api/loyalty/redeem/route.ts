import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
const schema=z.object({cafeId:z.uuid(),reservationId:z.uuid(),points:z.number().int().min(1)});
export async function POST(request:Request){try{const input=schema.safeParse(await request.json());if(!input.success)return NextResponse.json({error:"Jumlah poin atau reservasi tidak valid."},{status:400});const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return NextResponse.json({error:"Unauthorized"},{status:401});const {data,error}=await supabase.rpc("redeem_loyalty",{p_cafe_id:input.data.cafeId,p_points:input.data.points,p_reservation_id:input.data.reservationId});if(error)return NextResponse.json({error:error.message},{status:409});return NextResponse.json({data:{balance:data}});}catch{return NextResponse.json({error:"Penukaran poin gagal."},{status:503});}}

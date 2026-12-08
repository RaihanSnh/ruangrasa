import { NextResponse } from "next/server";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const schema=z.object({reservationId:z.uuid(),items:z.array(z.object({menuItemId:z.uuid(),quantity:z.number().int().min(1).max(50)})).min(1).max(30)});
export async function POST(request:Request){
 try{
  const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return NextResponse.json({error:"Silakan masuk terlebih dahulu."},{status:401});
  const input=schema.safeParse(await request.json());if(!input.success)return NextResponse.json({error:"Data pre-order tidak valid."},{status:400});
  const {data,error}=await supabase.rpc("place_pre_order",{p_reservation_id:input.data.reservationId,p_items:input.data.items.map(item=>({menu_item_id:item.menuItemId,quantity:item.quantity}))});
  if(error)return NextResponse.json({error:error.message},{status:409});return NextResponse.json({data},{status:201});
 }catch{return NextResponse.json({error:"Pre-order belum dapat dibuat."},{status:503});}
}

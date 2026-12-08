import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
export async function POST(_request:Request,context:RouteContext<"/api/payments/[id]/mock-confirm">){
 if(process.env.NODE_ENV==="production"||process.env.PAYMENT_PROVIDER!=="mock")return NextResponse.json({error:"Simulasi pembayaran hanya aktif di development."},{status:404});
 try{const {id}=await context.params;const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return NextResponse.json({error:"Unauthorized"},{status:401});const {data,error}=await supabase.rpc("complete_local_mock_payment",{p_payment_id:id});if(error)return NextResponse.json({error:error.message},{status:409});return NextResponse.json({data,notice:"Pembayaran simulasi lokal berhasil."});}catch{return NextResponse.json({error:"Simulasi pembayaran gagal."},{status:503});}
}

import { NextRequest, NextResponse } from "next/server";
import { getCafes } from "@/lib/data/cafes";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

const onboardingSchema=z.object({name:z.string().trim().min(2).max(100),slug:z.string().trim().min(2).max(70).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),description:z.string().max(3000).default(""),address:z.string().max(300).default(""),city:z.string().max(100).default(""),phone:z.string().max(40).default("")});

export async function GET(request: NextRequest) {
  const cafes = await getCafes(request.nextUrl.searchParams.get("q") ?? undefined);
  return NextResponse.json({ data: cafes });
}

export async function POST(request:Request){try{const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return NextResponse.json({error:"Masuk terlebih dahulu untuk mendaftarkan kafe."},{status:401});const input=onboardingSchema.safeParse(await request.json());if(!input.success)return NextResponse.json({error:"Informasi kafe tidak valid.",details:input.error.flatten()},{status:400});const {data,error}=await supabase.rpc("onboard_cafe",{p_name:input.data.name,p_slug:input.data.slug,p_description:input.data.description,p_address:input.data.address,p_city:input.data.city,p_phone:input.data.phone});if(error)return NextResponse.json({error:error.message},{status:409});return NextResponse.json({data},{status:201});}catch{return NextResponse.json({error:"Pendaftaran kafe belum dapat diproses."},{status:503});}}

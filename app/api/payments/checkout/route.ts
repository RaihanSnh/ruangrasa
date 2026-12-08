import {createClient as createServiceClient} from "@supabase/supabase-js";
import {NextResponse} from "next/server";
import {z} from "zod";
import {createClient} from "@/lib/supabase/server";

const schema=z.object({reservationId:z.uuid()});
export async function POST(request:Request){
 try{
  const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();if(!user)return NextResponse.json({error:"Silakan masuk terlebih dahulu."},{status:401});
  const input=schema.safeParse(await request.json());if(!input.success)return NextResponse.json({error:"Reservasi tidak valid."},{status:400});
  const paymentSecret=process.env.PAYMENT_SECRET_KEY;const url=process.env.NEXT_PUBLIC_SUPABASE_URL;const serviceKey=process.env.SUPABASE_SECRET_KEY;
  const mockAvailable=process.env.NODE_ENV!=="production"&&process.env.PAYMENT_PROVIDER==="mock";
  const midtransAvailable=process.env.PAYMENT_PROVIDER==="midtrans"&&Boolean(paymentSecret&&process.env.PAYMENT_WEBHOOK_SECRET&&url&&serviceKey&&process.env.APP_URL);
  const provider=mockAvailable?"MOCK":midtransAvailable?"MIDTRANS":"DISABLED";
  const {data,error}=await supabase.rpc("create_payment_intent",{p_reservation_id:input.data.reservationId,p_provider:provider});
  if(error||!data)return NextResponse.json({error:error?.message??"Payment intent tidak dapat dibuat."},{status:409});
  if(midtransAvailable){
   if(data.provider_reference?.startsWith("https://"))return NextResponse.json({data:{...data,checkout_url:data.provider_reference},mockAvailable:false,providerConfigured:true,notice:"Lanjutkan pembayaran di halaman Midtrans."},{status:200});
   const {data:reservation}=await supabase.from("reservations").select("customer_name,customer_phone").eq("id",input.data.reservationId).eq("customer_id",user.id).single();
   if(!reservation)return NextResponse.json({error:"Reservasi tidak ditemukan."},{status:404});
   const production=process.env.MIDTRANS_IS_PRODUCTION==="true";const endpoint=production?"https://app.midtrans.com/snap/v1/transactions":"https://app.sandbox.midtrans.com/snap/v1/transactions";
   const gateway=await fetch(endpoint,{method:"POST",headers:{Authorization:`Basic ${Buffer.from(`${paymentSecret}:`).toString("base64")}`,"content-type":"application/json","X-Override-Notification":`${process.env.APP_URL}/api/webhooks/payments/midtrans`},body:JSON.stringify({transaction_details:{order_id:data.id,gross_amount:Math.round(Number(data.amount))},customer_details:{first_name:reservation.customer_name,email:user.email,phone:reservation.customer_phone},callbacks:{finish:`${process.env.APP_URL}/dashboard`},expiry:{unit:"minute",duration:15}})});
   const gatewayData=await gateway.json() as {redirect_url?:string;token?:string;error_messages?:string[]};
   if(!gateway.ok||!gatewayData.redirect_url)return NextResponse.json({error:"Gateway pembayaran menolak checkout. Periksa konfigurasi Midtrans."},{status:502});
   const service=createServiceClient(url!,serviceKey!,{auth:{autoRefreshToken:false,persistSession:false}});const {error:updateError}=await service.from("payments").update({provider_reference:gatewayData.redirect_url}).eq("id",data.id).eq("customer_id",user.id);
   if(updateError)return NextResponse.json({error:"Checkout dibuat, tetapi tautan pembayaran belum tersimpan. Coba lagi."},{status:503});
   return NextResponse.json({data:{...data,checkout_url:gatewayData.redirect_url},mockAvailable:false,providerConfigured:true,notice:"Lanjutkan pembayaran di halaman Midtrans."},{status:201});
  }
  return NextResponse.json({data,mockAvailable,providerConfigured:mockAvailable,notice:mockAvailable?"Mode simulasi lokal. Tidak ada dana sungguhan yang diproses.":"Gateway pembayaran belum dikonfigurasi. Status pembayaran tetap menunggu."},{status:201});
 }catch{return NextResponse.json({error:"Checkout belum dapat disiapkan."},{status:503});}
}

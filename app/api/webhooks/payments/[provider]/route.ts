import {createClient as createServiceClient} from "@supabase/supabase-js";
import {NextResponse} from "next/server";
import {z} from "zod";
import {midtransPaymentStatus,verifyMidtransSignature} from "@/lib/domain/midtrans";

const notificationSchema=z.object({order_id:z.uuid(),transaction_id:z.string().min(1).max(200),transaction_status:z.string(),status_code:z.string().regex(/^\d{3}$/),gross_amount:z.string().regex(/^\d+(?:\.\d{1,2})?$/),signature_key:z.string().regex(/^[a-fA-F0-9]{128}$/),fraud_status:z.string().optional()});
export async function POST(request:Request,context:RouteContext<"/api/webhooks/payments/[provider]">){
 const {provider}=await context.params;if(provider!=="midtrans")return NextResponse.json({error:"Payment provider tidak didukung."},{status:404});
 const secret=process.env.PAYMENT_WEBHOOK_SECRET;const url=process.env.NEXT_PUBLIC_SUPABASE_URL;const serviceKey=process.env.SUPABASE_SECRET_KEY;
 if(!secret||!url||!serviceKey)return NextResponse.json({error:"Webhook belum dikonfigurasi."},{status:503});
 let payload:unknown;try{payload=await request.json()}catch{return NextResponse.json({error:"Payload JSON tidak valid."},{status:400})}
 const input=notificationSchema.safeParse(payload);if(!input.success)return NextResponse.json({error:"Notifikasi pembayaran tidak valid."},{status:400});
 const body=input.data;if(!verifyMidtransSignature(body.order_id,body.status_code,body.gross_amount,secret,body.signature_key))return NextResponse.json({error:"Signature pembayaran tidak valid."},{status:401});
 const status=midtransPaymentStatus(body.transaction_status,body.fraud_status);
 if(!status)return NextResponse.json({received:true,ignored:true});
 const service=createServiceClient(url,serviceKey,{auth:{autoRefreshToken:false,persistSession:false}});
 const eventId=`${body.transaction_id}:${body.transaction_status}:${body.status_code}`;
 const {error}=await service.rpc("process_midtrans_event",{p_payment_id:body.order_id,p_event_id:eventId,p_payload:body,p_status:status});
 if(error)return NextResponse.json({error:"Notifikasi pembayaran belum dapat diproses."},{status:409});
 return NextResponse.json({received:true});
}

import {createHash,timingSafeEqual} from "node:crypto";

export function verifyMidtransSignature(orderId:string,statusCode:string,grossAmount:string,serverKey:string,signature:string){
 if(!/^[a-fA-F0-9]{128}$/.test(signature))return false;
 const expected=createHash("sha512").update(`${orderId}${statusCode}${grossAmount}${serverKey}`).digest();const received=Buffer.from(signature,"hex");
 return expected.length===received.length&&timingSafeEqual(expected,received);
}
export function midtransPaymentStatus(transactionStatus:string,fraudStatus?:string):"PAID"|"FAILED"|"EXPIRED"|null{
 if(transactionStatus==="settlement"||(transactionStatus==="capture"&&fraudStatus==="accept"))return "PAID";
 if(transactionStatus==="expire")return "EXPIRED";
 if(transactionStatus==="deny"||transactionStatus==="cancel")return "FAILED";
 return null;
}

import {createHash} from "node:crypto";
import {describe,expect,it} from "vitest";
import {midtransPaymentStatus,verifyMidtransSignature} from "./midtrans";

describe("Midtrans notification validation",()=>{
 const order="b7f8ac11-0f10-4f0f-a0c6-9d4ddcba2042";const status="200";const amount="125000.00";const key="local-test-server-key";
 const signature=createHash("sha512").update(`${order}${status}${amount}${key}`).digest("hex");
 it("verifies the documented signature input and rejects changed values",()=>{
  expect(verifyMidtransSignature(order,status,amount,key,signature)).toBe(true);
  expect(verifyMidtransSignature(order,status,"125001.00",key,signature)).toBe(false);
  expect(verifyMidtransSignature(order,status,amount,key,"bad")).toBe(false);
 });
 it("maps only settled or accepted captures to paid",()=>{
  expect(midtransPaymentStatus("settlement")).toBe("PAID");
  expect(midtransPaymentStatus("capture","accept")).toBe("PAID");
  expect(midtransPaymentStatus("capture","challenge")).toBeNull();
  expect(midtransPaymentStatus("pending")).toBeNull();
  expect(midtransPaymentStatus("expire")).toBe("EXPIRED");
 });
});

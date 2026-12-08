import { describe, expect, it } from "vitest";
import { calculateDeposit, canTransitionReservation } from "./payments";

describe("deposit calculation",()=>{
  it("calculates all configured deposit types",()=>{
    expect(calculateDeposit({type:"NONE",value:0},3,100000)).toBe(0);
    expect(calculateDeposit({type:"FIXED",value:25000},3,100000)).toBe(25000);
    expect(calculateDeposit({type:"PER_GUEST",value:15000},3,100000)).toBe(45000);
    expect(calculateDeposit({type:"PERCENTAGE",value:30},3,100000)).toBe(30000);
    expect(calculateDeposit({type:"FULL",value:0},3,100000)).toBe(100000);
  });
  it("rejects invalid amounts",()=>expect(()=>calculateDeposit({type:"FIXED",value:-1},2,100)).toThrow());
});

describe("reservation lifecycle",()=>{
  it("permits only explicit lifecycle transitions",()=>{
    expect(canTransitionReservation("PENDING_CONFIRMATION","CONFIRMED")).toBe(true);
    expect(canTransitionReservation("PENDING_PAYMENT","CONFIRMED")).toBe(false);
    expect(canTransitionReservation("COMPLETED","CONFIRMED")).toBe(false);
    expect(canTransitionReservation("PENDING_PAYMENT","SEATED")).toBe(false);
  });
});

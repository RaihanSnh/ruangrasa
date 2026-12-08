export type DepositPolicy = { type:"NONE"|"FIXED"|"PER_GUEST"|"PERCENTAGE"|"FULL"; value:number };
export function calculateDeposit(policy:DepositPolicy, guests:number, subtotal:number):number {
  if(!Number.isFinite(guests)||guests<1||!Number.isFinite(subtotal)||subtotal<0||!Number.isFinite(policy.value)||policy.value<0) throw new Error("Invalid payment inputs");
  const amount=policy.type==="NONE"?0:policy.type==="FIXED"?policy.value:policy.type==="PER_GUEST"?policy.value*guests:policy.type==="PERCENTAGE"?subtotal*policy.value/100:subtotal;
  return Math.round(amount);
}

const transitions:Record<string,readonly string[]>={PENDING_PAYMENT:["CANCELLED","EXPIRED"],PENDING_CONFIRMATION:["CONFIRMED","REJECTED","CANCELLED"],CONFIRMED:["SEATED","CANCELLED"],SEATED:["COMPLETED"],COMPLETED:[],CANCELLED:[],REJECTED:[],EXPIRED:[]};
export function canTransitionReservation(from:string,to:string){return transitions[from]?.includes(to)??false;}

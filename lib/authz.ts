import { createClient } from "@/lib/supabase/server";
import type { membership_role } from "@/lib/database.types";

export async function requireCafeMembership(cafeId:string,roles:membership_role[]=["ADMIN","STAFF"]){
 const supabase=await createClient();const {data:{user}}=await supabase.auth.getUser();
 if(!user)return {supabase,user:null,role:null,status:401 as const};
 const query=supabase.from("cafe_memberships").select("role,can_manage_reservations,can_manage_orders").eq("cafe_id",cafeId).eq("user_id",user.id);
 const {data:membership}=roles.length===1?await query.eq("role",roles[0]).maybeSingle():await query.maybeSingle();
 if(!membership||!roles.includes(membership.role))return {supabase,user,role:null,status:403 as const};
 return {supabase,user,role:membership.role,status:200 as const,membership};
}

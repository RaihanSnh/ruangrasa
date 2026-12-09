import { createClient } from "@/lib/supabase/server";

export type CafeCard = { id: string; slug: string; name: string; description: string; address: string; city: string; logo_url?: string | null; cover_url: string | null; primary_color: string; deposit_type: string; deposit_value: number; timezone?:string; reservation_duration_minutes?:number; rooms?: { id: string; name: string; room_type: string; capacity: number; description: string; amenities: string[]; rules: string[]; floor_id: string }[]; floors?: { id: string; name: string; floor_number: number; accessibility: string }[]; cafe_opening_hours?: { weekday: number; opens: string | null; closes: string | null; is_closed: boolean }[]; menu_categories?: { id: string; name: string; menu_items: { id: string; name: string; description: string; price: number; is_available: boolean }[] }[] };

export async function getCafes(search?: string): Promise<CafeCard[]> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) return [];
  try {
    const supabase = await createClient();
    let query = supabase.from("cafes").select("id,slug,name,description,address,city,cover_url,primary_color,deposit_type,deposit_value").eq("is_active", true).eq("is_public", true).order("name");
    const term=search?.trim().replace(/[^\p{L}\p{N} .-]/gu,"");
    if (term) query = query.or(`name.ilike.%${term}%,city.ilike.%${term}%,address.ilike.%${term}%`);
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []) as CafeCard[];
  } catch { return []; }
}

export async function getCafe(slug: string): Promise<CafeCard | null> {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) return null;
  try {
    const supabase = await createClient();
    const { data, error } = await supabase.from("cafes").select("id,slug,name,description,address,city,latitude,longitude,phone,email,website,logo_url,cover_url,primary_color,secondary_color,deposit_type,deposit_value,timezone,cancellation_policy,reservation_duration_minutes,buffer_minutes,rooms(id,name,room_type,capacity,description,amenities,rules,floor_id,is_active),floors:cafe_floors(id,name,floor_number,accessibility),cafe_opening_hours(weekday,opens,closes,is_closed),menu_categories(id,name,menu_items(id,name,description,price,is_available))").eq("slug", slug).eq("is_active", true).eq("is_public", true).single();
    if (error) throw error;
    return data as unknown as CafeCard;
  } catch { return null; }
}

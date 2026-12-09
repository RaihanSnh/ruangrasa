import Link from "next/link";
import { createClient } from "@/lib/supabase/server";

export async function SiteAccountLink() {
  let displayName: string | null = null;
  try {
    const supabase = await createClient();
    const { data: { user } } = await supabase.auth.getUser();
    if (user) {
      const metadataName = user.user_metadata?.full_name;
      displayName = typeof metadataName === "string" && metadataName.trim()
        ? metadataName.trim().split(/\s+/)[0]
        : user.email?.split("@")[0] ?? "Akun saya";
    }
  } catch {
    // Public pages remain usable if Supabase has not been configured yet.
  }

  return <Link className="login-link" href={displayName ? "/dashboard" : "/login"}>{displayName ?? "Masuk"}</Link>;
}

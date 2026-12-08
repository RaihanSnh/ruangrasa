"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowRight, Coffee } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [pending, setPending] = useState(false);
  const router = useRouter();
  const params = useSearchParams();
  const isLogin = mode === "login";
  async function submit(formData: FormData) {
    setPending(true); setError(""); setInfo("");
    try {
      const supabase = createClient();
      const email = String(formData.get("email") ?? "").trim();
      const password = String(formData.get("password") ?? "");
      if (isLogin) {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        router.push(params.get("next")?.startsWith("/") ? params.get("next")! : "/dashboard");
        router.refresh();
      } else {
        const name = String(formData.get("name") ?? "").trim();
        const redirectPath=params.get("next")?.startsWith("/")?params.get("next")! : "/dashboard";
        const { data, error } = await supabase.auth.signUp({ email, password, options: { data: { full_name: name },emailRedirectTo:`${window.location.origin}${redirectPath}` } });
        if (error) throw error;
        if (data.session) { const next=params.get("next");router.push(next?.startsWith("/")?next:"/dashboard");router.refresh(); }
        else setInfo("Akun dibuat. Silakan cek email untuk konfirmasi sebelum masuk.");
      }
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Autentikasi gagal."); }
    finally { setPending(false); }
  }
  const registrationUrl=`/register${params.get("next")?`?next=${encodeURIComponent(params.get("next")!)}`:""}`;
  return <main className="auth-page"><div className="auth-visual"><div className="auth-visual-photo"/><Link className="brand auth-brand" href="/"><span className="brand-mark"><Coffee size={19}/></span> ruang<span>rasa</span></Link><div className="auth-quote"><span className="eyebrow">AKUN RUANGRASA</span><p>Lihat reservasi dan status terbaru dari akunmu.</p><small>Kelola reservasi kafe.</small></div><span className="auth-photo-caption">RUANGRASA · RESERVASI KAFE</span></div><section className="auth-panel"><Link className="auth-back" href="/">← Kembali ke beranda</Link><div className="auth-form-wrap"><span className="eyebrow">{isLogin?"MASUK KE AKUN":"DAFTAR AKUN"}</span><h1>{isLogin?"Masuk ke akunmu.":"Buat akun baru."}</h1><p>{isLogin?"Lihat status dan riwayat reservasi.":"Buat reservasi dan cek statusnya dari dashboard."}</p><form action={submit} className="auth-form">{!isLogin&&<label>Nama lengkap<input name="name" autoComplete="name" required minLength={2} placeholder="Nama kamu"/></label>}<label>Email<input type="email" name="email" autoComplete="email" required placeholder="nama@email.com"/></label><label>Kata sandi<input type="password" name="password" autoComplete={isLogin?"current-password":"new-password"} minLength={8} required placeholder="Minimal 8 karakter"/></label><button className="button button-dark" disabled={pending}>{pending?"Mohon tunggu...":isLogin?"Masuk":"Buat akun"}<ArrowRight size={16}/></button>{error&&<div role="alert" className="auth-error">{error}</div>}{info&&<div role="status" className="auth-success">{info}</div>}</form><div className="auth-switch">{isLogin?"Belum punya akun?":"Sudah punya akun?"} <Link href={isLogin?registrationUrl:"/login"}>{isLogin?"Daftar sekarang":"Masuk"}</Link></div><div className="auth-terms">Dengan melanjutkan, kamu menyetujui Ketentuan Layanan dan Kebijakan Privasi ruangrasa.</div></div></section></main>;
}

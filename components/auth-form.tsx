"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowRight, Coffee } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

function safeDestination(requested: string | null, fallback = "/dashboard") {
  return requested?.startsWith("/") && !requested.startsWith("//") ? requested : fallback;
}

export function AuthForm({ mode }: { mode: "login" | "register" }) {
  const [error, setError] = useState("");
  const [info, setInfo] = useState("");
  const [pending, setPending] = useState(false);
  const params = useSearchParams();
  const isLogin = mode === "login";
  const nextParam = params.get("next");
  const destination = safeDestination(nextParam);

  useEffect(() => {
    if (!isLogin) return;
    let active = true;
    async function checkExistingSession() {
      try {
        const supabase = createClient();
        const { data: { user } } = await supabase.auth.getUser();
        if (active && user) {
          window.location.replace(destination);
        }
      } catch {
        // Ignore if Supabase env vars are not configured yet.
      }
    }
    void checkExistingSession();
    return () => {
      active = false;
    };
  }, [destination, isLogin]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formData = new FormData(event.currentTarget);
    setPending(true);
    setError("");
    setInfo("");

    try {
      const supabase = createClient();
      const email = String(formData.get("email") ?? "").trim();
      const password = String(formData.get("password") ?? "");

      if (isLogin) {
        const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
        if (signInError) throw signInError;
        // Perform a full navigation so the server reads the fresh auth cookies
        // and bypasses any stale unauthenticated client router cache.
        window.location.assign(destination);
        return;
      }

      const name = String(formData.get("name") ?? "").trim();
      const accountType = String(formData.get("accountType") ?? "CUSTOMER");
      const defaultDestination = accountType === "CAFE_OWNER" ? "/onboard" : "/dashboard";
      const redirectPath = accountType === "CAFE_OWNER"
        ? defaultDestination
        : safeDestination(nextParam, defaultDestination);
      const callbackUrl = new URL("/auth/callback", window.location.origin);
      callbackUrl.searchParams.set("next", redirectPath);

      const { data, error: signUpError } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { full_name: name },
          emailRedirectTo: callbackUrl.toString(),
        },
      });
      if (signUpError) throw signUpError;

      if (data.session) {
        window.location.assign(redirectPath);
        return;
      }

      setInfo(
        accountType === "CAFE_OWNER"
          ? "Akun dibuat. Konfirmasi email, lalu lanjutkan pendaftaran kafe dari tautan yang dikirim."
          : "Akun dibuat. Silakan cek email untuk konfirmasi sebelum masuk.",
      );
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Autentikasi gagal.");
    } finally {
      setPending(false);
    }
  }

  const registrationUrl = `/register${nextParam ? `?next=${encodeURIComponent(nextParam)}` : ""}`;

  return (
    <main className="auth-page">
      <div className="auth-visual">
        <div className="auth-visual-photo" />
        <Link className="brand auth-brand" href="/">
          <span className="brand-mark"><Coffee size={19} /></span> ruang<span>rasa</span>
        </Link>
        <div className="auth-quote">
          <span className="eyebrow">AKUN RUANGRASA</span>
          <p>Lihat reservasi dan status terbaru dari akunmu.</p>
          <small>Kelola reservasi kafe.</small>
        </div>
        <span className="auth-photo-caption">RUANGRASA · RESERVASI KAFE</span>
      </div>
      <section className="auth-panel">
        <Link className="auth-back" href="/">← Kembali ke beranda</Link>
        <div className="auth-form-wrap">
          <span className="eyebrow">{isLogin ? "MASUK KE AKUN" : "DAFTAR AKUN"}</span>
          <h1>{isLogin ? "Masuk ke akunmu." : "Buat akun baru."}</h1>
          <p>{isLogin ? "Lihat status dan riwayat reservasi." : "Buat reservasi dan cek statusnya dari dashboard."}</p>
          <form onSubmit={handleSubmit} className="auth-form">
            {!isLogin && (
              <>
                <label>
                  Nama lengkap
                  <input name="name" autoComplete="name" required minLength={2} placeholder="Nama kamu" />
                </label>
                <fieldset className="account-type-options">
                  <legend>Daftar sebagai</legend>
                  <label>
                    <input type="radio" name="accountType" value="CUSTOMER" defaultChecked />
                    <span><strong>Pelanggan</strong><small>Cari kafe dan buat reservasi.</small></span>
                  </label>
                  <label>
                    <input type="radio" name="accountType" value="CAFE_OWNER" />
                    <span><strong>Admin kafe</strong><small>Daftarkan kafe dan atur operasionalnya.</small></span>
                  </label>
                </fieldset>
              </>
            )}
            <label>
              Email
              <input type="email" name="email" autoComplete="email" required placeholder="nama@email.com" />
            </label>
            <label>
              Kata sandi
              <input
                type="password"
                name="password"
                autoComplete={isLogin ? "current-password" : "new-password"}
                minLength={8}
                required
                placeholder="Minimal 8 karakter"
              />
            </label>
            <button className="button button-dark" disabled={pending}>
              {pending ? "Mohon tunggu..." : isLogin ? "Masuk" : "Buat akun"}
              <ArrowRight size={16} />
            </button>
            {error && <div role="alert" className="auth-error">{error}</div>}
            {info && <div role="status" className="auth-success">{info}</div>}
          </form>
          <div className="auth-switch">
            {isLogin ? "Belum punya akun?" : "Sudah punya akun?"}{" "}
            <Link href={isLogin ? registrationUrl : "/login"}>{isLogin ? "Daftar sekarang" : "Masuk"}</Link>
          </div>
          <div className="auth-terms">
            Dengan melanjutkan, kamu menyetujui Ketentuan Layanan dan Kebijakan Privasi ruangrasa.
          </div>
        </div>
      </section>
    </main>
  );
}

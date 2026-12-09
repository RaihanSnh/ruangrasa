"use client";

import Link from "next/link";
import { CalendarDays, Coffee, LayoutDashboard, LogOut, MapPin, Settings2, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { rupiah } from "@/lib/format";
import { NotificationInbox } from "@/components/notification-inbox";
import { ReservationActions, type ChangeRequestItem } from "@/components/reservation-actions";
import { LoyaltyPanel } from "@/components/loyalty-panel";

type Reservation = {
  id: string;
  cafe_id: string;
  guest_count: number;
  starts_at: string;
  status: string;
  customer_name: string;
  customer_phone: string;
  deposit_amount: number;
  cafes?: { name: string; slug: string; city: string } | null;
  rooms?: { name: string; room_type: string } | null;
  reservation_tables?: { cafe_tables: { label: string } | null }[];
};
type CafeMembership = { id: string; slug: string; name: string; role: string };

export function DashboardClient({
  name,
  email,
  reservations,
  cafes,
  changeRequestsByReservation = {},
  isMember,
  error,
}: {
  name: string;
  email: string;
  reservations: Reservation[];
  cafes: CafeMembership[];
  changeRequestsByReservation?: Record<string, ChangeRequestItem[]>;
  isMember: boolean;
  error?: string;
}) {
  async function signOut() {
    try {
      await createClient().auth.signOut();
      window.location.assign(new URL("/", window.location.origin).toString());
    } catch {
      window.location.assign(new URL("/login", window.location.origin).toString());
    }
  }

  const upcoming = reservations.filter(
    (r) => new Date(r.starts_at) > new Date() && !["CANCELLED", "REJECTED", "EXPIRED", "COMPLETED"].includes(r.status),
  );
  const depositTotal = reservations
    .filter((r) => !["CANCELLED", "REJECTED", "EXPIRED"].includes(r.status))
    .reduce((sum, r) => sum + Number(r.deposit_amount || 0), 0);

  return (
    <main className="dashboard-page">
      <nav className="topbar wrap">
        <Link className="brand" href="/">
          <span className="brand-mark"><Coffee size={19} /></span> ruang<span>rasa</span>
        </Link>
        <div className="nav-actions">
          <NotificationInbox />
          <span className="login-link">{name || email}</span>
          <button className="dashboard-logout" onClick={signOut}>
            <LogOut size={14} /> Keluar
          </button>
        </div>
      </nav>
      <div className="dashboard-shell">
        <aside className="dashboard-sidebar">
          <small>MENU UTAMA</small>
          <nav className="dashboard-nav">
            <Link className="active" href="/dashboard"><LayoutDashboard size={15} /> Ringkasan</Link>
            <a href="#reservasi"><CalendarDays size={15} /> Reservasi</a>
            <a href="#kafe"><Coffee size={15} /> Kafe saya</a>
            <Link href="/cafes"><MapPin size={15} /> Jelajahi kafe</Link>
            <a href="#akun"><Settings2 size={15} /> Pengaturan akun</a>
          </nav>
          <div className="sidebar-account">
            <span className="account-avatar">{(name || email).slice(0, 1).toUpperCase()}</span>
            <div>
              <b>{name || "Pelanggan"}</b>
              <small>{isMember ? "Admin / Staff" : "Pelanggan"}</small>
            </div>
          </div>
        </aside>
        <section className="dashboard-content">
          <div className="dashboard-heading">
            <div>
              <span className="eyebrow">AKUN PELANGGAN</span>
              <h1>Halo, {name.split(" ")[0] || "teman"}.</h1>
              <p>Kelola jadwal, permintaan, dan poin kafe dari sini.</p>
            </div>
            <Link className="button button-dark" href="/cafes">Cari kafe <Coffee size={15} /></Link>
          </div>
          {error && (
            <div className="dashboard-error">
              Data belum dapat dimuat. Pastikan Supabase aktif dan migrasi telah diterapkan.
            </div>
          )}
          <div className="stats-grid">
            <div className="stat-card"><span>Reservasi mendatang</span><strong>{upcoming.length}</strong></div>
            <div className="stat-card"><span>Total reservasi</span><strong>{reservations.length}</strong></div>
            <div className="stat-card"><span>Kafe terhubung</span><strong>{cafes.length}</strong></div>
            <div className="stat-card"><span>Perkiraan deposit</span><strong>{rupiah(depositTotal)}</strong></div>
          </div>
          <section className="dashboard-section" id="reservasi">
            <h2>Reservasiku</h2>
            {reservations.length === 0 ? (
              <div className="dashboard-empty">
                Belum ada reservasi. <Link href="/cafes">Pilih kafe untuk melihat jadwal.</Link>
              </div>
            ) : (
              reservations.slice(0, 8).map((r) => (
                <article className="customer-reservation" key={r.id}>
                  <div className="reservation-row">
                    <div>
                      <strong>{r.cafes?.name ?? "Reservasi kafe"}</strong>
                      <small>{r.cafes?.city ?? ""} · {r.rooms?.name ?? ""}</small>
                    </div>
                    <div>
                      <strong>
                        {new Intl.DateTimeFormat("id-ID", {
                          dateStyle: "medium",
                          timeStyle: "short",
                          timeZone: "Asia/Jakarta",
                        }).format(new Date(r.starts_at))}
                      </strong>
                      <small>
                        {r.guest_count} tamu · {r.customer_name}
                        {r.reservation_tables?.length
                          ? ` · Meja ${r.reservation_tables.map((item) => item.cafe_tables?.label).filter(Boolean).join(", ")}`
                          : ""}
                      </small>
                    </div>
                    <span className={`status-pill ${r.status.toLowerCase()}`}>{r.status.replaceAll("_", " ")}</span>
                    <Link className="row-link" href={`/cafes/${r.cafes?.slug ?? "cafes"}`}>Lihat kafe</Link>
                  </div>
                  <ReservationActions
                    id={r.id}
                    guests={r.guest_count}
                    status={r.status}
                    initialRequests={changeRequestsByReservation[r.id] ?? []}
                  />
                </article>
              ))
            )}
          </section>
          <LoyaltyPanel reservations={reservations} />
          {isMember && (
            <section className="dashboard-section cafe-members-section" id="kafe">
              <div className="section-heading">
                <div>
                  <span className="eyebrow">OPERASIONAL</span>
                  <h2>Kafe yang kamu kelola</h2>
                </div>
              </div>
              {cafes.map((c) => (
                <div className="membership-card" key={c.id}>
                  <span className="membership-icon"><Users size={19} /></span>
                  <div>
                    <strong>{c.name}</strong>
                    <small>{c.role} · Dashboard operasional</small>
                  </div>
                  <Link className="button button-dark button-small" href={`/dashboard/${c.slug}`}>
                    Buka dashboard <Users size={13} />
                  </Link>
                </div>
              ))}
            </section>
          )}
          <div className="dashboard-footer-note">Untuk bantuan, hubungi kafe melalui kontak di halaman kafe.</div>
        </section>
      </div>
    </main>
  );
}

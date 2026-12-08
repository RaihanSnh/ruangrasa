"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CalendarDays, Clock3, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

type Room = { id: string; name: string; room_type: string; capacity: number };
type MenuItem = { id: string; name: string; price: number };
type OpeningHour = { weekday: number; opens: string | null; closes: string | null; is_closed: boolean };

function localDateTimeIso(date: string, time: string, timeZone: string) {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const parts = new Intl.DateTimeFormat("en-GB", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(guess));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const localAsUtc = Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day), Number(values.hour), Number(values.minute));
  return new Date(guess - (localAsUtc - guess)).toISOString();
}

function slotsForDate(hours: OpeningHour[], date: string, duration: number) {
  if (!date) return [];
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  const schedule = hours.find((item) => item.weekday === weekday);
  if (!schedule || schedule.is_closed || !schedule.opens || !schedule.closes) return [];
  const [openHour, openMinute] = schedule.opens.split(":").map(Number);
  const [closeHour, closeMinute] = schedule.closes.split(":").map(Number);
  const lastStart = closeHour * 60 + closeMinute - duration;
  const result: string[] = [];
  for (let minute = openHour * 60 + openMinute; minute <= lastStart; minute += 30) result.push(`${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`);
  return result;
}

export function ReservationForm({ cafeId, cafeSlug, timezone, duration, today="", openingHours, rooms, menuItems }: {
  cafeId: string; cafeSlug: string; timezone: string; duration: number; today?:string; openingHours: OpeningHour[]; rooms: Room[]; menuItems: MenuItem[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [selectedRoom, setSelectedRoom] = useState("");
  const [reservationId, setReservationId] = useState("");
  const [payment, setPayment] = useState<{ id: string; notice: string; mockAvailable: boolean; checkoutUrl:string|null } | null>(null);
  const [cart, setCart] = useState<{ menuItemId: string; quantity: number }[]>([]);
  const [orderMessage, setOrderMessage] = useState("");
  const [reservationDate, setReservationDate] = useState("");
  const [reservationTime, setReservationTime] = useState("");
  const [availability, setAvailability] = useState<{ key:string;available: number; total: number; capacity: number } | null>(null);

  const privateRoom = rooms.find((room) => room.id === selectedRoom)?.room_type === "PRIVATE";
  const timeSlots = slotsForDate(openingHours, reservationDate, duration);
  const activeTime=timeSlots.includes(reservationTime)?reservationTime:timeSlots[0]??"";
  const availabilityKey=`${cafeSlug}/${selectedRoom}/${reservationDate}/${activeTime}/${timezone}`;

  useEffect(() => {
    if (!selectedRoom || !reservationDate || !activeTime) return;
    const controller = new AbortController();
    const startsAt = localDateTimeIso(reservationDate, activeTime, timezone);
    void fetch(`/api/cafes/${cafeSlug}/availability?roomId=${selectedRoom}&startsAt=${encodeURIComponent(startsAt)}`, { signal: controller.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) { setAvailability(null); return; }
        const resources = result.data as { capacity: number; is_available: boolean }[];
        const free = resources.filter((resource) => resource.is_available);
        setAvailability({ key:availabilityKey,available: free.length, total: resources.length, capacity: free.reduce((sum, resource) => sum + resource.capacity, 0) });
      }).catch(() => {});
    return () => controller.abort();
  }, [activeTime,availabilityKey,cafeSlug,reservationDate,selectedRoom,timezone]);

  async function submit(formData: FormData) {
    setPending(true); setMessage("");
    try {
      const supabase = createClient();
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) { router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`); return; }
      const response = await fetch("/api/reservations", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({
        cafeId, roomId: formData.get("roomId"), startsAt: localDateTimeIso(String(formData.get("date")), String(formData.get("time")), timezone),
        guestCount: Number(formData.get("guests")), privateRoom, name: formData.get("name"), phone: formData.get("phone"), notes: formData.get("notes") ?? "",
      }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Reservasi belum dapat dibuat.");
      const booking = result.data as { id: string; status: string };
      setReservationId(booking.id);
      setMessage(booking.status === "PENDING_PAYMENT" ? "Meja ditahan selama 15 menit. Siapkan pembayaran untuk melanjutkan." : "Reservasi berhasil dibuat. Kafe akan meninjau permintaanmu.");
      if (booking.status === "PENDING_PAYMENT") {
        const checkout = await fetch("/api/payments/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reservationId: booking.id }) });
        const checkoutResult = await checkout.json();
        if (checkout.ok && checkoutResult.data) setPayment({ id: checkoutResult.data.id, notice: checkoutResult.notice, mockAvailable: checkoutResult.mockAvailable, checkoutUrl:checkoutResult.data.checkout_url??null });
        else setOrderMessage(checkoutResult.error ?? "Checkout belum tersedia.");
      }
      (document.getElementById("reservation-form") as HTMLFormElement | null)?.reset();
    } catch (error) { setMessage(error instanceof Error ? error.message : "Gagal membuat reservasi."); }
    finally { setPending(false); }
  }

  async function submitPreOrder() {
    if (!reservationId || cart.length === 0) return;
    setPending(true); setOrderMessage("");
    try {
      const response = await fetch("/api/pre-orders", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reservationId, items: cart }) });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Pre-order gagal disimpan.");
      const checkout = await fetch("/api/payments/checkout", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ reservationId }) });
      const paymentResult = await checkout.json();
      if (checkout.ok && paymentResult.data) setPayment({ id: paymentResult.data.id, notice: paymentResult.notice, mockAvailable: paymentResult.mockAvailable, checkoutUrl:paymentResult.data.checkout_url??null });
      setOrderMessage("Pre-order tersimpan. Harga telah dihitung ulang oleh server."); setCart([]);
    } catch (error) { setOrderMessage(error instanceof Error ? error.message : "Pre-order belum dapat disimpan."); }
    finally { setPending(false); }
  }

  async function confirmMockPayment() {
    if (!payment) return;
    setPending(true);
    try {
      const response = await fetch(`/api/payments/${payment.id}/mock-confirm`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Simulasi pembayaran gagal.");
      setPayment(null); setMessage("Pembayaran simulasi lokal berhasil. Tidak ada dana sungguhan yang diproses.");
    } catch (error) { setOrderMessage(error instanceof Error ? error.message : "Pembayaran belum dapat diproses."); }
    finally { setPending(false); }
  }

  return <>
    <form id="reservation-form" className="reservation-form" action={submit}>
      <label className="field-label">Pilih ruang<select name="roomId" required value={selectedRoom} onChange={(event) => setSelectedRoom(event.target.value)}><option value="">Pilih ruang yang tersedia</option>{rooms.map((room) => <option key={room.id} value={room.id}>{room.name} · {room.capacity} orang{room.room_type === "PRIVATE" ? " · privat" : ""}</option>)}</select></label>
      <label className="field-label">Tanggal kunjungan<div className="input-with-icon"><CalendarDays size={16}/><input type="date" name="date" min={today || undefined} value={reservationDate} onChange={(event) => setReservationDate(event.target.value)} required/></div></label>
      <div className="form-row"><label className="field-label">Waktu<div className="input-with-icon"><Clock3 size={16}/><select name="time" value={reservationTime} onChange={(event) => setReservationTime(event.target.value)} required><option value="">{timeSlots.length ? "Pilih waktu" : "Kafe tutup pada hari ini"}</option>{timeSlots.map((time) => <option value={time} key={time}>{time}</option>)}</select></div></label><label className="field-label">Tamu<div className="input-with-icon"><Users size={16}/><select name="guests" defaultValue="2">{Array.from({ length: 12 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1} orang</option>)}</select></div></label></div>
      {availability?.key===availabilityKey && <p className="availability-note">{privateRoom ? availability.available ? "Ruang privat tersedia." : "Ruang privat telah dipesan untuk waktu ini." : availability.available === 0 ? "Tidak ada meja tersedia untuk waktu ini." : `${availability.available} meja tersedia · kapasitas ${availability.capacity} orang`}</p>}
      <label className="field-label">Nama pemesan<input name="name" placeholder="Nama lengkap" required minLength={2}/></label>
      <label className="field-label">Nomor WhatsApp<input name="phone" type="tel" placeholder="08xx xxxx xxxx" required minLength={8}/></label>
      <label className="field-label">Catatan <span className="field-optional">(opsional)</span><textarea name="notes" rows={2} placeholder="Permintaan khusus..."/></label>
      <button className="button button-dark booking-submit" disabled={pending || rooms.length === 0 || timeSlots.length === 0}>{pending ? "Memproses..." : "Lanjutkan reservasi"}<ArrowRight size={16}/></button>
    </form>
    {message && <div role="status" className={`form-message ${message.startsWith("Reservasi berhasil") || message.startsWith("Pembayaran simulasi") ? "success" : "error"}`}>{message}</div>}
    {reservationId && <section className="checkout-panel"><strong>Pesanan kamu</strong><p>Reservasi sudah tersimpan. Status dan pembayaran dapat dilihat di dashboard.</p>{payment && <><p>{payment.notice}</p>{payment.checkoutUrl&&<a className="button button-dark booking-submit" href={payment.checkoutUrl} target="_blank" rel="noreferrer">Bayar melalui Midtrans <ArrowRight size={14}/></a>}{payment.mockAvailable && <button className="button button-dark booking-submit" onClick={confirmMockPayment} disabled={pending}>Simulasikan pembayaran lokal</button>}</>}</section>}
    {reservationId && menuItems.length > 0 && <section className="preorder-panel"><strong>Tambah pre-order</strong><p>Stok dan harga akan diperiksa kembali saat pesanan disimpan.</p><div className="preorder-options">{menuItems.map((item) => <label key={item.id}><input type="checkbox" checked={cart.some((entry) => entry.menuItemId === item.id)} onChange={(event) => setCart((current) => event.target.checked ? [...current, { menuItemId: item.id, quantity: 1 }] : current.filter((entry) => entry.menuItemId !== item.id))}/><span>{item.name}</span><small>Rp {Number(item.price).toLocaleString("id-ID")}</small></label>)}</div>{cart.map((entry) => <label className="field-label" key={entry.menuItemId}>{menuItems.find((item) => item.id === entry.menuItemId)?.name}<select value={entry.quantity} onChange={(event) => setCart((current) => current.map((item) => item.menuItemId === entry.menuItemId ? { ...item, quantity: Number(event.target.value) } : item))}>{Array.from({ length: 10 }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1} porsi</option>)}</select></label>)}<button className="button button-dark booking-submit" onClick={submitPreOrder} disabled={pending || cart.length === 0}>{pending ? "Menyimpan..." : "Simpan pre-order"}<ArrowRight size={15}/></button>{orderMessage && <p role="status" className="form-message">{orderMessage}</p>}</section>}
  </>;
}

"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Armchair, ArrowRight, CalendarDays, Clock3, Users } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { isValidTableSelection } from "@/lib/domain/table-selection";

type Room = { id: string; name: string; room_type: string; capacity: number };
type MenuItem = { id: string; name: string; price: number };
type OpeningHour = { weekday: number; opens: string | null; closes: string | null; is_closed: boolean };
type Resource = { resource_id: string; label: string; capacity: number; resource_type: string; is_available: boolean };
type Combination = { name: string; table_ids: string[]; table_labels: string[] };

function localDateTimeIso(date: string, time: string, timeZone: string) {
  const [year, month, day] = date.split("-").map(Number);
  const [hour, minute] = time.split(":").map(Number);
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date(guess));
  const values = Object.fromEntries(parts.map((part) => [part.type, part.value]));
  const localAsUtc = Date.UTC(
    Number(values.year),
    Number(values.month) - 1,
    Number(values.day),
    Number(values.hour),
    Number(values.minute),
  );
  return new Date(guess - (localAsUtc - guess)).toISOString();
}

function slotsForDate(hours: OpeningHour[], date: string, duration: number, timezone: string, today: string) {
  if (!date) return [];
  const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
  const schedule = hours.find((item) => item.weekday === weekday);
  if (!schedule || schedule.is_closed || !schedule.opens || !schedule.closes) return [];
  const [openHour, openMinute] = schedule.opens.split(":").map(Number);
  const [closeHour, closeMinute] = schedule.closes.split(":").map(Number);
  const lastStart = closeHour * 60 + closeMinute - duration;
  const current = new Intl.DateTimeFormat("en-GB", {
    timeZone: timezone,
    hour: "2-digit",
    minute: "2-digit",
    hourCycle: "h23",
  }).formatToParts(new Date());
  const currentValues = Object.fromEntries(current.map((part) => [part.type, part.value]));
  const currentMinutes = Number(currentValues.hour) * 60 + Number(currentValues.minute);
  const result: string[] = [];
  for (let minute = openHour * 60 + openMinute; minute <= lastStart; minute += 30) {
    if (date === today && minute <= currentMinutes) continue;
    result.push(`${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`);
  }
  return result;
}

export function ReservationForm({
  cafeId,
  cafeSlug,
  timezone,
  duration,
  today = "",
  openingHours,
  rooms,
  menuItems,
}: {
  cafeId: string;
  cafeSlug: string;
  timezone: string;
  duration: number;
  today?: string;
  openingHours: OpeningHour[];
  rooms: Room[];
  menuItems: MenuItem[];
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [selectedRoom, setSelectedRoom] = useState("");
  const [reservationId, setReservationId] = useState("");
  const [payment, setPayment] = useState<{
    id: string;
    notice: string;
    mockAvailable: boolean;
    checkoutUrl: string | null;
  } | null>(null);
  const [cart, setCart] = useState<{ menuItemId: string; quantity: number }[]>([]);
  const [orderMessage, setOrderMessage] = useState("");
  const [toast, setToast] = useState("");
  const [reservationDate, setReservationDate] = useState("");
  const [reservationTime, setReservationTime] = useState("");
  const [guestCount, setGuestCount] = useState(2);
  const [selectedTableIds, setSelectedTableIds] = useState<string[]>([]);
  const [availability, setAvailability] = useState<{
    key: string;
    resources: Resource[];
    combinations: Combination[];
  } | null>(null);
  const [availabilityError, setAvailabilityError] = useState<{ key: string; message: string } | null>(null);
  const [selectionError, setSelectionError] = useState("");
  const [availabilityVersion, setAvailabilityVersion] = useState(0);

  const privateRoom = rooms.find((room) => room.id === selectedRoom)?.room_type === "PRIVATE";
  const timeSlots = slotsForDate(openingHours, reservationDate, duration, timezone, today);
  const activeTime = timeSlots.includes(reservationTime) ? reservationTime : "";
  const availabilityKey = `${cafeSlug}/${selectedRoom}/${reservationDate}/${activeTime}/${timezone}/${availabilityVersion}`;
  const resources = useMemo(
    () => (availability?.key === availabilityKey ? availability.resources : []),
    [availability, availabilityKey],
  );
  const availabilityLoading = Boolean(
    selectedRoom &&
      reservationDate &&
      activeTime &&
      availability?.key !== availabilityKey &&
      availabilityError?.key !== availabilityKey,
  );
  const combinations = availability?.key === availabilityKey ? availability.combinations : [];
  const availableResources = resources.filter((resource) => resource.is_available);
  const selectedResources = useMemo(
    () => resources.filter((resource) => selectedTableIds.includes(resource.resource_id)),
    [resources, selectedTableIds],
  );
  const selectedCapacity = selectedResources.reduce((sum, resource) => sum + resource.capacity, 0);
  const selectedAreAvailable = selectedResources.length === selectedTableIds.length;
  const canSubmit = privateRoom
    ? resources.some((resource) => resource.resource_type === "PRIVATE_ROOM" && resource.is_available)
    : selectedAreAvailable && selectedTableIds.length > 0 && selectedCapacity >= guestCount;

  useEffect(() => {
    if (!selectedRoom || !reservationDate || !activeTime) {
      return;
    }
    const controller = new AbortController();
    const startsAt = localDateTimeIso(reservationDate, activeTime, timezone);
    void fetch(
      `/api/cafes/${cafeSlug}/availability?roomId=${selectedRoom}&startsAt=${encodeURIComponent(startsAt)}`,
      { signal: controller.signal },
    )
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.error ?? "Ketersediaan belum dapat dimuat.");
        const rows = result.data as Resource[];
        const compatibleGroups = result.combinations as Combination[];
        setAvailabilityError(null);
        setAvailability({ key: availabilityKey, resources: rows, combinations: compatibleGroups });
        setSelectedTableIds((current) =>
          current.filter((id) => rows.some((row) => row.resource_id === id && row.is_available)),
        );
      })
      .catch((error: unknown) => {
        if (error instanceof DOMException && error.name === "AbortError") return;
        setAvailabilityError({
          key: availabilityKey,
          message: error instanceof Error ? error.message : "Ketersediaan belum dapat dimuat.",
        });
      });
    return () => controller.abort();
  }, [activeTime, availabilityKey, availabilityVersion, cafeSlug, reservationDate, selectedRoom, timezone]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 4500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  function toggleTable(id: string) {
    setSelectionError("");
    if (selectedTableIds.includes(id)) {
      setSelectedTableIds((current) => current.filter((item) => item !== id));
      return;
    }
    const proposed = [...selectedTableIds, id];
    if (!isValidTableSelection(proposed, combinations)) {
      setSelectionError("Meja tersebut tidak termasuk kombinasi yang diatur kafe. Pilih meja lain atau satu meja saja.");
      return;
    }
    setSelectedTableIds(proposed);
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!canSubmit) {
      setMessage("Pilih meja yang tersedia dengan kapasitas cukup sebelum melanjutkan.");
      return;
    }

    const formData = new FormData(event.currentTarget);
    setPending(true);
    setMessage("");
    try {
      const supabase = createClient();
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) {
        router.push(`/login?next=${encodeURIComponent(window.location.pathname)}`);
        return;
      }
      const response = await fetch("/api/reservations", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          cafeId,
          roomId: formData.get("roomId"),
          startsAt: localDateTimeIso(String(formData.get("date")), String(formData.get("time")), timezone),
          guestCount,
          privateRoom,
          tableIds: privateRoom ? [] : selectedTableIds,
          name: formData.get("name"),
          phone: formData.get("phone"),
          notes: formData.get("notes") ?? "",
        }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Reservasi belum dapat dibuat.");
      const booking = result.data as { id: string; status: string };
      setReservationId(booking.id);
      const chosenLabels = privateRoom ? "ruang privat" : selectedResources.map((resource) => resource.label).join(", ");
      setMessage(
        `Reservasi ${chosenLabels} berhasil dibuat. ${booking.status === "PENDING_PAYMENT" ? "Meja ditahan selama 15 menit, lanjutkan pembayaran." : "Kafe akan meninjau permintaanmu."}`,
      );
      setToast(`Reservasi tersimpan. Meja: ${chosenLabels}.`);
      if (booking.status === "PENDING_PAYMENT") {
        const checkout = await fetch("/api/payments/checkout", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ reservationId: booking.id }),
        });
        const checkoutResult = await checkout.json();
        if (checkout.ok && checkoutResult.data) {
          setPayment({
            id: checkoutResult.data.id,
            notice: checkoutResult.notice,
            mockAvailable: checkoutResult.mockAvailable,
            checkoutUrl: checkoutResult.data.checkout_url ?? null,
          });
        } else {
          setOrderMessage(checkoutResult.error ?? "Checkout belum tersedia.");
        }
      }
      setSelectedTableIds([]);
      setSelectionError("");
      setAvailabilityVersion((version) => version + 1);
      router.refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Gagal membuat reservasi.");
    } finally {
      setPending(false);
    }
  }

  async function submitPreOrder() {
    if (!reservationId || cart.length === 0) return;
    setPending(true);
    setOrderMessage("");
    try {
      const response = await fetch("/api/pre-orders", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reservationId, items: cart }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Pre-order gagal disimpan.");
      const checkout = await fetch("/api/payments/checkout", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ reservationId }),
      });
      const paymentResult = await checkout.json();
      if (checkout.ok && paymentResult.data) {
        setPayment({
          id: paymentResult.data.id,
          notice: paymentResult.notice,
          mockAvailable: paymentResult.mockAvailable,
          checkoutUrl: paymentResult.data.checkout_url ?? null,
        });
        setOrderMessage("Pre-order tersimpan. Harga telah dihitung ulang oleh server.");
      } else {
        setOrderMessage("Pre-order tersimpan. Pembayaran belum dapat diperbarui, cek status di dashboard.");
      }
      setToast("Pre-order berhasil dibuat. Kafe sudah menerima pesananmu.");
      setCart([]);
      router.refresh();
    } catch (error) {
      setOrderMessage(error instanceof Error ? error.message : "Pre-order belum dapat disimpan.");
    } finally {
      setPending(false);
    }
  }

  async function confirmMockPayment() {
    if (!payment) return;
    setPending(true);
    try {
      const response = await fetch(`/api/payments/${payment.id}/mock-confirm`, { method: "POST" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Simulasi pembayaran gagal.");
      setPayment(null);
      setMessage("Pembayaran simulasi lokal berhasil. Tidak ada dana sungguhan yang diproses.");
      setToast("Pembayaran simulasi lokal berhasil.");
    } catch (error) {
      setOrderMessage(error instanceof Error ? error.message : "Pembayaran belum dapat diproses.");
    } finally {
      setPending(false);
    }
  }

  const blockerHint = (() => {
    if (rooms.length === 0) return "Kafe ini belum memiliki ruang yang dapat dipesan.";
    if (!selectedRoom || !reservationDate) return "Pilih ruang dan tanggal kunjungan untuk melihat jam buka.";
    if (timeSlots.length === 0) return "Kafe tutup pada tanggal ini. Pilih tanggal lain.";
    if (!activeTime) return "Pilih waktu kunjungan untuk melihat ketersediaan meja.";
    if (availabilityLoading || availabilityError?.key === availabilityKey) return "";
    if (!privateRoom && availableResources.length > 0 && selectedTableIds.length === 0) {
      return "Pilih minimal satu meja dari daftar di atas untuk melanjutkan.";
    }
    if (!privateRoom && selectedTableIds.length > 0 && selectedCapacity < guestCount) {
      return `Kapasitas meja pilihanmu masih kurang ${guestCount - selectedCapacity} kursi.`;
    }
    return "";
  })();

  const isSubmitDisabled = pending || rooms.length === 0 || timeSlots.length === 0 || availabilityLoading || !canSubmit;

  return (
    <>
      <form id="reservation-form" className="reservation-form" onSubmit={handleSubmit}>
        <label className="field-label">
          Pilih ruang
          <select
            name="roomId"
            required
            value={selectedRoom}
            onChange={(event) => {
              setSelectedRoom(event.target.value);
              setSelectedTableIds([]);
              setReservationTime("");
              setAvailabilityError(null);
            }}
          >
            <option value="">Pilih ruang</option>
            {rooms.map((room) => (
              <option key={room.id} value={room.id}>
                {room.name} · {room.capacity} orang{room.room_type === "PRIVATE" ? " · privat" : ""}
              </option>
            ))}
          </select>
        </label>
        <label className="field-label">
          Tanggal kunjungan
          <div className="input-with-icon">
            <CalendarDays size={16} />
            <input
              type="date"
              name="date"
              min={today || undefined}
              value={reservationDate}
              onChange={(event) => {
                setReservationDate(event.target.value);
                setReservationTime("");
                setSelectedTableIds([]);
                setAvailabilityError(null);
              }}
              required
            />
          </div>
        </label>
        <div className="form-row">
          <label className="field-label">
            Waktu
            <div className="input-with-icon">
              <Clock3 size={16} />
              <select
                name="time"
                value={reservationTime}
                onChange={(event) => {
                  setReservationTime(event.target.value);
                  setSelectedTableIds([]);
                  setAvailabilityError(null);
                }}
                required
              >
                <option value="">{timeSlots.length ? "Pilih waktu" : "Tidak ada waktu buka"}</option>
                {timeSlots.map((time) => (
                  <option value={time} key={time}>{time}</option>
                ))}
              </select>
            </div>
          </label>
          <label className="field-label">
            Tamu
            <div className="input-with-icon">
              <Users size={16} />
              <select name="guests" value={guestCount} onChange={(event) => setGuestCount(Number(event.target.value))}>
                {Array.from({ length: 12 }, (_, index) => (
                  <option key={index + 1} value={index + 1}>{index + 1} orang</option>
                ))}
              </select>
            </div>
          </label>
        </div>
        {availabilityLoading && <p className="availability-note">Memeriksa meja untuk waktu ini…</p>}
        {availabilityError?.key === availabilityKey && (
          <div className="availability-error" role="alert">
            <span>{availabilityError.message} Pilih waktu lain atau coba lagi.</span>{" "}
            <button
              type="button"
              className="row-link"
              onClick={() => {
                setAvailabilityError(null);
                setAvailabilityVersion((version) => version + 1);
              }}
            >
              Muat ulang
            </button>
          </div>
        )}
        {availability?.key === availabilityKey && !availabilityLoading && availabilityError?.key !== availabilityKey && (
          <>
            {privateRoom ? (
              <p
                className={`availability-note ${
                  availableResources.some((resource) => resource.resource_type === "PRIVATE_ROOM")
                    ? "available"
                    : "unavailable"
                }`}
              >
                {availableResources.some((resource) => resource.resource_type === "PRIVATE_ROOM")
                  ? "Ruang privat tersedia untuk waktu ini."
                  : "Ruang privat sudah dipesan pada waktu ini."}
              </p>
            ) : (
              <fieldset className="table-picker">
                <legend><Armchair size={15} /> Pilih meja berdasarkan kodenya</legend>
                <p>Pilih satu meja, atau beberapa meja yang dapat digabung. Kapasitas pilihanmu harus cukup untuk {guestCount} tamu.</p>
                {availableResources.length === 0 ? (
                  <div className="table-picker-empty">Belum ada meja kosong pada jam ini. Coba waktu lain.</div>
                ) : (
                  <div className="table-picker-options">
                    {resources
                      .filter((resource) => resource.resource_type === "TABLE")
                      .map((resource) => (
                        <label
                          className={`table-pick ${selectedTableIds.includes(resource.resource_id) ? "selected" : ""} ${
                            !resource.is_available ? "unavailable" : ""
                          }`}
                          key={resource.resource_id}
                        >
                          <input
                            type="checkbox"
                            checked={selectedTableIds.includes(resource.resource_id)}
                            disabled={!resource.is_available}
                            onChange={() => toggleTable(resource.resource_id)}
                          />
                          <span className="table-pick-code">{resource.label}</span>
                          <span className="table-pick-capacity">{resource.capacity} kursi</span>
                          <small>{resource.is_available ? "Tersedia" : "Terisi atau tidak aktif"}</small>
                        </label>
                      ))}
                  </div>
                )}
                {selectedTableIds.length > 0 && (
                  <p
                    className={`table-selection-summary ${
                      selectedCapacity < guestCount || !selectedAreAvailable ? "unavailable" : "available"
                    }`}
                  >
                    {selectedResources.map((resource) => resource.label).join(" + ")} · kapasitas {selectedCapacity} kursi.{" "}
                    {selectedCapacity < guestCount
                      ? `Masih perlu ${guestCount - selectedCapacity} kursi.`
                      : selectedTableIds.length > 1
                        ? "Kombinasi meja valid dan akan dikunci saat booking."
                        : "Pilihan meja cukup."}
                  </p>
                )}
                {selectionError && <p className="availability-error" role="alert">{selectionError}</p>}
              </fieldset>
            )}
          </>
        )}
        <label className="field-label">Nama pemesan<input name="name" placeholder="Nama lengkap" required minLength={2} /></label>
        <label className="field-label">Nomor WhatsApp<input name="phone" type="tel" placeholder="08xx xxxx xxxx" required minLength={8} /></label>
        <label className="field-label">Catatan <span className="field-optional">(opsional)</span><textarea name="notes" rows={2} placeholder="Permintaan khusus..." /></label>
        {blockerHint && <p className="form-message">{blockerHint}</p>}
        <button
          className="button button-dark booking-submit"
          disabled={isSubmitDisabled}
          aria-busy={pending || availabilityLoading}
        >
          {pending ? "Memproses..." : availabilityLoading ? "Memeriksa meja..." : "Lanjutkan reservasi"}
          <ArrowRight size={16} />
        </button>
      </form>
      {message && (
        <div
          role="status"
          className={`form-message ${message.includes("berhasil") || message.startsWith("Pembayaran simulasi") ? "success" : "error"}`}
        >
          {message}
        </div>
      )}
      {reservationId && (
        <section className="checkout-panel">
          <strong>Reservasi tersimpan</strong>
          <p>Status dan detail meja dapat dilihat di dashboard. Pesanan belum otomatis dibayar.</p>
          {payment && (
            <>
              <p>{payment.notice}</p>
              {payment.checkoutUrl && (
                <a className="button button-dark booking-submit" href={payment.checkoutUrl} target="_blank" rel="noreferrer">
                  Bayar melalui Midtrans <ArrowRight size={14} />
                </a>
              )}
              {payment.mockAvailable && (
                <button
                  className="button button-dark booking-submit"
                  onClick={confirmMockPayment}
                  disabled={pending}
                  aria-busy={pending}
                >
                  Simulasikan pembayaran lokal
                </button>
              )}
            </>
          )}
        </section>
      )}
      {reservationId && menuItems.length > 0 && (
        <section className="preorder-panel">
          <strong>Tambah pre-order</strong>
          <p>Stok dan harga akan diperiksa kembali saat pesanan disimpan.</p>
          <div className="preorder-options">
            {menuItems.map((item) => (
              <label key={item.id}>
                <input
                  type="checkbox"
                  checked={cart.some((entry) => entry.menuItemId === item.id)}
                  onChange={(event) =>
                    setCart((current) =>
                      event.target.checked
                        ? [...current, { menuItemId: item.id, quantity: 1 }]
                        : current.filter((entry) => entry.menuItemId !== item.id),
                    )
                  }
                />
                <span>{item.name}</span>
                <small>Rp {Number(item.price).toLocaleString("id-ID")}</small>
              </label>
            ))}
          </div>
          {cart.map((entry) => (
            <label className="field-label" key={entry.menuItemId}>
              {menuItems.find((item) => item.id === entry.menuItemId)?.name}
              <select
                value={entry.quantity}
                onChange={(event) =>
                  setCart((current) =>
                    current.map((item) =>
                      item.menuItemId === entry.menuItemId ? { ...item, quantity: Number(event.target.value) } : item,
                    ),
                  )
                }
              >
                {Array.from({ length: 10 }, (_, index) => (
                  <option key={index + 1} value={index + 1}>{index + 1} porsi</option>
                ))}
              </select>
            </label>
          ))}
          <button
            className="button button-dark booking-submit"
            onClick={submitPreOrder}
            disabled={pending || cart.length === 0}
            aria-busy={pending}
          >
            {pending ? "Menyimpan..." : "Simpan pre-order"}
            <ArrowRight size={15} />
          </button>
          {orderMessage && <p role="status" className="form-message">{orderMessage}</p>}
        </section>
      )}
      {toast && <div className="booking-toast" role="status" aria-live="polite">{toast}</div>}
    </>
  );
}

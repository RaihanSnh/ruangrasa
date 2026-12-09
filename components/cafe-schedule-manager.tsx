"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { CalendarClock } from "lucide-react";

type Day = { weekday: number; opens: string | null; closes: string | null; is_closed: boolean };
type Closure = { id: string; closed_on: string; reason: string };
const labels = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];

export function CafeScheduleManager({
  cafeId,
  hours,
  closures,
}: {
  cafeId: string;
  hours: Day[];
  closures: Closure[];
}) {
  const router = useRouter();
  const [days, setDays] = useState<Day[]>(() =>
    labels.map((_, weekday) => {
      const saved = hours.find((day) => day.weekday === weekday);
      return saved
        ? {
            ...saved,
            opens: saved.opens?.slice(0, 5) ?? "09:00",
            closes: saved.closes?.slice(0, 5) ?? "18:00",
          }
        : { weekday, opens: "09:00", closes: "18:00", is_closed: true };
    }),
  );
  const [closedDays, setClosedDays] = useState(closures);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [pending, setPending] = useState(false);

  async function saveHours() {
    setPending(true);
    setMessage("");
    setIsError(false);
    try {
      const payload = days.map((day) => ({
        weekday: day.weekday,
        isClosed: Boolean(day.is_closed),
        opens: day.is_closed ? null : (day.opens ? day.opens.slice(0, 5) : "09:00"),
        closes: day.is_closed ? null : (day.closes ? day.closes.slice(0, 5) : "18:00"),
      }));

      const response = await fetch(`/api/admin/${cafeId}/hours`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ days: payload }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Jadwal belum tersimpan.");
      setMessage("Jam buka diperbarui.");
      router.refresh();
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : "Jadwal belum tersimpan.");
    } finally {
      setPending(false);
    }
  }

  async function addClosure(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPending(true);
    setMessage("");
    setIsError(false);
    try {
      const response = await fetch(`/api/admin/${cafeId}/closures`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ closedOn: form.get("closedOn"), reason: form.get("reason") }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Tanggal belum tersimpan.");
      setClosedDays((current) =>
        [...current.filter((day) => day.id !== result.data.id), result.data].sort((a, b) =>
          a.closed_on.localeCompare(b.closed_on),
        ),
      );
      formElement.reset();
      setMessage("Tanggal tutup ditambahkan.");
      router.refresh();
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : "Tanggal belum tersimpan.");
    } finally {
      setPending(false);
    }
  }

  async function removeClosure(id: string) {
    const response = await fetch(`/api/admin/${cafeId}/closures`, {
      method: "DELETE",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id }),
    });
    if (response.ok) {
      setClosedDays((current) => current.filter((day) => day.id !== id));
      setIsError(false);
      setMessage("Tanggal tutup dihapus.");
      router.refresh();
    }
  }

  return (
    <section className="dashboard-section schedule-manager">
      <div className="section-heading">
        <div>
          <span className="eyebrow">JADWAL KAFE</span>
          <h2>Jam buka dan tanggal tutup</h2>
        </div>
        <CalendarClock size={18} />
      </div>
      <div className="hours-editor">
        {days.map((day) => (
          <div className="hours-editor-row" key={day.weekday}>
            <strong>{labels[day.weekday]}</strong>
            <label className="hours-closed">
              <input
                type="checkbox"
                checked={day.is_closed}
                onChange={(event) => {
                  const checked = event.target.checked;
                  setDays((current) =>
                    current.map((item) =>
                      item.weekday === day.weekday
                        ? {
                            ...item,
                            is_closed: checked,
                            opens: item.opens || "09:00",
                            closes: item.closes || "18:00",
                          }
                        : item,
                    ),
                  );
                }}
              />{" "}
              Tutup
            </label>
            <input
              aria-label={`${labels[day.weekday]} buka`}
              type="time"
              disabled={day.is_closed}
              value={day.opens ?? "09:00"}
              onChange={(event) =>
                setDays((current) =>
                  current.map((item) =>
                    item.weekday === day.weekday ? { ...item, opens: event.target.value } : item,
                  ),
                )
              }
            />
            <span>sampai</span>
            <input
              aria-label={`${labels[day.weekday]} tutup`}
              type="time"
              disabled={day.is_closed}
              value={day.closes ?? "18:00"}
              onChange={(event) =>
                setDays((current) =>
                  current.map((item) =>
                    item.weekday === day.weekday ? { ...item, closes: event.target.value } : item,
                  ),
                )
              }
            />
          </div>
        ))}
      </div>
      <button type="button" className="button button-dark" disabled={pending} onClick={saveHours}>
        {pending ? "Menyimpan..." : "Simpan jam buka"}
      </button>
      <div className="closure-manager">
        <h3>Tanggal tutup khusus</h3>
        <form onSubmit={addClosure}>
          <label>Tanggal<input name="closedOn" type="date" required /></label>
          <label>Catatan<input name="reason" maxLength={200} placeholder="Libur nasional" /></label>
          <button className="button button-dark button-small" disabled={pending}>Tambah tanggal</button>
        </form>
        {closedDays.map((day) => (
          <div className="closure-row" key={day.id}>
            <span>
              <strong>
                {new Intl.DateTimeFormat("id-ID", {
                  dateStyle: "long",
                  timeZone: "Asia/Jakarta",
                }).format(new Date(`${day.closed_on}T12:00:00+07:00`))}
              </strong>
              <small>{day.reason || "Kafe tutup"}</small>
            </span>
            <button type="button" onClick={() => void removeClosure(day.id)}>Hapus</button>
          </div>
        ))}
      </div>
      {message && (
        <p role="status" className={`form-message ${isError ? "error" : "success"}`}>
          {message}
        </p>
      )}
    </section>
  );
}

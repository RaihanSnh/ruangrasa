"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";

export type ChangeRequestItem = {
  id: string;
  reservation_id: string;
  request_type: string;
  reason: string;
  proposed_details: Record<string, unknown>;
  status: string;
  created_at: string;
};

const statusLabel: Record<string, string> = {
  PENDING: "Menunggu tinjauan kafe",
  APPROVED: "Disetujui",
  REJECTED: "Ditolak",
};

export function ReservationActions({
  id,
  guests,
  status,
  initialRequests = [],
}: {
  id: string;
  guests: number;
  status: string;
  initialRequests?: ChangeRequestItem[];
}) {
  const router = useRouter();
  const [mode, setMode] = useState<"" | "modify" | "cancel">("");
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [pending, setPending] = useState(false);
  const [submittedRequests, setSubmittedRequests] = useState<ChangeRequestItem[]>([]);

  const requests = [
    ...submittedRequests.filter((item) => !initialRequests.some((existing) => existing.id === item.id)),
    ...initialRequests,
  ];

  const hasPendingModify = requests.some((req) => req.request_type === "MODIFY" && req.status === "PENDING");
  const hasPendingCancel = requests.some((req) => req.request_type === "CANCEL" && req.status === "PENDING");
  const canModify = status !== "PENDING_PAYMENT" && !hasPendingModify;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const type = mode === "cancel" ? "CANCEL" : "MODIFY";
    const guestCount = Number(form.get("guestCount"));
    const reason = String(form.get("reason") ?? "").trim();

    if (type === "MODIFY" && guestCount === guests) {
      setIsError(true);
      setMessage("Masukkan jumlah tamu yang berbeda dari jumlah saat ini.");
      return;
    }

    setPending(true);
    setMessage("");
    setIsError(false);

    try {
      const proposed = type === "MODIFY" ? { guestCount } : undefined;
      const response = await fetch(`/api/reservations/${id}/change-requests`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ type, reason, ...(proposed ? { proposed } : {}) }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Permintaan belum tersimpan.");

      if (result.data) {
        setSubmittedRequests((current) => [result.data as ChangeRequestItem, ...current]);
      }
      setMessage("Permintaan terkirim. Kafe akan meninjau perubahan ini.");
      setMode("");
      router.refresh();
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : "Permintaan belum tersimpan.");
    } finally {
      setPending(false);
    }
  }

  const canCreateNew = ["PENDING_PAYMENT", "PENDING_CONFIRMATION", "CONFIRMED"].includes(status);
  if (!canCreateNew && requests.length === 0) return null;

  return (
    <div className="reservation-actions">
      {canCreateNew && (
        <div className="reservation-action-buttons">
          <button
            type="button"
            disabled={!canModify}
            title={
              status === "PENDING_PAYMENT"
                ? "Selesaikan pembayaran sebelum mengubah jumlah tamu."
                : hasPendingModify
                  ? "Permintaan ubah jumlah tamu sedang ditinjau."
                  : undefined
            }
            onClick={() => {
              setMessage("");
              setMode(mode === "modify" ? "" : "modify");
            }}
          >
            Ubah jumlah tamu
          </button>
          <button
            type="button"
            disabled={hasPendingCancel}
            title={hasPendingCancel ? "Permintaan pembatalan sedang ditinjau." : undefined}
            onClick={() => {
              setMessage("");
              setMode(mode === "cancel" ? "" : "cancel");
            }}
          >
            Minta pembatalan
          </button>
        </div>
      )}
      {mode && canCreateNew && (
        <form onSubmit={handleSubmit} className="reservation-request-form">
          <strong>{mode === "cancel" ? "Pembatalan reservasi" : "Ubah jumlah tamu"}</strong>
          {mode === "modify" && (
            <label>
              Jumlah tamu
              <input name="guestCount" type="number" min="1" max="100" defaultValue={guests} required />
            </label>
          )}
          <label>
            Alasan
            <input
              name="reason"
              minLength={3}
              maxLength={500}
              placeholder={mode === "cancel" ? "Tulis alasan pembatalan" : "Tulis alasan perubahan"}
              required
            />
          </label>
          <button className="button button-dark button-small" disabled={pending}>
            {pending ? "Mengirim..." : "Kirim permintaan"}
          </button>
        </form>
      )}
      {requests.length > 0 && (
        <div className="reservation-request-list">
          {requests.slice(0, 3).map((req) => (
            <div className="reservation-request-item" key={req.id}>
              <div>
                <strong>
                  {req.request_type === "CANCEL"
                    ? "Permintaan pembatalan"
                    : `Ubah jumlah tamu -> ${String(req.proposed_details?.guest_count ?? "-")} tamu`}
                </strong>
                <small>{req.reason}</small>
              </div>
              <span className={`status-pill ${req.status.toLowerCase()}`}>
                {statusLabel[req.status] ?? req.status}
              </span>
            </div>
          ))}
        </div>
      )}
      {message && (
        <p role="status" className={`action-message ${isError ? "error" : ""}`}>
          {message}
        </p>
      )}
    </div>
  );
}

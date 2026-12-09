"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

type RequestRow = {
  id: string;
  request_type: string;
  reason: string;
  proposed_details: Record<string, unknown>;
  created_at: string;
  reservations: { customer_name: string; starts_at: string; guest_count: number } | null;
};

export function ChangeRequestQueue({ cafeId, requests }: { cafeId: string; requests: RequestRow[] }) {
  const router = useRouter();
  const [removedIds, setRemovedIds] = useState<string[]>([]);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [pending, setPending] = useState("");

  const items = requests.filter((item) => !removedIds.includes(item.id));

  async function review(id: string, approve: boolean) {
    setPending(id);
    setMessage("");
    setIsError(false);
    try {
      const response = await fetch(`/api/admin/${cafeId}/change-requests/${id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ approve }),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Permintaan belum diperbarui.");
      setRemovedIds((current) => [...current, id]);
      setMessage(approve ? "Permintaan disetujui." : "Permintaan ditolak.");
      router.refresh();
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : "Permintaan belum diperbarui.");
    } finally {
      setPending("");
    }
  }

  return (
    <section className="dashboard-section change-queue">
      <div className="section-heading">
        <div>
          <span className="eyebrow">MENUNGGU TINJAUAN</span>
          <h2>Permintaan pelanggan</h2>
        </div>
        <span className="queue-count">{items.length}</span>
      </div>
      {items.length === 0 ? (
        <p className="dashboard-empty">Belum ada permintaan yang perlu ditinjau.</p>
      ) : (
        items.map((request) => (
          <article className="change-request-card" key={request.id}>
            <div>
              <strong>{request.request_type === "CANCEL" ? "Pembatalan reservasi" : "Perubahan reservasi"}</strong>
              <small>
                {request.reservations?.customer_name ?? "Pelanggan"} ·{" "}
                {request.reservations
                  ? new Intl.DateTimeFormat("id-ID", {
                      dateStyle: "medium",
                      timeStyle: "short",
                      timeZone: "Asia/Jakarta",
                    }).format(new Date(request.reservations.starts_at))
                  : ""}
              </small>
              <p>{request.reason}</p>
              {request.request_type === "MODIFY" && (
                <small>
                  Jumlah tamu baru: {String(request.proposed_details.guest_count ?? "Tidak berubah")}
                </small>
              )}
            </div>
            <div className="change-request-buttons">
              <button type="button" disabled={pending === request.id} onClick={() => void review(request.id, true)}>
                Setujui
              </button>
              <button type="button" disabled={pending === request.id} onClick={() => void review(request.id, false)}>
                Tolak
              </button>
            </div>
          </article>
        ))
      )}
      {message && (
        <p role="status" className={`action-message ${isError ? "error" : ""}`}>
          {message}
        </p>
      )}
    </section>
  );
}

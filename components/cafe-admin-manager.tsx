"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Settings2, Users, Utensils, Warehouse } from "lucide-react";

type Floor = { id: string; name: string; floor_number: number; accessibility: string };
type Room = { id: string; name: string; capacity: number; room_type: string };
type Table = { id: string; room_id: string; label: string; capacity: number };
type Category = { id: string; name: string };
type Cafe = {
  name: string;
  description: string;
  address: string;
  city: string;
  timezone: string;
  reservation_duration_minutes: number;
  buffer_minutes: number;
  deposit_type: string;
  deposit_value: number;
  auto_confirm: boolean;
  primary_color: string;
  secondary_color: string;
};

type ToolKey =
  | "floor"
  | "room"
  | "table"
  | "category"
  | "menu"
  | "combination"
  | "profile"
  | "staff";

export function CafeAdminManager({
  cafeId,
  cafe,
  floors,
  rooms,
  tables,
  categories,
}: {
  cafeId: string;
  cafe: Cafe;
  floors: Floor[];
  rooms: Room[];
  tables: Table[];
  categories: Category[];
}) {
  const router = useRouter();
  const [message, setMessage] = useState("");
  const [toolFeedback, setToolFeedback] = useState<{ key: ToolKey; text: string; isError: boolean } | null>(null);
  const [pendingTool, setPendingTool] = useState<ToolKey | "">("");

  async function submitForm(
    event: FormEvent<HTMLFormElement>,
    tool: ToolKey,
    path: string,
    method: string,
    buildBody: (form: FormData) => unknown,
    options?: { resetOnSuccess?: boolean; successText?: string },
  ) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    setPendingTool(tool);
    setMessage("");
    setToolFeedback(null);

    try {
      const response = await fetch(path, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(buildBody(form)),
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Perubahan gagal.");
      const okText = options?.successText ?? "Perubahan tersimpan.";
      setMessage(okText);
      setToolFeedback({ key: tool, text: okText, isError: false });
      if (options?.resetOnSuccess) {
        formElement.reset();
      }
      router.refresh();
    } catch (error) {
      const errText = error instanceof Error ? error.message : "Perubahan gagal.";
      setMessage(errText);
      setToolFeedback({ key: tool, text: errText, isError: true });
    } finally {
      setPendingTool("");
    }
  }

  const admin = `/api/admin/${cafeId}`;
  const isBusy = pendingTool !== "";

  function renderFeedback(tool: ToolKey) {
    if (!toolFeedback || toolFeedback.key !== tool) return null;
    return (
      <p role="status" className={`form-message ${toolFeedback.isError ? "error" : "success"}`}>
        {toolFeedback.text}
      </p>
    );
  }

  return (
    <section className="admin-manager dashboard-section">
      <div className="section-heading">
        <div>
          <span className="eyebrow">PENGATURAN KAFE</span>
          <h2>Kelola ruang dan layanan.</h2>
        </div>
        <Settings2 size={18} />
      </div>
      {message && <p role="status" className="form-message">{message}</p>}
      <div className="admin-manager-grid">
        <form
          className="admin-tool"
          onSubmit={(event) =>
            void submitForm(
              event,
              "floor",
              `${admin}/floors`,
              "POST",
              (form) => ({
                name: String(form.get("name") ?? ""),
                floorNumber: Number(form.get("floorNumber")),
                description: String(form.get("description") ?? ""),
                accessibility: String(form.get("accessibility") ?? "Elevator tersedia"),
              }),
              { resetOnSuccess: true, successText: "Lantai berhasil ditambahkan." },
            )
          }
        >
          <h3><Warehouse size={15} /> Lantai baru</h3>
          <label>Nama lantai<input name="name" required placeholder="Lantai dasar" /></label>
          <label>Nomor lantai<input name="floorNumber" type="number" required defaultValue="0" /></label>
          <label>
            Informasi akses
            <select name="accessibility">
              <option>Elevator tersedia</option>
              <option>Akses ramp tersedia</option>
              <option>Platform lift tersedia</option>
              <option>Tangga saja</option>
              <option>Tidak ada akses vertikal</option>
            </select>
          </label>
          <label>Deskripsi<input name="description" /></label>
          <button className="button button-dark" disabled={isBusy}>
            {pendingTool === "floor" ? "Menyimpan..." : "Tambah lantai"}
          </button>
          {renderFeedback("floor")}
        </form>

        <form
          className="admin-tool"
          onSubmit={(event) =>
            void submitForm(
              event,
              "room",
              `${admin}/rooms`,
              "POST",
              (form) => ({
                floorId: String(form.get("floorId") ?? ""),
                name: String(form.get("name") ?? ""),
                roomType: String(form.get("roomType") ?? "INDOOR"),
                capacity: Number(form.get("capacity")),
                description: String(form.get("description") ?? ""),
                smokingPolicy: String(form.get("smokingPolicy") || "NON_SMOKING"),
                amenities: String(form.get("amenities") ?? "")
                  .split(",")
                  .map((s) => s.trim())
                  .filter(Boolean),
                rules: String(form.get("rules") ?? "")
                  .split("|")
                  .map((s) => s.trim())
                  .filter(Boolean),
              }),
              { resetOnSuccess: true, successText: "Ruang berhasil ditambahkan." },
            )
          }
        >
          <h3><Warehouse size={15} /> Ruang baru</h3>
          <label>
            Lantai
            <select name="floorId" required disabled={floors.length === 0}>
              {floors.length === 0 ? (
                <option value="">Belum ada lantai</option>
              ) : (
                floors.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)
              )}
            </select>
          </label>
          {floors.length === 0 && (
            <small>Tambahkan lantai terlebih dahulu di formulir Lantai baru sebelum membuat ruang.</small>
          )}
          <label>Nama ruang<input name="name" required minLength={2} /></label>
          <label>
            Jenis
            <select name="roomType" defaultValue="INDOOR">
              <option value="INDOOR">Dalam ruang</option>
              <option value="OUTDOOR">Luar ruang</option>
              <option value="PRIVATE">Ruang privat</option>
              <option value="SMOKING">Area merokok</option>
              <option value="NON_SMOKING">Area bebas rokok</option>
              <option value="OTHER">Lainnya</option>
            </select>
          </label>
          <label>
            Kebijakan merokok
            <select name="smokingPolicy" defaultValue="NON_SMOKING">
              <option value="NON_SMOKING">Bebas rokok</option>
              <option value="SMOKING">Area merokok</option>
              <option value="OUTDOOR_ONLY">Khusus luar ruang</option>
            </select>
          </label>
          <label>Kapasitas<input name="capacity" type="number" min="1" max="200" required defaultValue="4" /></label>
          <label>Amenities, pisahkan dengan koma<input name="amenities" placeholder="AC, Wi-Fi, Stopkontak" /></label>
          <label>Aturan, pisahkan dengan tanda |<input name="rules" placeholder="Tidak merokok | Reservasi 2 jam" /></label>
          <label>Deskripsi<textarea name="description" rows={2} /></label>
          <button className="button button-dark" disabled={isBusy || floors.length === 0}>
            {pendingTool === "room" ? "Menyimpan..." : "Tambah ruang"}
          </button>
          {renderFeedback("room")}
        </form>

        <form
          className="admin-tool"
          onSubmit={(event) =>
            void submitForm(
              event,
              "table",
              `${admin}/tables`,
              "POST",
              (form) => ({
                roomId: String(form.get("roomId") ?? ""),
                label: String(form.get("label") ?? ""),
                capacity: Number(form.get("capacity")),
              }),
              { resetOnSuccess: true, successText: "Meja berhasil ditambahkan." },
            )
          }
        >
          <h3><Warehouse size={15} /> Meja baru</h3>
          <label>
            Ruang
            <select name="roomId" required disabled={rooms.length === 0}>
              {rooms.length === 0 ? (
                <option value="">Belum ada ruang</option>
              ) : (
                rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)
              )}
            </select>
          </label>
          <label>Label meja<input name="label" required placeholder="A5" /></label>
          <label>Kapasitas<input name="capacity" type="number" min="1" max="30" required defaultValue="4" /></label>
          <button className="button button-dark" disabled={isBusy || rooms.length === 0}>
            {pendingTool === "table" ? "Menyimpan..." : "Tambah meja"}
          </button>
          {renderFeedback("table")}
        </form>

        <form
          className="admin-tool"
          onSubmit={(event) =>
            void submitForm(
              event,
              "category",
              `${admin}/menu`,
              "POST",
              (form) => ({
                type: "category",
                name: String(form.get("name") ?? ""),
                sortOrder: Number(form.get("sortOrder")),
              }),
              { resetOnSuccess: true, successText: "Kategori menu ditambahkan." },
            )
          }
        >
          <h3><Utensils size={15} /> Kategori menu</h3>
          <label>Nama kategori<input name="name" required placeholder="Kopi & espresso" /></label>
          <label>Urutan tampil<input name="sortOrder" type="number" defaultValue="1" /></label>
          <button className="button button-dark" disabled={isBusy}>
            {pendingTool === "category" ? "Menyimpan..." : "Tambah kategori"}
          </button>
          {renderFeedback("category")}
        </form>

        <form
          className="admin-tool"
          onSubmit={(event) =>
            void submitForm(
              event,
              "menu",
              `${admin}/menu`,
              "POST",
              (form) => ({
                type: "item",
                categoryId: String(form.get("categoryId") ?? ""),
                name: String(form.get("name") ?? ""),
                description: String(form.get("description") ?? ""),
                price: Number(form.get("price")),
                stock: form.get("stock") ? Number(form.get("stock")) : null,
              }),
              { resetOnSuccess: true, successText: "Menu berhasil ditambahkan." },
            )
          }
        >
          <h3><Utensils size={15} /> Menu baru</h3>
          <label>
            Kategori
            <select name="categoryId" required disabled={categories.length === 0}>
              {categories.length === 0 ? (
                <option value="">Belum ada kategori</option>
              ) : (
                categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)
              )}
            </select>
          </label>
          <label>Nama menu<input name="name" required /></label>
          <label>Deskripsi<input name="description" /></label>
          <label>Harga (IDR)<input name="price" type="number" min="0" required /></label>
          <label>Stok, kosong = tidak terbatas<input name="stock" type="number" min="0" /></label>
          <button className="button button-dark" disabled={isBusy || categories.length === 0}>
            {pendingTool === "menu" ? "Menyimpan..." : "Tambah menu"}
          </button>
          {renderFeedback("menu")}
        </form>

        <form
          className="admin-tool"
          onSubmit={(event) =>
            void submitForm(
              event,
              "combination",
              `${admin}/table-combinations`,
              "POST",
              (form) => ({
                roomId: String(form.get("roomId") ?? ""),
                name: String(form.get("name") ?? ""),
                tableIds: form.getAll("tableIds").map(String),
              }),
              { resetOnSuccess: true, successText: "Kombinasi meja tersimpan." },
            )
          }
        >
          <h3><Warehouse size={15} /> Kombinasi meja</h3>
          <label>Nama kombinasi<input name="name" required placeholder="Meja A1 dan A2" /></label>
          <label>
            Ruang
            <select
              name="roomId"
              required
              disabled={rooms.length === 0}
              onChange={(event) => {
                const nodes = event.currentTarget.form?.querySelectorAll<HTMLInputElement>('input[name="tableIds"]');
                nodes?.forEach((node) => {
                  node.checked = false;
                  node.disabled = node.dataset.room !== event.target.value;
                });
              }}
            >
              {rooms.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </select>
          </label>
          <div className="table-choice">
            {tables.map((table) => (
              <label key={table.id}>
                <input
                  type="checkbox"
                  name="tableIds"
                  value={table.id}
                  data-room={table.room_id}
                  disabled={table.room_id !== rooms[0]?.id}
                />
                {table.label} · {table.capacity} kursi
              </label>
            ))}
          </div>
          <button className="button button-dark" disabled={isBusy || rooms.length === 0}>
            {pendingTool === "combination" ? "Menyimpan..." : "Simpan kombinasi"}
          </button>
          {renderFeedback("combination")}
        </form>

        <form
          className="admin-tool"
          onSubmit={(event) =>
            void submitForm(
              event,
              "profile",
              admin,
              "PATCH",
              (form) => ({
                name: String(form.get("name") ?? ""),
                description: String(form.get("description") ?? ""),
                address: String(form.get("address") ?? ""),
                city: String(form.get("city") ?? ""),
                timezone: String(form.get("timezone") ?? ""),
                reservationDurationMinutes: Number(form.get("duration")),
                bufferMinutes: Number(form.get("buffer")),
                depositType: String(form.get("depositType") ?? "NONE"),
                depositValue: Number(form.get("depositValue")),
                autoConfirm: form.get("autoConfirm") === "on",
                primaryColor: String(form.get("primaryColor") ?? "#5b4b3a"),
                secondaryColor: String(form.get("secondaryColor") ?? "#d9b98c"),
              }),
              { successText: "Profil kafe diperbarui." },
            )
          }
        >
          <h3><Settings2 size={15} /> Profil dan kebijakan</h3>
          <label>Nama kafe<input name="name" defaultValue={cafe.name} required /></label>
          <label>Alamat<input name="address" defaultValue={cafe.address} /></label>
          <label>Kota<input name="city" defaultValue={cafe.city} /></label>
          <label>Deskripsi<textarea name="description" defaultValue={cafe.description} /></label>
          <label>Zona waktu<input name="timezone" defaultValue={cafe.timezone} /></label>
          <label>Durasi reservasi (menit)<input name="duration" type="number" min="30" defaultValue={cafe.reservation_duration_minutes} /></label>
          <label>Buffer antar reservasi (menit)<input name="buffer" type="number" min="0" defaultValue={cafe.buffer_minutes} /></label>
          <label>
            Deposit
            <select name="depositType" defaultValue={cafe.deposit_type}>
              <option value="NONE">Tanpa deposit</option>
              <option value="FIXED">Nominal tetap</option>
              <option value="PER_GUEST">Per tamu</option>
              <option value="PERCENTAGE">Persentase</option>
              <option value="FULL">Pembayaran penuh</option>
            </select>
          </label>
          <label>Nilai deposit<input name="depositValue" type="number" min="0" defaultValue={cafe.deposit_value} /></label>
          <label>Warna utama<input name="primaryColor" type="color" defaultValue={cafe.primary_color} /></label>
          <label>Warna sekunder<input name="secondaryColor" type="color" defaultValue={cafe.secondary_color} /></label>
          <label className="check-label">
            <input type="checkbox" name="autoConfirm" defaultChecked={cafe.auto_confirm} />
            Konfirmasi otomatis setelah pembayaran berhasil
          </label>
          <button className="button button-dark" disabled={isBusy}>
            {pendingTool === "profile" ? "Menyimpan..." : "Simpan profil"}
          </button>
          {renderFeedback("profile")}
        </form>

        <form
          className="admin-tool"
          onSubmit={(event) =>
            void submitForm(
              event,
              "staff",
              `${admin}/staff`,
              "POST",
              (form) => ({
                email: String(form.get("email") ?? ""),
                fullName: String(form.get("fullName") ?? ""),
              }),
              { resetOnSuccess: true, successText: "Undangan staff dikirim." },
            )
          }
        >
          <h3><Users size={15} /> Undang staff</h3>
          <label>Nama staff<input name="fullName" required /></label>
          <label>Email<input name="email" type="email" required /></label>
          <button className="button button-dark" disabled={isBusy}>
            {pendingTool === "staff" ? "Mengirim..." : "Kirim undangan"}
          </button>
          <small>Undangan dikirim menggunakan penyedia email Supabase.</small>
          {renderFeedback("staff")}
        </form>
      </div>
    </section>
  );
}

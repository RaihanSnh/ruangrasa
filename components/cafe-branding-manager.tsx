"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { ImagePlus, Upload } from "lucide-react";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/pjpeg",
  "image/png",
  "image/x-png",
  "image/webp",
]);

function isAllowedImage(file: File) {
  if (ALLOWED_TYPES.has(file.type.toLowerCase())) return true;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return ["jpg", "jpeg", "png", "webp"].includes(ext);
}

export function CafeBrandingManager({
  cafeId,
  logoUrl,
  coverUrl,
}: {
  cafeId: string;
  logoUrl: string | null;
  coverUrl: string | null;
}) {
  const router = useRouter();
  const [pending, setPending] = useState(false);
  const [message, setMessage] = useState("");
  const [isError, setIsError] = useState(false);
  const [uploadedMedia, setUploadedMedia] = useState<{ logoUrl?: string | null; coverUrl?: string | null }>({});

  const currentLogoUrl = uploadedMedia.logoUrl !== undefined ? uploadedMedia.logoUrl : logoUrl;
  const currentCoverUrl = uploadedMedia.coverUrl !== undefined ? uploadedMedia.coverUrl : coverUrl;

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const logoFile = form.get("logo");
    const coverFile = form.get("cover");

    const uploadPayload = new FormData();
    let fileCount = 0;

    for (const [key, entry] of [
      ["logo", logoFile],
      ["cover", coverFile],
    ] as const) {
      if (!(entry instanceof File) || entry.size === 0) continue;
      if (!isAllowedImage(entry) || entry.size > 5 * 1024 * 1024) {
        setIsError(true);
        setMessage("Pilih JPG, PNG, atau WebP berukuran maksimal 5 MB.");
        return;
      }
      uploadPayload.set(key, entry);
      fileCount += 1;
    }

    if (fileCount === 0) {
      setIsError(true);
      setMessage("Pilih satu foto atau logo terlebih dahulu.");
      return;
    }

    setPending(true);
    setMessage("");
    setIsError(false);

    try {
      const response = await fetch(`/api/admin/${cafeId}/media`, {
        method: "POST",
        body: uploadPayload,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error ?? "Perubahan belum tersimpan.");

      setUploadedMedia((current) => ({
        logoUrl: result.data?.logo_url !== undefined ? result.data.logo_url : current.logoUrl,
        coverUrl: result.data?.cover_url !== undefined ? result.data.cover_url : current.coverUrl,
      }));
      formElement.reset();
      setMessage("Gambar kafe diperbarui.");
      router.refresh();
    } catch (error) {
      setIsError(true);
      setMessage(error instanceof Error ? error.message : "Upload belum berhasil.");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="dashboard-section branding-manager">
      <div className="section-heading">
        <div>
          <span className="eyebrow">IDENTITAS KAFE</span>
          <h2>Logo dan foto sampul</h2>
        </div>
        <ImagePlus size={18} />
      </div>
      <p>JPG, PNG, atau WebP. Maksimal 5 MB per gambar.</p>
      <div className="branding-previews">
        {currentLogoUrl ? (
          <Image src={currentLogoUrl} alt="Logo kafe saat ini" width={92} height={72} unoptimized />
        ) : (
          <div className="branding-empty">Logo belum diunggah</div>
        )}
        {currentCoverUrl ? (
          <Image src={currentCoverUrl} alt="Foto sampul saat ini" width={190} height={72} unoptimized />
        ) : (
          <div className="branding-empty">Foto sampul belum diunggah</div>
        )}
      </div>
      <form className="branding-form" onSubmit={handleSubmit}>
        <label>
          Logo
          <input name="logo" type="file" accept="image/jpeg,image/png,image/webp" />
        </label>
        <label>
          Foto sampul
          <input name="cover" type="file" accept="image/jpeg,image/png,image/webp" />
        </label>
        <button className="button button-dark" disabled={pending}>
          {pending ? "Mengunggah..." : "Unggah gambar"}
          <Upload size={15} />
        </button>
      </form>
      {message && (
        <p role="status" className={`form-message ${isError ? "error" : "success"}`}>
          {message}
        </p>
      )}
    </section>
  );
}

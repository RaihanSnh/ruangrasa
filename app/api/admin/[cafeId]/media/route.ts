import { createClient as createServiceClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";
import { requireCafeMembership } from "@/lib/authz";

const MAX_BYTES = 5 * 1024 * 1024;
const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

function resolveImageFormat(file: File): { contentType: (typeof ALLOWED_TYPES)[number]; ext: string } | null {
  const mime = file.type.toLowerCase();
  if (mime === "image/jpeg" || mime === "image/jpg" || mime === "image/pjpeg") {
    return { contentType: "image/jpeg", ext: "jpg" };
  }
  if (mime === "image/png" || mime === "image/x-png") {
    return { contentType: "image/png", ext: "png" };
  }
  if (mime === "image/webp") {
    return { contentType: "image/webp", ext: "webp" };
  }

  const ext = file.name.split(".").pop()?.toLowerCase();
  if (ext === "jpg" || ext === "jpeg") return { contentType: "image/jpeg", ext: "jpg" };
  if (ext === "png") return { contentType: "image/png", ext: "png" };
  if (ext === "webp") return { contentType: "image/webp", ext: "webp" };
  return null;
}

export async function POST(request: Request, context: RouteContext<"/api/admin/[cafeId]/media">) {
  const { cafeId } = await context.params;
  const access = await requireCafeMembership(cafeId, ["ADMIN"]);
  if (access.status !== 200) {
    return NextResponse.json({ error: "Hanya Admin kafe yang dapat mengunggah gambar." }, { status: access.status });
  }

  let formData: FormData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Data unggahan tidak valid." }, { status: 400 });
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  const service = url && secret
    ? createServiceClient(url, secret, { auth: { autoRefreshToken: false, persistSession: false } })
    : null;

  if (service) {
    const { data: bucket, error: bucketError } = await service.storage.getBucket("cafe-media");
    if (bucketError || !bucket) {
      await service.storage.createBucket("cafe-media", {
        public: true,
        fileSizeLimit: MAX_BYTES,
        allowedMimeTypes: [...ALLOWED_TYPES],
      });
    }
  }

  const storageClient = (service ?? access.supabase).storage;
  const patch: { logo_url?: string; cover_url?: string } = {};

  for (const key of ["logo", "cover"] as const) {
    const entry = formData.get(key);
    if (!(entry instanceof File) || entry.size === 0) continue;

    if (entry.size > MAX_BYTES) {
      return NextResponse.json({ error: "Ukuran gambar maksimal 5 MB." }, { status: 400 });
    }
    const format = resolveImageFormat(entry);
    if (!format) {
      return NextResponse.json({ error: "Pilih file JPG, PNG, atau WebP." }, { status: 400 });
    }

    const path = `${cafeId}/${key}-${crypto.randomUUID()}.${format.ext}`;
    const bytes = new Uint8Array(await entry.arrayBuffer());
    const { error: uploadError } = await storageClient
      .from("cafe-media")
      .upload(path, bytes, { contentType: format.contentType, cacheControl: "3600", upsert: false });

    if (uploadError) {
      return NextResponse.json({ error: uploadError.message }, { status: 409 });
    }

    const { data: publicData } = storageClient.from("cafe-media").getPublicUrl(path);
    if (key === "logo") patch.logo_url = publicData.publicUrl;
    else patch.cover_url = publicData.publicUrl;
  }

  if (!patch.logo_url && !patch.cover_url) {
    return NextResponse.json({ error: "Pilih satu foto atau logo terlebih dahulu." }, { status: 400 });
  }

  const { data, error } = await access.supabase
    .from("cafes")
    .update(patch)
    .eq("id", cafeId)
    .select("logo_url,cover_url")
    .single();

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 409 });
  }

  return NextResponse.json({ data });
}

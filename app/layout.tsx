import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "ruangrasa | Cari kafe dan reservasi", template: "%s · ruangrasa" },
  description: "Jelajahi kafe, lihat ruang dan menu, lalu buat reservasi.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return <html lang="id" data-scroll-behavior="smooth"><body>{children}</body></html>;
}

import Link from "next/link";
import { SiteAccountLink } from "@/components/site-nav";
import { ArrowLeft, ArrowUpRight, Coffee, MapPin, Search } from "lucide-react";
import { getCafes } from "@/lib/data/cafes";
import { Suspense } from "react";
import { connection } from "next/server";

export default function CafesPage({ searchParams }: PageProps<"/cafes">) {
  return <Suspense fallback={<main className="catalog-page"><div className="page-loading">Membuka katalog kafe...</div></main>}><CafeResults searchParams={searchParams}/></Suspense>;
}

async function CafeResults({ searchParams }: {searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  await connection();
  const params = await searchParams;
  const cafes = await getCafes(typeof params.q === "string" ? params.q : undefined);
  return <main className="catalog-page"><nav className="topbar wrap"><Link className="brand" href="/"><span className="brand-mark"><Coffee size={19}/></span> ruang<span>rasa</span></Link><div className="nav-links"><Link href="/cafes">Jelajahi kafe</Link><Link href="/dashboard">Reservasiku</Link></div><div className="nav-actions"><SiteAccountLink /></div></nav><section className="catalog-hero wrap"><Link href="/" className="back-link"><ArrowLeft size={15}/> Beranda</Link><span className="eyebrow">KAFE TERDAFTAR</span><h1>Cari kafe<br/><em>yang cocok.</em></h1><p>Cari berdasarkan nama, kota, atau alamat. Buka halaman kafe untuk melihat ruang, fasilitas, dan jadwal.</p><form className="catalog-search"><Search size={18}/><input name="q" defaultValue={typeof params.q === "string" ? params.q : ""} placeholder="Nama kafe, kota, atau alamat"/><button type="submit">Cari</button></form><span className="catalog-count">{cafes.length} TEMPAT TERSEDIA</span></section><section className="wrap catalog-grid">{cafes.map((cafe,index)=><Link className="catalog-card" key={cafe.id} href={`/cafes/${cafe.slug}`}><div className={`catalog-image catalog-image-${index%3}`} style={cafe.cover_url?{backgroundImage:`linear-gradient(180deg,transparent 15%,rgba(25,23,20,.65)),url(${cafe.cover_url})`}:undefined}><span>0{index+1}</span><span className="card-open">Lihat tempat <ArrowUpRight size={15}/></span></div><div className="cafe-card-info"><div><h3>{cafe.name}</h3><p><MapPin size={13}/>{cafe.address}, {cafe.city}</p></div><span className="rating">Lihat informasi</span></div><p className="catalog-description">{cafe.description}</p></Link>)}{cafes.length===0&&<div className="empty-catalog"><Coffee size={32}/><h2>Belum ada tempat di sini.</h2><p>Coba kata kunci lain, atau cek kembali setelah katalog tersedia.</p><Link className="button button-dark" href="/cafes">Tampilkan semua</Link></div>}</section><footer className="footer wrap"><Link className="brand" href="/"><span className="brand-mark"><Coffee size={18}/></span> ruang<span>rasa</span></Link><small>© 2026 ruangrasa</small></footer></main>;
}

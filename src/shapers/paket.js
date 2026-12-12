import { tanggalSaja, uang } from '../util/serialisasi.js'

/**
 * Bentuk JSON paket wisata — padanan ringkas() dan show() di
 * PackageController Laravel.
 *
 * Dipakai frontend pada kartu Beranda, halaman Paket, dan DetailPaket.
 * Tiga kunci yang paling mudah terlewat dan langsung terlihat kalau salah:
 *   price / promo_price  -> harus angka, bukan string "25000.00"
 *   rating               -> dibulatkan satu desimal, default 5 bila belum ada ulasan
 *   fitur                -> hanya aktivitas, maksimal tiga, sesuai desain Figma
 */

/** Promo yang berlaku hari ini, bila ada. */
export function promoAktif(paket, hariIni = new Date()) {
  const h = tanggalSaja(hariIni)
  return (paket.promos ?? []).find((p) =>
    p.isActive && tanggalSaja(p.startsOn) <= h && tanggalSaja(p.endsOn) >= h) ?? null
}

/** Rata-rata dan jumlah ulasan terbit. Laravel memakai withAvg/withCount. */
function nilaiUlasan(paket) {
  const ulasan = paket.reviews ?? []
  if (!ulasan.length) return { rating: 5, jumlah: 0 }

  const total = ulasan.reduce((n, u) => n + u.rating, 0)
  return {
    rating: Math.round((total / ulasan.length) * 10) / 10,
    jumlah: ulasan.length,
  }
}

export function ringkasPaket(p) {
  const promo = promoAktif(p)
  const { rating, jumlah } = nilaiUlasan(p)

  return {
    slug:          p.slug,
    name:          p.name,
    badge_label:   p.badgeLabel ?? null,
    price:         uang(p.price),
    price_unit:    p.priceUnit,
    price_label:   p.priceLabel,
    promo_price:   promo ? uang(promo.promoPrice) : null,
    cover_image:   p.coverImage ?? null,
    rating,
    reviews_count: jumlah,
    // Kartu paket menampilkan tiga butir aktivitas, bukan fasilitas.
    fitur: (p.features ?? [])
      .filter((f) => f.kind === 'aktivitas')
      .slice(0, 3)
      .map((f) => f.label),
  }
}

export function detailPaket(p) {
  return {
    ...ringkasPaket(p),
    description:    p.description,
    duration_label: p.durationLabel,
    min_label:      p.minLabel,
    min_qty:        p.minQty,
    min_qty_unit:   p.minQtyUnit,
    location_label: p.locationLabel,
    address_line:   p.addressLine ?? null,
    includes_label: p.includesLabel ?? null,

    fasilitas: (p.features ?? []).filter((f) => f.kind === 'fasilitas').map((f) => f.label),
    aktivitas: (p.features ?? []).filter((f) => f.kind === 'aktivitas').map((f) => f.label),
    photos:    (p.photos ?? []).map((f) => f.path),

    reviews: (p.reviews ?? []).slice(0, 6).map((u) => ({
      nama:    u.user?.name ?? null,
      rating:  u.rating,
      body:    u.body,
      tanggal: tanggalSaja(u.createdAt),
    })),
  }
}

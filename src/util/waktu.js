import { config } from '../config/index.js'

/**
 * Batas "hari ini" menurut zona waktu aplikasi.
 *
 * Laravel memakai whereDate('kolom', today()), yang membandingkan bagian
 * tanggal menurut zona waktu aplikasi — Asia/Jakarta. Prisma tidak punya
 * padanan whereDate, jadi perbandingannya harus ditulis sebagai rentang
 * dua timestamp.
 *
 * Zona waktunya penting dan gampang terlewat: catatan kandang yang dicatat
 * pukul 23.00 WIB adalah pukul 16.00 UTC di hari yang sama, tetapi catatan
 * pukul 08.00 WIB adalah pukul 01.00 UTC — kalau batasnya dihitung dalam
 * UTC, catatan sore hari masuk ke hari berikutnya dan "delta hari ini"
 * di halaman Rekaman Kandang jadi salah.
 */
export const ZONA = config.zona ?? 'Asia/Jakarta'

/** Selisih zona terhadap UTC dalam milidetik, pada saat tertentu. */
export function selisihZona(saat, zona) {
  // Trik standar: format waktu yang sama di zona target lalu di UTC, dan
  // bandingkan. Cara ini ikut menangani pergeseran musim secara otomatis.
  const sebagaiUtc = new Date(saat.toLocaleString('en-US', { timeZone: 'UTC' }))
  const sebagaiZona = new Date(saat.toLocaleString('en-US', { timeZone: zona }))
  return sebagaiZona.getTime() - sebagaiUtc.getTime()
}

/** { mulai, selesai } untuk satu hari penuh menurut zona aplikasi. */
export function rentangHari(saat = new Date(), zona = ZONA) {
  const geser = selisihZona(saat, zona)
  const lokal = new Date(saat.getTime() + geser)

  const awalLokal = Date.UTC(
    lokal.getUTCFullYear(), lokal.getUTCMonth(), lokal.getUTCDate(), 0, 0, 0, 0)

  const mulai = new Date(awalLokal - geser)
  const selesai = new Date(mulai.getTime() + 24 * 60 * 60 * 1000)

  return { mulai, selesai }
}

/** "HH:mm" menurut zona aplikasi — padanan format('H:i') di Laravel. */
export function jamMenit(saat, zona = ZONA) {
  if (!saat) return null
  return new Intl.DateTimeFormat('en-GB', {
    timeZone: zona, hour: '2-digit', minute: '2-digit', hour12: false,
  }).format(new Date(saat))
}

/** Tanggal "YYYY-MM-DD" menurut zona aplikasi. */
export function tanggalLokal(saat = new Date(), zona = ZONA) {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: zona, year: 'numeric', month: '2-digit', day: '2-digit',
  }).format(new Date(saat))
}

/** Memastikan tanggal YYYY-MM-DD sah dan berputar balik tanpa perubahan. */
export function tanggalIsoValid(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const date = new Date(`${value}T12:00:00.000Z`)
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value
}

/**
 * ISO 8601 dengan offset zona, tanpa milidetik — padanan
 * toIso8601String() milik Carbon/Laravel: "2026-10-26T09:10:47+07:00".
 *
 * toISOString() bawaan JavaScript menghasilkan "2026-10-26T02:10:47.623Z":
 * saat yang sama persis, tapi tertulis dalam UTC dan memakai milidetik.
 * Keduanya sah sebagai ISO 8601, namun berbeda sebagai teks — dan
 * perbandingan JSON antar kedua backend membandingkan teks.
 */
export function iso8601Lokal(saat = new Date(), zona = ZONA) {
  const bagian = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: zona, hour12: false,
      year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(saat).map((b) => [b.type, b.value]))

  const jam = bagian.hour === '24' ? '00' : bagian.hour
  const menitOffset = Math.round(selisihZona(saat, zona) / 60000)
  const tanda = menitOffset >= 0 ? '+' : '-'
  const abs = Math.abs(menitOffset)
  const pad = (n) => String(n).padStart(2, '0')

  return `${bagian.year}-${bagian.month}-${bagian.day}T${jam}:${bagian.minute}:${bagian.second}`
       + `${tanda}${pad(Math.floor(abs / 60))}:${pad(abs % 60)}`
}

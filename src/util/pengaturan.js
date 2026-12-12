import { prisma } from '../db.js'

/**
 * Pengganti Setting::semua() milik Laravel.
 *
 * Laravel menyimpannya di cache 10 menit. Express memakai cache dalam
 * proses dengan masa berlaku yang sama. Bedanya yang perlu Anda tahu:
 * cache Laravel dibagi antar proses lewat file atau Redis, cache ini
 * hanya milik satu proses. Kalau nanti Express dijalankan beberapa
 * instance di Azure, tiap instance punya salinannya sendiri dan bisa
 * tertinggal hingga 10 menit setelah admin menyimpan.
 *
 * Untuk satu instance — yang dipakai TA ini — perilakunya sama persis.
 * Kalau nanti diskalakan, pindahkan ke Redis atau turunkan masa berlakunya.
 */
const MASA_BERLAKU_MS = 10 * 60 * 1000

let isi = null
let kedaluwarsa = 0

/** Terjemahkan nilai sesuai kolom `type`, sama seperti match() di Laravel. */
function konversi(baris) {
  const v = baris.value
  switch (baris.type) {
    case 'number':  return v !== null && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : v
    case 'boolean': return ['1', 'true', 'on', 'yes'].includes(String(v).toLowerCase())
    case 'json':    try { return JSON.parse(v) } catch { return null }
    default:        return v
  }
}

export async function semuaPengaturan({ segar = false } = {}) {
  if (!segar && isi && Date.now() < kedaluwarsa) return isi

  const baris = await prisma.setting.findMany()
  isi = Object.fromEntries(baris.map((b) => [b.key, konversi(b)]))
  kedaluwarsa = Date.now() + MASA_BERLAKU_MS

  return isi
}

export async function ambilPengaturan(kunci, bawaan = null) {
  const semua = await semuaPengaturan()
  return semua[kunci] ?? bawaan
}

/** Dipanggil setelah admin menyimpan, padanan Cache::forget('settings.all'). */
export function lupakanPengaturan() {
  isi = null
  kedaluwarsa = 0
}

/**
 * Penyeragaman tipe sebelum dikirim sebagai JSON.
 *
 * Dua tipe dari Prisma tidak bisa langsung di-JSON.stringify:
 *
 *   BigInt   — kolom id() Laravel adalah BIGINT UNSIGNED. JSON.stringify
 *              melempar "Do not know how to serialize a BigInt".
 *   Decimal  — kolom decimal(12,2) datang sebagai objek Decimal.js, yang
 *              kalau dibiarkan akan tercetak jadi {"s":1,"e":5,"d":[1,0]}.
 *
 * Laravel mengirim keduanya sebagai angka biasa karena controller-nya
 * memberi cast (int) dan (float). Shaper di src/shapers/ melakukan hal yang
 * sama secara eksplisit per endpoint, dan fungsi-fungsi di sini adalah
 * alatnya. `pasangJaringPengaman()` menangkap yang lolos.
 */

import { selisihZona, ZONA } from './waktu.js'

/** BigInt -> Number. Aman: id tidak akan mendekati 2^53 pada skala ini. */
export const angka = (v) => (v === null || v === undefined ? null : Number(v))

/** Decimal -> Number, meniru cast (float) di Laravel. */
export const uang = (v) => (v === null || v === undefined ? null : Number(v))

/** Date -> "YYYY-MM-DD", meniru ->toDateString() di Laravel. */
export function tanggalSaja(v) {
  if (!v) return null
  const d = v instanceof Date ? v : new Date(v)
  if (Number.isNaN(d.getTime())) return null
  // Kolom DATE di MySQL dibaca Prisma sebagai tengah malam UTC. Memakai
  // getFullYear() lokal akan menggeser tanggalnya satu hari di WIB, jadi
  // bagian UTC-lah yang dibaca.
  return d.toISOString().slice(0, 10)
}

/**
 * Date -> ISO 8601 UTC, meniru serialisasi timestamp bawaan Laravel.
 *
 * Dua koreksi, dan yang pertama bukan soal tampilan:
 *
 * 1. ZONA. Kolom DATETIME MySQL tidak menyimpan zona. Laravel berjalan
 *    dengan APP_TIMEZONE=Asia/Jakarta, jadi yang tersimpan adalah jam WIB
 *    — reservasi pukul 10:26 WIB tertulis "2026-10-26 10:26:14". Saat
 *    mengirim JSON, Carbon tahu itu WIB dan mengubahnya ke UTC:
 *    "2026-10-26T03:26:14.000000Z".
 *
 *    Prisma membaca angka yang sama tetapi menganggapnya SUDAH UTC, jadi
 *    Date yang dikembalikannya menunjuk saat yang keliru tujuh jam. Tanpa
 *    koreksi di bawah, Express mengirim "10:26:14.000Z" — bukan sekadar
 *    tertulis beda, tapi mengklaim saat yang salah.
 *
 * 2. MIKRODETIK. Laravel mencetak enam angka pecahan, JavaScript tiga.
 *
 * tanggalSaja() sengaja TIDAK dikoreksi: fungsi itu hanya memotong bagian
 * tanggal dari jam dinding yang tersimpan, dan Laravel melakukan hal yang
 * sama, jadi keduanya sudah sepakat.
 */
export const waktuIso = (v) => {
  if (!v) return null
  const dibaca = new Date(v)
  const sebenarnya = new Date(dibaca.getTime() - selisihZona(dibaca, ZONA))
  return sebenarnya.toISOString().replace(/\.(\d{3})Z$/, '.$1000Z')
}

/** Boolean tegas; kolom tinyint(1) bisa datang sebagai 0/1. */
export const boolTegas = (v) => Boolean(v)

/**
 * Jaring pengaman global. Dipasang sekali saat server menyala supaya satu
 * BigInt yang terlewat di shaper tidak menjatuhkan seluruh permintaan
 * dengan galat 500 yang membingungkan.
 */
export function pasangJaringPengaman() {
  if (typeof BigInt.prototype.toJSON !== 'function') {
    Object.defineProperty(BigInt.prototype, 'toJSON', {
      value: function () { return Number(this) },
      writable: true, configurable: true,
    })
  }
}

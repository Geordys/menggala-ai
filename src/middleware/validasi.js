import { z } from 'zod'
import { galat422 } from './galat.js'

/**
 * Jembatan Zod ke bentuk galat Laravel.
 *
 * Laravel mengembalikan `errors: { kolom: ["pesan pertama", ...] }`.
 * Zod mengembalikan daftar issue dengan `path` berupa array. Fungsi di
 * bawah menerjemahkan yang kedua jadi yang pertama, supaya frontend tidak
 * perlu tahu backend-nya sudah berganti.
 */
function keGalatLaravel(issues) {
  const errors = {}
  for (const i of issues) {
    const kunci = i.path.join('.') || 'umum'
    if (!errors[kunci]) errors[kunci] = []
    errors[kunci].push(i.message)
  }
  return errors
}

/**
 * Middleware validasi. `sumber` menentukan bagian permintaan yang dibaca:
 * 'body' untuk JSON/form, 'query' untuk parameter URL.
 *
 * Hasil yang sudah bersih ditaruh di req.sah — bukan menimpa req.body —
 * supaya tidak ada kolom liar yang ikut terbawa ke Prisma. Ini pengganti
 * perlindungan mass assignment milik Eloquent, yang tidak punya padanan
 * otomatis di Express.
 */
export const validasi = (skema, sumber = 'body') => (req, _res, next) => {
  const hasil = skema.safeParse(req[sumber] ?? {})

  if (!hasil.success) {
    return next(galat422(keGalatLaravel(hasil.error.issues)))
  }

  req.sah = { ...(req.sah ?? {}), ...hasil.data }
  next()
}

/* ------------------------------------------------- potongan yang sering dipakai */

/** Pesan default Zod berbahasa Inggris; semuanya ditimpa ke bahasa Indonesia. */
export const teks = (nama, { min = 1, max = 255 } = {}) =>
  z.string({ required_error: `${nama} wajib diisi.`, invalid_type_error: `${nama} harus berupa teks.` })
    .trim()
    .min(min, min === 1 ? `${nama} wajib diisi.` : `${nama} minimal ${min} karakter.`)
    .max(max, `${nama} maksimal ${max} karakter.`)

export const teksOpsional = (nama, max = 255) =>
  z.string({ invalid_type_error: `${nama} harus berupa teks.` })
    .trim().max(max, `${nama} maksimal ${max} karakter.`)
    .nullish().transform((v) => (v === '' ? null : v ?? null))

export const email = (nama = 'Email') =>
  z.string({
    required_error: `${nama} wajib diisi.`,
    invalid_type_error: `${nama} harus berupa teks.`,
  })
    .trim().toLowerCase()
    .email(`${nama} tidak valid.`)
    .max(160, `${nama} maksimal 160 karakter.`)

export const bulat = (nama, { min, max } = {}) => {
  let s = z.number({ required_error: `${nama} wajib diisi.`, invalid_type_error: `${nama} harus berupa angka.` })
    .int(`${nama} harus bilangan bulat.`)
  if (min !== undefined) s = s.min(min, `${nama} minimal ${min}.`)
  if (max !== undefined) s = s.max(max, `${nama} maksimal ${max}.`)
  return z.preprocess(
    (value) => value === '' || value === null ? undefined
      : typeof value === 'string' ? Number(value) : value,
    s,
  )
}

/** Tanggal YYYY-MM-DD. Laravel memakai format yang sama di seluruh API. */
export const tanggal = (nama) =>
  z.string({
    required_error: `${nama} wajib diisi.`,
    invalid_type_error: `${nama} harus berupa teks.`,
  })
    .regex(/^\d{4}-\d{2}-\d{2}$/, `${nama} harus berformat YYYY-MM-DD.`)
    .refine((v) => !Number.isNaN(Date.parse(v)), `${nama} bukan tanggal yang sah.`)

export { z }

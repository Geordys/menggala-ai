/**
 * Penanganan galat terpusat.
 *
 * Bentuk responsnya ditiru persis dari Laravel karena frontend React sudah
 * terlanjur membacanya begitu. `lib/api.js` di sisi klien mengambil
 * `message` dan `errors`, lalu menempelkan `errors[kolom][0]` di bawah
 * kolom yang bersangkutan. Mengubah bentuk ini berarti menyentuh belasan
 * berkas frontend, jadi lebih murah menyesuaikan backend.
 *
 * Bentuk yang harus dipertahankan:
 *   422  { message, errors: { kolom: ["pesan"] } }
 *   401  { message: "Unauthenticated." }
 *   403  { message }
 *   404  { message }
 *   500  { message }   // tanpa jejak tumpukan di produksi
 */

/** Galat yang sengaja dilempar kode kita, bukan kecelakaan. */
export class GalatHttp extends Error {
  constructor(status, message, errors = null) {
    super(message)
    this.name = 'GalatHttp'
    this.status = status
    this.errors = errors
  }
}

/**
 * Pesan teratas untuk 422 — Laravel memakai pesan galat PERTAMA, bukan
 * kalimat tetap.
 *
 * Ini kelihatan sepele tapi terlihat pengguna: halaman Masuk membaca
 * `message` saja, tidak membaca `errors`. Dengan kalimat tetap, salah
 * sandi memunculkan "Data yang diberikan tidak valid." padahal Laravel
 * memunculkan "Email atau password salah.".
 */
const pesanPertama = (errors) => {
  if (errors && typeof errors === 'object') {
    for (const nilai of Object.values(errors)) {
      if (Array.isArray(nilai) && nilai.length) return String(nilai[0])
      if (typeof nilai === 'string' && nilai) return nilai
    }
  }
  return 'Data yang diberikan tidak valid.'
}

export const galat422 = (errors, message) =>
  new GalatHttp(422, message ?? pesanPertama(errors), errors)

export const galat401 = (message = 'Unauthenticated.') => new GalatHttp(401, message)
export const galat403 = (message = 'Tindakan ini tidak diizinkan.') => new GalatHttp(403, message)
export const galat404 = (message = 'Data tidak ditemukan.') => new GalatHttp(404, message)
export const galat409 = (message) => new GalatHttp(409, message)

/**
 * Pembungkus handler async.
 *
 * Express 4 tidak menangkap Promise yang ditolak — galat di dalam handler
 * async akan menggantung permintaan sampai timeout, bukan memunculkan 500.
 * Setiap handler dibungkus ini supaya penolakan diteruskan ke next().
 */
export const tangkap = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next)

/** Rute yang tidak terdaftar. */
export function rute404(req, res) {
  res.status(404).json({ message: `Rute ${req.method} ${req.path} tidak ditemukan.` })
}

/** Penerjemah galat Prisma ke status HTTP yang masuk akal. */
function dariPrisma(e) {
  if (e?.code === 'P2002') {
    const kolom = e.meta?.target
    const nama = Array.isArray(kolom) ? kolom[0] : (kolom ?? 'nilai')
    return new GalatHttp(422, 'Data yang diberikan tidak valid.',
      { [nama]: [`${nama} sudah dipakai.`] })
  }
  if (e?.code === 'P2025') return galat404()
  if (e?.code === 'P2003') {
    return new GalatHttp(409, 'Data ini masih dipakai oleh data lain dan tidak bisa dihapus.')
  }
  return null
}

export function penangananGalat(e, req, res, _next) {
  const produksi = process.env.NODE_ENV === 'production'

  const prisma = dariPrisma(e)
  const err = prisma ?? e

  if (err instanceof GalatHttp) {
    const badan = { message: err.message }
    if (err.errors) badan.errors = err.errors
    return res.status(err.status).json(badan)
  }

  // Berkas terlalu besar dari multer punya kode sendiri.
  if (e?.code === 'LIMIT_FILE_SIZE') {
    return res.status(422).json({
      message: 'Data yang diberikan tidak valid.',
      errors: { foto: ['Ukuran berkas melebihi batas yang diizinkan.'] },
    })
  }

  // Sisanya kecelakaan. Jejaknya ke log server, bukan ke pengguna —
  // pesan galat internal sering membocorkan nama tabel dan jalur berkas.
  console.error('[galat]', req.method, req.originalUrl, '\n', e)

  res.status(500).json({
    message: 'Terjadi kesalahan pada server.',
    ...(produksi ? {} : { debug: String(e?.message ?? e) }),
  })
}

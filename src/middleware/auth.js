import jwt from 'jsonwebtoken'
import { config } from '../config/index.js'
import { prisma } from '../db.js'
import { galat401, galat403, tangkap } from './galat.js'

/**
 * Autentikasi pengganti Sanctum.
 *
 * Sanctum menyimpan token di tabel personal_access_tokens dan mencocokkan
 * hash-nya tiap permintaan. Express memakai JWT: token memuat id pengguna
 * dan ditandatangani, jadi tidak perlu query tabel token.
 *
 * Yang sengaja dipertahankan supaya frontend tidak berubah:
 *   - header "Authorization: Bearer <token>"
 *   - 401 dengan body { message: "Unauthenticated." }
 *
 * Yang berubah dan perlu Anda sebut di laporan: token JWT tidak bisa
 * dicabut satu per satu dari sisi server seperti token Sanctum. `logout`
 * di sini hanya memberi tahu klien untuk membuang tokennya. Kalau
 * pencabutan paksa dibutuhkan, tabel daftar-hitam token harus ditambahkan.
 */

export function terbitkanToken(user) {
  return jwt.sign(
    { sub: String(user.id), role: user.role },
    config.jwt.secret,
    { expiresIn: config.jwt.expires },
  )
}

export function terbitkanTokenReservasi(code) {
  return jwt.sign({ code }, config.jwt.secret, { expiresIn: '24h' })
}

export function verifikasiTokenReservasi(token, code) {
  try {
    const isi = jwt.verify(token, config.jwt.secret)
    return isi.code === code
      && isi.sub === undefined
      && Object.keys(isi).every((kunci) => ['code', 'iat', 'exp'].includes(kunci))
  } catch {
    return false
  }
}

function ambilToken(req) {
  const h = req.headers.authorization ?? ''
  if (!h.startsWith('Bearer ')) return null
  const t = h.slice(7).trim()
  return t.length ? t : null
}

/**
 * Memuat pengguna bila tokennya sah, dan diam saja bila tidak.
 * Dipakai endpoint yang terbuka untuk umum tapi berperilaku sedikit
 * berbeda saat pengunjung sudah masuk — misalnya chat dan inquire.
 */
export const opsionalMasuk = tangkap(async (req, _res, next) => {
  const token = ambilToken(req)
  if (!token) return next()

  try {
    const { sub } = jwt.verify(token, config.jwt.secret)
    req.user = await prisma.user.findUnique({ where: { id: BigInt(sub) } })
  } catch {
    // Token kedaluwarsa atau palsu pada rute publik bukan galat —
    // pengunjungnya cuma dianggap belum masuk.
  }
  next()
})

/** Wajib masuk. Padanan middleware 'auth:sanctum'. */
export const wajibMasuk = tangkap(async (req, _res, next) => {
  const token = ambilToken(req)
  if (!token) throw galat401()

  let sub
  try {
    ({ sub } = jwt.verify(token, config.jwt.secret))
  } catch {
    throw galat401()
  }

  const user = await prisma.user.findUnique({ where: { id: BigInt(sub) } })
  // Pengguna bisa saja sudah dihapus setelah tokennya terbit.
  if (!user) throw galat401()

  req.user = user
  next()
})

/**
 * Gerbang admin. Padanan middleware 'admin' milik Laravel.
 *
 * Perannya diperiksa dari basis data, bukan dari klaim di dalam token.
 * Kalau diambil dari token, pengguna yang baru saja diturunkan perannya
 * tetap bisa masuk panel sampai tokennya kedaluwarsa.
 */
export const wajibAdmin = (req, _res, next) => {
  if (!req.user) return next(galat401())
  if (req.user.role !== 'admin') return next(galat403('Akses khusus pengelola.'))
  next()
}

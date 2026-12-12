import { PrismaClient } from '@prisma/client'
import { config } from './config/index.js'

/**
 * Klien Prisma tunggal, dibuat saat pertama kali dipakai.
 *
 * Dua alasan memakai Proxy, bukan `export const prisma = new PrismaClient()`:
 *
 * 1. Koneksi tidak dibuka saat berkas di-import, melainkan saat kueri
 *    pertama. Tanpa ini, menjalankan skrip apa pun yang menyentuh berkas
 *    ini — termasuk berkas uji — langsung mencoba menghubungi MySQL.
 *
 * 2. Lapisan datanya bisa diganti saat pengujian lewat pasangKlienUji(),
 *    sehingga kontrak HTTP (bentuk respons, kode status, pesan galat) bisa
 *    diuji tanpa basis data sama sekali.
 *
 * Call site tidak berubah: tetap `prisma.user.findUnique(...)`.
 */
let klien = null

export const prisma = new Proxy({}, {
  get(_target, prop) {
    if (!klien) {
      klien = new PrismaClient({
        log: config.env === 'development' ? ['warn', 'error'] : ['error'],
      })
    }
    const nilai = klien[prop]
    return typeof nilai === 'function' ? nilai.bind(klien) : nilai
  },
})

/** Hanya dipakai berkas uji. */
export function pasangKlienUji(pengganti) {
  klien = pengganti
}

/** Soft delete Laravel tidak punya padanan otomatis di Prisma. */
export const belumDihapus = { deletedAt: null }

export async function tutupPrisma() {
  if (klien?.$disconnect) await klien.$disconnect()
}

import Anthropic from '@anthropic-ai/sdk'
import { config } from '../config/index.js'
import { belumDihapus, prisma } from '../db.js'
import { promoAktif } from '../shapers/paket.js'
import { tanggalSaja, uang } from '../util/serialisasi.js'
import { semuaPengaturan } from '../util/pengaturan.js'
import { tanggalLokal } from '../util/waktu.js'

const PETUNJUK = {
  tiket: ['tiket', 'karcis', 'htm', 'harga', 'paket', 'promo', 'reservasi', 'booking'],
  stok_ternak: ['domba', 'kambing', 'sapi', 'ayam', 'ternak', 'stok', 'susu', 'perah', 'telur'],
  populasi: ['populasi', 'kandang', 'jumlah hewan', 'rekaman', 'inkubator'],
  jam_buka: ['jam buka', 'jam operasional', 'jam', 'buka', 'tutup', 'operasional', 'hari'],
  lokasi: ['lokasi', 'alamat', 'dimana', 'di mana', 'rute', 'maps', 'telepon', 'nomor kontak'],
  event: ['event', 'festival', 'acara', 'artikel'],
  pemesanan: ['cara pesan', 'cara memesan', 'pemesanan', 'pesan', 'cara bayar', 'pembayaran', 'bayar', 'qris', 'transfer', 'bri'],
}

const POLA_LUAR_TOPIK = /\b(politik|presiden|pemilu|partai|pemerintah|pekerjaan rumah|matematika|fisika|curhat|pacar|mantan)\b/i

const PEMBUKA_BELUM_TAHU = [
  'Maaf, saya belum bisa memastikan jawaban untuk pertanyaan itu.',
  'Terima kasih sudah bertanya, tetapi saya belum menemukan jawaban yang tepat.',
  'Pertanyaan itu belum terjawab dengan informasi yang tersedia.',
]

export function kenaliMaksud(pertanyaan) {
  if (POLA_LUAR_TOPIK.test(pertanyaan)) return 'luar_topik'

  const teks = pertanyaan.toLocaleLowerCase('id-ID')
  let terdekat = null
  for (const [maksud, kataKunci] of Object.entries(PETUNJUK)) {
    for (const kata of kataKunci) {
      const posisi = teks.indexOf(kata)
      if (posisi !== -1 && (!terdekat || posisi < terdekat.posisi)) {
        terdekat = { maksud, posisi }
      }
    }
  }
  return terdekat?.maksud ?? 'lainnya'
}

export async function ambilKonteks() {
  const sekarang = new Date()
  const hariIni = new Date(`${tanggalLokal(sekarang)}T00:00:00.000Z`)

  const [paket, produk, kandang, artikel, pengaturan, saran] = await Promise.all([
    prisma.package.findMany({
      where: { isBookable: true, ...belumDihapus },
      include: {
        promos: { where: { isActive: true } },
        features: { orderBy: { sortOrder: 'asc' } },
      },
      orderBy: { sortOrder: 'asc' },
    }),
    prisma.livestockProduct.findMany({
      where: { isActive: true, ...belumDihapus },
      include: { specs: { orderBy: { sortOrder: 'asc' } } },
      orderBy: { name: 'asc' },
    }),
    prisma.herd.findMany({ orderBy: { sortOrder: 'asc' } }),
    prisma.article.findMany({
      where: {
        isEvent: true,
        publishedAt: { not: null, lte: sekarang },
        eventDate: { gte: hariIni },
        ...belumDihapus,
      },
      orderBy: { eventDate: 'asc' },
      take: 5,
    }),
    semuaPengaturan({ segar: true }),
    prisma.chatSuggestion.findMany({
      where: { isActive: true },
      orderBy: { sortOrder: 'asc' },
      take: 3,
    }),
  ])

  return {
    profil: {
      jam_operasional: pengaturan.jam_operasional ?? null,
      jam_hari_kerja: pengaturan.jam_hari_kerja ?? null,
      jam_akhir_pekan: pengaturan.jam_akhir_pekan ?? null,
      catatan_libur: pengaturan.catatan_libur ?? null,
      alamat: pengaturan.alamat_lengkap ?? null,
      lokasi_singkat: pengaturan.lokasi_singkat ?? null,
      telepon: pengaturan.telepon ?? null,
    },
    paket: paket.map((p) => {
      const promo = promoAktif(p)
      return {
        nama: p.name,
        deskripsi: p.description,
        harga: uang(p.price),
        satuan: p.priceUnit,
        durasi: p.durationLabel,
        minimal: `${p.minQty} ${p.minQtyUnit}`,
        fasilitas: (p.features ?? []).filter((f) => f.kind === 'fasilitas').map((f) => f.label),
        aktivitas: (p.features ?? []).filter((f) => f.kind === 'aktivitas').map((f) => f.label),
        promo: promo ? {
          nama: promo.title,
          harga: uang(promo.promoPrice),
          berlaku_sampai: tanggalSaja(promo.endsOn),
        } : null,
      }
    }),
    produk: produk.map((p) => ({
      nama: p.name,
      kategori: p.category,
      harga: uang(p.price),
      satuan: p.priceUnit,
      stock_qty: p.stockQty,
      stock_unit: p.stockUnit,
      spesifikasi: (p.specs ?? []).map((s) => ({ nama: s.label, nilai: s.value })),
    })),
    kandang: kandang.map((h) => ({ jenis: h.name, jumlah: h.currentCount })),
    event_terdekat: artikel.map((a) => ({
      judul: a.title,
      tanggal: tanggalSaja(a.eventDate),
      status: a.eventStatus,
      lokasi: a.eventLocation,
    })),
    saran: saran.map((s) => ({ label: s.label, prompt: s.prompt })),
    alur_pemesanan: 'Pilih paket dan tanggal kunjungan, isi formulir reservasi, lalu bayar melalui QRIS atau transfer Bank BRI. Pembayaran diperiksa pengelola secara manual dan e-tiket terbit setelah diverifikasi.',
  }
}

function hargaRupiah(nilai) {
  return `Rp ${new Intl.NumberFormat('id-ID', { maximumFractionDigits: 0 }).format(nilai)}`
}

function jawabanBelumTahu(konteks) {
  const pembuka = PEMBUKA_BELUM_TAHU[Math.floor(Math.random() * PEMBUKA_BELUM_TAHU.length)]
  const saran = (konteks.saran ?? []).slice(0, 3).map((s) => s.prompt).filter(Boolean)
  const tawaran = saran.length
    ? `Saya bisa membantu tentang: ${saran.join('; ')}.`
    : 'Daftar saran bantuan belum tersedia saat ini.'
  const telepon = konteks.profil?.telepon
  const kontak = telepon
    ? `Untuk bantuan lebih lanjut, hubungi admin melalui WhatsApp ${telepon}.`
    : 'Anda dapat menghubungi admin melalui WhatsApp, tetapi nomornya belum tersedia di Pengaturan.'
  return `${pembuka} ${tawaran} ${kontak}`
}

function jawabanKonteks(pertanyaan, konteks) {
  const maksud = kenaliMaksud(pertanyaan)

  if (maksud === 'tiket' && konteks.paket?.length) {
    return `Paket yang tersedia: ${konteks.paket.map((p) =>
      `${p.nama} ${hargaRupiah(p.harga)}/${p.satuan}${p.promo ? ` (promo ${hargaRupiah(p.promo.harga)} sampai ${p.promo.berlaku_sampai})` : ''}${/isi|fasilitas|aktivitas|termasuk/i.test(pertanyaan) ? `; fasilitas: ${p.fasilitas.join(', ') || 'tidak tercantum'}; aktivitas: ${p.aktivitas.join(', ') || 'tidak tercantum'}` : ''}`)
      .join('; ')}.`
  }
  if (maksud === 'stok_ternak' && konteks.produk?.length) {
    return `Stok dan harga saat ini: ${konteks.produk.map((p) =>
      `${p.nama} ${p.stock_qty} ${p.stock_unit}, ${hargaRupiah(p.harga)}/${p.satuan}`)
      .join('; ')}.`
  }
  if (maksud === 'populasi' && konteks.kandang?.length) {
    return `Data populasi: ${konteks.kandang.map((h) => `${h.jenis} ${h.jumlah} ekor`).join('; ')}.`
  }
  if (maksud === 'jam_buka') {
    const jam = [
      konteks.profil?.jam_operasional,
      konteks.profil?.jam_hari_kerja,
      konteks.profil?.jam_akhir_pekan,
      konteks.profil?.catatan_libur,
    ].filter(Boolean)
    return jam.length
      ? `Informasi jam operasional: ${[...new Set(jam)].join('; ')}.`
      : jawabanBelumTahu(konteks)
  }
  if (maksud === 'lokasi') {
    const lokasi = [konteks.profil?.alamat, konteks.profil?.lokasi_singkat].filter(Boolean)
    const telepon = konteks.profil?.telepon
    if (telepon) lokasi.push(`telepon ${telepon}`)
    return lokasi.length ? `Informasi lokasi: ${[...new Set(lokasi)].join('; ')}.` : jawabanBelumTahu(konteks)
  }
  if (maksud === 'event' && konteks.event_terdekat?.length) {
    return `Acara terdekat: ${konteks.event_terdekat.map((e) =>
      `${e.judul}, ${e.tanggal}${e.lokasi ? ` di ${e.lokasi}` : ''}`)
      .join('; ')}.`
  }
  if (maksud === 'pemesanan') return konteks.alur_pemesanan

  return jawabanBelumTahu(konteks)
}

export async function jawab(pertanyaan, konteks, riwayat = []) {
  const mulai = Date.now()
  if (kenaliMaksud(pertanyaan) === 'luar_topik') {
    return {
      content: 'Maaf, saya hanya dapat membantu pertanyaan seputar agrowisata dan peternakan Menggala Ranch.',
      isFallback: true,
      model: config.ai.key ? config.ai.model : 'tanpa-llm',
      latencyMs: Date.now() - mulai,
    }
  }
  if (!config.ai.key) {
    return {
      content: jawabanKonteks(pertanyaan, konteks),
      isFallback: true,
      model: 'tanpa-llm',
      latencyMs: Date.now() - mulai,
    }
  }

  const system = [
    'Kamu Menggala-AI, asisten virtual resmi Menggala Ranch di Pekuncen, Banyumas. Jangan pernah mengaku atau menyiratkan bahwa kamu manusia.',
    'Jawab dengan bahasa Indonesia yang sopan dan lugas, maksimal 3 kalimat dan 80 kata.',
    'Gunakan hanya data pada KONTEKS. Jangan mengarang harga, stok, jam buka, alamat, nomor telepon, fasilitas, promo, atau acara yang tidak tercantum di sana.',
    'Jangan menjanjikan tindakan atau layanan yang tidak tercantum di konteks. Alur pembayaran saat ini adalah QRIS atau transfer Bank BRI, diperiksa manual oleh pengelola; e-tiket terbit setelah pembayaran diverifikasi.',
    'Jika data tidak cukup atau pertanyaan belum jelas, akui belum dapat menjawab, tawarkan tiga topik dari daftar saran aktif pada konteks (jika daftarnya kurang dari tiga, jangan mengarang topik), lalu tawarkan menghubungi admin melalui WhatsApp memakai nomor pada pengaturan. Jika nomornya kosong, jangan mengarang nomor dan katakan nomor admin belum tersedia. Variasikan kalimat pengakuannya.',
    'Jika pertanyaan di luar topik Menggala Ranch, tolak dengan ramah dalam satu kalimat dan arahkan kembali ke agrowisata atau peternakan.',
    '',
    'KONTEKS DATA TERKINI:',
    JSON.stringify(konteks, null, 2),
  ].join('\n')

  try {
    const client = new Anthropic({
      apiKey: config.ai.key,
      baseURL: config.ai.endpoint.replace(/\/messages\/?$/, ''),
      timeout: 20_000,
      maxRetries: 0,
    })
    const hasil = await client.messages.create({
      model: config.ai.model,
      max_tokens: 250,
      system,
      messages: [
        ...riwayat.slice(-6).map(({ role, content }) => ({ role, content })),
        { role: 'user', content: pertanyaan },
      ],
    })
    const teks = hasil.content.find((bagian) => bagian.type === 'text')?.text?.trim() ?? ''
    return {
      content: teks || jawabanKonteks(pertanyaan, konteks),
      isFallback: !teks,
      model: config.ai.model,
      latencyMs: Date.now() - mulai,
    }
  } catch (error) {
    console.warn('[menggala-ai] Layanan AI gagal; memakai jawaban dari konteks.', error)
    return {
      content: jawabanKonteks(pertanyaan, konteks),
      isFallback: true,
      model: 'error',
      latencyMs: Date.now() - mulai,
    }
  }
}

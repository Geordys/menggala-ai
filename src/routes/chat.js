import { randomUUID } from 'node:crypto'
import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { prisma } from '../db.js'
import { opsionalMasuk } from '../middleware/auth.js'
import { tangkap } from '../middleware/galat.js'
import { teks, validasi, z } from '../middleware/validasi.js'
import { angka, waktuIso } from '../util/serialisasi.js'
import { ambilKonteks, jawab, kenaliMaksud } from '../services/menggalaAi.js'

export const rutaChat = Router()

const batasPesan = rateLimit({
  windowMs: 60_000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Terlalu banyak permintaan. Coba lagi sebentar lagi.' },
})

const skemaPesan = z.object({
  message: teks('Pesan', { max: 1000 }),
  token: z.string().uuid('Token sesi harus berupa UUID.').nullish(),
  channel: z.enum(['web', 'mobile'], {
    invalid_type_error: 'Channel harus web atau mobile.',
    required_error: 'Channel harus web atau mobile.',
  }).nullish(),
})

const skemaSaran = (saran) => ({
  id: angka(saran.id),
  label: saran.label,
  prompt: saran.prompt,
  icon: saran.icon ?? null,
  sort_order: saran.sortOrder,
  is_active: Boolean(saran.isActive),
})

const skemaPesanRiwayat = (pesan) => ({
  role: pesan.role,
  content: pesan.content,
  created_at: waktuIso(pesan.createdAt),
})

rutaChat.get('/suggestions', tangkap(async (_req, res) => {
  const saran = await prisma.chatSuggestion.findMany({
    where: { isActive: true },
    orderBy: { sortOrder: 'asc' },
  })
  res.json({ data: saran.map(skemaSaran) })
}))

rutaChat.get('/history', tangkap(async (req, res) => {
  const token = typeof req.query.token === 'string' ? req.query.token : null
  const sesi = token
    ? await prisma.chatSession.findUnique({ where: { sessionToken: token } })
    : null
  const pesan = sesi
    ? await prisma.chatMessage.findMany({
      where: { sessionId: sesi.id },
      select: { role: true, content: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    })
    : []
  res.json({ data: pesan.map(skemaPesanRiwayat) })
}))

rutaChat.post('/',
  batasPesan,
  opsionalMasuk,
  validasi(skemaPesan),
  tangkap(async (req, res) => {
    const { message, token: tokenMasuk, channel } = req.sah
    const token = tokenMasuk ?? randomUUID()
    let sesi = await prisma.chatSession.findUnique({ where: { sessionToken: token } })

    if (!sesi) {
      sesi = await prisma.chatSession.create({
        data: {
          sessionToken: token,
          userId: req.user?.id ?? null,
          channel: channel ?? 'web',
          startedAt: new Date(),
          createdAt: new Date(),
          updatedAt: new Date(),
        },
      })
    }

    const sekarang = new Date()
    await prisma.chatMessage.create({
      data: {
        sessionId: sesi.id,
        role: 'user',
        content: message,
        createdAt: sekarang,
        updatedAt: sekarang,
      },
    })

    const intent = kenaliMaksud(message)
    const konteks = await ambilKonteks(intent)
    const riwayatTerbalik = await prisma.chatMessage.findMany({
      where: { sessionId: sesi.id, role: { in: ['user', 'assistant'] } },
      select: { role: true, content: true },
      orderBy: { createdAt: 'desc' },
      take: 6,
    })
    const riwayat = riwayatTerbalik.reverse()
    const hasil = await jawab(message, konteks, riwayat)
    const balasan = await prisma.chatMessage.create({
      data: {
        sessionId: sesi.id,
        role: 'assistant',
        content: hasil.content,
        intent,
        retrievedContext: konteks,
        model: hasil.model,
        latencyMs: hasil.latencyMs,
        isFallback: hasil.isFallback,
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    })

    res.json({
      token: sesi.sessionToken,
      intent,
      message: {
        role: 'assistant',
        content: balasan.content,
        created_at: waktuIso(balasan.createdAt),
      },
    })
  }))

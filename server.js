import express from 'express'
import cors from 'cors'
import { config } from './src/config/index.js'
import { penangananGalat, rute404 } from './src/middleware/galat.js'
import { rutaChat } from './src/routes/chat.js'

/**
 * Server khusus Menggala-AI.
 *
 * Proyek induk (menggala-api-express) menyalakan 84 rute. Di sini hanya
 * rute obrolan yang dipasang, supaya layanan AI bisa dikembangkan dan
 * diuji tanpa menjalankan seluruh backend.
 */
const app = express()

app.disable('x-powered-by')
app.use(cors({ origin: config.corsOrigin.length ? config.corsOrigin : true }))
app.use(express.json({ limit: '1mb' }))

const api = express.Router()

api.get('/health', (_req, res) => res.json({
  status: 'ok',
  layanan: 'menggala-ai',
  model: config.ai.model,
  kunciTerisi: config.ai.key !== '',
  time: new Date().toISOString(),
}))

api.use('/chat', rutaChat)

app.use('/api', api)
app.use(rute404)
app.use(penangananGalat)

app.listen(config.port, () => {
  console.log(`Menggala-AI berjalan di http://127.0.0.1:${config.port}`)
  console.log(`Model: ${config.ai.model}`)
  if (!config.ai.key) {
    console.log('AI_API_KEY kosong - jawaban memakai jalur cadangan berbasis konteks.')
  }
})

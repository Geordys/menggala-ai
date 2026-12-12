import 'dotenv/config'

const wajib = (kunci) => {
  const v = process.env[kunci]
  if (!v) {
    console.error(`[konfigurasi] ${kunci} belum diisi di .env — server dihentikan.`)
    process.exit(1)
  }
  return v
}

export const config = {
  env:  process.env.NODE_ENV ?? 'development',
  port: Number(process.env.PORT ?? 8000),

  // Dibiarkan kosong berarti semua asal diterima; hanya aman saat lokal.
  corsOrigin: (process.env.CORS_ORIGIN ?? '').split(',').map((s) => s.trim()).filter(Boolean),

  // JWT menggantikan token Sanctum. Frontend tidak terpengaruh: ia tetap
  // menyimpan satu string di localStorage dan mengirimnya sebagai
  // "Authorization: Bearer <token>".
  jwt: {
    secret:  wajib('JWT_SECRET'),
    expires: process.env.JWT_EXPIRES ?? '30d',
  },

  app: {
    name:         process.env.APP_NAME ?? 'Menggala Ranch',
    url:          process.env.APP_URL ?? 'http://127.0.0.1:8000',
    frontendUrl:  process.env.FRONTEND_URL ?? 'http://localhost:5173',
  },

  midtrans: {
    serverKey:  process.env.MIDTRANS_SERVER_KEY ?? '',
    clientKey:  process.env.MIDTRANS_CLIENT_KEY ?? '',
    production: process.env.MIDTRANS_PRODUCTION === 'true',
  },

  ai: {
    key:      process.env.AI_API_KEY ?? '',
    endpoint: process.env.AI_ENDPOINT ?? 'https://api.anthropic.com/v1/messages',
    model:    process.env.AI_MODEL ?? 'claude-haiku-4-5',
  },

  // Folder unggahan. Jalurnya disamakan dengan Laravel supaya nilai
  // cover_image/avatar_path yang sudah tersimpan di basis data tetap
  // menunjuk ke berkas yang benar.
  storageDir: process.env.STORAGE_DIR ?? 'storage/app/public',
}

export const produksi = () => config.env === 'production'

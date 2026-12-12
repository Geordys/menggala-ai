# Menggala-AI

Layanan asisten virtual untuk **e-MenggalaRanch.id**, sistem informasi agrowisata
dan peternakan Menggala Ranch (Pekuncen, Banyumas).

Repositori ini adalah **salinan kerja** dari layanan AI yang ada di proyek induk
`menggala-api-express`. Dipisahkan supaya bisa dikembangkan tanpa menjalankan
seluruh backend. Baca bagian [Mengembalikan hasil kerja](#mengembalikan-hasil-kerja)
sebelum mulai — perubahan di sini tidak otomatis masuk ke sistem yang berjalan.

## Cara kerjanya

Menggala-AI bukan pemanggilan model bahasa biasa. Ia hibrida, tiga lapis:

1. **Deteksi maksud** — `kenaliMaksud()` mencocokkan pertanyaan dengan kata kunci
   untuk menebak topiknya: tiket, stok ternak, populasi kandang, jam buka, lokasi,
   acara, atau pemesanan. Pertanyaan di luar topik ditangkap lebih dulu.
2. **Pengambilan konteks** — `ambilKonteks()` menarik data terkini langsung dari
   database: paket wisata beserta promo aktif, stok hasil ternak, populasi kandang,
   artikel, pengaturan situs, dan daftar saran pertanyaan.
3. **Penyusunan jawaban** — `jawab()` mengirim konteks itu ke Claude sebagai
   system prompt dengan aturan ketat: maksimal 3 kalimat, hanya memakai data pada
   konteks, dilarang mengarang harga atau jam buka. Kalau `AI_API_KEY` kosong atau
   panggilan gagal, `jawabanKonteks()` mengambil alih dan menyusun jawaban dari
   konteks tanpa model bahasa.

Lapis ketiga itu yang membuat sistemnya tetap menjawab benar meski kunci API
kosong — dan itu juga yang membuat jawabannya terasa kaku saat kunci kosong.

## Menjalankan

Butuh **Node 20+** dan **MySQL**.

```bash
npm install
cp .env.example .env     # lalu isi nilainya
npx prisma generate
npm run dev
```

### Database

Dump database **tidak ada di repositori ini** dan tidak akan pernah ada —
repositori ini publik. Minta berkas `.sql` ke Geo, lalu impor ke MySQL lokal:

```bash
mysql -u root menggala_ranch < menggala_ranch.sql
```

Tanpa data, layanannya tetap menyala tetapi AI tidak punya apa pun untuk
diceritakan, jadi jawabannya akan kosong melompong.

### Menguji

```bash
curl http://127.0.0.1:8002/api/health

curl -X POST http://127.0.0.1:8002/api/chat \
  -H 'Content-Type: application/json' \
  -d '{"message":"Berapa harga tiket masuknya?"}'
```

## Tempat bekerja

| Berkas | Isi |
| --- | --- |
| `src/services/menggalaAi.js` | **Inti AI.** Deteksi maksud, pengambilan konteks, system prompt, jawaban cadangan |
| `src/routes/chat.js` | Rute HTTP, pembatasan laju, penyimpanan riwayat percakapan |
| `prisma/schema.prisma` | Skema database, hanya untuk dibaca |
| sisanya | Penunjang dari proyek induk — **jangan diubah**, agar mudah disatukan kembali |

Hampir semua pekerjaan ada di `menggalaAi.js`. Yang paling layak diperbaiki:

- `PETUNJUK` — kata kunci deteksi maksud masih sederhana dan mudah meleset
- `POLA_LUAR_TOPIK` — penyaring pertanyaan di luar topik
- `jawabanKonteks()` — jawaban saat model bahasa tidak terpakai
- `system` di dalam `jawab()` — aturan untuk model bahasa

## Mengembalikan hasil kerja

Repositori ini **tidak tersambung** ke sistem yang berjalan di Railway. Supaya
perubahan benar-benar terpakai:

1. Kerjakan di branch, lalu buka Pull Request di repositori ini
2. Geo menyalin perubahannya ke `menggala-api-express` di proyek induk
3. Push ke proyek induk, Railway deploy otomatis

Karena itu, **batasi perubahan pada berkas yang ditandai boleh diubah di atas.**
Menyentuh berkas penunjang membuat penyatuan kembali jadi rumit dan rawan konflik.

## Aturan keamanan

Repositori ini **publik**. Tiga hal yang tidak boleh ikut ter-commit, selamanya:

- `.env` dalam bentuk apa pun
- Kunci API Anthropic
- Kredensial database, termasuk yang dari Railway

`.gitignore` sudah menutup pola-pola itu, tetapi periksa `git status` sebelum
setiap commit. Rahasia yang sudah ter-push dianggap bocor meskipun langsung
dihapus — riwayat git menyimpannya.

# JagaKedai

JagaKedai membantu pemilik usaha kuliner meninjau harga bahan, membandingkan belanja dan merevisi rencana ketika pemasok batal. Pemilik tetap menentukan target, anggaran, dan persetujuan pesanan. Seluruh data contoh bersifat sintetis.

## Status

Fondasi Next.js 16.5.3 App Router, React 19.3.1, TypeScript strict dan Tailwind 4.3.5. Semua integrasi luar nonaktif. Aplikasi lokal tidak mengirim pesanan. Belum untuk produksi.

Dari akar produk dengan Node 24.x dan npm 11, jalankan `npm ci`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` dan `npm run test:health`. Gunakan `npm run dev` untuk server pengembangan loopback. Health menyatakan kesiapan proses HTTP. Pengujian otomatis memakai port kosong 3100 atau JK_TEST_ORIGIN loopback. `npm run test:e2e` membuka server build sendiri, memeriksa penanda sintetis, memanggil runner QA dan menutup server miliknya. Suite bisnis menunggu implementasi alur lengkap. Instal browser melalui `node qa/browser/node_modules/@playwright/test/cli.js install chromium firefox` atau set JK_CHROMIUM_PATH dan JK_FIREFOX_PATH ke executable Playwright tepercaya.

Kontribusi pengembangan dibantu Codex. Tinjau hasil sebelum rilis. Next.js, React, Tailwind dan pg berlisensi MIT, TypeScript dan Drizzle ORM Apache-2.0. Lockfile aplikasi dan QA terpisah.

## Perhitungan lokal

`src/lib/domain/` berisi fungsi murni untuk Klasik dan Acara. Jalankan `npm test` dari akar produk. Masukan sintetis ada di `fixtures/`. Fungsi ini belum dihubungkan ke tindakan bisnis di layar.

- Gunakan katalog yang sudah dikonfirmasi dan target per menu yang sudah ditinjau. `requirements` menerima stok awal, unit tak layak dan PO yang dipertahankan. `available` mengurangi kapasitas pemasok dari stok kemasan awal. Jangan memasukkan penerimaan yang sama dua kali. `funds` memakai kas saat ini dan jumlah porsi awal.
- `solve` mencari kemasan untuk kekurangan fisik. Berikan `work` dengan batas waktu dari pemanggil. Sebelum menindaklanjuti, periksa status, jalankan `checkPlan` dengan batas dana terkini dan tinjau risiko. `compare` memakai permintaan yang sama untuk pemasok tunggal. `reducePortions` hanya untuk Klasik. Acara menjaga komitmen pelanggan dan pengaman.
- `valuation` menerima katalog untuk basis indikatif, rencana baru yang sudah diperiksa dan PO terikat. Penolakan satu PO membatasi pencarian penggantinya. Pengecualian di seluruh katalog juga mengubah basis indikatif. `listings` menghitung estimasi biaya penggantian, `preview` hanya simulasi. `project` memakai biaya pemakaian tertimbang. Kas setelah pembayaran PO belum dipotong operasi. Hasil siklus bergantung pada asumsi volume penjualan dan biaya yang dimasukkan.

### Pemulihan dan keputusan

Gunakan `searchRecovery` untuk memeriksa seluruh rentang Acara yang diizinkan. Masukkan target aktif, jumlah porsi awal untuk dana operasi, stok awal sebelum penerimaan, saldo terkini sesudah pembayaran, serta semua PO aktif lengkap dengan versi, nilai, waktu tiba dan status pembayaran. Hanya pesanan belum dibayar yang boleh ditandai dapat diganti oleh server. Identitas, baris dan ongkir PO terikat tetap berlaku. Keterlambatan menambah risiko persediaan akhir. Hasil tanpa rencana pembelian hanya menunjukkan kapasitas.

Pencarian dibatasi 2.048 komposisi, 2 juta kunjungan dan 5 detik per analisis. Berikan fungsi `expired` untuk sisa waktu yang lebih pendek atau pembatalan. Jika terpotong, minta keputusan pemilik. `narrowScope` memerlukan pertanyaan LIMIT aktif dan referensi batasan baru dari server. Hasilnya perlu dianalisis kembali.

Gunakan `analyze` dari `decision.ts` dengan basis yang sama untuk semua kandidat. Berikan revisi terkini, `setRef` unik per analisis (maksimum 60 karakter), referensi bukti, tingkat kerusakan dalam basis poin dan `sales: 'SINGLE_FIXED'` hanya untuk transaksi satu porsi dengan tarif tetap. Validasi ulang bukti dan hak pada server. Hanya `report` untuk kontrak publik. Baris analisis menyimpan sisa bahan, porsi yang berkurang dan rincian hitung. Titik impas menghitung semua pesanan wajib dan penjualan reguler. Ambang unggul mengasumsikan porsi dasar laku semua. Sinyal pelepasan kas tidak bisa dipilih sebagai pesanan.

`compareSuppliers` menguji satu keranjang termurah per himpunan pemasok pada target tetap. Hasil teratas berlaku di antara kandidat yang diuji dalam batas. Simulasi 80% Acara membulatkan jumlah reguler secara keseluruhan. Klasik membulatkan per menu. Persetujuan dan perubahan kebijakan tetap terpisah dari perhitungan.

## Uji mandiri

Dari direktori ini dengan Node.js 24.x jalankan `node scripts/verify.mjs`. Pemeriksaan kontrak dan batas keputusan tidak memerlukan akun, jaringan atau database.

- `contracts/` berisi OpenAPI 3.1, JSON Schema, contoh pesan dan aturan tambahan pemulihan. Validasi skema lebih dahulu. Server tetap memeriksa identitas, referensi, transaksi, kewenangan dan kesegaran data.
- `fixtures/` memuat masukan simulasi. Profil acara memerlukan konfirmasi pemilik.
- `tests/` dan `qa/browser/` khusus pengujian. Suite peramban memerlukan aplikasi dengan DB uji terisolasi. Pasang paket browser dengan `npm --prefix qa/browser ci --ignore-scripts` dan siapkan Chromium serta Firefox Playwright yang cocok. Gunakan `npm --prefix qa/browser test` setelah server pengujian aktif di http://127.0.0.1:3100. Pemeriksaan kesehatan memerlukan header khusus data sintetis.

## Asal dan penggunaan

Playwright Test dan Playwright digunakan untuk pengujian dengan lisensi Apache-2.0. axe-core memakai MPL-2.0. Pertahankan pemberitahuan yang diwajibkan saat distribusi. Versi ini belum menetapkan lisensi kode tim atau akses demo publik. Dokumentasikan kontribusi, penggunaan AI yang relevan, lisensi dan langkah reproduksi saat implementasi tersedia.

## Kontrak 3.3.0

Pertahankan respons alat bertipe, pemisahan analisis dan izin, keputusan terikat versi dan penyempitan eksplisit. Setelah validasi skema dan sumber server, periksa konsistensi sinyal penjualan serta kas dengan checkSignals. Uji kontrak menggunakan Node. Tampilkan grafik risiko dengan data server. Gunakan input extra-sold bertipe number dan kontrol rentang yang tersinkronisasi. Data dan hasil contoh hanya sintetis. Integrasi aktual harus menguji kalkulasi, transaksi dan antarmuka melalui layanan aplikasi.

## Antarmuka 3.3.1
Pertahankan ui/tokens.css dan ui/mark.svg saat membuat kerangka. Impor CSS dari root layout, terapkan kelas jk-ui di body dan gunakan aset lokal. Tampilkan mode simulasi dengan jelas. Beri pengguna kendali eksplisit atas setiap keputusan. Versi kontrak dan snapshot tetap 3.3.0.

## PostgreSQL 17 lokal

Gunakan klaster baru pada 127.0.0.1 dan port kosong empat atau lima digit, autentikasi SCRAM. Untuk tiap akhiran dev dan test, buat DB jagakedai_<akhiran> baru dengan pemilik jk_migrate_<akhiran> serta login jk_runtime_<akhiran> terpisah tanpa kepemilikan, hak admin atau BYPASSRLS. Cabut akses PUBLIC pada kedua DB dan berikan CONNECT hanya untuk pemilik dan runtime lingkungan yang sesuai. Jangan gunakan klaster produksi.

Isi sendiri konfigurasi privat di .env.development.local (dev) dan .env.test.local (test) berdasarkan .env.example. Gunakan DATABASE_URL dengan skema postgresql, login runtime dan sandi acak yang aman untuk URL, host literal 127.0.0.1, port dan nama DB yang sesuai tanpa parameter. Buat RATE_LIMIT_SALT acak terpisah minimal 32 byte per lingkungan. APP_ORIGIN harus sama persis dengan URL lokal tanpa garis miring akhir. Untuk uji tetapkan JK_TEST_ORIGIN sama dengan APP_ORIGIN, JK_TEST_SCOPE=synthetic-isolated-v1 dan AI_ENABLED serta TELEGRAM_ENABLED false. Kosongkan kredensial layanan luar, batas kuota nol.

Khusus CLI migrasi, siapkan private/.env.development.local dan private/.env.test.local masing-masing dengan DATABASE_URL milik migrator terkait. Keempat berkas harus tetap diabaikan Git. Gunakan izin sistem berkas hanya untuk pemilik. Jalankan `npm run db:migrate` untuk dev dan `npm run db:migrate -- --test` untuk test. Migrasi 001 berjalan dalam transaksi dengan kunci dan pemeriksaan checksum. `npm run test:integration` memerlukan dua DB lokal terpisah tersebut. Tes membuat dua toko acak di DB uji dan membersihkan hanya toko miliknya.

## Data contoh dan siklus sesi

POST /api/session dengan JSON kosong, Origin yang tepat dan Idempotency-Key unik 16–80 karakter membuat satu ruang JK3.0 atau menggunakan ulang sesi sah. GET /api/inventory menampilkan stok awal, resep dan penawaran. Selama belum ada rencana, kebutuhan dan inbound nol. POST /api/price-documents/sample dalam mode MANUAL dan GET /api/price-documents/{id} hanya membaca contoh. Regenerasi PNG dengan `npm run asset` dari seed. Harga tidak diterapkan otomatis. Profil JK3.2 pada fixtures/recovery.json menjadi isian pilihan, bukan persetujuan kebijakan. Reset melalui POST /api/demo/reset dengan stateRev terbaru dan confirm true mencabut sesi lama, membatalkan pekerjaan tertunda dan menerbitkan sesi baru. Data lama tak dapat diakses melalui sesi baru. Pembersihan fisik sesuai umur retensi memerlukan pekerjaan pemeliharaan terpisah.

Untuk pengujian HTTP setelah build, jalankan `node --env-file=.env.test.local node_modules/next/dist/bin/next start -H 127.0.0.1 -p 3100` dan `npm run test:http` di terminal lain. Gunakan hanya DB uji baru dengan konfigurasi yang cocok. Hentikan server milik pengujian setelahnya. Header ruang uji hanya indikator QA. Implementasi saat ini dibatasi ke lingkungan lokal.

## Kontrak dan batas operasi

Jalankan `npm run api:check` untuk memeriksa versi OpenAPI 3.3.0, sidik, 26 operasi dan tipe. Regenerasi dengan `npm run api:generate` setelah perubahan kontrak yang disetujui. Bentuk pesan, kelompok jawaban serta tujuh proyeksi diuji lewat `npm test`. Server memeriksa sesi pemilik sandbox, lingkup toko dan revisi dalam transaksi. Ajv 2020 memakai kontrak asli. Tipe hanya membantu kompilasi.

### Layanan transaksi manual

Konfirmasi dokumen hanya setelah meninjau empat baris. Buat run MANUAL, panggil advance dengan Accept text/event-stream, kemudian baca kembali run dan checkpoint. Untuk Acara pilih opsi lewat answer sebelum meminta draf. Setiap perubahan material perlu ditinjau kembali. Persetujuan terikat pada digest, versi dan seluruh risiko yang diakui pemilik. Setelah respons terputus baca ulang status lewat GET dan gunakan kembali kunci yang sama untuk maksud identik.

Server menjalankan outbox simulasi seusai transaksi dan saat sesi dipakai kembali. Status pesan terpisah dari PO. UNKNOWN perlu keputusan pemilik dengan pengakuan risiko duplikasi. Gunakan balasan terstruktur untuk simulator. Teks bebas menunggu tinjauan dan tidak mengubah syarat. Penerimaan penuh memindahkan stok dan melunasi hanya saldo yang masih terutang. PDF A4 JagaKedai memuat data fiktif pada saat persetujuan. Telegram dan model eksternal tetap mati. Jalankan `npm run test:integration` dengan PostgreSQL lokal terisolasi untuk menguji layanan. Layar transaksi lengkap masih dalam pengembangan.

## Kerangka antarmuka

Jalankan migrasi dev dan `npm run dev` dengan origin lokal persis sesuai konfigurasi. Beranda memuat contoh klasik dan Acara. Isian hanya untuk ditinjau dan hilang saat meninggalkan halaman. Stok memakai sesi dan daftar harga contoh manual. Menu memperlihatkan harga awal per kanal. Pesanan dan Riwayat menampilkan keadaan kosong. Tentang menjelaskan batas simulasi. Kegagalan koneksi tidak menampilkan data seolah sudah siap. Perhitungan, konfirmasi, pesanan dan riwayat transaksi belum tersedia. Ikon Lucide 1.96.0 memakai [notice ISC dan MIT](public/lucide-license.txt).

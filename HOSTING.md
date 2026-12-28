# Hosting WRouter di aaPanel

Panduan ini memasang WRouter di VPS aaPanel dan mempublikasikannya di `https://wrouter.rains.my.id`.

WRouter tetap berjalan sebagai proses Node.js di `127.0.0.1:2678`. Nginx aaPanel menerima HTTPS dari domain, lalu meneruskan request ke proses itu. Port `2678` tidak dibuka ke internet.

## Yang dibutuhkan

- VPS dengan aaPanel, Nginx, dan minimal 2 GB RAM
- Node.js 22 atau lebih baru
- Domain `wrouter.rains.my.id` yang sudah mengarah ke IP VPS
- Akses SSH atau File Manager aaPanel

## 1. Arahkan domain

Di DNS domain, buat record:

| Type | Host | Value |
| :--- | :--- | :--- |
| `A` | `wrouter` | IP publik VPS |

Tunggu sampai `wrouter.rains.my.id` resolve ke VPS.

## 2. Pasang Node.js 22

1. Buka **Website → Node.js Project**.
2. Buka **Node version manager**.
3. Pasang Node.js 22 atau lebih baru.

Cek lewat SSH:

```bash
node -v
npm -v
```

## 3. Ambil source ke server

Direktori yang disarankan:

```bash
mkdir -p /www/wwwroot
cd /www/wwwroot
git clone https://github.com/metapler/WRouter.git wrouter.rains.my.id
cd wrouter.rains.my.id
```

Jika memakai File Manager, unggah source ke `/www/wwwroot/wrouter.rains.my.id`.

## 4. Isi konfigurasi

```bash
cd /www/wwwroot/wrouter.rains.my.id
cp .env.example .env.local
cp chatbot-source/.env.example chatbot-source/.env.local
```

Edit `.env.local`:

```env
WROUTER_TOKEN=wrouter-ganti-dengan-token-panjang
WROUTER_PORT=2678
WROUTER_HOST=127.0.0.1
WROUTER_CORS=*
```

`WROUTER_TOKEN` adalah API key dashboard dan Kilo Code. Pakai nilai acak yang panjang.

Edit `chatbot-source/.env.local` dan isi sumber yang dipakai:

```env
OPENFERENCE_BEARER_TOKEN=session_...
FREECODE_SESSION_TOKEN=...
```

Jangan commit atau membagikan kedua file itu.

Batasi izin file:

```bash
chmod 600 .env.local chatbot-source/.env.local
mkdir -p data
chown -R www:www /www/wwwroot/wrouter.rains.my.id
```

Jika project dijalankan sebagai user lain, sesuaikan `chown`.

## 5. Build dashboard

Root project tidak punya dependency runtime. Dashboard harus di-build terpisah:

```bash
cd /www/wwwroot/wrouter.rains.my.id
npm run setup
```

Perintah itu menjalankan `npm install` di `dashboard/`, lalu membuat `dashboard/dist`.

## 6. Buat Node.js Project di aaPanel

1. Buka **Website → Node.js Project → Add Project**.
2. Pilih **Default Project** atau **PM2 Project**.
3. Isi:

| Field | Value |
| :--- | :--- |
| Path / Run Directory | `/www/wwwroot/wrouter.rains.my.id` |
| Project Name | `wrouter` |
| Run User | `www` |
| Node.js runtime | `22` atau lebih baru |
| Start command | `npm start` |
| Startup File, jika PM2 | `src/index.js` atau `deploy/ecosystem.config.cjs` |
| Project Port | `2678` |
| Cluster | `1` |
| Domain | `wrouter.rains.my.id` |

4. Jangan aktifkan **Release port**. Port `2678` cukup terbuka di localhost.
5. Start project, lalu buka **Project log**. Harus muncul listen di `http://127.0.0.1:2678`.

Cek lokal:

```bash
curl http://127.0.0.1:2678/health
```

Hasil yang diharapkan: `{"status":"ok"}`.

PM2 manual, jika tidak memakai form aaPanel:

```bash
cd /www/wwwroot/wrouter.rains.my.id
pm2 start deploy/ecosystem.config.cjs
pm2 save
```

Cluster PM2 harus tetap `1`. Log dashboard dan daftar custom provider disimpan di proses yang sama.

## 7. Mapping domain

1. Buka pengaturan project `wrouter`.
2. Di **Domain Manager**, pastikan `wrouter.rains.my.id` ada.
3. Di **Mapping**, aktifkan mapping ke port `2678`.
4. aaPanel akan membuat situs Nginx yang meneruskan domain ke `http://127.0.0.1:2678`.

## 8. Sesuaikan Nginx untuk streaming

Chat completions memakai SSE. Mapping default sering menahan buffer dan memutus request panjang.

1. Buka **Config** pada project atau situs hasil mapping.
2. Di dalam blok `server` untuk `wrouter.rains.my.id`, ganti atau lengkapi `location /` dengan isi [`deploy/nginx-wrouter.conf`](deploy/nginx-wrouter.conf).
3. Simpan, lalu reload Nginx.

Bagian yang wajib ada:

- `proxy_pass http://127.0.0.1:2678;`
- `proxy_buffering off;`
- `proxy_read_timeout 3600s;`
- `client_max_body_size 32m;`

Tanpa itu, Test Model atau Kilo Code bisa menggantung, terpotong, atau mendapat `413`.

## 9. Aktifkan HTTPS

1. Buka tab **SSL** pada project atau situs.
2. Pilih **Let's Encrypt**.
3. Terbitkan sertifikat untuk `wrouter.rains.my.id`.
4. Aktifkan **Force HTTPS**.

Setelah itu:

| Surface | URL |
| :--- | :--- |
| Dashboard | `https://wrouter.rains.my.id/dashboard` |
| API | `https://wrouter.rains.my.id/v1` |
| Health | `https://wrouter.rains.my.id/health` |

Masuk dashboard dengan `WROUTER_TOKEN` dari `.env.local`.

## 10. Hubungkan Kilo Code

| Field | Value |
| :--- | :--- |
| Provider API | OpenAI Compatible |
| Base URL | `https://wrouter.rains.my.id/v1` |
| API key | `WROUTER_TOKEN` |
| Models | Auto-fetch `/v1/models` |

## 11. Setelah dashboard terbuka

1. Isi atau refresh sesi Openference dan freecode.sh.
2. Tambah Direct API provider jika perlu.
3. Jalankan **Test Model**.
4. Pastikan **Logs** menampilkan request.

## Update versi baru

```bash
cd /www/wwwroot/wrouter.rains.my.id
git pull
npm run setup
```

Restart project dari aaPanel, atau:

```bash
pm2 restart wrouter
```

File `.env.local`, `chatbot-source/.env.local`, dan `data/custom-providers.json` tetap di server. Jangan ditimpa saat update.

## Keamanan

- Biarkan `WROUTER_HOST=127.0.0.1`.
- Jangan buka port `2678` di firewall atau Security aaPanel.
- Pakai HTTPS.
- Ganti `WROUTER_TOKEN` jika pernah bocor, lalu update Kilo Code.
- Batasi akses dashboard. Siapa pun yang punya token bisa memakai gateway.
- `WROUTER_CORS=*` memudahkan klien seperti Kilo Code. Jika hanya dashboard domain ini yang dipakai dari browser, boleh diganti menjadi `https://wrouter.rains.my.id`.

## Jika gagal

| Gejala | Yang dicek |
| :--- | :--- |
| `502 Bad Gateway` | Project Node berhenti, atau port mapping bukan `2678`. Cek `curl http://127.0.0.1:2678/health` dan Project log. |
| Domain tidak terbuka | Record DNS `A`, Mapping, dan SSL. |
| Dashboard 404 | `dashboard/dist` belum ada. Jalankan `npm run setup`. |
| Login ditolak | Token di `.env.local` berbeda dengan yang diketik. Restart project setelah mengubah env. |
| Chat menggantung | Nginx masih buffering. Terapkan [`deploy/nginx-wrouter.conf`](deploy/nginx-wrouter.conf). |
| `413` | `client_max_body_size` Nginx masih di bawah `32m`. |
| Model chatbot gagal | Token Openference atau cookie freecode kedaluwarsa. Refresh dari dashboard. |

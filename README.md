# DARL — laman web band

Alamat: https://darl.langkahsuka.art

Folder `hub/` = halaman utama langkahsuka.art (projek Vercel berasingan, Root Directory `hub`). Lihat `hub/README.md`.

Next.js one-page site. Semua kandungan boleh ubah dalam 2 fail:

- `data/site.ts` — link Spotify/YouTube/Instagram/TikTok, album Spotify, video YouTube, link donation Sociabuzz, email booking, teks About, link mailing list


Gambar dalam `public/images/` (hero.jpg = gambar utama, og.jpg = preview bila link dikongsi di WhatsApp/IG).

## Jalankan di komputer
```
npm install
npm run dev
```
Buka http://localhost:3000

## Deploy ke Vercel
1. Push folder ini ke repo GitHub.
2. Vercel → Add New → Project → pilih repo → Deploy (tiada setting perlu ubah).
3. Project → Settings → Domains → tambah domain awak dan ikut arahan DNS.
4. Tukar `url` dalam `data/site.ts` kepada domain sebenar.

## DARL World (private link)

3D open-world game at `/world/<key>`. `public/world/game.bin` is the game, encrypted (gzip, then AES-GCM with a PBKDF2 key); `assets/darl-world-src.enc` is its source, encrypted the same way. The key is only in the owner's link: never write it in this repo, which is public. To update the game, encrypt the new build with the same key and replace `game.bin`.

Langkahsuka, the fictional island map, works the same way at `/langkahsuka/<key>` with its own key: `public/langkahsuka/game.bin` and `assets/langkahsuka-src.enc`. Reference images live in `assets/langkahsuka-gambar.enc`.

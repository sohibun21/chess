# Chess Analyzer

Analisis game catur dengan Stockfish 19 Lite (WebAssembly) di browser. Tanpa akun, tanpa server, data tidak dikirim ke mana pun. Satu kode untuk dua bentuk: **PWA** (HP dan komputer) dan **ekstensi Microsoft Edge**.

## A. PWA (Android, iPhone, komputer)
1. Unggah isi folder `chess-analyzer-web` ke hosting statis **HTTPS** (GitHub Pages, Netlify, Cloudflare Pages, atau server Anda). Tanpa HTTPS, tombol "Pasang" dan mode offline tidak muncul.
2. Buka alamatnya di Chrome/Edge Android, menu ⋮ → **Instal aplikasi** (atau "Tambahkan ke layar utama").
3. Setelah dibuka sekali dengan internet, aplikasi bisa dipakai offline.
- Server sendiri (nginx/Apache): pastikan `.wasm` dilayani sebagai `application/wasm`.
- Untuk memperbarui versi, ubah `VERSION` di `sw.js`.

## B. Ekstensi Edge (desktop)
`edge://extensions` → Mode pengembang → **Muat yang belum dikemas** → pilih folder `chess-analyzer-edge`.

## Fitur
**Belajar:** teka-teki (649 puzzle Lichess: skakmat dalam 1 sampai 4+, promosi, menangkan material, permainan akhir, taktik), 10 latihan permainan akhir melawan Stockfish (skakmat dasar, oposisi, Lucena, Philidor, dll), dan "Pelajari dari kesalahan" yang mengambil langkah keliru dari game yang baru Anda analisis.

**Analisis:** Papan interaktif (ketuk atau seret), bar evaluasi, ulasan otomatis, klasifikasi langkah (Brilian sampai Blunder), akurasi per pemain, grafik evaluasi, kartu pelatih dengan panah langkah terbaik, mesin live 3 variasi, jelajah variasi, nama pembukaan, impor PGN/FEN/berkas .pgn/URL Lichess.

## Batasan
- Klasifikasi dan akurasi adalah perkiraan (win% ala Lichess; Brilian/Hebat/Terlewat berupa heuristik), tidak identik dengan Chess.com.
- Di HP, mesin single-thread lebih lambat; kedalaman "Standar" disarankan.
- Untuk game selesai dan posisi latihan, bukan bantuan di game rated.

## Lisensi pihak ketiga
Stockfish.js (GPL-3.0), chess.js (BSD-2), bidak cburnett (CC BY-SA 3.0), data pembukaan lichess-org/chess-openings (CC0), data teka-teki dari Lichess Open Database (CC0; subset diambil dari repo FeXd/puzzle-chess), glif jempol dari Material Design Icons (Apache-2.0). Karena memuat Stockfish, distribusi ulang mengikuti GPL-3.0.

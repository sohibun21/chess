// Latihan permainan akhir. Setiap posisi sudah diverifikasi dengan Stockfish 19 (kedalaman 22-24):
// "menang" = evaluasi sangat besar / skakmat terlihat, "remis" = 0.0.
// goal: 'mate' (skakmat), 'promote' (promosikan pion dan tetap menang), 'hold' (bertahan sampai remis).
export const ENDGAMES = [
  {
    id: 'kq-k', group: 'Skakmat dasar', title: 'Menteri + Raja vs Raja', side: 'w', goal: 'mate', limit: 25, level: 'Pemula', result: 'Menang',
    fen: '4k3/8/8/8/8/8/8/K2Q4 w - - 0 1',
    idea: 'Menteri mengurung raja lawan sejauh satu lompatan kuda, lalu raja Anda datang membantu.',
    tips: ['Jangan terlalu dekat dengan raja lawan: itu mudah membuat pat (stalemate).', 'Dorong raja lawan ke tepi papan, lalu bawa raja Anda ke posisi oposisi.', 'Sebelum setiap langkah, pastikan lawan masih punya langkah legal.'],
  },
  {
    id: 'kr-k', group: 'Skakmat dasar', title: 'Benteng + Raja vs Raja', side: 'w', goal: 'mate', limit: 40, level: 'Pemula', result: 'Menang',
    fen: '3k4/8/8/8/8/8/8/K3R3 w - - 0 1',
    idea: 'Gunakan benteng sebagai "dinding" dan persempit kotak raja lawan, lalu pakai oposisi untuk memaksanya mundur.',
    tips: ['Benteng memotong raja lawan di satu baris atau kolom, raja Anda maju mendekat.', 'Skakmat selalu terjadi di tepi papan.', 'Jaga benteng agar tidak bisa dimakan raja lawan.'],
  },
  {
    id: '2r-k', group: 'Skakmat dasar', title: 'Dua Benteng vs Raja (skakmat tangga)', side: 'w', goal: 'mate', limit: 10, level: 'Pemula', result: 'Menang',
    fen: '4k3/8/8/8/8/8/8/R3K2R w - - 0 1',
    idea: 'Dua benteng bergantian memberi skak dari baris ke baris, mendorong raja ke tepi seperti tangga.',
    tips: ['Satu benteng memotong satu baris, benteng lain memberi skak di baris berikutnya.', 'Benteng yang memberi skak harus berada jauh dari raja lawan.'],
  },
  {
    id: '2b-k', group: 'Skakmat dasar', title: 'Dua Gajah vs Raja', side: 'w', goal: 'mate', limit: 50, level: 'Lanjutan', result: 'Menang',
    fen: '4k3/8/8/8/8/8/8/K1B2B2 w - - 0 1',
    idea: 'Dua gajah berbeda warna membentuk dinding diagonal yang terus menyempit; raja Anda harus ikut membantu.',
    tips: ['Tempatkan gajah berdampingan di diagonal agar menutup dua petak sekaligus.', 'Dorong raja lawan ke sudut mana pun, lalu selesaikan dengan raja Anda.', 'Butuh puluhan langkah; sabar dan teliti agar tidak pat.'],
  },
  {
    id: 'opp-win', group: 'Raja dan pion', title: 'Oposisi: menangkan pion', side: 'w', goal: 'promote', limit: 30, level: 'Menengah', result: 'Menang',
    fen: '8/8/8/4k3/8/4K3/4P3/8 b - - 0 1',
    idea: 'Hitam sedang berjalan, jadi Anda memegang oposisi. Maju raja ke petak kunci di depan pion, baru dorong pion.',
    tips: ['Raja harus berada di depan pion, bukan di belakangnya.', 'Oposisi berarti kedua raja berhadapan dengan satu petak kosong; siapa yang harus melangkah, kalah.', 'Jika posisi yang sama giliran Putih, hasilnya remis: giliran sangat menentukan.'],
  },
  {
    id: 'k6', group: 'Raja dan pion', title: 'Raja di baris ke-6 di depan pion', side: 'w', goal: 'promote', limit: 30, level: 'Menengah', result: 'Menang',
    fen: '4k3/8/4K3/4P3/8/8/8/8 w - - 0 1',
    idea: 'Raja di baris ke-6, tepat di depan pionnya, menang siapa pun yang berjalan.',
    tips: ['Raja tetap di depan pion; dorong pion hanya bila raja sudah di depannya.', 'Hati-hati: pion yang maju terlalu cepat bisa memberi pat pada raja lawan.'],
  },
  {
    id: 'opp-hold', group: 'Bertahan (remis)', title: 'Bertahan dengan oposisi', side: 'b', goal: 'hold', limit: 15, level: 'Menengah', result: 'Remis',
    fen: '8/8/4k3/4P3/4K3/8/8/8 b - - 0 1',
    idea: 'Anda Hitam. Pertahankan raja di depan pion dan rebut oposisi agar putih tidak bisa menembus.',
    tips: ['Raja Anda tetap di depan pion lawan, jangan biarkan raja putih naik ke petak kuncinya.', 'Ambil oposisi setiap kali bisa.'],
  },
  {
    id: 'rook-pawn', group: 'Bertahan (remis)', title: 'Pion tepi: raja ke sudut', side: 'b', goal: 'hold', limit: 15, level: 'Menengah', result: 'Remis',
    fen: '1k6/8/8/8/8/8/P7/K7 b - - 0 1',
    idea: 'Pion di kolom-a (pion tepi) tidak bisa dimenangkan bila raja bertahan mencapai sudut a8.',
    tips: ['Bawa raja ke sudut a8 atau petak di dekatnya.', 'Raja di sudut membuat promosi menjadi pat atau mudah dihentikan.'],
  },
  {
    id: 'lucena', group: 'Permainan akhir benteng', title: 'Posisi Lucena', side: 'w', goal: 'promote', limit: 25, level: 'Lanjutan', result: 'Menang',
    fen: '1K1k4/1P6/8/8/8/8/r7/2R5 w - - 0 1',
    idea: 'Raja Anda berada di depan pion di baris ke-8 tetapi terkurung. Teknik "membangun jembatan" membawanya keluar dari skak benteng.',
    tips: ['Mulai dengan skak untuk memaksa raja lawan menjauh.', 'Pindahkan benteng ke baris ke-4 untuk membangun "jembatan" melindungi raja dari skak samping.', 'Setelah raja keluar dari jebakan, pion bisa dipromosikan.'],
  },
  {
    id: 'philidor', group: 'Permainan akhir benteng', title: 'Posisi Philidor', side: 'b', goal: 'hold', limit: 20, level: 'Lanjutan', result: 'Remis',
    fen: '4k3/8/r7/3PK3/8/8/7R/8 w - - 0 1',
    idea: 'Anda Hitam. Pertahankan benteng di baris ke-6 agar raja putih tidak bisa maju; setelah pion maju ke baris ke-6, benteng pindah ke baris pertama untuk skak dari belakang.',
    tips: ['Benteng di baris ke-6 mencegah raja lawan naik.', 'Setelah pion lawan sampai baris ke-6, lari ke baris paling belakang dan beri skak terus-menerus.', 'Jangan tinggalkan baris ke-6 sebelum pion maju.'],
  },
];

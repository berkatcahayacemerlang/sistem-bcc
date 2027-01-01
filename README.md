# Sistem BCC

Sistem internal Berkat Cahaya Cemerlang: penawaran (SPH), invoice, surat jalan, daftar harga bertingkat, pelanggan, dan stok.

- Tampilan: `index.html` (dibuka lewat GitHub Pages).
- Data dan login: Firebase (project `sistem-bcc-9c0c2`). Data tidak disimpan di repository ini.
- Aturan akses database: `firestore.rules` (dipasang manual di Firebase console → Firestore → Rules).
- Hanya email yang terverifikasi dan diizinkan pemilik yang bisa masuk. Staf tidak bisa melihat modal dan margin.
- Sumber lead: setiap pelanggan punya satu sumber awal (dari mana pertama kali kenal BCC), diisi sekali dan hanya pemilik yang bisa mengubahnya. Pelanggan dengan riwayat sebelum sistem dianggap Langganan lama. Setiap penawaran/invoice menyimpan "masuk lewat" sendiri (`lewat`). Di laporan Sumber lead (khusus pemilik), pembeli ulang masuk Langganan (order lagi), pelanggan baru dihitung menurut `lewat`.
- Pelanggan dikenali dari nomor HP: di kotak Pelanggan, nomor yang sudah terdaftar muncul paling atas dengan keterangan langganan (sudah beli berapa kali) atau belum pernah beli.
- Produk & modal bisa diperbarui dari sheet MASTER SKU di Pengaturan (tempel, periksa, lalu terapkan lewat Update data; bisa dibatalkan).

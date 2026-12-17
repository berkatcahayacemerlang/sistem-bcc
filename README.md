# Sistem BCC

Sistem internal Berkat Cahaya Cemerlang: penawaran (SPH), invoice, surat jalan, daftar harga bertingkat, pelanggan, dan stok.

- Tampilan: `index.html` (dibuka lewat GitHub Pages).
- Data dan login: Firebase (project `sistem-bcc-9c0c2`). Data tidak disimpan di repository ini.
- Aturan akses database: `firestore.rules` (dipasang manual di Firebase console → Firestore → Rules).
- Hanya email yang terverifikasi dan diizinkan pemilik yang bisa masuk. Staf tidak bisa melihat modal dan margin.
- Sumber lead: setiap pelanggan punya satu sumber (dari mana pertama kali kenal BCC), wajib dipilih saat penawaran/invoice pertamanya. Laporan per sumber ada di tab Sumber lead (khusus pemilik).
- Produk & modal bisa diperbarui dari sheet MASTER SKU di Pengaturan (tempel, periksa, lalu terapkan lewat Update data; bisa dibatalkan).

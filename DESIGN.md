# Ciri Khas Atlas Kendal

Dokumen ini mengunci identitas visual dan aturan render yang sudah disepakati.
Baca ini sebelum mengubah peta, warna, tipografi, subtitle, atau ekspor video.

## 1. Identitas inti

Ini bukan dashboard modern. Ini atlas sejarah yang terasa seperti kertas survei lama.

- Kertas vellum, bukan putih bersih.
- Tinta cokelat gelap, bukan hitam pekat.
- Satu aksen rust, bukan pelangi warna.
- Huruf serif, bukan sans-serif UI.
- Gerak sinematik tenang, bukan animasi riang.

## 2. Palet

| Peran | Nilai |
| --- | --- |
| Kertas | `#e9dfc9` |
| Kertas dalam | `#dccdaf` |
| Tinta | `#251b13` |
| Aksen rust | `#9a3a22` |
| Laut | `#5f7a74` |
| Wash tetangga | `rgba(168, 158, 134, 0.97)` |
| Kota Semarang | `rgba(152, 142, 119, 0.98)` |

Aturan:

- Warna kecamatan selalu dimuted ke arah kertas lewat `archiveTone`.
- Jangan pakai gradient pelangi, glow neon, atau bayangan glossy.
- Aksen rust hanya untuk hal yang benar-benar fokus: tahun, jumlah kecamatan, ring fokus, garis pemekaran.

## 3. Tipografi

- Judul dan angka besar: `"Book Antiqua", Georgia, "Times New Roman", serif`.
- Teks isi dan label: `Georgia, "Times New Roman", serif`.
- Label peta selalu diberi halo kertas supaya terbaca di atas warna apa pun.
- Jangan mengganti ke font UI modern.

## 4. Peta

- Siluet kabupaten tebal dan tegas. Ini pembeda utama dari peta biasa.
- Batas kecamatan dalam tipis, putus-putus, dan tenang.
- Kecamatan harus menutup rapat: tanpa lubang, tanpa overlap yang kelihatan.
- Tetangga tetap terbaca sebagai daratan, tapi tidak boleh mengalahkan Kendal.
- Label kecamatan memakai pole of inaccessibility, bukan centroid mentah.
- Label tetangga hanya muncul kalau muat di frame. Jangan memaksa label terpotong.

Berkas yang mengatur:

- `src/components/KendalMap.tsx`
- `src/utils/staticGeoLayer.ts`
- `src/data/kendalGeo.ts`
- `scripts/geo/build.cjs`

## 5. Sumber batas resmi

Batas memakai data resmi, bukan poligon karangan.

- Sumber: `@nusawilayah/geo-data`, batas BPS 2020 via OCHA HDX COD-AB.
- Lisensi: CC BY 3.0 IGO.
- Ngaliyan digabung ke Tugu agar tampil sebagai satu Kecamatan Tugu.
- Kredit sumber tampil di footer aplikasi.

Jangan mengganti sumber tanpa alasan kuat dan tanpa memperbarui kredit.

## 6. Layout video

### Lanskap 16:9

- Untuk YouTube dan web.
- Resolusi `1280 x 720` atau `1920 x 1080`.
- Header di kiri atas, subtitle di bawah, peta di tengah.
- Callout boleh berada di ruang peta karena masih ada margin.

### TikTok 9:16

- Untuk TikTok, Reels, dan Shorts.
- Resolusi `720 x 1280` atau `1080 x 1920`.
- Peta tidak boleh terpotong. Kamera diklem agar seluruh Kendal tetap terlihat.
- Header diberi ruang aman di atas.
- Subtitle diberi ruang aman di bawah, jauh dari UI TikTok.
- Callout menjadi chip bertingkat di bawah peta, bukan balon di ruang peta.
- Joni tidak boleh menutupi subtitle atau chip callout.
- Label tetangga hanya digambar kalau benar-benar muat.

Berkas yang mengatur:

- `src/components/Mp4ExportModal.tsx`
- `src/utils/mp4Exporter.ts`
- `src/utils/mp4Renderer.ts`

## 7. Aturan subtitle

- Subtitle kata demi kata, bukan blok teks statis.
- Kata yang sedang diucapkan memakai warna hangat `#f0b49a`.
- Kata yang sudah diucapkan memakai kertas terang `#f7f0e2`.
- Kata yang belum diucapkan redup.
- Selalu ada garis progres per kalimat.

## 8. Larangan

- Jangan memakai em dash di teks sumber.
- Jangan menambah warna aksen kedua.
- Jangan menghapus tekstur kertas atau halo label.
- Jangan membuat batas kecamatan menjadi tebal semua. Siluet kabupaten harus tetap lebih kuat.
- Jangan mengorbankan keterbacaan label demi animasi.

## 9. Prinsip gerak

- Morph batas terasa seperti tinta menyebar, bukan slide UI.
- Satu fokus per era.
- Callout muncul sekali, tidak berdenyut terus.
- Joni bergerak halus dan menunjuk target, bukan melompat.

## 10. Cek sebelum selesai

- `npx tsc --noEmit` lolos.
- `npm run build` lolos.
- Tidak ada file MP4 sementara yang ditinggal.
- Tidak ada em dash di teks sumber.
- Peta tetap tanpa lubang dan tanpa overlap yang terlihat.
- Layout 16:9 dan 9:16 sama-sama enak dilihat.
- Peta Plat H tetap memuat lima wilayah dan huruf A sampai E yang benar.

## 11. Peta Plat H

Peta ini menjelaskan kode registrasi H, bukan peta pemekaran Kendal.

- Wilayah: Kota Semarang (A), Kota Salatiga (B), Kabupaten Semarang (C), Kabupaten Kendal (D), Kabupaten Demak (E).
- Sumber kode: Peraturan Kapolri No. 7 Tahun 2021.
- Batas: dataset resmi yang sama, BPS 2020 via OCHA COD-AB, CC BY 3.0 IGO.
- Huruf utama ditampilkan besar di peta dan di legenda. Seri huruf lain hanya menjadi rujukan, bukan pengganti huruf utama.
- Kendal satu-satunya wilayah dengan aksen rust dan arsir tipis.
- Peta memakai bingkai ganda, panah utara, skala kilometer, dan label Laut Jawa.
- Di layar sempit, peta boleh digeser horizontal. Jangan mengecilkan label sampai tidak terbaca.
- Jangan mengarang poligon. Jalankan `npm run geo:plate-h` untuk regenerasi.

Berkas yang mengatur:

- `src/components/PlateHMap.tsx`
- `src/data/plateHGeo.ts`
- `scripts/geo/build-plate-h.cjs`

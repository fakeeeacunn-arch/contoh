# Ciri Khas Atlas Plat H

Dokumen ini mengunci identitas visual dan aturan konten aplikasi Plat H.
Baca ini sebelum mengubah peta, warna, tipografi, atau teks.

## 1. Identitas inti

Ini atlas arsip, bukan dashboard modern.

- Kertas vellum, bukan putih bersih.
- Tinta cokelat gelap, bukan hitam pekat.
- Satu aksen rust, bukan pelangi warna.
- Huruf serif, bukan sans-serif UI.
- Tenang, padat, dan editorial.

## 2. Palet

| Peran | Nilai |
| --- | --- |
| Kertas | `#e9dfc9` |
| Kertas dalam | `#dccdaf` |
| Kertas pucat | `#efe5cf` |
| Tinta | `#251b13` |
| Aksen rust | `#9a3a22` |
| Laut | `#5f7a74` |
| Wash tetangga | `rgba(168, 158, 134, 0.26)` |

Aturan:

- Aksen rust hanya untuk penekanan: judul, tautan, Kendal, dan contoh plat.
- Grobogan memakai kertas pucat dan garis putus, bukan warna kedua.
- Jangan pakai gradient pelangi, glow neon, atau bayangan glossy.

## 3. Tipografi

- Judul dan angka besar: `"Book Antiqua", Georgia, "Times New Roman", serif`.
- Teks isi dan label: `Georgia, "Times New Roman", serif`.
- Label peta selalu diberi halo kertas supaya terbaca di atas warna apa pun.
- Jangan mengganti ke font UI modern.

## 4. Struktur halaman

- Header lengket: merek Plat H dan navigasi Peta, Wilayah, Grobogan, Membaca.
- Hero: judul, ringkasan, contoh plat `H 1234 D`, dan statistik 6 wilayah, 5 berplat H, 1 pindah ke K.
- Peta: lembar penuh dengan bingkai ganda.
- Kontrol peta lengket: tombol putar tur, langkah A sampai K, tombol semua wilayah, dan keterangan wilayah aktif.
- Wilayah: enam kartu yang bisa diklik untuk menyorot peta.
- Grobogan: panel perubahan H menjadi K.
- Membaca: anatomi plat dan catatan penting.
- Kedungsepur: definisi dan chip enam wilayah.
- Footer: sumber dan kredit.

## 5. Peta Kedungsepur

- Enam wilayah: Kota Semarang (A), Kota Salatiga (B), Kabupaten Semarang (C), Kabupaten Kendal (D), Kabupaten Demak (E), dan Kabupaten Grobogan (dulu H, kini K).
- Lima wilayah H digambar utuh dengan siluet tebal.
- Grobogan digambar dengan kertas pucat dan garis putus.
- Kendal satu-satunya wilayah dengan aksen rust dan arsir tipis.
- Label memakai badge `H` dan huruf besar. Grobogan memakai badge `K` dengan catatan `DULU H`.
- Salatiga memakai garis penunjuk karena wilayahnya kecil.
- Peta memakai bingkai ganda, panah utara, skala kilometer, dan label Laut Jawa.
- Di layar sempit, peta boleh digeser horizontal. Jangan mengecilkan label sampai tidak terbaca.
- Jangan mengarang poligon. Jalankan `npm run geo:plate-h` untuk regenerasi.

## 6. Gerak dan animasi

- Peta memakai kamera: saat wilayah dipilih, lembar bergeser dan memperbesar ke wilayah itu selama 900 ms dengan easing `cubic-bezier(0.22, 1, 0.36, 1)`.
- Wilayah lain diredupkan, bukan dihapus, supaya konteks tetap terbaca.
- Tur berjalan berurutan: Kota Semarang, Salatiga, Kabupaten Semarang, Kendal, Demak, Grobogan. Tiap langkah berhenti sekitar 3,4 detik.
- Saat kamera fokus, panah utara dan skala kilometer disembunyikan agar tidak menutupi peta.
- Saat lembar dimuat, daratan muncul, garis tepi menggambar diri, dan badge muncul berurutan.
- Bagian halaman muncul saat masuk layar lewat IntersectionObserver. Kartu wilayah memakai jeda bertingkat.
- Panel Grobogan menggambar coretan pada H lalu memunculkan K.
- Di layar sempit, peta yang fokus otomatis digeser horizontal supaya wilayah aktif ada di tengah.
- Hormati `prefers-reduced-motion`: matikan animasi, tetapi semua isi tetap terlihat.
- Jangan menambah animasi yang mengubah warna aksen atau menutupi label.

## 7. Aturan konten

- H adalah kode wilayah bekas Karesidenan Semarang, bukan singkatan nama daerah.
- Lima wilayah masih berplat H. Grobogan sudah pindah ke K dengan seri K-F, K-J, K-P, dan K-Z.
- Kedungsepur adalah akronim Kendal, Demak, Ungaran (Kabupaten Semarang), Salatiga, Semarang, dan Purwodadi (Grobogan).
- Huruf paling belakang menandai kota atau kabupaten. Huruf lain dalam deret dipakai untuk seri nomor berikutnya.
- Jangan mengarang huruf lama Grobogan. Cukup sebut bahwa Grobogan dulu berplat H.
- Sumber kode: Peraturan Kapolri No. 7 Tahun 2021.
- Sumber batas: BPS 2020 via OCHA COD-AB, CC BY 3.0 IGO, melalui `@nusawilayah/geo-data`.

## 8. Larangan

- Jangan memakai em dash di teks sumber.
- Jangan menambah warna aksen kedua.
- Jangan menghapus tekstur kertas atau halo label.
- Jangan membuat Grobogan terlihat seperti wilayah H yang masih aktif.
- Jangan mengorbankan keterbacaan label demi animasi.
- Jangan mengganti sumber batas tanpa memperbarui kredit.

## 9. Cek sebelum selesai

- `npx tsc --noEmit` lolos.
- `npm run build` lolos.
- Tidak ada em dash di teks sumber.
- Peta memuat enam wilayah, lima badge H yang benar, dan Grobogan bergaris putus.
- Peta tetap tanpa lubang dan tanpa overlap yang terlihat.
- Desktop dan layar sempit sama-sama enak dibaca.
- Tur dan kamera berjalan tanpa error.
- Animasi mati dengan rapi saat `prefers-reduced-motion` aktif.
- Sumber dan kredit tampil di footer.

## 10. Berkas yang mengatur

- `src/App.tsx`
- `src/components/PlateHPage.tsx`
- `src/components/PlateHSheet.tsx`
- `src/data/plateHGeo.ts`
- `scripts/geo/build-plate-h.cjs`
- `src/index.css`

## 11. Arsip lama

Berkas cerita Kendal dan ekspor video lama masih tersimpan di repo, tetapi bukan bagian dari aplikasi saat ini. Jangan menghapusnya tanpa izin.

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

## 4. Struktur studio video

- Header ringkas: merek Plat H Studio dan identitas Kedungsepur.
- Hero: judul studio dan satu paragraf pendek tentang peta bergerak, narasi, dan subtitle.
- Pratinjau: kanvas 16:9 atau 9:16, tombol putar, penggeser waktu, dan pemilih bab.
- Ekspor: format, resolusi, frame, pilihan narasi, tombol buat MP4, progres, dan hasil video.
- Naskah: daftar bab beserta kalimat subtitle yang dibacakan.
- Footer: sumber batas dan sumber kode wilayah.
- Halaman atlas panjang yang lama tidak ditampilkan lagi, tetapi berkasnya tetap diarsipkan.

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
- Joni, maskot pemandu dari animasi Kendal, melayang di sudut barat laut peta dan menunjuk wilayah yang sedang dibahas. Geraknya tenang, tanpa glow atau warna kedua.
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
- Pratinjau 16:9 dan 9:16 sama-sama memuat peta, judul, plat, dan subtitle.
- Narasi siap, subtitle berganti mengikuti timing audio, dan video punya trek AAC.
- Ekspor MP4 menghasilkan H.264 dengan durasi yang sama dengan pratinjau.
- Animasi mati dengan rapi saat `prefers-reduced-motion` aktif.
- Sumber dan kredit tampil di footer.

## 10. Studio video dan narasi

- Video dirender dari kanvas, bukan rekaman DOM, supaya kamera dan subtitle presisi per frame.
- Format wajib: 16:9 (1280x720 atau 1920x1080) dan 9:16 (720x1280 atau 1080x1920).
- Sepuluh bab: pembuka, Kedungsepur, huruf H, Kota Semarang, Kota Salatiga, Kabupaten Semarang, Kendal, Demak, Grobogan, dan penutup.
- Pembuka dibuat panjang: satu bab cold open tentang plat di jalan, satu bab tentang enam wilayah dan Joni, lalu satu bab tentang huruf H.
- Setiap bab wilayah menyebut kode dan seluruh serinya. Kota Semarang menyebut F sampai Z, Salatiga K O T, Kabupaten Semarang I L V, Kendal M U, Demak J N, dan Grobogan K-F K-J K-P K-Z.
- Narasi memakai `/api/tts` dengan satu nama suara, satu gaya, dan satu model utama `gemini-3.8-flash-lite-tts`. Kalau satu bab gagal, seluruh video dibuat ulang dengan model cadangan, bukan mencampur dua warna suara.
- Maskot Joni dari animasi Kendal tampil di kanvas, memakai palette atlas: beskap tinta cokelat, blangkon cokelat, dan garis rust. Tanpa aura neon.
- Satu chunk naskah adalah satu kalimat subtitle. Subtitle mengikuti timing audio, bukan tebakan durasi.
- Subtitle memakai pita kertas, tinta cokelat, dan garis rust. Maksimal dua baris di 16:9 dan tiga baris di 9:16.
- Di 16:9, judul dan indeks wilayah berada di rel kiri. Di 9:16, judul di atas peta, plat di bawah peta, dan catatan di bawah plat.
- Badge peta berukuran tetap di layar, tidak ikut membesar saat kamera zoom.
- Salatiga boleh memakai zoom lebih dekat karena wilayahnya kecil.
- Grobogan tetap memakai kertas pucat dan garis putus. Badge berubah dari H ke K dengan coretan rust.
- Pratinjau memutar narasi yang sama dengan hasil ekspor. Jika narasi gagal, pratinjau tetap berjalan tanpa suara.
- Hormati `prefers-reduced-motion` di antarmuka. Video tetap dapat diekspor.

## 11. Berkas yang mengatur

- `src/App.tsx`
- `src/components/PlateHStudio.tsx`
- `src/components/PlateHPage.tsx`
- `src/components/PlateHSheet.tsx`
- `src/data/plateHGeo.ts`
- `src/data/plateHVideoScript.ts`
- `src/utils/plateHVideoRenderer.ts`
- `src/utils/plateHVideoExporter.ts`
- `src/utils/sound.ts`
- `src/utils/narrationProsody.ts`
- `server.ts`
- `scripts/geo/build-plate-h.cjs`
- `src/index.css`

## 12. Arsip lama

Berkas cerita Kendal dan ekspor video lama masih tersimpan di repo, tetapi bukan bagian dari aplikasi saat ini. Jangan menghapusnya tanpa izin.

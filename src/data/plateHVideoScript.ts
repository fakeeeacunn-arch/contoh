import type { PlateHRegionId } from './plateHGeo';

export interface VideoScene {
  id: string;
  focus: PlateHRegionId | null;
  kicker: string;
  title: string;
  code: string;
  note: string;
  chunks: string[];
  hold?: number;
}

// Satu chunk adalah satu kalimat subtitle. Narasi dibacakan dari kalimat yang digabung.
export const PLATE_H_SCENES: VideoScene[] = [
  {
    id: 'pembuka',
    focus: null,
    kicker: 'Pembuka',
    title: 'Peta di jalan',
    code: 'H · K',
    note: 'Tiga huruf di kaca spion.',
    chunks: [
      'Coba ingat plat nomor yang paling sering kamu lihat di jalan.',
      'Di Jawa Tengah, huruf pertama bercerita tentang tempat.',
      'Huruf H menunjuk bekas Karesidenan Semarang.',
      'Peta ini membacanya untukmu, wilayah demi wilayah.',
    ],
    hold: 0.4,
  },
  {
    id: 'kedungsepur',
    focus: null,
    kicker: 'Atlas kode wilayah',
    title: 'Kedungsepur',
    code: '6 wilayah',
    note: 'Enam wilayah, satu bekas karesidenan.',
    chunks: [
      'Enam wilayah bergabung dalam satu nama, Kedungsepur.',
      'Kendal, Demak, Ungaran, Salatiga, Semarang, dan Purwodadi.',
      'Joni, pemandu peta kita, akan menuntun dari kota ke kabupaten.',
      'Setiap wilayah punya huruf, dan setiap huruf punya seri.',
    ],
    hold: 0.3,
  },
  {
    id: 'huruf-h',
    focus: null,
    kicker: 'Kode registrasi kendaraan',
    title: 'Huruf H',
    code: '5 wilayah',
    note: 'Huruf depan menandai karesidenan.',
    chunks: [
      'Huruf H di depan plat menandai wilayah ini.',
      'Huruf paling belakang menandai kota atau kabupatennya.',
      'Huruf lain dalam deret dipakai untuk seri nomor berikutnya.',
      'Mari kita buka satu per satu.',
    ],
  },
  {
    id: 'semarang-kota',
    focus: 'semarang-kota',
    kicker: 'Bab 1',
    title: 'Kota Semarang',
    code: 'H-A',
    note: 'Ibu kota Jawa Tengah.',
    chunks: [
      'Kota Semarang memakai kode H-A.',
      'Ibu kota Jawa Tengah ini punya seri paling banyak.',
      'Serinya F, G, H, P, Q, R, S, W, Y, dan Z.',
    ],
  },
  {
    id: 'salatiga',
    focus: 'salatiga',
    kicker: 'Bab 2',
    title: 'Kota Salatiga',
    code: 'H-B',
    note: 'Kota kecil di antara dua kabupaten.',
    chunks: [
      'Kota Salatiga memakai kode H-B.',
      'Wilayahnya kecil, jadi diberi garis penunjuk.',
      'Serinya K, O, dan T.',
    ],
  },
  {
    id: 'semarang-kab',
    focus: 'semarang-kab',
    kicker: 'Bab 3',
    title: 'Kabupaten Semarang',
    code: 'H-C',
    note: 'Pusat pemerintahan di Ungaran.',
    chunks: [
      'Kabupaten Semarang memakai kode H-C.',
      'Pusatnya di Ungaran, bagian dari nama Kedungsepur.',
      'Serinya I, L, dan V.',
    ],
  },
  {
    id: 'kendal',
    focus: 'kendal',
    kicker: 'Bab 4',
    title: 'Kabupaten Kendal',
    code: 'H-D',
    note: 'Pesisir barat, arah Semarang.',
    chunks: [
      'Kabupaten Kendal memakai kode H-D.',
      'Di peta ini, Kendal ditandai dengan arsir rust.',
      'Serinya M dan U.',
    ],
  },
  {
    id: 'demak',
    focus: 'demak',
    kicker: 'Bab 5',
    title: 'Kabupaten Demak',
    code: 'H-E',
    note: 'Pesisir utara, bekas Kesultanan Demak.',
    chunks: [
      'Kabupaten Demak memakai kode H-E.',
      'Wilayahnya berada di pesisir utara.',
      'Serinya J dan N.',
    ],
  },
  {
    id: 'grobogan',
    focus: 'grobogan',
    kicker: 'Bab 6',
    title: 'Kabupaten Grobogan',
    code: 'H ke K',
    note: 'Beralih dari H ke K.',
    chunks: [
      'Kabupaten Grobogan dulu berplat H.',
      'Sekarang Grobogan memakai kode K.',
      'Serinya K-F, K-J, K-P, dan K-Z.',
    ],
    hold: 0.5,
  },
  {
    id: 'closing',
    focus: null,
    kicker: 'Atlas Plat H',
    title: 'Lima H, satu K',
    code: 'Kedungsepur',
    note: 'Peta kecil tentang perubahan kode.',
    chunks: [
      'Lima wilayah masih berplat H.',
      'Grobogan sudah pindah ke K.',
      'Itulah peta Plat H.',
    ],
    hold: 0.6,
  },
];

export const narrationOf = (scene: VideoScene): string => scene.chunks.join(' ');

const countLetters = (text: string): number =>
  text.replace(/[^A-Za-z0-9]/g, '').length;

export function estimateNarrationDuration(scene: VideoScene): number {
  const text = narrationOf(scene);
  const letters = countLetters(text);
  const commas = (text.match(/[,.]/g) ?? []).length;
  return Math.max(2.4, letters * 0.058 + commas * 0.12 + 0.55);
}

export function sceneDurationEstimate(scene: VideoScene): number {
  return 0.45 + estimateNarrationDuration(scene) + 0.65 + (scene.hold ?? 0);
}

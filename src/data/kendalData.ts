export type Point = [number, number];

import {
  DISTRICT_LABELS,
  DISTRICT_LABEL_SCALE,
  DISTRICT_SHAPES,
  SPLIT_SEAMS,
} from './kendalGeo';

export interface District {
  id: string;
  name: string;
  color: string;
  labelPos: Point;
  /** Relative text scale based on district polygon size (auto-expands on zoom) */
  labelScale?: number;
  pts: Point[];
  parentId?: string;
  splitEra?: number;
  exKendalEra?: number;
  zone: 'Pesisir Utara' | 'Dataran Tengah' | 'Pegunungan Selatan' | 'Eks-Wilayah Kendal';
  formedLabel: string;
  legalBasis: string;
  summary: string;
}

export const DISTRICTS: District[] = [
  {
    id: 'rowosari',
    name: 'Rowosari',
    color: '#8b5cf6',
    labelPos: DISTRICT_LABELS.rowosari,
    labelScale: DISTRICT_LABEL_SCALE.rowosari,
    pts: DISTRICT_SHAPES.rowosari,
    parentId: 'weleri',
    splitEra: 2,
    zone: 'Pesisir Utara',
    formedLabel: '1992 (Pemekaran Weleri)',
    legalBasis: 'PP No. 50 Tahun 1992',
    summary:
      'Dulu ikut Weleri, eh lama-lama kawasan pesisir Kali Kuto ini makin ramai! Akhirnya pada 1992 Rowosari resmi berdiri sendiri menjaga gerbang barat laut Kendal yang berbatasan langsung dengan Batang.',
  },
  {
    id: 'kangkung',
    name: 'Kangkung',
    color: '#6366f1',
    labelPos: DISTRICT_LABELS.kangkung,
    labelScale: DISTRICT_LABEL_SCALE.kangkung,
    pts: DISTRICT_SHAPES.kangkung,
    parentId: 'cepiring',
    splitEra: 2,
    zone: 'Pesisir Utara',
    formedLabel: '1992 (Pemekaran Cepiring)',
    legalBasis: 'PP No. 50 Tahun 1992',
    summary:
      'Namanya bikin lapar, padahal wilayah pantura ini gudangnya hasil tani dan tambak! Kangkung resmi berpisah dari Cepiring pada 1992 supaya warga pesisir tak perlu jauh-jauh mengurus administrasi.',
  },
  {
    id: 'cepiring',
    name: 'Cepiring',
    color: '#3b82f6',
    labelPos: DISTRICT_LABELS.cepiring,
    labelScale: DISTRICT_LABEL_SCALE.cepiring,
    pts: DISTRICT_SHAPES.cepiring,
    zone: 'Pesisir Utara',
    formedLabel: 'Wilayah Induk (< 1976)',
    legalBasis: 'Kecamatan Asal',
    summary:
      'Legenda gula dari jalur pantura! Cepiring adalah salah satu kecamatan senior di sisi barat Tanjung Korowelang yang punya pabrik gula bersejarah sekaligus menjadi kakak kandung bagi Kecamatan Kangkung.',
  },
  {
    id: 'patebon',
    name: 'Patebon',
    color: '#eab308',
    labelPos: DISTRICT_LABELS.patebon,
    labelScale: DISTRICT_LABEL_SCALE.patebon,
    pts: DISTRICT_SHAPES.patebon,
    zone: 'Pesisir Utara',
    formedLabel: 'Wilayah Induk (< 1976)',
    legalBasis: 'Kecamatan Asal',
    summary:
      'Penjaga Tanjung Korowelang yang menjorok paling jauh ke Laut Jawa! Patebon memeluk sisi utara dan barat Ibu Kota Kendal serta menjadi muara Sungai Kali Bodri.',
  },
  {
    id: 'kendal',
    name: 'Kendal',
    color: '#f97316',
    labelPos: DISTRICT_LABELS.kendal,
    labelScale: DISTRICT_LABEL_SCALE.kendal,
    pts: DISTRICT_SHAPES.kendal,
    zone: 'Pesisir Utara',
    formedLabel: 'Ibu Kota Kabupaten (< 1976)',
    legalBasis: 'Kecamatan Asal',
    summary:
      'Inilah bos besarnya alias ibu kota Kabupaten Kendal! Dari sinilah pusat pemerintahan berdenyut, berbatasan dengan Laut Jawa di utara dan diapit Patebon serta Brangsong.',
  },
  {
    id: 'brangsong',
    name: 'Brangsong',
    color: '#ef4444',
    labelPos: DISTRICT_LABELS.brangsong,
    labelScale: DISTRICT_LABEL_SCALE.brangsong,
    pts: DISTRICT_SHAPES.brangsong,
    zone: 'Pesisir Utara',
    formedLabel: 'Wilayah Induk (< 1976)',
    legalBasis: 'Kecamatan Asal',
    summary:
      'Penghubung setia antara Kota Kendal dan Kaliwungu! Brangsong membentang dari teluk pantura hingga berbatasan dengan Ngampel dan Kaliwungu Selatan di pedalaman.',
  },
  {
    id: 'kaliwungu',
    name: 'Kaliwungu',
    color: '#f43f5e',
    labelPos: DISTRICT_LABELS.kaliwungu,
    labelScale: DISTRICT_LABEL_SCALE.kaliwungu,
    pts: DISTRICT_SHAPES.kaliwungu,
    zone: 'Pesisir Utara',
    formedLabel: 'Wilayah Induk (< 1976)',
    legalBasis: 'Kecamatan Asal',
    summary:
      'Dikenal sebagai Kota Santri sekaligus motor industri di timur Kendal. Saking padat dan sibuknya wilayah ini, bagian selatannya pun dimekarkan jadi Kaliwungu Selatan!',
  },
  {
    id: 'tugu',
    name: 'Tugu',
    color: '#ec4899',
    labelPos: DISTRICT_LABELS.tugu,
    labelScale: DISTRICT_LABEL_SCALE.tugu,
    pts: DISTRICT_SHAPES.tugu,
    exKendalEra: 1,
    zone: 'Eks-Wilayah Kendal',
    formedLabel: 'Masuk Kota Semarang (1976)',
    legalBasis: 'PP No. 16 Tahun 1976',
    summary:
      'Jangan kaget! Sebelum 1976, koridor pesisir timur ini KTP-nya masih Kendal asli. Setelah Kota Semarang memperluas wilayah lewat PP 16/1976, Tugu resmi pindah alamat ke Semarang.',
  },
  {
    id: 'weleri',
    name: 'Weleri',
    color: '#a855f7',
    labelPos: DISTRICT_LABELS.weleri,
    labelScale: DISTRICT_LABEL_SCALE.weleri,
    pts: DISTRICT_SHAPES.weleri,
    zone: 'Dataran Tengah',
    formedLabel: 'Wilayah Induk (< 1976)',
    legalBasis: 'Kecamatan Asal',
    summary:
      'Kota niaga tersibuk di barat Kendal yang dipeluk aliran Kali Kuto! Dulu tangannya panjang sampai ke pantai Rowosari, sebelum akhirnya Rowosari berpisah dan Weleri fokus melayani koridor barat.',
  },
  {
    id: 'ringinarum',
    name: 'Ringinarum',
    color: '#0ea5e9',
    labelPos: DISTRICT_LABELS.ringinarum,
    labelScale: DISTRICT_LABEL_SCALE.ringinarum,
    pts: DISTRICT_SHAPES.ringinarum,
    parentId: 'gemuh',
    splitEra: 3,
    zone: 'Dataran Tengah',
    formedLabel: '2002 (Pemekaran Gemuh)',
    legalBasis: 'Perda Kab. Kendal No. 1/2002',
    summary:
      'Kecamatan mungil terpadat di daftar wilayah Kendal! Lahir 14 Maret 2002 karena wilayah Gemuh dulu terlalu luas, Ringinarum jadi penghubung subur antara Weleri, Kangkung, Gemuh, dan Pageruyung.',
  },
  {
    id: 'gemuh',
    name: 'Gemuh',
    color: '#22c55e',
    labelPos: DISTRICT_LABELS.gemuh,
    labelScale: DISTRICT_LABEL_SCALE.gemuh,
    pts: DISTRICT_SHAPES.gemuh,
    zone: 'Dataran Tengah',
    formedLabel: 'Wilayah Induk (< 1976)',
    legalBasis: 'Kecamatan Asal',
    summary:
      'Lumbung pertanian di jantung dataran tengah Kendal. Saking luas desanya di era dulu, Gemuh rela melepas sebagian wilayah baratnya untuk melahirkan Kecamatan Ringinarum.',
  },
  {
    id: 'pegandon',
    name: 'Pegandon',
    color: '#10b981',
    labelPos: DISTRICT_LABELS.pegandon,
    labelScale: DISTRICT_LABEL_SCALE.pegandon,
    pts: DISTRICT_SHAPES.pegandon,
    zone: 'Dataran Tengah',
    formedLabel: 'Wilayah Induk (< 1976)',
    legalBasis: 'Kecamatan Asal',
    summary:
      'Tetangga dekat Patebon di tepi Kali Bodri. Pada 2002, dua belas desa di sisi timurnya berpisah membentuk Kecamatan Ngampel agar pelayanan warga makin ngebut.',
  },
  {
    id: 'ngampel',
    name: 'Ngampel',
    color: '#14b8a6',
    labelPos: DISTRICT_LABELS.ngampel,
    labelScale: DISTRICT_LABEL_SCALE.ngampel,
    pts: DISTRICT_SHAPES.ngampel,
    parentId: 'pegandon',
    splitEra: 3,
    zone: 'Dataran Tengah',
    formedLabel: '2002 (Pemekaran Pegandon)',
    legalBasis: 'Perda Kab. Kendal No. 1/2002',
    summary:
      'Resmi dilantik bareng Ringinarum pada 14 Maret 2002! Berpisah dari Pegandon, Ngampel kini punya posisi emas tepat di selatan Ibu Kota Kendal dan sebelah barat Brangsong.',
  },
  {
    id: 'kals',
    name: 'Kaliwungu Sel.',
    color: '#06b6d4',
    labelPos: DISTRICT_LABELS.kals,
    labelScale: DISTRICT_LABEL_SCALE.kals,
    pts: DISTRICT_SHAPES.kals,
    parentId: 'kaliwungu',
    splitEra: 4,
    zone: 'Dataran Tengah',
    formedLabel: '2006–2007 (Pemekaran Kaliwungu)',
    legalBasis: 'Perda Kab. Kendal No. 5/2006',
    summary:
      'Si bungsu di keluarga Kendal! Lahir lewat Perda No. 5 Tahun 2006 untuk mengimbangi pesatnya pertumbuhan industri di selatan Kaliwungu, berbatasan langsung dengan Mijen dan Boja.',
  },
  {
    id: 'mijen',
    name: 'Mijen',
    color: '#fbbf24',
    labelPos: DISTRICT_LABELS.mijen,
    labelScale: DISTRICT_LABEL_SCALE.mijen,
    pts: DISTRICT_SHAPES.mijen,
    exKendalEra: 1,
    zone: 'Eks-Wilayah Kendal',
    formedLabel: 'Masuk Kota Semarang (1976)',
    legalBasis: 'PP No. 16 Tahun 1976',
    summary:
      'Kawasan sejuk penuh kebun buah di koridor timur ini dulu juga milik Kendal! Bersama Tugu, Mijen resmi diboyong Kota Semarang pada 1976, tapi soal berbatasan langsung dengan Boja dan Kaliwungu Selatan, mereka tetap tetangga akrab.',
  },
  {
    id: 'plantungan',
    name: 'Plantungan',
    color: '#84cc16',
    labelPos: DISTRICT_LABELS.plantungan,
    labelScale: DISTRICT_LABEL_SCALE.plantungan,
    pts: DISTRICT_SHAPES.plantungan,
    zone: 'Pegunungan Selatan',
    formedLabel: 'Wilayah Induk (< 1976)',
    legalBasis: 'Kecamatan Asal',
    summary:
      'Semenanjung pegunungan di ujung barat daya Kendal! Plantungan berudara sejuk di ketinggian ±697 mdpl, memeluk perbatasan Kabupaten Batang di barat serta lereng Gunung Prahu di selatan.',
  },
  {
    id: 'pageruyung',
    name: 'Pageruyung',
    color: '#16a34a',
    labelPos: DISTRICT_LABELS.pageruyung,
    labelScale: DISTRICT_LABEL_SCALE.pageruyung,
    pts: DISTRICT_SHAPES.pageruyung,
    zone: 'Pegunungan Selatan',
    formedLabel: 'Wilayah Induk (< 1976)',
    legalBasis: 'Kecamatan Asal',
    summary:
      'Kakak tertua di dataran tinggi selatan! Berada tepat di selatan Weleri dan utara Sukorejo, Pageruyung dahulu membawahi seluruh wilayah Sukorejo sebelum adiknya mandiri pada 1981.',
  },
  {
    id: 'sukorejo',
    name: 'Sukorejo',
    color: '#65a30d',
    labelPos: DISTRICT_LABELS.sukorejo,
    labelScale: DISTRICT_LABEL_SCALE.sukorejo,
    pts: DISTRICT_SHAPES.sukorejo,
    parentId: 'pageruyung',
    splitEra: 2,
    zone: 'Pegunungan Selatan',
    formedLabel: '1981 (Pemekaran Pageruyung)',
    legalBasis: 'PP No. 13 Tahun 1980',
    summary:
      'Fun fact wajib tahu: Sukorejo dulunya ikut Kecamatan Pageruyung! Baru lewat PP No. 13 Tahun 1980 dan pelantikan camat perdananya di Februari 1981, Sukorejo resmi berdiri sendiri di selatan Pageruyung.',
  },
  {
    id: 'patean',
    name: 'Patean',
    color: '#059669',
    labelPos: DISTRICT_LABELS.patean,
    labelScale: DISTRICT_LABEL_SCALE.patean,
    pts: DISTRICT_SHAPES.patean,
    zone: 'Pegunungan Selatan',
    formedLabel: 'Wilayah Induk (< 1976)',
    legalBasis: 'Kecamatan Asal',
    summary:
      'Terkenal dengan jambu getas merah dan perkebunan tehnya! Patean duduk manis di antara Pageruyung–Sukorejo dan Singorojo, langsung menghadap perbatasan Kabupaten Temanggung di selatan.',
  },
  {
    id: 'singorojo',
    name: 'Singorojo',
    color: '#0d9488',
    labelPos: DISTRICT_LABELS.singorojo,
    labelScale: DISTRICT_LABEL_SCALE.singorojo,
    pts: DISTRICT_SHAPES.singorojo,
    zone: 'Pegunungan Selatan',
    formedLabel: 'Wilayah Induk (< 1976)',
    legalBasis: 'Kecamatan Asal',
    summary:
      'Kecamatan paling luas se-Kabupaten Kendal! Wilayahnya membentang gagah di jantung tengah-selatan, dari batas Ngampel dan Kaliwungu Selatan hingga perbatasan Temanggung.',
  },
  {
    id: 'limbangan',
    name: 'Limbangan',
    color: '#0891b2',
    labelPos: DISTRICT_LABELS.limbangan,
    labelScale: DISTRICT_LABEL_SCALE.limbangan,
    pts: DISTRICT_SHAPES.limbangan,
    zone: 'Pegunungan Selatan',
    formedLabel: 'Wilayah Induk (< 1976)',
    legalBasis: 'Kecamatan Asal',
    summary:
      'Sayap paling tenggara Kendal di lereng Gunung Ungaran! Limbangan terkenal dengan pemandian air panas Gonoharjo serta udara pegunungan yang berbatasan langsung dengan Kabupaten Semarang.',
  },
  {
    id: 'boja',
    name: 'Boja',
    color: '#0284c7',
    labelPos: DISTRICT_LABELS.boja,
    labelScale: DISTRICT_LABEL_SCALE.boja,
    pts: DISTRICT_SHAPES.boja,
    zone: 'Pegunungan Selatan',
    formedLabel: 'Wilayah Induk (< 1976)',
    legalBasis: 'Kecamatan Asal',
    summary:
      'Kota satelit yang selalu ramai di timur Kendal! Berbatasan akrab dengan Mijen di utara dan Limbangan di selatan, Boja jadi gerbang utama penikmat kopi dan kuliner sejuk.',
  },
];

export interface MapCallout {
  id: string;
  text: string;
  x: number;
  y: number;
  tone?: 'gold' | 'coral' | 'emerald';
}

export interface SentenceFocus {
  /** Point in 1000x720 map coordinates to point and highlight during this sentence */
  point: Point;
  /** Optional mid-sentence second target when a sentence discusses multiple districts */
  midPoint?: Point;
}

export interface Era {
  id: string;
  year: string;
  shortTab: string;
  badge: string;
  subtitle: string;
  narration: string;
  districtCount: number;
  /** Center point in 1000x720 SVG coordinates to focus camera on */
  focus: { cx: number; cy: number; zoom: number };
  /** Target district points per spoken sentence so the mascot floats and points accurately */
  sentenceTargets: SentenceFocus[];
  highlightIds: string[];
  /** District IDs actively undergoing morphing/color transition in this era */
  morphIds: string[];
  /** Continuous SVG polyline sequences representing new/splitting boundaries to draw progressively */
  splitSeams: { points: Point[]; color: string }[];
  callouts: MapCallout[];
  burstPts: Point[];
}

export const ERAS: Era[] = [
  {
    id: 'pre-1976',
    year: 'SEBELUM 1976',
    shortTab: '< 1976',
    badge: '16 Kecamatan · Wilayah Awal',
    subtitle: 'Tugu & Mijen masih milik Kendal, dan Sukorejo masih ikut Pageruyung!',
    narration:
      'Halo, salam kenal, aku Joni, pemandu wisata yang siap mengajakmu keliling Kendal tempo dulu! Sebelum tahun 1976, wilayah Kendal itu lebih lebar ke timur: Tugu dan Mijen masih satu KTP sama Kendal, lho. Oh iya, tengok juga ke selatan: Sukorejo waktu itu belum pisah rumah, alias masih ikut kakaknya, Kecamatan Pageruyung!',
    districtCount: 16,
    focus: { cx: 500, cy: 377, zoom: 0.76 },
    sentenceTargets: [
      { point: [742.8, 344.8] },
      { point: [742.8, 344.8], midPoint: [726.1, 426.7] },
      { point: [308.7, 524.4], midPoint: [359.2, 397.1] },
    ],
    highlightIds: ['tugu', 'mijen', 'pageruyung', 'sukorejo'],
    morphIds: [],
    splitSeams: [],
    callouts: [
      { id: 'c-awal-timur', text: 'Tugu & Mijen masih milik Kendal!', x: 742.8, y: 268, tone: 'gold' },
      { id: 'c-awal-selatan', text: 'Sukorejo masih ikut Pageruyung!', x: 235, y: 442, tone: 'emerald' },
    ],
    burstPts: [],
  },
  {
    id: '1976',
    year: 'TAHUN 1976',
    shortTab: '1976',
    badge: '14 Kecamatan · PP No. 16/1976',
    subtitle: 'Semarang datang melamar, Tugu dan Mijen resmi pindah rumah!',
    narration:
      'Nah, di tahun 1976 terjadilah peristiwa pindahan terbesar! Lewat PP Nomor 16 Tahun 1976, Kota Semarang memperluas wilayah, jadi Kecamatan Tugu dan Mijen resmi pamit bergabung ke Semarang. Kendal pun menyisakan empat belas kecamatan yang tetap kompak.',
    districtCount: 14,
    focus: { cx: 700, cy: 380, zoom: 1.15 },
    sentenceTargets: [
      { point: [742.8, 344.8] },
      { point: [742.8, 344.8], midPoint: [726.1, 426.7] },
      { point: [585.2, 246.1] },
    ],
    highlightIds: ['tugu', 'mijen'],
    morphIds: ['tugu', 'mijen'],
    splitSeams: [],
    callouts: [
      { id: 'c-tugu', text: 'Tugu → Kota Semarang', x: 742.8, y: 322, tone: 'coral' },
      { id: 'c-mijen', text: 'Mijen → Kota Semarang', x: 726.1, y: 414, tone: 'coral' },
    ],
    burstPts: [
      [742.8, 344.8],
      [726.1, 426.7],
    ],
  },
  {
    id: '1981-1992',
    year: '1981 – 1992',
    shortTab: '1981–92',
    badge: '17 Kecamatan · PP 13/1980 & PP 50/1992',
    subtitle: 'Sukorejo mandiri dari Pageruyung (1981), disusul Rowosari & Kangkung (1992)!',
    narration:
      'Beranjak ke periode 1981 sampai 1992, selatan dan pantura sama-sama pecah telur! Sukorejo akhirnya berani mandiri dari Pageruyung di tahun 1981, lalu disusul Rowosari yang pisah dari Weleri dan Kangkung dari Cepiring pada 1992. Totalnya langsung loncat jadi tujuh belas kecamatan!',
    districtCount: 17,
    focus: { cx: 388, cy: 372, zoom: 0.96 },
    sentenceTargets: [
      { point: [308.7, 524.4], midPoint: [359.2, 397.1] },
      { point: [393.4, 255.4], midPoint: [406.9, 333.6] },
      { point: [460.7, 239.6] },
    ],
    highlightIds: ['sukorejo', 'rowosari', 'kangkung'],
    morphIds: ['sukorejo', 'rowosari', 'kangkung'],
    splitSeams: [
      { points: SPLIT_SEAMS.sukorejo, color: '#ffd23f' },
      { points: SPLIT_SEAMS.rowosari, color: '#34d399' },
      { points: SPLIT_SEAMS.kangkung, color: '#34d399' },
    ],
    callouts: [
      { id: 'c-suko', text: 'Sukorejo mandiri (1981)!', x: 270, y: 455, tone: 'gold' },
      { id: 'c-1992', text: 'Rowosari & Kangkung lahir (1992)!', x: 360, y: 218, tone: 'emerald' },
    ],
    burstPts: [
      [308.7, 524.4],
      [393.4, 255.4],
      [460.7, 239.6],
    ],
  },
  {
    id: '2002',
    year: 'TAHUN 2002',
    shortTab: '2002',
    badge: '19 Kecamatan · Perda No. 1/2002',
    subtitle: 'Biar warga tak kejauhan urus surat, Ringinarum & Ngampel resmi mekar!',
    narration:
      'Masuk tahun 2002, giliran dataran tengah yang rame pemekaran biar warga tak perlu jauh-jauh antre surat! Kecamatan Gemuh melahirkan Ringinarum, dan Kecamatan Pegandon melahirkan Ngampel pada Maret 2002. Sekarang Kendal sudah punya sembilan belas kecamatan!',
    districtCount: 19,
    focus: { cx: 500, cy: 360, zoom: 1.32 },
    sentenceTargets: [
      { point: [446.3, 410.9], midPoint: [449.2, 347.2] },
      { point: [449.2, 347.2], midPoint: [550, 339.8] },
      { point: [509.3, 381] },
    ],
    highlightIds: ['ringinarum', 'ngampel'],
    morphIds: ['ringinarum', 'ngampel'],
    splitSeams: [
      { points: SPLIT_SEAMS.ringinarum, color: '#ffd23f' },
      { points: SPLIT_SEAMS.ngampel, color: '#ffd23f' },
    ],
    callouts: [
      { id: 'c-2002', text: 'Ringinarum & Ngampel mekar!', x: 500, y: 320, tone: 'gold' },
    ],
    burstPts: [
      [449.2, 347.2],
      [550, 339.8],
    ],
  },
  {
    id: '2007',
    year: '2006 – 2007',
    shortTab: '2007',
    badge: '20 Kecamatan · Perda No. 5/2006',
    subtitle: 'Kaliwungu makin ngebut, bagian selatannya resmi jadi kecamatan ke-20!',
    narration:
      'Terakhir di era 2006 sampai 2007, kawasan industri Kaliwungu tumbuh makin ngebut! Supaya pelayanannya nggak keteteran, bagian selatannya resmi dimekarkan menjadi Kecamatan Kaliwungu Selatan. Kabupaten Kendal akhirnya genap punya dua puluh kecamatan!',
    districtCount: 20,
    focus: { cx: 648, cy: 345, zoom: 1.35 },
    sentenceTargets: [
      { point: [666.6, 286.5] },
      { point: [652, 377] },
      { point: [652, 377] },
    ],
    highlightIds: ['kals'],
    morphIds: ['kals'],
    splitSeams: [{ points: SPLIT_SEAMS.kals, color: '#34d399' }],
    callouts: [
      { id: 'c-kals', text: 'Kaliwungu Selatan (Ke-20!)', x: 700, y: 330, tone: 'emerald' },
    ],
    burstPts: [[652, 377]],
  },
  {
    id: 'now',
    year: 'MASA KINI',
    shortTab: 'Kini',
    badge: '20 Kecamatan · Peta Lengkap',
    subtitle: 'Klik kecamatan mana saja untuk mengintip kisah uniknya masing-masing!',
    narration:
      'Taraa! Inilah wajah lengkap Kabupaten Kendal masa kini dengan dua puluh kecamatan dari ombak Laut Jawa sampai sejuknya lereng selatan. Penasaran sama kisah Pageruyung, Sukorejo, atau kecamatan lainnya? Silakan klik langsung di peta, ya!',
    districtCount: 20,
    focus: { cx: 500, cy: 377, zoom: 0.76 },
    sentenceTargets: [
      { point: [585.2, 246.1] },
      { point: [359.2, 397.1], midPoint: [308.7, 524.4] },
      { point: [595, 488.2] },
    ],
    highlightIds: [],
    morphIds: [],
    splitSeams: [],
    callouts: [],
    burstPts: [
      [308.7, 524.4],
      [393.4, 255.4],
      [460.7, 239.6],
      [449.2, 347.2],
      [550, 339.8],
      [652, 377],
    ],
  },
];

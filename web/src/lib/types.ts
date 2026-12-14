// Tipe data Arutha — mengikuti kontrak JSON dari backend Go.

/** Lima dimensi kehidupan. */
export type Dimension = "jiwa" | "raga" | "harta" | "ilmu" | "karma";

/** Jenis misi. */
export type QuestType = "daily" | "weekly" | "monthly" | "special";

/** Status misi: aktif → selesai → diklaim. `expired` = misi harian yang terlewat. */
export type QuestStatus = "active" | "completed" | "claimed" | "expired";

export type Role = "user" | "admin";

/**
 * Halaman yang punya tutorial sendiri.
 *
 * Setiap halaman memperkenalkan dirinya sekali saja; penandanya dikirim server
 * di `Me.tutorial`, jadi tidak ada tutorial yang muncul dua kali.
 */
export type HalamanTutorial =
  | "dashboard"
  | "misi"
  | "codex"
  | "pendamping"
  | "karakter"
  | "bakat";

/** Halaman yang tutorialnya sudah dilihat (respons GET /me). */
export type TutorialPerHalaman = Record<HalamanTutorial, boolean>;

/**
 * Daftar halaman bertutorial.
 *
 * Enam yang pertama urut sesuai menu. `bakat` tidak punya butir menu sendiri —
 * halamannya dibuka dari ajakan di Dasbor — tetapi tetap diperkenalkan karena
 * aturan undiannya (tiga kartu, satu pilihan, satu kali tukar per kartu) tidak
 * bisa ditebak dari layarnya.
 *
 * Dipakai untuk melengkapi peta tutorial di sisi klien: halaman yang belum
 * disebut server dianggap `false` (belum diperkenalkan), bukan dianggap sudah
 * pernah dilihat.
 */
export const HALAMAN_TUTORIAL: HalamanTutorial[] = [
  "dashboard",
  "misi",
  "codex",
  "pendamping",
  "karakter",
  "bakat",
];

/** Jatah "Buat misi dengan AI" — dipisah per jenis, masing-masing sendiri. */
export interface JatahMisiAi {
  /** `true` = jatah hari ini masih ada. */
  harian: boolean;
  /** `true` = jatah minggu ini masih ada. */
  mingguan: boolean;
  /** `true` = jatah bulan ini masih ada. */
  bulanan: boolean;
  /** Waktu (ISO) tiap jatah kembali, menurut zona waktu Arutha. */
  berikutnya: { harian: string; mingguan: string; bulanan: string };
}

export interface User {
  id: string;
  username: string;
  email: string;
  role: Role;
  level: number;
  xp: number;
  streak: number;
  /** Nama panggilan dari alur perkenalan (boleh kosong bila belum diisi). */
  name?: string;
  /** Bio singkat yang ditulis sendiri oleh pengguna (maks. 200 huruf). */
  bio?: string;
  /** Foto profil dari Google, bila masuk lewat Google. */
  avatar_url?: string;
  /** `false` = masih harus melewati alur perkenalan. */
  onboarded?: boolean;
  /** `false` = tutorial dasar belum pernah dijalani/dilewati di akun ini. */
  tutorial_done?: boolean;
  /** Sisa jatah ganti nama panggilan (3 kali per 7 hari). */
  name_change?: NameChangeQuota;
  /**
   * Jeda ganti pegangan akun (username): sekali per 7 hari, ditegakkan
   * server. Semua field-nya opsional — antarmuka hanya menampilkan
   * "bisa ganti lagi pada …" bila server benar-benar mengirimnya, dan
   * tidak pernah mengarang tanggal sendiri.
   */
  username_change?: UsernameChangeInfo;
  /** Alias defensif bila server menamai bloknya `pegangan_change`. */
  pegangan_change?: UsernameChangeInfo;
  /** Alias datar defensif: waktu (ISO) pegangan boleh diganti lagi. */
  username_bisa_diganti_lagi_pada?: string;
  bisa_ganti_username_pada?: string;
  /** Alias datar defensif: waktu (ISO) pegangan terakhir diganti. */
  username_terakhir_diganti_pada?: string;
  /** Jumlah surat yang belum dibaca di kotak surat (penanda di kepala halaman). */
  mail_belum_dibaca?: number;
}

/** Sisa jatah ganti nama panggilan dalam jendela 7 hari. */
export interface NameChangeQuota {
  maks: number;
  terpakai: number;
  sisa: number;
  /** Waktu (ISO) jatah mulai kembali, hanya ada bila jatah sudah habis. */
  bisa_ganti_lagi_pada?: string;
}

/** Keadaan jeda ganti pegangan akun menurut server (sekali per 7 hari). */
export interface UsernameChangeInfo {
  /** `false` = masih dalam masa jeda 7 hari. */
  bisa_ganti?: boolean;
  boleh_ganti?: boolean;
  /** Waktu (ISO) pegangan boleh diganti lagi, bila masih jeda. */
  bisa_ganti_lagi_pada?: string;
  /** Waktu (ISO) pegangan terakhir diganti. */
  terakhir_diganti_pada?: string;
  terakhir_ganti?: string;
  /** Panjang jeda menurut server (hari); bawaan aturan: 7. */
  jeda_hari?: number;
}

/** Satu rasi bintang (12 tanda) — dikirim server, tidak digandakan di klien. */
export interface Zodiac {
  id: string;
  name: string;
  element: string;
  icon: string;
  startMonth: number;
  startDay: number;
  endMonth: number;
  endDay: number;
  description: string;
  buff: string;
  rpgEffect: string;
  /** Penjelasan sifat rasi bintang ini dengan bahasa sehari-hari. */
  arti: string;
  /** Dimensi yang mendapat tambahan XP saat bermisi. */
  dimension: Dimension;
  /** Besar tambahan XP, mis. 0.1 = +10%. */
  xpBoost: number;
}

/** Satu arketipe kepribadian (16 tipe). */
export interface Archetype {
  id: string;
  title: string;
  group: string;
  color: string;
  bg: string;
  border: string;
  desc: string;
  /** Penjelasan tipe ini dengan bahasa sehari-hari. */
  arti: string;
}

/** Satu pilihan jawaban siap pakai pada pertanyaan perkenalan. */
export interface OnboardingOption {
  value: string;
  label: string;
}

/** Satu pertanyaan perkenalan. */
export interface OnboardingQuestion {
  id: string;
  text: string;
  hint?: string;
  dimension?: string;
  /** `true` = boleh dijawab dengan tulisan sendiri. */
  bebas: boolean;
  /** `true` = boleh dilewati (dikosongkan). */
  optional?: boolean;
  options: OnboardingOption[];
}

/** Jawaban pengguna atas satu pertanyaan. */
export interface OnboardingAnswer {
  question_id: string;
  answer: string;
}

/** Hasil langkah pertama: 10 pertanyaan + rasi bintang dari tanggal lahir. */
export interface OnboardingQuestions {
  zodiac: Zodiac;
  questions: OnboardingQuestion[];
}

/**
 * Hasil langkah lanjutan: 5 pertanyaan yang dibuat AI dari jawaban sebelumnya.
 *
 * Id pertanyaannya selalu `f1`–`f5`, jadi bisa dikenali tanpa penanda tambahan.
 * Balasannya SELALU berisi 5 pertanyaan — bila AI tidak tersedia, server
 * memakai daftar cadangannya sendiri.
 */
export interface OnboardingFollowUp {
  questions: OnboardingQuestion[];
  /** Penyedia AI yang menjawab, atau `bawaan`/`cache`. */
  provider: string;
  /** `true` = AI tidak tersedia dan daftar cadangan yang dipakai. */
  fallback: boolean;
}

/** Hasil akhir perkenalan: arketipe, rasi bintang, dan lima dimensi awal. */
export interface OnboardingResult {
  user: User;
  zodiac: Zodiac;
  archetype: Archetype;
  character: CharacterStats;
  summary: string;
  /** Penyedia AI yang menjawab, atau `bawaan`/`cache`. */
  provider: string;
  /** `true` = analisis AI tidak tersedia dan dipakai perhitungan bawaan. */
  fallback: boolean;
}

/** Nilai lima dimensi karakter (0–100). */
export interface CharacterStats {
  jiwa: number;
  raga: number;
  harta: number;
  ilmu: number;
  karma: number;
}

/** Data pengguna + profil karakter (respons GET /me). */
export interface Me extends User {
  character: CharacterStats;
  /** Apakah rentetan hari ini sudah diklaim (dihitung server, zona waktu WIB). */
  streak_claimed_today: boolean;
  /** Tanggal lahir (YYYY-MM-DD) — dipakai alur perkenalan. */
  birth_date?: string;
  /** Rasi bintang lengkap, `null` bila perkenalan belum dijalankan. */
  zodiac?: Zodiac | null;
  /** Arketipe lengkap, `null` bila perkenalan belum dijalankan. */
  archetype?: Archetype | null;
  /** Tutorial tiap halaman: `false` = halaman itu belum memperkenalkan diri. */
  tutorial?: TutorialPerHalaman;
  /** Jatah "Buat misi dengan AI" hari ini. */
  misi_ai?: JatahMisiAi;
}

export interface Quest {
  id: string;
  user_id: string;
  title: string;
  description: string | null;
  type: QuestType;
  dimension: Dimension | null;
  xp_reward: number;
  status: QuestStatus;
  completed_at: string | null;
  created_at: string;
  /** Catatan bukti pengerjaan (wajib diisi saat menyelesaikan misi). */
  proof: string | null;
  /** Alamat gambar bukti (opsional), mis. `/uploads/<uuid>.jpg`. */
  proof_image_url: string | null;
  /** Hasil penilaian bukti: `approved` bila diterima Soul Arbiter. */
  proof_verdict: string | null;
  /** Umpan balik Soul Arbiter atas bukti yang dikirim. */
  proof_feedback: string | null;
  /**
   * Berapa hari laporan harian yang dibutuhkan sebelum misi ini boleh
   * diselesaikan. `0` untuk misi harian/spesial (dikerjakan langsung).
   */
  min_laporan: number;
  /** Jumlah laporan harian yang sudah dikirim. */
  jumlah_laporan: number;
  /**
   * Kalimat sanksi yang ditulis AI saat misi dibuat lewat panel — hanya ada
   * pada misi yang pengguna tentukan sendiri jenis dan tenggatnya.
   */
  konsekuensi: string | null;
  /** Tenggat misi mingguan/bulanan dari panel (hari). `null` = bawaan. */
  durasi_hari: number | null;
  /** `true` bila laporan hari ini sudah dikirim (satu laporan per hari). */
  lapor_hari_ini: boolean;
  /** Tanggal laporan terakhir (YYYY-MM-DD), bila sudah pernah melapor. */
  laporan_terakhir?: string;
}

export interface StatHistoryEntry {
  id: string;
  user_id: string;
  dimension: Dimension;
  value: number;
  created_at: string;
}

export interface AuthPayload {
  access_token: string;
  refresh_token: string;
  user: User;
}

export const DIMENSIONS: Dimension[] = ["jiwa", "raga", "harta", "ilmu", "karma"];

export const DIMENSION_LABEL: Record<Dimension, string> = {
  jiwa: "JIWA",
  raga: "RAGA",
  harta: "HARTA",
  ilmu: "ILMU",
  karma: "KARMA",
};

export const DIMENSION_DESC: Record<Dimension, string> = {
  jiwa: "Kesehatan mental, emosi, dan ketenangan batin.",
  raga: "Kesehatan fisik, olahraga, tidur, dan energi tubuh.",
  harta: "Keuangan, tabungan, dan kemandirian ekonomi.",
  ilmu: "Pengetahuan, keterampilan, dan pembelajaran.",
  karma: "Kebaikan, hubungan sosial, dan kontribusi ke sekitar.",
};

export const QUEST_TYPES: { value: QuestType; label: string; hint: string }[] = [
  { value: "daily", label: "Daily", hint: "Misi harian" },
  { value: "weekly", label: "Weekly", hint: "Misi mingguan" },
  { value: "monthly", label: "Monthly", hint: "Misi bulanan" },
  { value: "special", label: "Spesial", hint: "Misi khusus / acara" },
];

export const QUEST_STATUS_LABEL: Record<QuestStatus, string> = {
  active: "Berjalan",
  completed: "Selesai",
  claimed: "Diklaim",
  expired: "Terlewat",
};

// ── Pendamping AI (Fase 3) ────────────────────────────────────────────────

/** Pendamping tunggal Arutha: Soul Arbiter. Mode lama (arbiter/soulguard)
 *  hanya masih diterima server dari klien lama; klien ini selalu mengirim
 *  nilai tunggal ini. */
export type CompanionMode = "soul-arbiter";

/** Satu giliran percakapan yang dikirim ke server. */
export interface ChatTurn {
  role: "user" | "assistant";
  content: string;
}

/** Respons POST /ai/chat. */
export interface ChatReply {
  reply: string;
  mode: CompanionMode;
  provider: string;
  model: string;
  cached: boolean;
  fallback: boolean;
}

/** Satu baris riwayat obrolan (GET /ai/history). */
export interface ChatLog {
  id: string;
  user_id: string;
  mode: string;
  message: string;
  response: string | null;
  created_at: string;
}

/** Respons POST /ai/mental-check. */
export interface MentalCheck {
  reflection: string;
  suggestion: string;
  tone: string;
  provider: string;
  model: string;
  fallback: boolean;
}

/** Penilaian Soul Arbiter atas bukti misi. */
export interface QuestVerdict {
  approved: boolean;
  feedback: string;
  provider: string;
  /** Siapa yang menilai: `ai` atau `bawaan` (mesin AI sedang tidak terjangkau). */
  sumber: string;
}

/** Respons POST /quests/{id}/complete. Hadiahnya langsung terklaim otomatis,
 *  jadi XP/level terbaru ikut dikirim; `reward_pending` hanya terisi bila
 *  pemberian hadiahnya tertunda sesaat dan akan disapu server berikutnya. */
export interface CompleteQuestResult {
  quest: Quest;
  verdict: QuestVerdict;
  user?: { xp: number; level: number };
  zodiac_bonus?: { xp: number; buff: string };
  reward_pending?: boolean;
}

/** Respons POST /quests/refresh (misi buatan AI). */
export interface RefreshQuestsResult {
  quests: Quest[] | null;
  provider: string;
  model: string;
  fallback: boolean;
}


/** Nama pendamping tunggal, dipakai di seluruh antarmuka Pendamping. */
export const NAMA_PENDAMPING = "Soul Arbiter";

/** Pilihan suasana hati untuk cek kondisi emosi. */
export const MOODS = ["Tenang", "Bersemangat", "Biasa saja", "Lelah", "Cemas", "Sedih", "Marah"] as const;

// ── Papan peringkat ───────────────────────────────────────────────────────

/** Kategori papan peringkat: `level` (total XP) atau salah satu dimensi. */
export type LeaderboardCategory = "level" | Dimension;

/** Satu baris papan peringkat. */
export interface LeaderboardEntry {
  peringkat: number;
  id: string;
  nama: string;
  username: string;
  avatar_url?: string;
  level: number;
  xp: number;
  streak: number;
  /** Angka pengurut baris ini: total XP (kategori `level`) atau nilai dimensi. */
  nilai: number;
  /** `true` bila baris ini milik pengguna yang sedang membuka halaman. */
  saya: boolean;
}

/** Respons GET /leaderboard. */
export interface Leaderboard {
  kategori: LeaderboardCategory;
  /** Jumlah peserta yang ikut dihitung (sudah melewati perkenalan). */
  total_peserta: number;
  /** Peringkat pengguna; 0 berarti di luar daftar teratas yang diambil. */
  peringkat_saya: number;
  /**
   * Baris lengkap pengguna bila ia TIDAK ikut pada daftar yang diambil —
   * misalnya ia di peringkat 42 sementara yang diambil 10 besar. `null` bila
   * barisnya memang sudah ada di `baris`.
   */
  saya?: LeaderboardEntry | null;
  baris: LeaderboardEntry[];
}

/** Kategori papan peringkat untuk tab, urut sesuai tampilan. */
export const LEADERBOARD_CATEGORIES: { value: LeaderboardCategory; label: string; hint: string }[] = [
  { value: "level", label: "Level", hint: "Total XP terbanyak" },
  { value: "jiwa", label: "Jiwa", hint: "Kesehatan mental & ketenangan batin" },
  { value: "raga", label: "Raga", hint: "Kesehatan fisik & energi tubuh" },
  { value: "harta", label: "Harta", hint: "Keuangan & kemandirian ekonomi" },
  { value: "ilmu", label: "Ilmu", hint: "Pengetahuan & keterampilan" },
  { value: "karma", label: "Karma", hint: "Kebaikan & kontribusi sosial" },
];

/**
 * Warna tiap kategori papan peringkat.
 *
 * Enam pilihan ini dulu semuanya abu-abu dan baru berwarna setelah diklik,
 * sehingga harus dibaca satu per satu. Sekarang setiap kategori punya warnanya
 * sendiri sejak awal: emas untuk Level, lalu lima warna dimensi yang sudah
 * dipakai di seluruh Arutha. Warnanya disebar merata pada roda warna, jadi
 * tidak ada dua pilihan yang tampak kembar.
 */
export const LEADERBOARD_CATEGORY_TONE: Record<
  LeaderboardCategory,
  { tab: string; teks: string; titik: string }
> = {
  level: { tab: "border-arcana/60 bg-arcana/15 text-white", teks: "text-arcana", titik: "bg-arcana" },
  jiwa: { tab: "border-jiwa/60 bg-jiwa/15 text-white", teks: "text-jiwa", titik: "bg-jiwa" },
  raga: { tab: "border-raga/60 bg-raga/15 text-white", teks: "text-raga", titik: "bg-raga" },
  harta: { tab: "border-harta/60 bg-harta/15 text-white", teks: "text-harta", titik: "bg-harta" },
  ilmu: { tab: "border-ilmu/60 bg-ilmu/15 text-white", teks: "text-ilmu", titik: "bg-ilmu" },
  karma: { tab: "border-karma/60 bg-karma/15 text-white", teks: "text-karma", titik: "bg-karma" },
};

/** Mode tampilan papan peringkat. */
export type LeaderboardMode = "top10" | "seratus";

/**
 * Dua cara melihat papan peringkat.
 *
 * `top10` adalah tampilan bawaan: sepuluh teratas PLUS baris posisi sendiri
 * yang selalu disematkan di bawah, jadi pengguna tahu posisinya tanpa
 * menggulir. `seratus` membuka daftar 1–100 untuk melihat papan secara
 * keseluruhan.
 */
export const LEADERBOARD_MODES: {
  value: LeaderboardMode;
  label: string;
  batas: number;
  hint: string;
}[] = [
  {
    value: "top10",
    label: "10 Besar",
    batas: 10,
    hint: "Sepuluh teratas, ditambah posisimu sendiri",
  },
  { value: "seratus", label: "1–100", batas: 100, hint: "Seratus peserta teratas" },
];

/** Label angka pengurut pada satu kategori (untuk kolom nilai). */
export const LEADERBOARD_VALUE_LABEL: Record<LeaderboardCategory, string> = {
  level: "XP",
  jiwa: "Jiwa",
  raga: "Raga",
  harta: "Harta",
  ilmu: "Ilmu",
  karma: "Karma",
};

// ── Kotak surat ───────────────────────────────────────────────────────────

/** Asal surat: dari sistem Arutha atau dari admin. */
export type MailKind = "sistem" | "admin";

/** Satu surat di kotak surat. */
export interface Mail {
  id: string;
  judul: string;
  isi: string;
  jenis: MailKind;
  /** `true` bila surat sudah pernah dibuka. */
  dibaca: boolean;
  /** Waktu surat dikirim (ISO). */
  dibuat: string;
}

/** Respons GET /mail. */
export interface Mailbox {
  /** Jumlah surat yang belum dibaca. */
  belum_dibaca: number;
  jumlah: number;
  surat: Mail[];
}

/** Keterangan singkat tiap jenis surat (untuk label di daftar). */
export const MAIL_KIND_LABEL: Record<MailKind, string> = {
  sistem: "Sistem",
  admin: "Admin",
};

// ── Codex & tarot ─────────────────────────────────────────────────────────

/** Satu kartu Major Arcana. */
export interface TarotCard {
  id: string;
  name: string;
  meaning: string;
  image: string;
}

/**
 * Satu kartu di dalam bacaan tiga kartu, beserta posisinya.
 *
 * `posisi` dikirim server (lihat `content.PosisiTarot` di backend) supaya nama
 * posisinya hanya ada di satu tempat, bukan ditulis ulang di web.
 */
export interface BacaanTarot {
  /** "Masa lalu", "Kini", atau "Masa depan". */
  posisi: string;
  kartu: TarotCard;
}

/**
 * Bacaan tarot hari ini — tiga kartu, sama sepanjang hari, berganti esok hari.
 *
 * Satu nomor undian disimpan server untuk hari itu, dan ketiga kartunya
 * diturunkan darinya, jadi bacaannya tidak pernah berubah walau halaman dibuka
 * berkali-kali.
 */
export interface TarotHariIni {
  /** Tanggal menurut zona waktu Arutha (YYYY-MM-DD). */
  tanggal: string;
  /**
   * `false` selama pengguna belum membuka bacaannya hari ini. Selama itu isi
   * kartunya tidak ikut dikirim server, jadi tidak ada cara mengetahuinya
   * tanpa memilih kartunya.
   */
  terbuka: boolean;
  /**
   * Ketiga kartu bacaan, berurutan sesuai posisinya. Hanya ada setelah
   * bacaannya dibuka.
   */
  bacaan?: BacaanTarot[];
}

/** Satu bakat di Codex. */
export interface Talent {
  id: string;
  name: string;
  desc: string;
  rarity: string;
  /**
   * Bonus XP. Sebuah bakat memberi SALAH SATU dari `xpBoost` / `statBoost`,
   * tidak keduanya — karena itu keduanya opsional.
   */
  xpBoost?: {
    condition: string;
    value: number;
  };
  /** Bonus laju satu dimensi (JIWA/RAGA/HARTA/ILMU/KARMA). */
  statBoost?: {
    stat: string;
    value: number;
  };
}

/** Peluang satu tingkat kelangkaan pada undian bakat. */
export interface TalentOdds {
  rarity: string;
  persen: number;
  /** Berapa bakat yang ada di tingkat ini. */
  jumlah: number;
}

/** Satu kartu undian bakat yang menunggu keputusan. */
export interface TalentCard {
  /** Nomor kartu di undian ini (1–3); dipakai saat menukar dan memilih. */
  slot: number;
  bakat: Talent;
  /** Sudah berapa kali kartu ini ditukar. */
  tukar: number;
  /** Kartu ini masih boleh ditukar sekali lagi. */
  boleh_tukar: boolean;
}

/** Keadaan undian bakat seorang pengguna. */
export interface TalentState {
  /** Batas bakat yang boleh dimiliki sekaligus. */
  batas: number;
  jatah: {
    /** Undian yang didapat setiap naik level. */
    per_level: number;
    total: number;
    terpakai: number;
    sisa: number;
  };
  /** Undian yang sedang berjalan; null bila tidak ada jatah tersisa. */
  sesi: {
    level: number;
    /** Kartu undian level ini sudah terbuka dan menunggu keputusan. */
    terbuka: boolean;
    /** Berapa kartu pada undian ini yang masih boleh ditukar. */
    sisa_tukar: number;
  } | null;
  /**
   * Sisa reroll gratis: mengganti KETIGA kartu sekaligus, sekali seumur akun.
   * Hadiah setelah mendaftar — tidak hangus, dan tidak memakai jatah undian.
   */
  reroll: number;
  /** Kartu yang menunggu keputusan; null bila undiannya belum dibuka. */
  kartu: TalentCard[] | null;
  /** Bakat yang sudah dimiliki, terurut dari yang paling langka. */
  dimiliki: Talent[];
  bobot: TalentOdds[];
}

/** Satu kartu penjelasan di Codex (dimensi, aturan, benda mistis, pencapaian). */
export interface CodexEntry {
  id?: string;
  title?: string;
  name?: string;
  desc?: string;
  examples?: string;
  /** Penjelasan sehari-hari: apa gunanya hal ini untuk pengguna. */
  arti?: string;
  iconKey?: string;
  rarity?: string;
  color?: string;
  bg?: string;
  border?: string;
}

/** Angka pokok untuk dasbor admin (GET /admin/ringkasan). */
export interface RingkasanAdmin {
  total_pengguna: number;
  aktif_7_hari: number;
  baru_7_hari: number;
  jumlah_admin: number;
  sudah_perkenalan: number;
  total_misi: number;
  misi_berjalan: number;
  misi_selesai: number;
  misi_diklaim: number;
  misi_terlewat: number;
  total_laporan: number;
  surat_belum_dibaca: number;
  tarot_dibuka: number;
  ganti_nama: number;
  rata_level: number;
  /** Pengajuan misi spesial yang belum diputus admin. */
  menunggu_tinjauan: number;
}

/** Satu baris tabel pengguna di dasbor admin. */
export interface PenggunaAdmin {
  id: string;
  username: string;
  nama: string;
  email?: string;
  role: string;
  level: number;
  xp: number;
  streak: number;
  /** Tanggal terakhir aktif (YYYY-MM-DD), kosong bila belum pernah. */
  terakhir_aktif: string;
  dibuat: string;
  sudah_perkenalan: boolean;
  jiwa: number;
  raga: number;
  harta: number;
  ilmu: number;
  karma: number;
  /** Hanya ada pada jawaban GET /admin/pengguna/:id. */
  jumlah_bakat?: number;
  jumlah_misi?: number;
  jumlah_surat?: number;
}

/** Respons GET /admin/ringkasan — khusus admin. */
export interface AdminDashboard {
  ringkasan: RingkasanAdmin;
  pengguna: PenggunaAdmin[];
  batas: number;
}

/**
 * Kewajiban bukti foto pada misi spesial — dipilih admin per misi:
 *
 * - `wajib` — pengajuan harus melampirkan foto; tanpa foto tidak bisa kirim.
 * - `opsional` — foto boleh dilampirkan, boleh tidak (bawaan misi lama).
 * - `tidak_perlu` — unggahan foto disembunyikan; cukup bukti tulisan.
 *
 * Aturannya ditegakkan server saat pengajuan masuk; antarmuka hanya
 * mencerminkannya supaya pengguna tidak mengirim pengajuan yang pasti
 * ditolak. Keputusan akhir tetap persetujuan admin, bukan AI.
 */
export type KewajibanFoto = "wajib" | "opsional" | "tidak_perlu";

/** Pilihan kewajiban foto untuk panel admin dan label untuk pengguna. */
export const KEWAJIBAN_FOTO: {
  nilai: KewajibanFoto;
  labelAdmin: string;
  keteranganAdmin: string;
  labelPengguna: string;
}[] = [
  {
    nilai: "wajib",
    labelAdmin: "Foto wajib",
    keteranganAdmin: "Pengguna harus melampirkan foto bukti sebelum bisa mengirim.",
    labelPengguna: "bukti foto wajib",
  },
  {
    nilai: "opsional",
    labelAdmin: "Foto opsional",
    keteranganAdmin: "Pengguna boleh melampirkan foto, boleh juga hanya tulisan.",
    labelPengguna: "bukti foto opsional",
  },
  {
    nilai: "tidak_perlu",
    labelAdmin: "Tanpa foto",
    keteranganAdmin: "Unggahan foto disembunyikan; cukup bukti tulisan.",
    labelPengguna: "tanpa bukti foto",
  },
];

/**
 * Baca kewajiban foto dari jawaban server secara defensif. Misi lama yang
 * belum punya field ini (atau nilainya tidak dikenal) dianggap `opsional` —
 * perilaku sebelum pilihan ini ada — bukan tiba-tiba mewajibkan foto.
 */
export function normalisasiKewajibanFoto(
  nilai: string | null | undefined,
): KewajibanFoto {
  const bersih = (nilai ?? "").trim().toLowerCase().replace(/[\s-]+/g, "_");
  if (bersih === "wajib" || bersih === "required") return "wajib";
  if (
    bersih === "tidak_perlu" ||
    bersih === "tanpa_foto" ||
    bersih === "tidak" ||
    bersih === "none"
  ) {
    return "tidak_perlu";
  }
  return "opsional";
}

/** Isi formulir misi spesial — dipakai untuk membuat dan menyunting. */
export interface AdminMisiBody {
  judul: string;
  deskripsi: string;
  dimension: string;
  xp_reward: number;
  min_level: number;
  aktif: boolean;
  kewajiban_foto: KewajibanFoto;
}

/** Satu misi spesial yang dibuat admin. */
export interface AdminMisiSpesial {
  id: string;
  judul: string;
  deskripsi: string;
  /** jiwa/raga/harta/ilmu/karma, kosong bila misi tidak menaikkan dimensi. */
  dimension: string;
  xp_reward: number;
  min_level: number;
  aktif: boolean;
  /** Kewajiban bukti foto; kosong pada misi lama = `opsional`. */
  kewajiban_foto?: KewajibanFoto | string;
  dibuat: string | null;
  menunggu: number;
  disetujui: number;
}

/**
 * Satu pengajuan misi spesial di antrean tinjauan.
 *
 * `status` bernilai pending/approved/rejected. Selama masih `pending`, keputusan
 * belum ada — dan hanya admin yang bisa mengubahnya.
 */
export interface AdminPengajuan {
  id: string;
  status: string;
  bukti: string;
  /** Alamat foto bukti bila pengguna melampirkannya (mis. `/uploads/…`). */
  bukti_foto_url?: string;
  foto_bukti?: string;
  /** Alias defensif nama field foto bukti dari server. */
  proof_image_url?: string;
  /** Kewajiban foto misi ini saat pengajuan masuk, bila server mengirimnya. */
  kewajiban_foto?: KewajibanFoto | string;
  dikirim: string | null;
  diputus: string | null;
  catatan_admin: string;
  xp_awarded: number;
  user_id: string;
  username: string;
  nama: string;
  level_pengguna: number;
  misi_id: string;
  judul_misi: string;
  hadiah_misi: number;
}

/** Satu baris jejak tindakan admin. */
export interface AdminTindakan {
  id: string;
  aksi: string;
  detail: Record<string, unknown>;
  waktu: string | null;
  pelaku: string;
  sasaran: string;
}

/** Respons GET /admin/pengguna?cari=… */
export interface AdminCariPengguna {
  pengguna: PenggunaAdmin[];
  cari: string;
  batas: number;
}

/** Respons GET /admin/misi-spesial */
export interface AdminDaftarMisi {
  misi: AdminMisiSpesial[];
}

/** Respons GET /admin/pengajuan */
export interface AdminDaftarPengajuan {
  pengajuan: AdminPengajuan[];
  saring: string;
}

/** Respons GET /admin/riwayat */
export interface AdminDaftarTindakan {
  riwayat: AdminTindakan[];
}

/** Respons POST /admin/pengguna/:id/xp */
export interface AdminHasilXP {
  xp: number;
  level: number;
  naik_level: boolean;
  turun: boolean;
}

/**
 * Misi spesial seperti yang dilihat pengguna (GET /misi-spesial).
 *
 * Kontrak yang diharapkan antarmuka: server mengirim SEMUA misi spesial yang
 * aktif, termasuk yang syarat levelnya belum terpenuhi pengguna — misi seperti
 * itu tampil terkunci di tab Spesial, bukan disembunyikan. Keadaan terkunci
 * diturunkan antarmuka dari `min_level` dibanding level pengguna (`GET /me`);
 * field opsional di bawah hanya dihormati bila server kelak mengirimnya,
 * supaya antarmuka tidak bergantung pada satu bentuk jawaban saja.
 */
export interface MisiSpesialPengguna {
  id: string;
  judul: string;
  deskripsi: string;
  dimension: string;
  xp_reward: number;
  min_level: number;
  /** Kewajiban bukti foto misi ini; kosong pada misi lama = `opsional`. */
  kewajiban_foto?: KewajibanFoto | string;
  /** `""` belum diajukan · `pending` menunggu persetujuan admin · `approved` · `rejected`. */
  status_pengajuan: string;
  catatan_admin: string;
  diajukan_pada: string | null;
  /** Opsional dari server: `true` bila syarat level belum terpenuhi. */
  terkunci?: boolean;
  /** Opsional dari server: `false` bila syarat level belum terpenuhi. */
  memenuhi_level?: boolean;
  /** Opsional dari server: level pengguna saat daftar ini dibuat. */
  level_pengguna?: number;
  /** Opsional dari server: misi nonaktif tidak ditampilkan ke pengguna. */
  aktif?: boolean;
}

/** Respons GET /misi-spesial */
export interface DaftarMisiSpesialPengguna {
  misi: MisiSpesialPengguna[];
}

/** Respons GET /codex — seluruh data dunia Arutha, tidak digandakan di klien. */
export interface Codex {
  /** Langkah singkat memakai halaman Codex. */
  cara_pakai: string[];
  /** Arti istilah yang sering muncul di Arutha. */
  glosarium: CodexEntry[];
  zodiacs: Zodiac[];
  archetypes: Archetype[];
  talents: Talent[];
  tarot: TarotCard[];
  dimensions: CodexEntry[];
  rules: CodexEntry[];
  mystic_items: CodexEntry[];
  achievements: CodexEntry[];
}

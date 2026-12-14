/**
 * Waktu Arutha selalu Asia/Jakarta (WIB), di server maupun di klien.
 *
 * Backend sudah menetapkan batas hari misi pada tengah malam WIB, jadi
 * tampilan mengikuti zona yang sama. Ini juga menutup hydration mismatch:
 * render server berjalan di UTC (Vercel) sedangkan peramban pengguna di WIB,
 * sehingga sapaan yang dihitung dari jam lokal berbeda antara keduanya
 * ("Selamat pagi" dari server, "Selamat siang" dari klien) dan React
 * melempar error #418. Dengan zona yang ditulis tetap, teks yang dirender
 * server dan klien selalu sama.
 */
export const ZONA_WAKTU = "Asia/Jakarta";

const SEHARI_MS = 86_400_000;

/** Jam (0-23) di Jakarta pada saat `sekarang`. */
export function jamJakarta(sekarang: Date = new Date()): number {
  const jam = new Intl.DateTimeFormat("en-GB", {
    hour: "2-digit",
    hourCycle: "h23",
    timeZone: ZONA_WAKTU,
  }).format(sekarang);
  return Number(jam) % 24;
}

/** Sapaan menurut jam Jakarta. */
export function sapaanJakarta(sekarang: Date = new Date()): string {
  const jam = jamJakarta(sekarang);
  if (jam < 11) return "Selamat pagi";
  if (jam < 15) return "Selamat siang";
  if (jam < 19) return "Selamat sore";
  return "Selamat malam";
}

/** Nama hari dan tanggal hari ini menurut Jakarta. */
export function tanggalHariIniJakarta(sekarang: Date = new Date()) {
  return {
    hari: new Intl.DateTimeFormat("id-ID", {
      weekday: "long",
      timeZone: ZONA_WAKTU,
    }).format(sekarang),
    tanggal: new Intl.DateTimeFormat("id-ID", {
      day: "numeric",
      month: "long",
      year: "numeric",
      timeZone: ZONA_WAKTU,
    }).format(sekarang),
  };
}

/**
 * Kunci hari kalender Jakarta, mis. "2026-12-14". Dipakai mengelompokkan
 * riwayat/surat per hari; kunci yang sama di server dan klien.
 */
export function kunciHariJakarta(waktu: Date | string): string {
  const tanggal = typeof waktu === "string" ? new Date(waktu) : waktu;
  if (Number.isNaN(tanggal.getTime())) return "tanpa-tanggal";
  const bagian = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone: ZONA_WAKTU,
  }).formatToParts(tanggal);
  const ambil = (tipe: string) => bagian.find((b) => b.type === tipe)?.value ?? "";
  return `${ambil("year")}-${ambil("month")}-${ambil("day")}`;
}

/** Kunci hari Jakarta `geserHari` hari dari hari ini (negatif = ke belakang). */
export function kunciHariJakartaGeser(geserHari: number, sekarang: Date = new Date()): string {
  return kunciHariJakarta(new Date(sekarang.getTime() + geserHari * SEHARI_MS));
}

/**
 * Selisih hari kalender Jakarta antara `waktu` dan hari ini:
 * 0 = hari ini, 1 = kemarin, negatif = masa depan.
 */
export function selisihHariJakarta(waktu: Date | string, sekarang: Date = new Date()): number {
  const kunci = kunciHariJakarta(waktu);
  if (kunci === "tanpa-tanggal") return Number.NaN;
  const keZaman = (k: string) => {
    const [tahun, bulan, hari] = k.split("-").map(Number);
    return Date.UTC(tahun, bulan - 1, hari);
  };
  return Math.round((keZaman(kunciHariJakarta(sekarang)) - keZaman(kunci)) / SEHARI_MS);
}

/** Format tanggal di zona Jakarta, mis. "14 Des 2026". */
export function formatTanggalJakarta(
  waktu: Date,
  pilihan: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" },
): string {
  return new Intl.DateTimeFormat("id-ID", { ...pilihan, timeZone: ZONA_WAKTU }).format(waktu);
}

/**
 * Alat bantu gambar untuk berkas yang diunggah pengguna.
 *
 * Setiap gambar yang dipilih pengguna (foto profil maupun bukti misi) diubah ke
 * WebP sebelum meninggalkan peramban, dan hasilnya DIJAMIN di bawah batas
 * bucket penyimpanan (3 MB): mutu diturunkan bertahap, lalu dimensinya, sampai
 * target ukuran tercapai. Berkas asli yang besar tidak pernah dikirim apa
 * adanya — bila peramban tidak sanggup menyandi WebP, gambar dikompres ke JPEG
 * dengan penurunan yang sama, dan bila tetap tidak bisa di bawah batas,
 * pengguna diberi pesan yang jelas sebelum unggahan dimulai.
 *
 * Pengubahan dikerjakan di peramban, bukan di server, karena server Go Arutha
 * tidak punya penyandi WebP (butuh pustaka C libwebp) sedangkan peramban sudah
 * membawa penyandinya sejak lama.
 */

import { NATIVE, NATIVE_API_URL } from "./platform";

/**
 * Alamat gambar unggahan yang bisa dipakai peramban.
 *
 * Gambar tidak disajikan sebagai berkas publik — backend memeriksa sesi lebih
 * dulu. Di web karena itu harus lewat proksi `/api/...` supaya cookie sesinya
 * ikut terkirim; di Android backend diakses langsung.
 */
export function alamatGambar(path: string) {
  return NATIVE ? `${NATIVE_API_URL}${path}` : `/api${path}`;
}

/** Jenis unggahan menentukan seberapa besar gambar perlu disimpan. */
export type JenisUnggahan = "bukti" | "profil";

/**
 * Sisi terpanjang gambar setelah diperkecil, dalam piksel. Bukti misi butuh
 * keterbacaan untuk dinilai, jadi 1600; foto profil tampil kecil, 800 cukup
 * tajam bahkan di layar retina.
 */
const SISI_MAKS: Record<JenisUnggahan, number> = { bukti: 1600, profil: 800 };

/**
 * Target ukuran hasil kompresi. Bucket penyimpanan membatasi berkas 3 MB,
 * jadi targetnya diberi margin aman di 2,5 MB.
 */
const TARGET_MAKS = 2.5 * 1024 * 1024;

/** Mutu awal pada skala 0–1. 0,82 sudah menyusut jauh tanpa beda yang terlihat. */
const MUTU_AWAL = 0.82;

/** Perkecil nisbah sisi supaya sisi terpanjangnya tidak melewati batas. */
function hitungUkuran(lebar: number, tinggi: number, sisiMaks: number) {
  const terpanjang = Math.max(lebar, tinggi);
  if (terpanjang <= sisiMaks) return { lebar, tinggi };

  const skala = sisiMaks / terpanjang;
  return { lebar: Math.max(1, Math.round(lebar * skala)), tinggi: Math.max(1, Math.round(tinggi * skala)) };
}

/**
 * Muat berkas gambar menjadi sesuatu yang bisa digambar ke kanvas.
 *
 * Orientasi EXIF foto kamera dipertahankan: createImageBitmap diminta
 * menerapkan orientasinya, dan jalur <img> memang menerapkannya sendiri di
 * peramban modern — foto potret tidak terbalik jadi lanskap.
 */
async function muatGambar(file: File): Promise<ImageBitmap | HTMLImageElement> {
  if (typeof createImageBitmap === "function") {
    try {
      return await createImageBitmap(file, { imageOrientation: "from-image" });
    } catch {
      try {
        return await createImageBitmap(file);
      } catch {
        // Sebagian peramban menolak createImageBitmap untuk berkas tertentu;
        // jalur <img> di bawah selalu bisa dipakai.
      }
    }
  }

  const alamat = URL.createObjectURL(file);
  try {
    const gambar = new Image();
    await new Promise<void>((selesai, gagal) => {
      gambar.onload = () => selesai();
      gambar.onerror = () => gagal(new Error("gambar tidak bisa dibaca"));
      gambar.src = alamat;
    });
    return gambar;
  } finally {
    URL.revokeObjectURL(alamat);
  }
}

/** Nama berkas dengan ekstensi sesuai format hasil kompresi. */
function namaHasil(nama: string, ekstensi: string) {
  const titik = nama.lastIndexOf(".");
  const pokok = titik > 0 ? nama.slice(0, titik) : nama;
  return `${pokok || "gambar"}${ekstensi}`;
}

/** Sandi satu kanvas ke format tertentu; null bila peramban menolaknya. */
function sandi(kanvas: HTMLCanvasElement, tipe: string, mutu: number) {
  return new Promise<Blob | null>((selesai) => kanvas.toBlob(selesai, tipe, mutu));
}

/**
 * Kompres berkas gambar ke WebP (atau JPEG bila WebP tidak sanggup) sampai
 * ukurannya di bawah TARGET_MAKS.
 *
 * Urutan penurunannya: mutu dulu (0,82 → 0,4) pada dimensi awal, baru dimensi
 * diperkecil bertahap sambil mutu dinaikkan lagi secukupnya — foto bising yang
 * tidak mau kecil di mutu rendah biasanya menyusut jauh lebih baik lewat
 * dimensi. Hasil terkecil yang pernah dicoba tetap disimpan sebagai cadangan.
 *
 * Melempar Error berbahasa jelas bila gambar tidak terbaca atau tidak bisa
 * dikompres di bawah batas; pemanggil menampilkannya ke pengguna. Satu-satunya
 * jalan berkas asli diteruskan adalah bila ia memang sudah di bawah target dan
 * formatnya diterima server (JPG/PNG/WebP) tetapi kanvasnya yang gagal.
 */
export async function keWebp(file: File, jenis: JenisUnggahan = "bukti"): Promise<File> {
  const formatDiterima = ["image/jpeg", "image/png", "image/webp"].includes(file.type);
  if (typeof document === "undefined") {
    if (formatDiterima && file.size <= TARGET_MAKS) return file;
    throw new Error("Gambar tidak bisa dikompres di perangkat ini. Coba gambar yang lebih kecil.");
  }

  let sumber: ImageBitmap | HTMLImageElement;
  try {
    sumber = await muatGambar(file);
  } catch {
    if (formatDiterima && file.size <= TARGET_MAKS) return file;
    throw new Error("Gambar tidak bisa dibaca. Coba pilih gambar JPG, PNG, atau WebP lain.");
  }

  try {
    const awal = hitungUkuran(sumber.width, sumber.height, SISI_MAKS[jenis]);

    // WebP pilihan utama; peramban lama yang mengembalikan PNG walau diminta
    // WebP dialihkan ke JPEG untuk seluruh percobaan berikutnya.
    let format = "image/webp";
    let terkecil: Blob | null = null;

    const skalaDimensi = [1, 0.85, 0.7, 0.55, 0.42, 0.32, 0.24];
    for (const skala of skalaDimensi) {
      const lebar = Math.max(1, Math.round(awal.lebar * skala));
      const tinggi = Math.max(1, Math.round(awal.tinggi * skala));

      const kanvas = document.createElement("canvas");
      kanvas.width = lebar;
      kanvas.height = tinggi;
      const konteks = kanvas.getContext("2d");
      if (!konteks) break;
      // Latar putih dulu: PNG dengan bagian tembus pandang akan jadi hitam
      // kalau disimpan tanpa kanal alfa.
      konteks.fillStyle = "#ffffff";
      konteks.fillRect(0, 0, lebar, tinggi);
      konteks.drawImage(sumber, 0, 0, lebar, tinggi);

      const mutuBertahap = skala === 1 ? [MUTU_AWAL, 0.72, 0.62, 0.5, 0.4] : [0.72, 0.58, 0.45];
      for (const mutu of mutuBertahap) {
        let blob = await sandi(kanvas, format, mutu);
        if (blob && blob.type !== format) {
          // Peramban tidak sanggup format ini (biasanya WebP di peramban
          // lama): beralih ke JPEG dan ulangi percobaan yang sama.
          format = "image/jpeg";
          blob = await sandi(kanvas, format, mutu);
        }
        if (!blob || blob.type !== format) continue;
        if (!terkecil || blob.size < terkecil.size) terkecil = blob;
        if (blob.size <= TARGET_MAKS) {
          const ekstensi = format === "image/webp" ? ".webp" : ".jpg";
          return new File([blob], namaHasil(file.name, ekstensi), { type: format });
        }
      }
    }

    if (terkecil && terkecil.size <= TARGET_MAKS) {
      const ekstensi = terkecil.type === "image/webp" ? ".webp" : ".jpg";
      return new File([terkecil], namaHasil(file.name, ekstensi), { type: terkecil.type });
    }
    if (formatDiterima && file.size <= TARGET_MAKS) return file;
    throw new Error(
      "Gambar terlalu besar dan tidak bisa dikompres di bawah 2,5 MB di perangkat ini. Coba gambar lain yang lebih kecil.",
    );
  } finally {
    if ("close" in sumber) sumber.close();
  }
}

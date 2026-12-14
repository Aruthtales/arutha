/**
 * Masuk dengan Google di dalam APK.
 *
 * Google menolak alur OAuth di dalam WebView, jadi di Android jalurnya harus
 * native: plugin ini memanggil Credential Manager milik sistem (lembar akun
 * Google asli), lalu memberi kita ID token yang sama seperti tombol Google di
 * web. Server Go tidak tahu bedanya — ia memverifikasi token itu ke Google
 * dengan client ID web, jadi tidak ada yang perlu diubah di backend.
 *
 * Yang perlu ada di Google Cloud Console hanya client Android (package
 * `id.arutha.app` + SHA-1 keystore penandatanganan), bukan nilai yang ditulis
 * di sini. Tanpa client Android itu, Credential Manager menolak permintaan
 * dan plugin melaporkannya seolah pengguna membatalkan ("activity is
 * cancelled by the user") — pesan yang sama dengan pembatalan sungguhan,
 * jadi keduanya tidak bisa dibedakan dari sisi aplikasi. Karena itu pesan
 * untuk pengguna menyebut kedua kemungkinan itu dengan jujur, bukan
 * menuduh pengguna membatalkan.
 *
 * Plugin dimuat dinamis supaya bundel web tidak ikut menyeret kode Android.
 */

const CLIENT_ID = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID ?? "";

let siap: Promise<void> | null = null;
let sedangMasuk = false;

/** Terjemahkan galat plugin menjadi pesan Bahasa Indonesia yang bisa ditindaklanjuti. */
function pesanGalat(galat: unknown): Error {
  const mentah = galat instanceof Error ? galat.message : String(galat ?? "");
  const teks = mentah.toLowerCase();

  // Konfigurasi Google Cloud belum beres: package/SHA-1 belum terdaftar
  // sebagai client Android, atau client-nya beda proyek dengan client web.
  if (
    teks.includes("28444") ||
    teks.includes("developer console") ||
    teks.includes("not set up correctly") ||
    teks.includes("invalid_client") ||
    teks.includes("client id")
  ) {
    return new Error(
      "Masuk dengan Google belum bisa dipakai di aplikasi ini. Coba masuk dengan email dulu, ya.",
    );
  }

  // Tidak ada akun Google di perangkat.
  if (
    teks.includes("no credential") ||
    teks.includes("nocredential") ||
    teks.includes("cannot find a matching credential") ||
    teks.includes("no google account")
  ) {
    return new Error(
      "Tidak ada akun Google di perangkat ini. Tambahkan akun Google di pengaturan HP, atau masuk dengan email.",
    );
  }

  // Dibatalkan pengguna — atau SHA-1 belum terdaftar, yang dilaporkan
  // Credential Manager dengan pesan yang sama persis. Sebut keduanya.
  if (teks.includes("cancel")) {
    return new Error(
      "Masuk dengan Google dibatalkan. Kalau kamu tidak menutup pemilih akunnya, aplikasi ini mungkin belum terdaftar di Google — coba masuk dengan email dulu.",
    );
  }

  if (teks.includes("network") || teks.includes("timeout") || teks.includes("unavailable")) {
    return new Error("Google tidak bisa dihubungi. Periksa koneksimu, lalu coba lagi.");
  }

  return new Error("Gagal masuk dengan Google. Coba lagi, atau masuk dengan email.");
}

export async function masukGoogleNative(): Promise<string> {
  if (!CLIENT_ID) {
    throw new Error("Masuk dengan Google belum disiapkan. Coba masuk dengan email dulu, ya.");
  }
  // Ketukan kedua saat pemilih akun masih terbuka membatalkan permintaan
  // pertama di Credential Manager dan terlihat seperti pengguna membatalkan.
  if (sedangMasuk) {
    throw new Error("Pemilih akun Google masih terbuka. Selesaikan atau tutup dulu, ya.");
  }
  sedangMasuk = true;

  try {
    const { SocialLogin } = await import("@capgo/capacitor-social-login");

    siap ??= SocialLogin.initialize({ google: { webClientId: CLIENT_ID } });
    try {
      await siap;
    } catch (galat) {
      siap = null; // biarkan dicoba lagi, jangan simpan kegagalan selamanya
      throw galat;
    }

    // Tanpa `scopes`: plugin sudah meminta email, profile, dan openid secara
    // bawaan. Menyebut scopes sendiri menuntut MainActivity diubah menjadi
    // `ModifiedMainActivityForSocialLoginPlugin`, dan itu tidak kita perlukan.
    const { result } = await SocialLogin.login({ provider: "google", options: {} });

    const idToken = result.responseType === "online" ? result.idToken : null;
    if (!idToken) throw new Error("Google tidak mengirim ID token. Coba lagi, ya.");

    return idToken;
  } catch (galat) {
    // Pesan yang sudah Bahasa Indonesia dari fungsi ini diteruskan apa adanya;
    // galat mentah plugin diterjemahkan.
    if (
      galat instanceof Error &&
      /^(Masuk dengan Google|Tidak ada akun|Google tidak|Pemilih akun|Gagal masuk)/.test(
        galat.message,
      )
    ) {
      throw galat;
    }
    throw pesanGalat(galat);
  } finally {
    sedangMasuk = false;
  }
}

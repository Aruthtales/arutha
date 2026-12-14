# Penandatanganan Android & login Google native

Login Google di APK memakai Credential Manager. Google hanya menerima
aplikasi yang **package name + SHA-1 sertifikat penandatanganan**-nya
terdaftar sebagai client OAuth **Android** di proyek Google Cloud yang sama
dengan client ID web yang dipakai aplikasi (`NEXT_PUBLIC_GOOGLE_CLIENT_ID`).

APK yang dibangun GitHub Actions tanpa keystore tetap memakai keystore debug
bawaan runner, yang dibuat acak tiap run. SHA-1-nya berubah-ubah, jadi tidak
bisa didaftarkan sekali untuk selamanya — dan kegagalannya dilaporkan plugin
sebagai "activity is cancelled by the user", seolah pengguna membatalkan.

Jalan yang benar: satu keystore tetap milik pemilik, disimpan sebagai secret
GitHub Actions. Keystore dan kata sandinya **tidak pernah** masuk repo atau
chat.

## Sekali saja, oleh pemilik

### 1. Buat keystore (di laptop sendiri)

```bash
keytool -genkeypair -v -keystore arutha-release.keystore -alias arutha \
  -keyalg RSA -keysize 2048 -validity 10000
```

Simpan berkas ini dan kata sandinya di tempat aman (pengelola kata sandi).
Kalau hilang, aplikasi yang sudah terpasang tidak bisa diperbarui dengan
tanda tangan yang sama.

### 2. Ambil SHA-1-nya

```bash
keytool -list -v -keystore arutha-release.keystore -alias arutha
```

Salin baris `SHA1:`. SHA-1 bukan rahasia, aman dibagikan.

### 3. Daftarkan client OAuth Android di Google Cloud Console

1. Buka proyek Google Cloud yang sama dengan client ID web Arutha.
2. **APIs & Services → Credentials → Create credentials → OAuth client ID**.
3. Application type: **Android**.
4. Package name: `id.arutha.app`.
5. SHA-1 certificate fingerprint: SHA-1 dari langkah 2.
6. Buat. Tidak ada nilai yang perlu disalin ke kode — Google mencocokkan
   package + SHA-1 aplikasi yang terpasang dengan pendaftaran ini.

### 4. Masukkan keystore sebagai secret GitHub

Repo `Aruthtales/arutha` → **Settings → Secrets and variables → Actions →
New repository secret**, buat empat secret:

| Nama | Isi |
|---|---|
| `ANDROID_KEYSTORE_BASE64` | hasil `base64 -w0 arutha-release.keystore` |
| `ANDROID_KEYSTORE_PASSWORD` | kata sandi keystore |
| `ANDROID_KEY_ALIAS` | `arutha` |
| `ANDROID_KEY_PASSWORD` | kata sandi kunci (boleh sama dengan kata sandi keystore) |

Workflow `.github/workflows/android-apk.yml` mendekode secret itu ke berkas
sementara di runner, mengekspor `ANDROID_KEYSTORE_PATH` dan kawan-kawannya,
dan `web/android/app/build.gradle` memakainya untuk menandatangani APK uji
maupun rilis. Tanpa secret, build tetap jalan dengan keystore debug runner
(login Google native tidak akan bisa).

## Catatan

- Pertama kali beralih dari APK debug runner ke APK bertanda tangan tetap,
  Android menolak memasang di atas aplikasi lama karena tanda tangannya
  beda. **Uninstall dulu** aplikasi lama di HP, baru pasang yang baru.
- Setiap keystore baru (mis. kunci Play App Signing bila nanti rilis lewat
  Play Store) butuh client Android sendiri dengan SHA-1-nya.

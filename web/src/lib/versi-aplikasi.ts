/**
 * Versi aplikasi Arutha yang terpasang di perangkat.
 *
 * SINKRON MANUAL dengan `web/android/app/build.gradle`:
 * - `VERSI_APLIKASI`  = `versionName`
 * - `KODE_VERSI_APLIKASI` = `versionCode`
 *
 * Keduanya harus selalu dinaikkan bersamaan setiap APK baru dirilis, dan
 * tag rilis GitHub-nya memakai angka yang sama (mis. `v1.2` atau
 * `v1.2-uji`) supaya perbandingan di Pengaturan → Pembaruan masuk akal.
 * Tanpa plugin App dari Capacitor, versi native tidak bisa dibaca dari
 * WebView, jadi konstanta inilah sumber kebenaran untuk antarmuka.
 */
export const VERSI_APLIKASI = "1.2";
export const KODE_VERSI_APLIKASI = 3;

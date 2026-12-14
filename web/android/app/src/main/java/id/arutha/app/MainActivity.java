package id.arutha.app;

import android.os.Bundle;
import android.webkit.WebView;
import androidx.activity.OnBackPressedCallback;
import com.getcapacitor.BridgeActivity;

/**
 * Aktivitas utama Arutha.
 *
 * Tombol kembali Android ditangani bertahap oleh antarmuka web
 * (`TombolKembaliAndroid`): tutup dialog yang terbuka, lalu kembali ke
 * halaman sebelumnya/dasbor, dan hanya di dasbor — setelah konfirmasi
 * tekan sekali lagi — aplikasi ditutup.
 *
 * Plugin {@code @capacitor/app} tidak terpasang, jadi tanpa penangan ini
 * tombol kembali langsung menutup aplikasi dari halaman mana pun.
 * Daripada menambah dependensi baru, aktivitas ini cukup bertanya ke
 * WebView lewat {@code window.__aruthaTanganiBackAndroid}: jawaban
 * {@code "keluar"} menutup aplikasi; halaman yang tidak memasang
 * penangan (masuk/daftar) menjawab {@code "keluar"} juga. Bila WebView
 * belum siap, perilaku bawaan
 * Android (keluar) dipertahankan.
 */
public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        getOnBackPressedDispatcher()
            .addCallback(
                this,
                new OnBackPressedCallback(true) {
                    @Override
                    public void handleOnBackPressed() {
                        WebView webView = getBridge() != null ? getBridge().getWebView() : null;
                        if (webView == null) {
                            finish();
                            return;
                        }
                        webView.evaluateJavascript(
                            "window.__aruthaTanganiBackAndroid"
                                + " ? window.__aruthaTanganiBackAndroid()"
                                + " : 'keluar'",
                            hasil -> {
                                // evaluateJavascript mengembalikan JSON:
                                // string terbungkus kutip ganda.
                                if (hasil == null || hasil.contains("keluar")) {
                                    finish();
                                }
                            }
                        );
                    }
                }
            );
    }
}

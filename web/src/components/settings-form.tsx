"use client";

import { useQueryClient } from "@tanstack/react-query";
import { AtSign, Check, LogOut, ShieldCheck, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { meKey, useMe } from "@/hooks/use-me";
import { api, ApiError } from "@/lib/api-client";
import type { Me } from "@/lib/types";
import { formatDateTime, formatNumber } from "@/lib/utils";
import { AdminBroadcast } from "@/components/admin/admin-broadcast";
import { PembaruanAplikasi } from "@/components/pembaruan-aplikasi";
import { useToast } from "./toast";
import { Button } from "./ui/button";
import { Input } from "./ui/input";
import { Lipat } from "./ui/lipat";

/**
 * Keadaan jeda pegangan akun menurut API, dibaca defensif dari beberapa
 * nama field yang mungkin dikirim server. Tanggal hanya ditampilkan bila
 * server mengirimnya — antarmuka tidak mengarang tanggal dari aturan
 * "7 hari" saja, dan aturan itu sendiri ditegakkan server, bukan di sini.
 */
function infoPegangan(me: Me): {
  jedaHari: number;
  bisaGantiLagiPada: Date | null;
  adaInfoServer: boolean;
} {
  const blok = me.username_change ?? me.pegangan_change;
  const mentah =
    blok?.bisa_ganti_lagi_pada ??
    me.username_bisa_diganti_lagi_pada ??
    me.bisa_ganti_username_pada;
  const tanggal = mentah ? new Date(mentah) : null;
  return {
    jedaHari: blok?.jeda_hari && blok.jeda_hari > 0 ? blok.jeda_hari : 7,
    bisaGantiLagiPada: tanggal && !Number.isNaN(tanggal.getTime()) ? tanggal : null,
    adaInfoServer: Boolean(blok || mentah || me.username_terakhir_diganti_pada),
  };
}

/** Pesan galat pegangan dalam Bahasa Indonesia, utamakan pesan server. */
function pesanGalatPegangan(error: unknown, jedaHari: number): string {
  if (!(error instanceof ApiError)) return "Periksa koneksi lalu coba lagi.";
  const pesan = error.message.trim();
  if (/already (taken|exists|in use)|username.*taken/i.test(pesan)) {
    return "Pegangan itu sudah dipakai akun lain. Coba pegangan lain.";
  }
  if (/7 days|once a week|too soon|wait.*days/i.test(pesan)) {
    return `Pegangan hanya bisa diganti sekali per ${jedaHari} hari. Coba lagi setelah masa jedanya selesai.`;
  }
  return pesan || "Pegangan belum bisa diganti. Coba lagi sebentar lagi.";
}

export function SettingsForm() {
  const me = useMe();
  const router = useRouter();
  const queryClient = useQueryClient();
  const push = useToast((s) => s.push);

  const [nama, setNama] = useState(me.data.name ?? "");
  const [username, setUsername] = useState(me.data.username);
  const [saving, setSaving] = useState(false);
  const [savingNama, setSavingNama] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [konfirmasiKeluar, setKonfirmasiKeluar] = useState(false);

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);

  const kuotaNama = me.data.name_change;
  const sisaGantiNama = kuotaNama?.sisa ?? 3;
  const jatahNamaHabis = sisaGantiNama <= 0;
  const namaBerubah = nama.trim() !== (me.data.name ?? "") && nama.trim().length >= 2;
  const usernameBerubah = username.trim() !== me.data.username;
  const pegangan = infoPegangan(me.data);
  const [sekarang] = useState(() => Date.now());
  const peganganTerkunci =
    pegangan.bisaGantiLagiPada !== null && pegangan.bisaGantiLagiPada.getTime() > sekarang;
  const bisaGantiLagiTeks = pegangan.bisaGantiLagiPada
    ? formatDateTime(pegangan.bisaGantiLagiPada.toISOString())
    : null;

  /** Ubah kata sandi akun pengguna terautentikasi. */
  async function handleGantiPassword(event: FormEvent) {
    event.preventDefault();
    if (newPassword.length < 6) {
      push({ kind: "error", title: "Kata sandi terlalu pendek", desc: "Minimal 6 karakter." });
      return;
    }
    if (newPassword !== confirmPassword) {
      push({
        kind: "error",
        title: "Kata sandi tidak cocok",
        desc: "Konfirmasi kata sandi harus sama persis dengan kata sandi baru.",
      });
      return;
    }

    setSavingPassword(true);
    try {
      await api.gantiKataSandi({
        old_password: oldPassword,
        new_password: newPassword,
      });
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      push({
        kind: "success",
        title: "Kata sandi diperbarui",
        desc: "Kata sandi akunmu berhasil diubah.",
      });
    } catch (error) {
      push({
        kind: "error",
        title: "Gagal mengubah kata sandi",
        desc: error instanceof ApiError ? error.message : "Coba lagi sebentar lagi.",
      });
    } finally {
      setSavingPassword(false);
    }
  }

  /** Ganti nama panggilan — dijatah 3 kali per minggu oleh server. */
  async function handleGantiNama(event: FormEvent) {
    event.preventDefault();
    const namaBaru = nama.trim();
    if (namaBaru.length < 2) {
      push({ kind: "error", title: "Nama terlalu pendek", desc: "Minimal 2 karakter." });
      return;
    }

    setSavingNama(true);
    try {
      const hasil = await api.gantiNama(namaBaru);
      queryClient.setQueryData<Me>(meKey, (lama) =>
        lama ? { ...lama, name: hasil.name, name_change: hasil.name_change } : lama,
      );
      queryClient.invalidateQueries({ queryKey: meKey });
      push({
        kind: "success",
        title: "Nama panggilan diperbarui",
        desc: `Sisa jatah ganti nama minggu ini: ${hasil.name_change.sisa} kali.`,
      });
    } catch (error) {
      push({
        kind: "error",
        title: "Gagal mengganti nama",
        desc: error instanceof ApiError ? error.message : "Coba lagi sebentar lagi.",
      });
    } finally {
      setSavingNama(false);
    }
  }

  async function handleSave(event: FormEvent) {
    event.preventDefault();
    const next = username.trim();
    if (next.length < 3) {
      push({ kind: "error", title: "Username terlalu pendek", desc: "Minimal 3 karakter." });
      return;
    }

    setSaving(true);
    try {
      const hasil = await api.updateMe({ username: next });
      queryClient.setQueryData<Me>(meKey, (lama) =>
        lama
          ? {
              ...lama,
              username: hasil.username,
              username_change: hasil.username_change ?? lama.username_change,
              pegangan_change: hasil.pegangan_change ?? lama.pegangan_change,
            }
          : lama,
      );
      queryClient.invalidateQueries({ queryKey: meKey });
      const infoBaru = hasil.username_change ?? hasil.pegangan_change;
      const tanggalBerikutnya = infoBaru?.bisa_ganti_lagi_pada
        ? formatDateTime(infoBaru.bisa_ganti_lagi_pada)
        : null;
      push({
        kind: "success",
        title: "Pegangan akun diperbarui",
        desc: tanggalBerikutnya
          ? `Username akunmu sekarang @${hasil.username}. Berikutnya bisa diganti lagi pada ${tanggalBerikutnya}.`
          : `Username akunmu sekarang @${hasil.username}. Pegangan berikutnya baru bisa diganti ${pegangan.jedaHari} hari lagi.`,
      });
    } catch (error) {
      // Server yang menegakkan jeda 7 hari; pesannya ditampilkan apa adanya
      // (Bahasa Indonesia) dan data akun dimuat ulang supaya keterangan
      // "bisa ganti lagi pada …" ikut segar bila server mengirimnya.
      queryClient.invalidateQueries({ queryKey: meKey });
      push({
        kind: "error",
        title: "Pegangan belum bisa diganti",
        desc: pesanGalatPegangan(error, pegangan.jedaHari),
      });
    } finally {
      setSaving(false);
    }
  }

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await api.logout();
      router.replace("/login");
      router.refresh();
    } catch {
      push({ kind: "error", title: "Gagal keluar", desc: "Periksa koneksi lalu coba lagi." });
      setLoggingOut(false);
    }
  }

  return (
    <div className="space-y-5">
      {/* Identitas sengaja tetap terbuka: inilah yang paling sering dicari saat
          membuka Pengaturan — siapa saya, di level berapa, sejauh mana rentetan. */}
      <section className="panel p-5 sm:p-6">
        <h2 className="text-sm font-semibold text-white">Informasi Akun</h2>
        <dl className="mt-4 grid gap-4 sm:grid-cols-2">
          <div>
            <dt className="text-xs uppercase tracking-wider text-mist">Email</dt>
            <dd className="mt-1 truncate text-sm font-medium text-white">{me.data.email}</dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-mist">Peran</dt>
            <dd className="mt-1 text-sm font-medium text-white">
              {me.data.role === "admin" ? "Administrator" : "Pengguna"}
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-mist">Level & XP</dt>
            <dd className="mt-1 text-sm font-medium text-white">
              Level {me.data.level} · {formatNumber(me.data.xp)} XP
            </dd>
          </div>
          <div>
            <dt className="text-xs uppercase tracking-wider text-mist">Streak</dt>
            <dd className="mt-1 text-sm font-medium text-white">{me.data.streak} hari</dd>
          </div>
        </dl>
      </section>

      {/* Sisanya jarang disentuh, jadi dilipat: satu permukaan, tiap baris
          membuka isinya sendiri. Ringkasannya menyebut keadaan terkininya
          supaya baris tertutup pun tetap menjawab pertanyaan pembaca. */}
      <section className="panel divide-y divide-line overflow-hidden">
        <Lipat
          judul="Nama Panggilan"
          ringkas={`${me.data.name || "Belum diisi"} · sisa ${sisaGantiNama} dari ${
            kuotaNama?.maks ?? 3
          } jatah minggu ini`}
          ikon={<UserRound className="h-4 w-4" aria-hidden />}
        >
          <p className="text-xs text-mist">
            Nama ini tampil di seluruh halaman Arutha. Ganti nama dibatasi{" "}
            <span className="font-semibold text-white">
              {kuotaNama?.maks ?? 3} kali per minggu
            </span>{" "}
            agar identitas karaktermu tetap konsisten.
          </p>

          <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-void2/50 px-3.5 py-2.5">
            <span className="text-xs text-mist">Sisa jatah minggu ini</span>
            <span
              className={`ml-auto text-sm font-bold ${
                jatahNamaHabis ? "text-bahaya" : "text-arcana"
              }`}
            >
              {sisaGantiNama} dari {kuotaNama?.maks ?? 3}
            </span>
          </div>

          <form onSubmit={handleGantiNama} className="mt-4 space-y-3">
            <Input
              label="Nama panggilan"
              value={nama}
              maxLength={60}
              onChange={(e) => setNama(e.target.value)}
              hint={
                jatahNamaHabis
                  ? "Jatah ganti nama minggu ini sudah habis. Jatah kembali satu per satu mulai 7 hari setelah tiap pergantian."
                  : "Minimal 2 karakter. Jatah kembali satu per satu, 7 hari setelah tiap pergantian."
              }
            />
            <Button type="submit" loading={savingNama} disabled={!namaBerubah || jatahNamaHabis}>
              <Check className="h-4 w-4" />
              Ganti nama
            </Button>
          </form>
        </Lipat>

        <Lipat
          judul="Pegangan Akun"
          ringkas={
            peganganTerkunci && bisaGantiLagiTeks
              ? `@${me.data.username} · bisa ganti lagi ${bisaGantiLagiTeks}`
              : `@${me.data.username} · ganti sekali per ${pegangan.jedaHari} hari`
          }
          ikon={<AtSign className="h-4 w-4" aria-hidden />}
        >
          <p className="text-xs leading-relaxed text-mist">
            Username dipakai untuk mengenali akunmu. Pegangan hanya bisa diganti{" "}
            <span className="font-semibold text-white">
              sekali per {pegangan.jedaHari} hari
            </span>
            , jadi pilih yang benar-benar kamu inginkan — sesudah diganti, pegangan
            berikutnya harus menunggu masa jeda selesai.
          </p>

          {peganganTerkunci && bisaGantiLagiTeks ? (
            <div className="mt-3 flex items-center gap-2 rounded-xl border border-line bg-void2/50 px-3.5 py-2.5">
              <span className="text-xs text-mist">Bisa diganti lagi pada</span>
              <span className="ml-auto text-sm font-bold text-white">{bisaGantiLagiTeks}</span>
            </div>
          ) : pegangan.adaInfoServer ? (
            <p className="mt-3 text-xs text-mist">
              Kamu sudah bisa mengganti pegangan sekarang.
            </p>
          ) : null}

          <form onSubmit={handleSave} className="mt-4 space-y-3">
            <Input
              label="Username"
              value={username}
              maxLength={30}
              disabled={peganganTerkunci}
              onChange={(e) => setUsername(e.target.value)}
              hint={
                peganganTerkunci && bisaGantiLagiTeks
                  ? `Masih masa jeda — pegangan bisa diganti lagi pada ${bisaGantiLagiTeks}.`
                  : `Pegangan unik akunmu, 3–30 karakter. Sekali diganti, berikutnya menunggu ${pegangan.jedaHari} hari.`
              }
            />
            <Button
              type="submit"
              loading={saving}
              disabled={!usernameBerubah || peganganTerkunci}
            >
              <Check className="h-4 w-4" />
              Ganti pegangan
            </Button>
          </form>
        </Lipat>

        {/* Dilipat karena ujungnya tombol keluar: jangan sampai terklik sambil
            menggulir halaman ini. */}
        <Lipat
          judul="Keamanan"
          ringkas="Ubah kata sandi akun ini"
          ikon={<ShieldCheck className="h-4 w-4" aria-hidden />}
        >
          <form onSubmit={handleGantiPassword} className="space-y-3">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-white">Ubah Kata Sandi</h3>
            <Input
              label="Kata sandi lama"
              type="password"
              value={oldPassword}
              placeholder="••••••••"
              onChange={(e) => setOldPassword(e.target.value)}
              hint="Masukkan kata sandi yang saat ini digunakan."
            />
            <Input
              label="Kata sandi baru"
              type="password"
              value={newPassword}
              placeholder="••••••••"
              onChange={(e) => setNewPassword(e.target.value)}
              hint="Minimal 6 karakter."
            />
            <Input
              label="Konfirmasi kata sandi baru"
              type="password"
              value={confirmPassword}
              placeholder="••••••••"
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
            <Button
              type="submit"
              loading={savingPassword}
              disabled={!newPassword || newPassword.length < 6 || newPassword !== confirmPassword}
            >
              <Check className="h-4 w-4" />
              Simpan kata sandi baru
            </Button>
          </form>

          <div className="my-5 border-t border-line" />

          <ul className="space-y-2 text-sm text-mist">
            <li>• Kata sandi disimpan dalam bentuk hash (bcrypt) — tidak pernah dalam bentuk asli.</li>
            <li>• Sesi memakai token yang tersimpan di cookie httpOnly, tidak bisa dibaca JavaScript.</li>
            <li>
              • Token akses diperbarui otomatis di latar belakang, jadi kamu tidak sering diminta masuk
              ulang.
            </li>
          </ul>
        </Lipat>
      </section>

      {/* Keluar dari akun: bagian tersendiri yang selalu terlihat di bawah,
          TIDAK dilipat di dalam Keamanan — pengguna yang ingin logout tidak
          boleh bingung mencarinya. Konfirmasi dua langkah supaya tidak
          terklik tanpa sengaja, tanpa dialog menakutkan. */}
      <section id="keluar" className="panel scroll-mt-24 p-5 sm:p-6" aria-labelledby="judul-keluar">
        <h2 id="judul-keluar" className="flex items-center gap-2 text-sm font-semibold text-white">
          <LogOut className="h-4 w-4 text-aurum" aria-hidden />
          Keluar dari Akun
        </h2>
        <p className="mt-2 text-sm leading-relaxed text-mist">
          Kamu masuk sebagai <span className="font-medium text-white">{me.data.email}</span>.
          Keluar hanya mengakhiri sesi di perangkat ini; progres, misi, dan
          karaktermu tetap tersimpan dan bisa dilanjutkan saat masuk lagi.
        </p>
        {konfirmasiKeluar ? (
          <div className="mt-4 flex flex-wrap items-center gap-3">
            <span className="text-sm font-medium text-white">Yakin ingin keluar?</span>
            <Button variant="danger" loading={loggingOut} onClick={handleLogout}>
              <LogOut className="h-4 w-4" />
              Ya, keluar
            </Button>
            <Button variant="outline" disabled={loggingOut} onClick={() => setKonfirmasiKeluar(false)}>
              Batal
            </Button>
          </div>
        ) : (
          <Button
            variant="danger"
            className="mt-4 min-h-11"
            onClick={() => setKonfirmasiKeluar(true)}
          >
            <LogOut className="h-4 w-4" />
            Keluar dari akun
          </Button>
        )}
      </section>

      <PembaruanAplikasi />

      {/* Keadaan mesin AI sengaja tidak ditampilkan di antarmuka: pengguna tidak
          perlu melihat daftar penyedia, kunci, dan cache. Datanya tetap bisa
          diperiksa lewat `GET /ai/status` bila diperlukan. */}
      {me.data.role === "admin" ? <AdminBroadcast /> : null}
    </div>
  );
}

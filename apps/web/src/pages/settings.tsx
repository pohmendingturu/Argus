import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken, clearToken } from "@/lib/auth";

interface UserProfile {
  id: string;
  name: string;
  email: string;
}

interface ScanPreferences {
  enableSemgrep: boolean;
  enableGitleaks: boolean;
  enableOsv: boolean;
  maxFileSizeMb: number;
}

const PREFS_KEY = "argus_scan_prefs";

const DEFAULT_PREFS: ScanPreferences = {
  enableSemgrep: true,
  enableGitleaks: true,
  enableOsv: true,
  maxFileSizeMb: 25,
};

export default function SettingsPage() {
  const router = useRouter();
  const [user, setUser] = useState<UserProfile | null>(null);
  const [prefs, setPrefs] = useState<ScanPreferences>(DEFAULT_PREFS);
  const [loading, setLoading] = useState(true);
  const [savedMessage, setSavedMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!router.isReady) return;
    if (!getToken()) {
      router.replace("/login");
      return;
    }

    try {
      const raw = window.localStorage.getItem(PREFS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<ScanPreferences>;
        setPrefs({ ...DEFAULT_PREFS, ...parsed });
      }
    } catch {
      // Abaikan jika JSON lokal rusak
    }

    (async () => {
      try {
        const data = await apiRequest<{ user: UserProfile }>("/auth/me");
        setUser(data.user);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setError(
          err instanceof ApiError
            ? err.message
            : "Gagal memuat profil pengguna. Pastikan API backend berjalan."
        );
      } finally {
        setLoading(false);
      }
    })();
  }, [router]);

  function handleSavePrefs(e: FormEvent) {
    e.preventDefault();
    setSavedMessage(null);
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
    setSavedMessage(
      "Preferensi scan disimpan di browser ini. Sinkronisasi ke server akan menyusul."
    );
  }

  async function handleLogout() {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } catch {
      // Tetap hapus token lokal meskipun request logout gagal
    } finally {
      clearToken();
      await router.push("/login");
    }
  }

  return (
    <main className="min-h-screen bg-white text-neutral-900 p-4 sm:p-6 md:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <div>
          <Link
            href="/dashboard"
            className="text-xs text-neutral-500 hover:text-neutral-900 transition"
          >
            ← Dashboard
          </Link>
          <h1 className="text-2xl font-semibold tracking-tight mt-1">
            Settings
          </h1>
          <p className="text-sm text-neutral-500 mt-1">
            Kelola informasi akun dan konfigurasi scan default untuk Argus Free.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {savedMessage && (
          <div className="rounded-xl border border-neutral-300 bg-neutral-100 px-4 py-3 text-sm text-neutral-900">
            {savedMessage}
          </div>
        )}

        {/* Profil Akun */}
        <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6">
          <h2 className="text-base font-semibold text-neutral-900 mb-4">
            Akun
          </h2>
          {loading ? (
            <p className="text-sm text-neutral-500">Memuat informasi akun...</p>
          ) : user ? (
            <div className="space-y-3 text-sm">
              <div className="flex flex-col sm:flex-row sm:justify-between border-b border-neutral-100 pb-2.5">
                <span className="text-neutral-500">Nama</span>
                <span className="font-medium text-neutral-900">{user.name}</span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between border-b border-neutral-100 pb-2.5">
                <span className="text-neutral-500">Email</span>
                <span className="font-medium text-neutral-900">
                  {user.email}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between">
                <span className="text-neutral-500">Paket</span>
                <span className="font-medium text-neutral-900">
                  Argus Free Edition
                </span>
              </div>
            </div>
          ) : (
            <p className="text-sm text-neutral-500">
              Data akun belum tersedia.
            </p>
          )}
        </section>

        {/* Preferensi Scan */}
        <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6">
          <h2 className="text-base font-semibold text-neutral-900 mb-1">
            Konfigurasi Scan Default
          </h2>
          <p className="text-xs text-neutral-500 mb-4">
            Pilih scanner default dan batas ukuran upload ZIP yang disukai.
          </p>

          <form onSubmit={handleSavePrefs} className="space-y-4">
            <label className="flex items-center justify-between gap-3 text-sm cursor-pointer">
              <div>
                <p className="font-medium text-neutral-900">Semgrep</p>
                <p className="text-xs text-neutral-500">
                  Analisis kode statis &amp; pola keamanan.
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.enableSemgrep}
                onChange={(e) =>
                  setPrefs((p) => ({ ...p, enableSemgrep: e.target.checked }))
                }
                className="h-4 w-4 rounded border-neutral-300 text-neutral-950 focus:ring-neutral-900"
              />
            </label>

            <label className="flex items-center justify-between gap-3 text-sm cursor-pointer">
              <div>
                <p className="font-medium text-neutral-900">Gitleaks</p>
                <p className="text-xs text-neutral-500">
                  Deteksi API key, token, dan kredensial sensitif.
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.enableGitleaks}
                onChange={(e) =>
                  setPrefs((p) => ({ ...p, enableGitleaks: e.target.checked }))
                }
                className="h-4 w-4 rounded border-neutral-300 text-neutral-950 focus:ring-neutral-900"
              />
            </label>

            <label className="flex items-center justify-between gap-3 text-sm cursor-pointer">
              <div>
                <p className="font-medium text-neutral-900">OSV-Scanner</p>
                <p className="text-xs text-neutral-500">
                  Pemindaian kerentanan pada dependensi proyek.
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.enableOsv}
                onChange={(e) =>
                  setPrefs((p) => ({ ...p, enableOsv: e.target.checked }))
                }
                className="h-4 w-4 rounded border-neutral-300 text-neutral-950 focus:ring-neutral-900"
              />
            </label>

            <div className="pt-2 border-t border-neutral-100">
              <label
                htmlFor="maxSize"
                className="block text-sm font-medium text-neutral-900 mb-1.5"
              >
                Batas ukuran ZIP (MB)
              </label>
              <input
                id="maxSize"
                type="number"
                min={1}
                max={100}
                value={prefs.maxFileSizeMb}
                onChange={(e) =>
                  setPrefs((p) => ({
                    ...p,
                    maxFileSizeMb: Math.max(
                      1,
                      Math.min(100, Number(e.target.value) || 25)
                    ),
                  }))
                }
                className="w-32 h-10 rounded-xl border border-neutral-200 bg-neutral-50 px-3 text-sm text-neutral-900 tabular-nums focus:border-neutral-900 focus:bg-white focus:outline-none transition"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="h-10 rounded-full bg-neutral-950 px-5 text-sm font-medium text-white hover:bg-neutral-800 transition"
              >
                Simpan Preferensi
              </button>
            </div>
          </form>
        </section>

        {/* Sesi */}
        <section className="rounded-2xl border border-neutral-200 bg-white p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-neutral-900">
              Keluar dari Sesi
            </h2>
            <p className="text-xs text-neutral-500 mt-0.5">
              Hapus sesi login saat ini dari browser.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="h-10 rounded-full border border-neutral-300 px-5 text-sm font-medium text-neutral-900 hover:bg-neutral-100 transition shrink-0"
          >
            Sign out
          </button>
        </section>
      </div>
    </main>
  );
}
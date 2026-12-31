import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/router";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken, clearToken } from "@/lib/auth";
import AppShell from "@/components/layout/AppShell";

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
    <AppShell title="Settings" userEmail={user?.email}>
      <div className="max-w-3xl space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-white">Settings</h2>
          <p className="text-xs text-neutral-400 mt-1">
            Kelola informasi akun dan konfigurasi scan default untuk Argus Free.
          </p>
        </div>

        {error && (
          <div className="rounded-md border border-red-900/70 bg-red-950/40 px-4 py-2.5 text-xs text-red-300">
            {error}
          </div>
        )}

        {savedMessage && (
          <div className="rounded-md border border-emerald-900/70 bg-emerald-950/40 px-4 py-2.5 text-xs text-emerald-300">
            {savedMessage}
          </div>
        )}

        {/* Profil Akun */}
        <section className="rounded-lg border border-neutral-800 bg-[#0a0a0a] p-5 sm:p-6">
          <h3 className="text-sm font-medium text-white mb-4">Akun</h3>
          {loading ? (
            <p className="text-xs text-neutral-500">Memuat informasi akun...</p>
          ) : user ? (
            <div className="space-y-3 text-xs">
              <div className="flex flex-col sm:flex-row sm:justify-between border-b border-neutral-800/70 pb-2.5">
                <span className="text-neutral-500">Nama</span>
                <span className="font-medium text-neutral-100">{user.name}</span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between border-b border-neutral-800/70 pb-2.5">
                <span className="text-neutral-500">Email</span>
                <span className="font-medium text-neutral-100">
                  {user.email}
                </span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between">
                <span className="text-neutral-500">Paket</span>
                <span className="font-medium text-neutral-100">
                  Argus Free Edition
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-neutral-500">
              Data akun belum tersedia.
            </p>
          )}
        </section>

        {/* Preferensi Scan */}
        <section className="rounded-lg border border-neutral-800 bg-[#0a0a0a] p-5 sm:p-6">
          <h3 className="text-sm font-medium text-white mb-1">
            Konfigurasi Scan Default
          </h3>
          <p className="text-xs text-neutral-500 mb-4">
            Pilih scanner default dan batas ukuran upload ZIP yang disukai.
          </p>

          <form onSubmit={handleSavePrefs} className="space-y-4">
            <label className="flex items-center justify-between gap-3 text-xs cursor-pointer">
              <div>
                <p className="font-medium text-neutral-100">Semgrep</p>
                <p className="text-neutral-500 mt-0.5">
                  Analisis kode statis &amp; pola keamanan.
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.enableSemgrep}
                onChange={(e) =>
                  setPrefs((p) => ({ ...p, enableSemgrep: e.target.checked }))
                }
                className="h-4 w-4 rounded border-neutral-700 bg-black accent-white"
              />
            </label>

            <label className="flex items-center justify-between gap-3 text-xs cursor-pointer">
              <div>
                <p className="font-medium text-neutral-100">Gitleaks</p>
                <p className="text-neutral-500 mt-0.5">
                  Deteksi API key, token, dan kredensial sensitif.
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.enableGitleaks}
                onChange={(e) =>
                  setPrefs((p) => ({ ...p, enableGitleaks: e.target.checked }))
                }
                className="h-4 w-4 rounded border-neutral-700 bg-black accent-white"
              />
            </label>

            <label className="flex items-center justify-between gap-3 text-xs cursor-pointer">
              <div>
                <p className="font-medium text-neutral-100">OSV-Scanner</p>
                <p className="text-neutral-500 mt-0.5">
                  Pemindaian kerentanan pada dependensi proyek.
                </p>
              </div>
              <input
                type="checkbox"
                checked={prefs.enableOsv}
                onChange={(e) =>
                  setPrefs((p) => ({ ...p, enableOsv: e.target.checked }))
                }
                className="h-4 w-4 rounded border-neutral-700 bg-black accent-white"
              />
            </label>

            <div className="pt-3 border-t border-neutral-800/70">
              <label
                htmlFor="maxSize"
                className="block text-xs font-medium text-neutral-100 mb-1.5"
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
                className="w-28 h-9 rounded-md border border-neutral-800 bg-black px-3 text-xs text-neutral-100 tabular-nums focus:border-neutral-600 focus:outline-none"
              />
            </div>

            <div className="pt-1">
              <button
                type="submit"
                className="h-9 rounded-md bg-white px-4 text-xs font-medium text-black hover:bg-neutral-200 transition"
              >
                Simpan Preferensi
              </button>
            </div>
          </form>
        </section>

        {/* Sesi */}
        <section className="rounded-lg border border-neutral-800 bg-[#0a0a0a] p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-medium text-white">Keluar dari Sesi</h3>
            <p className="text-xs text-neutral-500 mt-0.5">
              Hapus sesi login saat ini dari browser.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="h-9 rounded-md border border-neutral-800 bg-black px-4 text-xs font-medium text-neutral-200 hover:border-neutral-600 hover:text-white transition shrink-0"
          >
            Sign out
          </button>
        </section>
      </div>
    </AppShell>
  );
}
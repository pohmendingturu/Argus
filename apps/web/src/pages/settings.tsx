import { FormEvent, useEffect, useState } from "react";
import { useRouter } from "next/router";
import { LogOut, ShieldCheck, User as UserIcon } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { clearToken, getToken } from "@/lib/auth";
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
          err instanceof ApiError ? err.message : "Gagal memuat profil akun."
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
    setSavedMessage("Preferensi scan berhasil disimpan di browser ini.");
  }

  async function handleLogout() {
    try {
      await apiRequest("/auth/logout", { method: "POST" });
    } catch {
      // Tetap hapus token lokal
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
          <p className="text-xs text-zinc-400 mt-1">
            Kelola informasi akun dan konfigurasi scan default Argus Free.
          </p>
        </div>

        {error && (
          <div className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-xs text-zinc-200">
            {error}
          </div>
        )}

        {savedMessage && (
          <div className="rounded-xl border border-white bg-zinc-900 px-4 py-3 text-xs text-white">
            {savedMessage}
          </div>
        )}

        {/* Profil Akun */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6">
          <div className="flex items-center gap-2 mb-4">
            <UserIcon className="h-4 w-4 text-zinc-400" strokeWidth={1.5} />
            <h3 className="text-sm font-medium text-white">Akun</h3>
          </div>
          {loading ? (
            <p className="text-xs text-zinc-500">Memuat informasi akun...</p>
          ) : user ? (
            <div className="space-y-3 text-xs">
              <div className="flex flex-col sm:flex-row sm:justify-between border-b border-zinc-800/80 pb-2.5">
                <span className="text-zinc-400">Nama</span>
                <span className="font-medium text-white">{user.name}</span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between border-b border-zinc-800/80 pb-2.5">
                <span className="text-zinc-400">Email</span>
                <span className="font-medium text-white">{user.email}</span>
              </div>
              <div className="flex flex-col sm:flex-row sm:justify-between">
                <span className="text-zinc-400">Paket</span>
                <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-black self-start">
                  Argus Free
                </span>
              </div>
            </div>
          ) : (
            <p className="text-xs text-zinc-500">Data akun belum tersedia.</p>
          )}
        </section>

        {/* Preferensi Scan */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6">
          <div className="flex items-center gap-2 mb-1">
            <ShieldCheck className="h-4 w-4 text-zinc-400" strokeWidth={1.5} />
            <h3 className="text-sm font-medium text-white">
              Konfigurasi Scan Default
            </h3>
          </div>
          <p className="text-xs text-zinc-500 mb-5">
            Pilih scanner default dan batas ukuran arsip ZIP.
          </p>

          <form onSubmit={handleSavePrefs} className="space-y-4">
            {[
              {
                key: "enableSemgrep" as const,
                title: "Semgrep",
                desc: "Analisis kode statis & pola keamanan.",
              },
              {
                key: "enableGitleaks" as const,
                title: "Gitleaks",
                desc: "Deteksi API key, token, dan kredensial sensitif.",
              },
              {
                key: "enableOsv" as const,
                title: "OSV-Scanner",
                desc: "Pemindaian kerentanan pada dependensi proyek.",
              },
            ].map((item) => {
              const checked = prefs[item.key];
              return (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-4 border-b border-zinc-800/80 pb-3.5 last:border-b-0"
                >
                  <div>
                    <p className="text-xs font-medium text-white">
                      {item.title}
                    </p>
                    <p className="text-[11px] text-zinc-500 mt-0.5">
                      {item.desc}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={checked}
                    onClick={() =>
                      setPrefs((p) => ({ ...p, [item.key]: !p[item.key] }))
                    }
                    className={`relative h-5 w-9 shrink-0 rounded-full border transition ${
                      checked
                        ? "border-white bg-white"
                        : "border-zinc-700 bg-zinc-900"
                    }`}
                  >
                    <span
                      className={`block h-3.5 w-3.5 rounded-full transition-transform ${
                        checked
                          ? "translate-x-4 bg-black"
                          : "translate-x-0.5 bg-zinc-500"
                      }`}
                    />
                  </button>
                </div>
              );
            })}

            <div className="pt-2 border-t border-zinc-800/80">
              <label
                htmlFor="maxSize"
                className="block text-xs font-medium text-white mb-2"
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
                className="w-28 h-9 rounded-full border border-zinc-800 bg-black px-4 text-xs text-white tabular-nums focus:border-zinc-500 focus:outline-none transition"
              />
            </div>

            <div className="pt-2">
              <button
                type="submit"
                className="h-9 rounded-full bg-white px-5 text-xs font-medium text-black hover:bg-zinc-200 transition"
              >
                Simpan Preferensi
              </button>
            </div>
          </form>
        </section>

        {/* Sesi */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-medium text-white">Keluar dari Sesi</h3>
            <p className="text-xs text-zinc-500 mt-0.5">
              Hapus sesi login saat ini dari browser.
            </p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="h-9 inline-flex items-center justify-center gap-1.5 rounded-full border border-zinc-700 bg-black px-5 text-xs font-medium text-zinc-200 hover:border-zinc-400 hover:text-white transition shrink-0"
          >
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Sign out</span>
          </button>
        </section>
      </div>
    </AppShell>
  );
}
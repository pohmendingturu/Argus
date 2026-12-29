import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { apiRequest } from "@/lib/api";
import { clearToken, getToken } from "@/lib/auth";

interface User {
  id: string;
  name: string;
  email: string;
}

const NAV_ITEMS = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Projects", href: "/projects" },
  { label: "Scans", href: "/scans" },
  { label: "Findings", href: "/findings" },
  { label: "Reports", href: "/reports" },
  { label: "Settings", href: "/settings" },
];

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }

    apiRequest<{ user: User }>("/auth/me")
      .then((res) => setUser(res.user))
      .catch(() => {
        clearToken();
        router.replace("/login");
      })
      .finally(() => setLoading(false));
  }, [router]);

  function handleLogout() {
    clearToken();
    router.push("/login");
  }

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center text-sm text-zinc-400">
        Memuat dashboard...
      </main>
    );
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      <aside className="w-full md:w-60 border-b md:border-b-0 md:border-r border-zinc-800 bg-zinc-950 p-4 flex flex-col justify-between">
        <div>
          <p className="text-sm font-semibold tracking-wide text-emerald-400 mb-6 px-2">
            ARGUS FREE
          </p>
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="block rounded-md px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-900 hover:text-zinc-100 transition"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="pt-6 border-t border-zinc-800 mt-6">
          <p className="text-xs text-zinc-400 px-2 truncate">{user?.email}</p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-2 w-full rounded-md border border-zinc-800 px-3 py-1.5 text-left text-sm text-zinc-300 hover:bg-zinc-900 transition"
          >
            Keluar
          </button>
        </div>
      </aside>

      <main className="flex-1 p-6 md:p-8">
        <h1 className="text-xl font-semibold text-zinc-100">
          Selamat datang{user?.name ? `, ${user.name}` : ""}
        </h1>
        <p className="text-sm text-zinc-400 mt-1 mb-8">
          Ringkasan proyek, scan, dan temuan keamanan Argus Free.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { label: "Total Projects", value: "0" },
            { label: "Total Scans", value: "0" },
            { label: "Critical Findings", value: "0" },
            { label: "High Findings", value: "0" },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-4"
            >
              <p className="text-xs text-zinc-400">{stat.label}</p>
              <p className="mt-2 text-2xl font-semibold text-zinc-100 tabular-nums">
                {stat.value}
              </p>
            </div>
          ))}
        </div>
      </main>
    </div>
  );
}
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { RefreshCw, ScanLine } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import AppShell from "@/components/layout/AppShell";

interface ProjectItem {
  id: string;
  name: string;
}

interface ScanItem {
  id: string;
  project_id: string;
  status: string;
  duration_ms: number | null;
  error_message: string | null;
  created_at: string;
}

interface ScanWithProject extends ScanItem {
  project_name: string;
}

const STATUS_FILTERS = [
  { key: "all", label: "Semua" },
  { key: "completed", label: "Completed" },
  { key: "running", label: "Running" },
  { key: "queued", label: "Queued" },
  { key: "failed", label: "Failed" },
] as const;

function getStatusPill(status: string) {
  const s = status.toLowerCase();
  if (s === "completed") {
    return "bg-white text-black border border-white font-semibold";
  }
  if (s === "running") {
    return "bg-zinc-900 text-zinc-100 border border-zinc-500 font-medium";
  }
  return "bg-black text-zinc-400 border border-zinc-800";
}

function formatDuration(ms?: number | null) {
  if (!ms || ms <= 0) return "-";
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

export default function ScansPage() {
  const router = useRouter();
  const [scans, setScans] = useState<ScanWithProject[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadAllScans() {
    setLoading(true);
    setError(null);
    try {
      const projData = await apiRequest<{ projects: ProjectItem[] }>(
        "/projects"
      );

      const perProject = await Promise.all(
        (projData.projects ?? []).map(async (project) => {
          try {
            const scanData = await apiRequest<{ scans: ScanItem[] }>(
              `/projects/${project.id}/scans`
            );
            return (scanData.scans ?? []).map((scan) => ({
              ...scan,
              project_name: project.name,
            }));
          } catch {
            return [];
          }
        })
      );

      const merged = perProject
        .flat()
        .sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );

      setScans(merged);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal memuat riwayat scan. Pastikan API backend berjalan."
      );
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!router.isReady) return;
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    loadAllScans();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);

  const filteredScans = scans.filter((scan) => {
    const matchStatus =
      statusFilter === "all" || scan.status.toLowerCase() === statusFilter;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      scan.id.toLowerCase().includes(q) ||
      scan.project_name.toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  return (
    <AppShell
      title="Scans"
      action={
        <Link
          href="/projects"
          className="h-8 inline-flex items-center rounded-full bg-white px-3.5 text-xs font-medium text-black hover:bg-zinc-200 transition"
        >
          + New Scan
        </Link>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-white">Scan History</h2>
            <p className="text-xs text-zinc-400 mt-1">
              Pantau status, durasi, dan riwayat analisis sandbox seluruh proyek.
            </p>
          </div>
          <button
            type="button"
            onClick={loadAllScans}
            disabled={loading}
            className="h-8 inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-950 px-3.5 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white disabled:opacity-50 transition self-start"
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Filter & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-full border border-zinc-800 bg-zinc-950 p-1 self-start">
            {STATUS_FILTERS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  statusFilter === tab.key
                    ? "bg-white text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari proyek atau scan ID..."
            className="h-8 w-full sm:w-64 rounded-full border border-zinc-800 bg-zinc-950 px-4 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none transition"
          />
        </div>

        {error && (
          <div className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-xs text-zinc-200">
            {error}
          </div>
        )}

        {loading ? (
          <div className="h-48 rounded-2xl border border-zinc-800 bg-zinc-950 animate-pulse" />
        ) : filteredScans.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-10 text-center space-y-2">
            <ScanLine
              className="h-6 w-6 text-zinc-600 mx-auto"
              strokeWidth={1.5}
            />
            <p className="text-xs text-zinc-500">
              {statusFilter !== "all"
                ? "Tidak ada scan dengan status tersebut."
                : "Belum ada scan yang dijalankan."}
            </p>
            <Link
              href="/projects"
              className="inline-block text-xs text-white underline underline-offset-4 hover:text-zinc-300"
            >
              Pilih proyek untuk menjalankan scan
            </Link>
          </div>
        ) : (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800 text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
                    <th className="px-5 py-3">Proyek / Scan ID</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Durasi</th>
                    <th className="px-5 py-3">Waktu</th>
                    <th className="px-5 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/80 text-xs">
                  {filteredScans.map((scan) => (
                    <tr
                      key={scan.id}
                      className="hover:bg-zinc-900/50 transition"
                    >
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/projects/${scan.project_id}`}
                          className="font-medium text-white hover:underline underline-offset-4"
                        >
                          {scan.project_name}
                        </Link>
                        <div className="text-[11px] text-zinc-500 font-mono mt-0.5">
                          {scan.id}
                        </div>
                        {scan.error_message && (
                          <p className="text-[11px] text-zinc-400 mt-1">
                            {scan.error_message}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] uppercase tracking-wider ${getStatusPill(
                            scan.status
                          )}`}
                        >
                          {scan.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-zinc-300 tabular-nums">
                        {formatDuration(scan.duration_ms)}
                      </td>
                      <td className="px-5 py-3.5 text-zinc-400 whitespace-nowrap tabular-nums">
                        {new Date(scan.created_at).toLocaleString("id-ID")}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-2">
                        <Link
                          href={`/findings?scan_id=${scan.id}`}
                          className="h-7 inline-flex items-center rounded-full border border-zinc-800 bg-black px-3 text-[11px] text-zinc-300 hover:border-zinc-500 hover:text-white transition"
                        >
                          Findings
                        </Link>
                        <Link
                          href={`/reports?scan_id=${scan.id}`}
                          className="h-7 inline-flex items-center rounded-full bg-white px-3 text-[11px] font-medium text-black hover:bg-zinc-200 transition"
                        >
                          Report
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );
}
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";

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
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
}

interface ScanWithProject extends ScanItem {
  project_name: string;
}

const STATUS_STYLE: Record<string, string> = {
  queued: "border-neutral-300 bg-neutral-100 text-neutral-700",
  running: "border-amber-300 bg-amber-50 text-amber-800",
  completed: "border-emerald-300 bg-emerald-50 text-emerald-800",
  failed: "border-red-300 bg-red-50 text-red-700",
};

export default function ScansPage() {
  const router = useRouter();
  const [scans, setScans] = useState<ScanWithProject[]>([]);
  const [statusFilter, setStatusFilter] = useState("");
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
        projData.projects.map(async (project) => {
          try {
            const scanData = await apiRequest<{ scans: ScanItem[] }>(
              `/projects/${project.id}/scans`
            );
            return scanData.scans.map((scan) => ({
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

  const filteredScans = statusFilter
    ? scans.filter((s) => s.status.toLowerCase() === statusFilter)
    : scans;

  return (
    <main className="min-h-screen bg-white text-neutral-900 p-4 sm:p-6 md:p-8">
      <div className="max-w-5xl mx-auto">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
          <div>
            <Link
              href="/dashboard"
              className="text-xs text-neutral-500 hover:text-neutral-900 transition"
            >
              ← Dashboard
            </Link>
            <h1 className="text-2xl font-semibold tracking-tight mt-1">
              Scan History
            </h1>
            <p className="text-sm text-neutral-500 mt-1">
              Daftar dan riwayat seluruh proses analisis pada proyek milikmu.
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <select
              aria-label="Filter status scan"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="h-10 rounded-full border border-neutral-200 bg-neutral-50 px-4 text-sm text-neutral-800 focus:border-neutral-900 focus:bg-white focus:outline-none transition"
            >
              <option value="">Semua Status</option>
              <option value="queued">Queued</option>
              <option value="running">Running</option>
              <option value="completed">Completed</option>
              <option value="failed">Failed</option>
            </select>
            <button
              type="button"
              onClick={loadAllScans}
              disabled={loading}
              className="h-10 rounded-full bg-neutral-950 px-4 text-sm font-medium text-white hover:bg-neutral-800 disabled:opacity-50 transition"
            >
              Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
            {error}
          </div>
        )}

        {loading ? (
          <p className="text-sm text-neutral-500">Memuat riwayat scan...</p>
        ) : filteredScans.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-neutral-300 bg-neutral-50 p-10 text-center">
            <p className="text-sm text-neutral-600">
              {statusFilter
                ? "Tidak ada scan dengan status tersebut."
                : "Belum ada scan yang dijalankan."}
            </p>
            <Link
              href="/projects"
              className="inline-flex items-center justify-center mt-4 h-10 rounded-full bg-neutral-950 px-5 text-sm font-medium text-white hover:bg-neutral-800 transition"
            >
              Buka Projects
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredScans.map((scan) => {
              const badgeClass =
                STATUS_STYLE[scan.status.toLowerCase()] ?? STATUS_STYLE.queued;

              return (
                <div
                  key={scan.id}
                  className="rounded-2xl border border-neutral-200 bg-white p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <Link
                        href={`/projects/${scan.project_id}`}
                        className="font-semibold text-neutral-900 hover:underline underline-offset-4 truncate"
                      >
                        {scan.project_name}
                      </Link>
                      <span
                        className={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${badgeClass}`}
                      >
                        {scan.status}
                      </span>
                    </div>

                    <p className="text-xs text-neutral-500 tabular-nums break-all">
                      Scan ID: {scan.id}
                    </p>
                    <p className="text-xs text-neutral-500 mt-1 tabular-nums">
                      Dibuat:{" "}
                      {new Date(scan.created_at).toLocaleString("id-ID")}
                      {scan.duration_ms !== null
                        ? ` · Durasi: ${scan.duration_ms} ms`
                        : ""}
                    </p>
                    {scan.error_message && (
                      <p className="text-xs text-red-600 mt-1">
                        {scan.error_message}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <Link
                      href={`/findings?scan_id=${scan.id}`}
                      className="h-9 inline-flex items-center rounded-full border border-neutral-200 px-4 text-xs font-medium text-neutral-800 hover:bg-neutral-50 transition"
                    >
                      Findings
                    </Link>
                    <Link
                      href={`/reports?scan_id=${scan.id}`}
                      className="h-9 inline-flex items-center rounded-full bg-neutral-950 px-4 text-xs font-medium text-white hover:bg-neutral-800 transition"
                    >
                      Report
                    </Link>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </main>
  );
}
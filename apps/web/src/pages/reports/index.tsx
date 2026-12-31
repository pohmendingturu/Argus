import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  AlertCircle,
  ArrowUpRight,
  Download,
  FileJson,
  FileText,
  Filter,
  RefreshCw,
  Search,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import AppShell from "@/components/layout/AppShell";

interface ProjectItem {
  id: string;
  name: string;
  status: string;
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

interface ScanSummary {
  total_findings: number;
  critical_count: number;
  high_count: number;
  medium_count: number;
  low_count: number;
}

interface ReportRow {
  scan_id: string;
  project_id: string;
  project_name: string;
  status: string;
  duration_ms: number | null;
  scan_date: string;
  total_findings: number;
  critical_count: number;
  high_count: number;
  medium_count: number;
  low_count: number;
}

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:8000"
).replace(/\/+$/, "");

const RESOLVED_API_BASE = API_BASE_URL.endsWith("/api/v1")
  ? API_BASE_URL
  : `${API_BASE_URL}/api/v1`;

function formatDuration(ms: number | null): string {
  if (ms === null || ms === undefined || ms < 0) return "—";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function statusBadgeClass(status: string): string {
  switch (status.toLowerCase()) {
    case "completed":
      return "border-white bg-white text-black font-semibold";
    case "running":
    case "queued":
      return "border-zinc-700 bg-zinc-900 text-zinc-200";
    case "failed":
      return "border-red-900/80 bg-red-950/40 text-red-200";
    default:
      return "border-zinc-800 bg-black text-zinc-400";
  }
}

export default function ReportsPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportingKey, setExportingKey] = useState<string | null>(null);

  // Filters & sorting
  const [searchQuery, setSearchQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [sortBy, setSortBy] = useState<
    "date_desc" | "date_asc" | "findings_desc" | "findings_asc"
  >("date_desc");

  async function loadReports() {
    setLoading(true);
    setError(null);
    setExportError(null);
    try {
      const projRes = await apiRequest<{ projects: ProjectItem[] }>("/projects");
      const projectList = projRes.projects ?? [];
      setProjects(projectList);

      const scanGroups = await Promise.all(
        projectList.map(async (project) => {
          try {
            const res = await apiRequest<{ scans: ScanItem[] }>(
              `/projects/${project.id}/scans`
            );
            return (res.scans ?? []).map((scan) => ({
              project,
              scan,
            }));
          } catch {
            return [];
          }
        })
      );

      const allScans = scanGroups.flat();

      const rows = await Promise.all(
        allScans.map(async ({ project, scan }): Promise<ReportRow> => {
          let summary: ScanSummary = {
            total_findings: 0,
            critical_count: 0,
            high_count: 0,
            medium_count: 0,
            low_count: 0,
          };

          try {
            const detail = await apiRequest<{ summary: ScanSummary | null }>(
              `/scans/${scan.id}`
            );
            if (detail.summary) {
              summary = detail.summary;
            }
          } catch {
            // Keep zero summary if detail summary is not yet populated
          }

          return {
            scan_id: scan.id,
            project_id: project.id,
            project_name: project.name,
            status: scan.status,
            duration_ms: scan.duration_ms,
            scan_date: scan.completed_at || scan.started_at || scan.created_at,
            total_findings: summary.total_findings,
            critical_count: summary.critical_count,
            high_count: summary.high_count,
            medium_count: summary.medium_count,
            low_count: summary.low_count,
          };
        })
      );

      setReports(rows);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal memuat daftar laporan hasil scan."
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
    loadReports();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);

  async function handleExport(scanId: string, format: "json" | "pdf") {
    const token = getToken();
    if (!token) {
      router.replace("/login");
      return;
    }

    const key = `${scanId}:${format}`;
    setExportingKey(key);
    setExportError(null);
    try {
      const response = await fetch(
        `${RESOLVED_API_BASE}/scans/${scanId}/report/export?format=${format}`,
        {
          headers: {
            Authorization: `Bearer ${token}`,
          },
        }
      );

      if (!response.ok) {
        let message = `Gagal mengekspor laporan (${response.status})`;
        try {
          const data = await response.json();
          if (typeof data?.message === "string") message = data.message;
        } catch {
          // ignore non-JSON
        }
        throw new Error(message);
      }

      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `argus-report-${scanId}.${format}`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat mengekspor laporan."
      );
    } finally {
      setExportingKey(null);
    }
  }

  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return [...reports]
      .filter((r) => {
        if (projectFilter !== "all" && r.project_id !== projectFilter) {
          return false;
        }
        if (
          statusFilter !== "all" &&
          r.status.toLowerCase() !== statusFilter.toLowerCase()
        ) {
          return false;
        }
        if (dateFilter) {
          const rowDate = new Date(r.scan_date).toISOString().slice(0, 10);
          if (rowDate !== dateFilter) return false;
        }
        if (q) {
          const matchName = r.project_name.toLowerCase().includes(q);
          const matchId = r.scan_id.toLowerCase().includes(q);
          if (!matchName && !matchId) return false;
        }
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case "date_asc":
            return (
              new Date(a.scan_date).getTime() - new Date(b.scan_date).getTime()
            );
          case "findings_desc":
            return b.total_findings - a.total_findings;
          case "findings_asc":
            return a.total_findings - b.total_findings;
          case "date_desc":
          default:
            return (
              new Date(b.scan_date).getTime() - new Date(a.scan_date).getTime()
            );
        }
      });
  }, [reports, searchQuery, projectFilter, statusFilter, dateFilter, sortBy]);

  const overviewStats = useMemo(() => {
    const uniqueProjects = new Set(filteredReports.map((r) => r.project_id));
    const totalFindings = filteredReports.reduce(
      (sum, r) => sum + r.total_findings,
      0
    );
    const criticalFindings = filteredReports.reduce(
      (sum, r) => sum + r.critical_count,
      0
    );
    return {
      totalReports: filteredReports.length,
      projectsAnalyzed: uniqueProjects.size,
      totalFindings,
      criticalFindings,
    };
  }, [filteredReports]);

  const hasActiveFilter =
    Boolean(searchQuery.trim()) ||
    projectFilter !== "all" ||
    statusFilter !== "all" ||
    Boolean(dateFilter);

  return (
    <AppShell title="Reports">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white">Reports</h2>
            <p className="text-xs text-zinc-400 mt-1">
              Pusat dokumentasi hasil analisis, distribusi temuan, rekomendasi
              perbaikan, dan export laporan JSON/PDF.
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={loadReports}
            className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 text-xs text-zinc-200 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition self-start sm:self-center"
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Error Banners */}
        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-900/80 bg-red-950/40 px-4 py-3 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {exportError && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-red-900/80 bg-red-950/40 px-4 py-3 text-xs text-red-200">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
              <span>Export gagal: {exportError}</span>
            </div>
            <button
              type="button"
              onClick={() => setExportError(null)}
              className="text-[11px] text-zinc-400 hover:text-white transition"
            >
              Tutup
            </button>
          </div>
        )}

        {/* 1. Report Overview (4 Stat Cards) */}
        <section className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
            <p className="text-[11px] text-zinc-500">Total Reports</p>
            <p className="mt-2 text-2xl font-semibold text-white tabular-nums">
              {loading ? "—" : overviewStats.totalReports}
            </p>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
            <p className="text-[11px] text-zinc-500">Projects Analyzed</p>
            <p className="mt-2 text-2xl font-semibold text-white tabular-nums">
              {loading ? "—" : overviewStats.projectsAnalyzed}
            </p>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
            <p className="text-[11px] text-zinc-500">Total Findings</p>
            <p className="mt-2 text-2xl font-semibold text-white tabular-nums">
              {loading ? "—" : overviewStats.totalFindings}
            </p>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
            <p className="text-[11px] text-zinc-500">Critical Findings</p>
            <p
              className={`mt-2 text-2xl font-semibold tabular-nums ${
                overviewStats.criticalFindings > 0
                  ? "text-red-400"
                  : "text-white"
              }`}
            >
              {loading ? "—" : overviewStats.criticalFindings}
            </p>
          </div>
        </section>

        {/* 2. Search, Filter & Sorting */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 space-y-3">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4 relative">
              <Search
                className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.5}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama proyek atau Scan ID..."
                className="w-full h-9 rounded-lg border border-zinc-800 bg-black pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none transition"
              />
            </div>

            <div className="md:col-span-2">
              <select
                value={projectFilter}
                onChange={(e) => setProjectFilter(e.target.value)}
                aria-label="Filter proyek"
                className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
              >
                <option value="all">Semua Proyek</option>
                {projects.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter status"
                className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
              >
                <option value="all">Semua Status</option>
                <option value="completed">Completed</option>
                <option value="running">Running</option>
                <option value="queued">Queued</option>
                <option value="failed">Failed</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="Filter tanggal"
                className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <select
                value={sortBy}
                onChange={(e) =>
                  setSortBy(e.target.value as typeof sortBy)
                }
                aria-label="Urutkan laporan"
                className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
              >
                <option value="date_desc">Terbaru</option>
                <option value="date_asc">Terlama</option>
                <option value="findings_desc">Findings Terbanyak</option>
                <option value="findings_asc">Findings Tersedikit</option>
              </select>
            </div>
          </div>

          {hasActiveFilter && (
            <div className="flex items-center justify-between text-[11px] text-zinc-500">
              <span className="inline-flex items-center gap-1.5">
                <Filter className="h-3 w-3" strokeWidth={1.5} />
                Menampilkan {filteredReports.length} dari {reports.length}{" "}
                laporan
              </span>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setProjectFilter("all");
                  setStatusFilter("all");
                  setDateFilter("");
                }}
                className="text-zinc-300 hover:text-white transition"
              >
                Reset filter
              </button>
            </div>
          )}
        </section>

        {/* 3. Reports History Table */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden">
          {loading ? (
            <div className="p-6 space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-10 rounded-lg bg-zinc-900 animate-pulse"
                />
              ))}
            </div>
          ) : reports.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <FileText
                className="h-7 w-7 text-zinc-600 mx-auto"
                strokeWidth={1.5}
              />
              <p className="text-sm font-medium text-zinc-200">
                Belum ada laporan
              </p>
              <p className="text-xs text-zinc-500 max-w-md mx-auto">
                Laporan analisis akan tersedia secara otomatis setelah proyek
                kamu berhasil dianalisis melalui halaman Projects atau Scans.
              </p>
            </div>
          ) : filteredReports.length === 0 ? (
            <div className="p-12 text-center space-y-2">
              <Search
                className="h-7 w-7 text-zinc-600 mx-auto"
                strokeWidth={1.5}
              />
              <p className="text-sm font-medium text-zinc-200">
                Tidak ada laporan yang cocok dengan filter
              </p>
              <p className="text-xs text-zinc-500">
                Coba ubah kata kunci pencarian, proyek, tanggal, atau status
                scan.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800/80 bg-black/50 text-[10px] uppercase tracking-wider text-zinc-500">
                    <th className="py-3 px-4 font-medium">Scan ID</th>
                    <th className="py-3 px-4 font-medium">Project Name</th>
                    <th className="py-3 px-4 font-medium">Scan Date</th>
                    <th className="py-3 px-4 font-medium">Duration</th>
                    <th className="py-3 px-4 font-medium text-right">Total</th>
                    <th className="py-3 px-4 font-medium text-right">Crit</th>
                    <th className="py-3 px-4 font-medium text-right">High</th>
                    <th className="py-3 px-4 font-medium text-right">Med</th>
                    <th className="py-3 px-4 font-medium text-right">Low</th>
                    <th className="py-3 px-4 font-medium">Status</th>
                    <th className="py-3 px-4 font-medium text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/80 text-xs">
                  {filteredReports.map((row) => {
                    const isJsonBusy = exportingKey === `${row.scan_id}:json`;
                    const isPdfBusy = exportingKey === `${row.scan_id}:pdf`;
                    return (
                      <tr
                        key={row.scan_id}
                        className="hover:bg-zinc-900/40 transition"
                      >
                        <td className="py-3 px-4 font-mono text-[11px] text-zinc-300 whitespace-nowrap">
                          {row.scan_id.slice(0, 8)}...
                        </td>
                        <td className="py-3 px-4 font-medium text-white whitespace-nowrap">
                          <Link
                            href={`/reports/${row.scan_id}`}
                            className="hover:underline underline-offset-4"
                          >
                            {row.project_name}
                          </Link>
                        </td>
                        <td className="py-3 px-4 text-zinc-400 whitespace-nowrap tabular-nums">
                          {new Date(row.scan_date).toLocaleString("id-ID", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}
                        </td>
                        <td className="py-3 px-4 text-zinc-400 whitespace-nowrap tabular-nums">
                          {formatDuration(row.duration_ms)}
                        </td>
                        <td className="py-3 px-4 text-right font-medium text-zinc-100 tabular-nums">
                          {row.total_findings}
                        </td>
                        <td
                          className={`py-3 px-4 text-right tabular-nums ${
                            row.critical_count > 0
                              ? "text-red-400 font-semibold"
                              : "text-zinc-500"
                          }`}
                        >
                          {row.critical_count}
                        </td>
                        <td
                          className={`py-3 px-4 text-right tabular-nums ${
                            row.high_count > 0
                              ? "text-orange-400 font-medium"
                              : "text-zinc-500"
                          }`}
                        >
                          {row.high_count}
                        </td>
                        <td
                          className={`py-3 px-4 text-right tabular-nums ${
                            row.medium_count > 0
                              ? "text-yellow-400"
                              : "text-zinc-500"
                          }`}
                        >
                          {row.medium_count}
                        </td>
                        <td
                          className={`py-3 px-4 text-right tabular-nums ${
                            row.low_count > 0
                              ? "text-blue-400"
                              : "text-zinc-500"
                          }`}
                        >
                          {row.low_count}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-wider ${statusBadgeClass(
                              row.status
                            )}`}
                          >
                            {row.status}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              href={`/reports/${row.scan_id}`}
                              className="h-7 inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-black px-2.5 text-[11px] text-zinc-200 hover:border-zinc-500 hover:text-white transition"
                            >
                              <span>Detail</span>
                              <ArrowUpRight
                                className="h-3 w-3"
                                strokeWidth={1.5}
                              />
                            </Link>
                            <button
                              type="button"
                              disabled={isJsonBusy}
                              onClick={() => handleExport(row.scan_id, "json")}
                              title="Export JSON"
                              className="h-7 inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-black px-2 text-[11px] text-zinc-300 hover:border-zinc-500 hover:text-white disabled:opacity-50 transition"
                            >
                              <FileJson
                                className="h-3.5 w-3.5"
                                strokeWidth={1.5}
                              />
                              <span>{isJsonBusy ? "..." : "JSON"}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isPdfBusy}
                              onClick={() => handleExport(row.scan_id, "pdf")}
                              title="Export PDF"
                              className="h-7 inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-black px-2 text-[11px] text-zinc-300 hover:border-zinc-500 hover:text-white disabled:opacity-50 transition"
                            >
                              <Download
                                className="h-3.5 w-3.5"
                                strokeWidth={1.5}
                              />
                              <span>{isPdfBusy ? "..." : "PDF"}</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
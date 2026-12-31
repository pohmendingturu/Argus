import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  ChevronLeft,
  ChevronRight,
  Clock,
  FileText,
  Play,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Search,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import AppShell from "@/components/layout/AppShell";
import Modal from "@/components/ui/Modal";

interface ProjectItem {
  id: string;
  name: string;
  status?: string;
  total_files?: number;
  last_scan_at?: string | null;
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

interface ScanRow extends ScanItem {
  project_name: string;
  total_findings: number;
  critical_count: number;
}

type SortOption =
  | "date_desc"
  | "date_asc"
  | "duration_desc"
  | "duration_asc"
  | "findings_desc"
  | "findings_asc";

const PAGE_SIZE = 10;

function statusBadgeClass(status: string): string {
  switch (status.toLowerCase()) {
    case "completed":
      return "border-emerald-900/80 bg-emerald-950/40 text-emerald-300";
    case "running":
      return "border-blue-900/80 bg-blue-950/40 text-blue-300";
    case "queued":
      return "border-yellow-900/80 bg-yellow-950/40 text-yellow-300";
    case "failed":
      return "border-red-900/80 bg-red-950/40 text-red-300";
    default:
      return "border-zinc-800 bg-black text-zinc-400";
  }
}

function formatDuration(ms: number | null): string {
  if (ms === null || ms === undefined || ms < 0) return "—";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function formatElapsed(startedAt: string | null, createdAt: string, nowMs: number): string {
  const ref = startedAt || createdAt;
  const startMs = new Date(ref).getTime();
  if (Number.isNaN(startMs)) return "—";
  const diffSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function ScansPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [scans, setScans] = useState<ScanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Live clock for active scan elapsed time
  const [nowMs, setNowMs] = useState(() => Date.now());

  // Filters & sorting
  const [search, setSearch] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dateFilter, setDateFilter] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("date_desc");
  const [page, setPage] = useState(1);

  // Start Scan Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [startingScan, setStartingScan] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const loadAllScans = useCallback(
    async (silent = false) => {
      if (!silent) {
        setLoading(true);
        setError(null);
      }
      try {
        const projData = await apiRequest<{ projects: ProjectItem[] }>(
          "/projects"
        );
        const projectList = projData.projects ?? [];
        setProjects(projectList);

        const perProject = await Promise.all(
          projectList.map(async (project) => {
            try {
              const scanData = await apiRequest<{ scans: ScanItem[] }>(
                `/projects/${project.id}/scans`
              );
              return (scanData.scans ?? []).map((scan) => ({
                project,
                scan,
              }));
            } catch {
              return [];
            }
          })
        );

        const flatScans = perProject.flat();

        const rows = await Promise.all(
          flatScans.map(async ({ project, scan }): Promise<ScanRow> => {
            let total_findings = 0;
            let critical_count = 0;
            try {
              const detail = await apiRequest<{ summary: ScanSummary | null }>(
                `/scans/${scan.id}`
              );
              if (detail.summary) {
                total_findings = detail.summary.total_findings;
                critical_count = detail.summary.critical_count;
              }
            } catch {
              // Keep 0 if summary not available yet
            }
            return {
              ...scan,
              project_name: project.name,
              total_findings,
              critical_count,
            };
          })
        );

        setScans(rows);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        if (!silent) {
          setError(
            err instanceof ApiError
              ? err.message
              : "Gagal memuat riwayat pemindaian dari backend."
          );
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [router]
  );

  useEffect(() => {
    if (!router.isReady) return;
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    loadAllScans(false);
  }, [router.isReady, router, loadAllScans]);

  const activeScans = useMemo(
    () =>
      scans.filter((s) => {
        const st = s.status.toLowerCase();
        return st === "queued" || st === "running";
      }),
    [scans]
  );

  // Poll backend and tick elapsed clock only while there are active scans
  useEffect(() => {
    if (activeScans.length === 0) return;
    const clockTimer = setInterval(() => setNowMs(Date.now()), 1000);
    const pollTimer = setInterval(() => loadAllScans(true), 5000);
    return () => {
      clearInterval(clockTimer);
      clearInterval(pollTimer);
    };
  }, [activeScans.length, loadAllScans]);

  const filteredScans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...scans]
      .filter((s) => {
        if (projectFilter && s.project_id !== projectFilter) return false;
        if (statusFilter && s.status.toLowerCase() !== statusFilter) return false;
        if (dateFilter) {
          const d = new Date(s.created_at).toISOString().slice(0, 10);
          if (d !== dateFilter) return false;
        }
        if (q) {
          const matchName = s.project_name.toLowerCase().includes(q);
          const matchId = s.id.toLowerCase().includes(q);
          if (!matchName && !matchId) return false;
        }
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case "date_asc":
            return (
              new Date(a.created_at).getTime() -
              new Date(b.created_at).getTime()
            );
          case "duration_desc":
            return (b.duration_ms ?? -1) - (a.duration_ms ?? -1);
          case "duration_asc":
            return (a.duration_ms ?? Number.MAX_SAFE_INTEGER) -
              (b.duration_ms ?? Number.MAX_SAFE_INTEGER);
          case "findings_desc":
            return b.total_findings - a.total_findings;
          case "findings_asc":
            return a.total_findings - b.total_findings;
          case "date_desc":
          default:
            return (
              new Date(b.created_at).getTime() -
              new Date(a.created_at).getTime()
            );
        }
      });
  }, [scans, search, projectFilter, statusFilter, dateFilter, sortBy]);

  const overview = useMemo(() => {
    return {
      total: filteredScans.length,
      completed: filteredScans.filter(
        (s) => s.status.toLowerCase() === "completed"
      ).length,
      running: filteredScans.filter((s) => s.status.toLowerCase() === "running")
        .length,
      failed: filteredScans.filter((s) => s.status.toLowerCase() === "failed")
        .length,
    };
  }, [filteredScans]);

  const totalPages = Math.max(1, Math.ceil(filteredScans.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedScans = filteredScans.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const hasActiveFilter =
    Boolean(search.trim()) ||
    Boolean(projectFilter) ||
    Boolean(statusFilter) ||
    Boolean(dateFilter);

  function resetFilters() {
    setSearch("");
    setProjectFilter("");
    setStatusFilter("");
    setDateFilter("");
    setPage(1);
  }

  function openStartModal() {
    setStartError(null);
    setSelectedProjectId((prev) =>
      prev && projects.some((p) => p.id === prev)
        ? prev
        : projects[0]?.id ?? ""
    );
    setModalOpen(true);
  }

  async function handleStartScan() {
    if (!selectedProjectId) return;
    setStartingScan(true);
    setStartError(null);
    setSuccessMessage(null);
    try {
      const res = await apiRequest<{ scan: ScanItem }>(
        `/projects/${selectedProjectId}/scans`,
        { method: "POST" }
      );
      setModalOpen(false);
      setSuccessMessage(
        `Scan baru berhasil dibuat (ID: ${res.scan.id.slice(0, 8)}..., status: ${res.scan.status}).`
      );
      await loadAllScans(false);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setStartError(
        err instanceof ApiError
          ? err.message
          : "Gagal memulai scan baru. Pastikan proyek siap dianalisis."
      );
    } finally {
      setStartingScan(false);
    }
  }

  const selectedProject = projects.find((p) => p.id === selectedProjectId);

  return (
    <AppShell title="Scans">
      <div className="space-y-6">
        {/* Header & Scan Control */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white">Scans</h2>
            <p className="text-xs text-zinc-400 mt-1">
              Monitor and manage your project analysis activities.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
            <span className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1.5 text-[11px] text-zinc-300 tabular-nums">
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  activeScans.length > 0
                    ? "bg-blue-400 animate-pulse"
                    : "bg-zinc-600"
                }`}
              />
              {activeScans.length} aktif
            </span>
            <button
              type="button"
              disabled={loading}
              onClick={() => loadAllScans(false)}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 text-xs text-zinc-200 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={openStartModal}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-black hover:bg-zinc-200 transition"
            >
              <Play className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Start Scan</span>
            </button>
          </div>
        </div>

        {/* Alerts */}
        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-900/80 bg-red-950/40 px-4 py-3 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {successMessage && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-900/80 bg-emerald-950/40 px-4 py-3 text-xs text-emerald-200">
            <span>{successMessage}</span>
            <button
              type="button"
              onClick={() => setSuccessMessage(null)}
              className="text-[11px] text-zinc-400 hover:text-white transition"
            >
              Tutup
            </button>
          </div>
        )}

        {/* 01 — Scan Overview */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-zinc-500">
            <span className="font-mono text-zinc-400">01</span>
            <span>Scan Overview</span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
              <p className="text-[11px] text-zinc-500">Total Scans</p>
              <p className="mt-2 text-2xl font-semibold text-white tabular-nums">
                {loading ? "—" : overview.total}
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
              <p className="text-[11px] text-zinc-500">Completed</p>
              <p
                className={`mt-2 text-2xl font-semibold tabular-nums ${
                  overview.completed > 0 ? "text-emerald-400" : "text-white"
                }`}
              >
                {loading ? "—" : overview.completed}
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
              <p className="text-[11px] text-zinc-500">Running</p>
              <p
                className={`mt-2 text-2xl font-semibold tabular-nums ${
                  overview.running > 0 ? "text-blue-400" : "text-white"
                }`}
              >
                {loading ? "—" : overview.running}
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
              <p className="text-[11px] text-zinc-500">Failed</p>
              <p
                className={`mt-2 text-2xl font-semibold tabular-nums ${
                  overview.failed > 0 ? "text-red-400" : "text-white"
                }`}
              >
                {loading ? "—" : overview.failed}
              </p>
            </div>
          </div>
        </section>

        {/* 02 — Active Scan Monitor */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-zinc-500">
            <span className="font-mono text-zinc-400">02</span>
            <span>Active Scan Monitor</span>
          </div>

          {loading ? (
            <div className="h-24 rounded-2xl border border-zinc-800 bg-zinc-950 animate-pulse" />
          ) : activeScans.length === 0 ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 px-5 py-4 flex items-center gap-3 text-xs text-zinc-400">
              <Activity className="h-4 w-4 text-zinc-600 shrink-0" strokeWidth={1.5} />
              <span>
                No active scans. All analysis processes are currently idle.
              </span>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {activeScans.map((scan) => {
                const isRunning = scan.status.toLowerCase() === "running";
                return (
                  <div
                    key={scan.id}
                    className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 space-y-3"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <Link
                          href={`/scans/${scan.id}`}
                          className="text-sm font-medium text-white hover:underline underline-offset-4 truncate block"
                        >
                          {scan.project_name}
                        </Link>
                        <p className="text-[11px] font-mono text-zinc-500 mt-0.5 truncate">
                          {scan.id}
                        </p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-wider shrink-0 ${statusBadgeClass(
                          scan.status
                        )}`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            isRunning
                              ? "bg-blue-400 animate-pulse"
                              : "bg-yellow-400"
                          }`}
                        />
                        {scan.status}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-400 pt-2 border-t border-zinc-800/80">
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3" strokeWidth={1.5} />
                        Started: {formatDateTime(scan.started_at || scan.created_at)}
                      </span>
                      <span className="font-mono text-zinc-200 tabular-nums">
                        Elapsed: {formatElapsed(scan.started_at, scan.created_at, nowMs)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[11px] text-zinc-500">
                      <span>
                        {isRunning
                          ? "Analisis sedang berjalan di worker..."
                          : "Menunggu giliran worker..."}
                      </span>
                      <Link
                        href={`/scans/${scan.id}`}
                        className="text-zinc-200 hover:text-white inline-flex items-center gap-1"
                      >
                        <span>Monitor</span>
                        <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
                      </Link>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* 03 — Scan History */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-zinc-500">
              <span className="font-mono text-zinc-400">03</span>
              <span>Scan History</span>
            </div>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-[11px] text-zinc-300 hover:text-white transition"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                <span>Reset Filters</span>
              </button>
            )}
          </div>

          {/* Search & Filters */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4 relative">
              <Search
                className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.5}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Cari proyek atau Scan ID..."
                className="w-full h-9 rounded-lg border border-zinc-800 bg-black pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none transition"
              />
            </div>

            <div className="md:col-span-2">
              <select
                value={projectFilter}
                onChange={(e) => {
                  setProjectFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter proyek"
                className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
              >
                <option value="">Semua Proyek</option>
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
                onChange={(e) => {
                  setStatusFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter status"
                className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
              >
                <option value="">Semua Status</option>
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
                onChange={(e) => {
                  setDateFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter tanggal"
                className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
              />
            </div>

            <div className="md:col-span-2">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Urutkan scan"
                className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
              >
                <option value="date_desc">Terbaru</option>
                <option value="date_asc">Terlama</option>
                <option value="duration_desc">Durasi Terlama</option>
                <option value="duration_asc">Durasi Tercepat</option>
                <option value="findings_desc">Findings Terbanyak</option>
                <option value="findings_asc">Findings Tersedikit</option>
              </select>
            </div>
          </div>

          {/* Table */}
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden">
            {loading ? (
              <div className="p-6 space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-10 rounded-lg bg-zinc-900 animate-pulse"
                  />
                ))}
              </div>
            ) : scans.length === 0 ? (
              <div className="p-12 text-center space-y-2.5">
                <ScanLine
                  className="h-7 w-7 text-zinc-600 mx-auto"
                  strokeWidth={1.5}
                />
                <p className="text-sm font-medium text-zinc-200">
                  No scans available.
                </p>
                <p className="text-xs text-zinc-500">
                  Start your first project scan to see analysis results here.
                </p>
                <button
                  type="button"
                  onClick={openStartModal}
                  className="mt-2 h-8 inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-black hover:bg-zinc-200 transition"
                >
                  <Play className="h-3 w-3" strokeWidth={2} />
                  <span>Start Scan</span>
                </button>
              </div>
            ) : filteredScans.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <Search
                  className="h-7 w-7 text-zinc-600 mx-auto"
                  strokeWidth={1.5}
                />
                <p className="text-sm font-medium text-zinc-200">
                  Tidak ada scan yang sesuai dengan filter
                </p>
                <p className="text-xs text-zinc-500">
                  Ubah kata kunci pencarian atau reset filter untuk melihat
                  seluruh riwayat.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-2 h-8 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-zinc-100 hover:border-zinc-500 transition"
                >
                  <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                  <span>Reset Filters</span>
                </button>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-800/80 bg-black/50 text-[10px] uppercase tracking-wider text-zinc-500">
                        <th className="py-3 px-4 font-medium">Scan ID</th>
                        <th className="py-3 px-4 font-medium">Project</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-4 font-medium">Started At</th>
                        <th className="py-3 px-4 font-medium">Completed At</th>
                        <th className="py-3 px-4 font-medium">Duration</th>
                        <th className="py-3 px-4 font-medium text-right">
                          Findings
                        </th>
                        <th className="py-3 px-4 font-medium text-right">
                          Critical
                        </th>
                        <th className="py-3 px-4 font-medium text-right">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/80 text-xs">
                      {paginatedScans.map((scan) => (
                        <tr
                          key={scan.id}
                          className="hover:bg-zinc-900/40 transition"
                        >
                          <td className="py-3 px-4 font-mono text-[11px] text-zinc-300 whitespace-nowrap">
                            <Link
                              href={`/scans/${scan.id}`}
                              className="hover:text-white hover:underline underline-offset-4"
                            >
                              {scan.id.slice(0, 8)}...
                            </Link>
                          </td>
                          <td className="py-3 px-4 font-medium text-white whitespace-nowrap">
                            <Link
                              href={`/projects/${scan.project_id}`}
                              className="hover:underline underline-offset-4"
                            >
                              {scan.project_name}
                            </Link>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-wider ${statusBadgeClass(
                                scan.status
                              )}`}
                            >
                              {scan.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-zinc-400 whitespace-nowrap tabular-nums">
                            {formatDateTime(scan.started_at || scan.created_at)}
                          </td>
                          <td className="py-3 px-4 text-zinc-400 whitespace-nowrap tabular-nums">
                            {formatDateTime(scan.completed_at)}
                          </td>
                          <td className="py-3 px-4 text-zinc-300 whitespace-nowrap tabular-nums">
                            {formatDuration(scan.duration_ms)}
                          </td>
                          <td className="py-3 px-4 text-right text-zinc-100 font-medium tabular-nums">
                            {scan.status.toLowerCase() === "completed"
                              ? scan.total_findings
                              : "—"}
                          </td>
                          <td
                            className={`py-3 px-4 text-right tabular-nums ${
                              scan.status.toLowerCase() === "completed" &&
                              scan.critical_count > 0
                                ? "text-red-400 font-semibold"
                                : "text-zinc-500"
                            }`}
                          >
                            {scan.status.toLowerCase() === "completed"
                              ? scan.critical_count
                              : "—"}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <Link
                                href={`/scans/${scan.id}`}
                                className="h-7 inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-black px-2.5 text-[11px] text-zinc-200 hover:border-zinc-500 hover:text-white transition"
                              >
                                <span>Detail</span>
                                <ArrowUpRight
                                  className="h-3 w-3"
                                  strokeWidth={1.5}
                                />
                              </Link>
                              {scan.status.toLowerCase() === "completed" && (
                                <Link
                                  href={`/reports/${scan.id}`}
                                  className="h-7 inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-black px-2.5 text-[11px] text-zinc-300 hover:border-zinc-500 hover:text-white transition"
                                >
                                  <FileText
                                    className="h-3 w-3"
                                    strokeWidth={1.5}
                                  />
                                  <span>Report</span>
                                </Link>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {/* Pagination */}
                {totalPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-3 border-t border-zinc-800/80 text-xs text-zinc-400">
                    <span className="tabular-nums">
                      Halaman {currentPage} dari {totalPages} ({filteredScans.length}{" "}
                      scan)
                    </span>
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={currentPage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="h-7 w-7 inline-flex items-center justify-center rounded-lg border border-zinc-800 bg-black text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-40 transition"
                        aria-label="Halaman sebelumnya"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={currentPage >= totalPages}
                        onClick={() =>
                          setPage((p) => Math.min(totalPages, p + 1))
                        }
                        className="h-7 w-7 inline-flex items-center justify-center rounded-lg border border-zinc-800 bg-black text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-40 transition"
                        aria-label="Halaman berikutnya"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>

      {/* Start Scan Modal */}
      <Modal
        open={modalOpen}
        onClose={() => !startingScan && setModalOpen(false)}
        title="Start Scan"
        description="Pilih proyek yang ingin dianalisis. Scan baru akan langsung dimasukkan ke antrean worker."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={startingScan}
              onClick={() => setModalOpen(false)}
              className="h-9 rounded-lg border border-zinc-800 bg-black px-4 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={startingScan || !selectedProjectId}
              onClick={handleStartScan}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-40 transition"
            >
              <Play className="h-3.5 w-3.5" strokeWidth={2} />
              <span>{startingScan ? "Starting..." : "Start Scan"}</span>
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {startError && (
            <div className="rounded-xl border border-red-900/80 bg-red-950/40 px-3 py-2 text-xs text-red-200">
              {startError}
            </div>
          )}

          {projects.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 bg-black px-4 py-6 text-center space-y-2">
              <p className="text-xs text-zinc-400">
                Belum ada proyek yang tersedia untuk dipindai.
              </p>
              <Link
                href="/projects"
                onClick={() => setModalOpen(false)}
                className="inline-block text-xs text-white underline underline-offset-4 hover:text-zinc-300"
              >
                Buat proyek di halaman Projects
              </Link>
            </div>
          ) : (
            <>
              <div>
                <label
                  htmlFor="start-scan-project"
                  className="block text-xs text-zinc-300 mb-1.5"
                >
                  Pilih Proyek
                </label>
                <select
                  id="start-scan-project"
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {selectedProject && (
                <div className="rounded-xl border border-zinc-800 bg-black p-3.5 text-xs space-y-1.5">
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500">Project ID</span>
                    <span className="font-mono text-[11px] text-zinc-300">
                      {selectedProject.id.slice(0, 12)}...
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500">Status</span>
                    <span className="capitalize text-zinc-200">
                      {selectedProject.status || "active"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-zinc-500">Last Scan</span>
                    <span className="text-zinc-300 tabular-nums">
                      {selectedProject.last_scan_at
                        ? formatDateTime(selectedProject.last_scan_at)
                        : "Belum pernah"}
                    </span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </Modal>
    </AppShell>
  );
}
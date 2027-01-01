import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  AlertCircle,
  ArrowRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileJson,
  FileText,
  LayoutList,
  MoreHorizontal,
  RefreshCw,
  RotateCcw,
  Search,
  Table2,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import AppShell from "@/components/layout/AppShell";
import ActivityRibbon, {
  type ActivityPoint,
} from "@/components/ui/ActivityRibbon";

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

interface CategoryStat {
  category: string;
  count: number;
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
  by_category: CategoryStat[];
}

type ViewMode = "list" | "table";
type SortOption = "date_desc" | "date_asc" | "findings_desc" | "findings_asc";

const PAGE_SIZE = 8;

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

function formatDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatShortDate(value: string): string {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
  });
}

function formatCategoryLabel(category: string): string {
  switch (category.toLowerCase()) {
    case "security":
      return "Security issues";
    case "quality":
    case "code_quality":
      return "Code quality";
    case "secret":
    case "secrets":
      return "Secret leaks";
    case "dependency":
    case "dependencies":
      return "Dependency risks";
    case "structure":
    case "project_structure":
      return "Project structure";
    default:
      return category;
  }
}

function categoryBarColor(index: number): string {
  const colors = [
    "bg-amber-400",
    "bg-orange-400",
    "bg-red-500",
    "bg-sky-400",
  ];
  return colors[index % colors.length];
}

function statusBadgeClass(status: string): string {
  switch (status.toLowerCase()) {
    case "completed":
      return "border-emerald-900/70 bg-emerald-950/40 text-emerald-300";
    case "running":
      return "border-sky-900/70 bg-sky-950/40 text-sky-300";
    case "queued":
      return "border-yellow-900/70 bg-yellow-950/40 text-yellow-300";
    case "failed":
      return "border-red-900/80 bg-red-950/40 text-red-300";
    default:
      return "border-zinc-800 bg-zinc-900 text-zinc-400";
  }
}

function SeverityBarChart({
  counts,
}: {
  counts: {
    reports: number;
    low: number;
    medium: number;
    high: number;
    critical: number;
  };
}) {
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);

  const bars = [
    {
      key: "reports",
      label: "Reports",
      value: counts.reports,
      colorClass: "bg-slate-400",
    },
    {
      key: "low",
      label: "Low",
      value: counts.low,
      colorClass: "bg-sky-500",
    },
    {
      key: "medium",
      label: "Medium",
      value: counts.medium,
      colorClass: "bg-yellow-400",
    },
    {
      key: "high",
      label: "High",
      value: counts.high,
      colorClass: "bg-orange-400",
    },
    {
      key: "critical",
      label: "Critical",
      value: counts.critical,
      colorClass: "bg-red-500",
    },
  ];

  const maxVal = Math.max(...bars.map((b) => b.value), 1);
  const activeBar = bars.find((b) => b.key === hoveredKey) ?? null;

  return (
    <div className="relative pt-1">
      {activeBar && (
        <div className="pointer-events-none absolute -top-6 right-0 whitespace-nowrap rounded-md border border-zinc-700 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-100 shadow-lg z-10">
          {activeBar.label}: {activeBar.value}
        </div>
      )}
      <div
        className="h-14 flex items-end gap-1"
        onMouseLeave={() => setHoveredKey(null)}
      >
        {bars.map((bar) => {
          const pct =
            bar.value > 0
              ? Math.max(18, Math.round((bar.value / maxVal) * 100))
              : 8;
          return (
            <button
              key={bar.key}
              type="button"
              onMouseEnter={() => setHoveredKey(bar.key)}
              aria-label={`${bar.label}: ${bar.value}`}
              className="flex-1 h-full flex items-end focus:outline-none group"
            >
              <span
                className={`w-full rounded-t-[2px] transition-all ${
                  bar.value > 0
                    ? `${bar.colorClass} opacity-90 group-hover:opacity-100`
                    : "bg-zinc-800 group-hover:bg-zinc-700"
                }`}
                style={{ height: `${pct}%` }}
              />
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function ReportsPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [reports, setReports] = useState<ReportRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [exportingKey, setExportingKey] = useState<string | null>(null);

  // Filters, sorting, view & pagination
  const [viewMode, setViewMode] = useState<ViewMode>("list");
  const [searchQuery, setSearchQuery] = useState("");
  const [projectFilter, setProjectFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("date_desc");
  const [page, setPage] = useState(1);

  const loadReports = useCallback(async () => {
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
            return (res.scans ?? []).map((scan) => ({ project, scan }));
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
          let byCategory: CategoryStat[] = [];

          if (scan.status.toLowerCase() === "completed") {
            try {
              const reportRes = await apiRequest<{
                report?: {
                  summary?: ScanSummary;
                  by_category?: CategoryStat[];
                };
              }>(`/scans/${scan.id}/report`);

              if (reportRes.report?.summary) {
                summary = reportRes.report.summary;
              }
              if (Array.isArray(reportRes.report?.by_category)) {
                byCategory = reportRes.report!.by_category;
              }
            } catch {
              try {
                const detail = await apiRequest<{ summary: ScanSummary | null }>(
                  `/scans/${scan.id}`
                );
                if (detail.summary) {
                  summary = detail.summary;
                }
              } catch {
                // Keep zero summary
              }
            }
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
            by_category: byCategory,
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
          : "Failed to load analysis reports from the API."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (!router.isReady) return;
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    loadReports();
  }, [router.isReady, router, loadReports]);

  async function handleExport(scanId: string, format: "json" | "pdf") {
    const token = getToken();
    if (!token) {
      router.replace("/login");
      return;
    }

    const key = `${scanId}:${format}`;
    setExportingKey(key);
    setExportError(null);
    setNotice(null);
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
        let message = `Failed to export report (${response.status})`;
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
      setNotice(`Report exported as ${format.toUpperCase()}.`);
    } catch (err) {
      setExportError(
        err instanceof Error
          ? err.message
          : "An unexpected error occurred while exporting the report."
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

  useEffect(() => {
    setPage(1);
  }, [searchQuery, projectFilter, statusFilter, dateFilter, sortBy]);

  const totalPages = Math.max(1, Math.ceil(filteredReports.length / PAGE_SIZE));
  const paginatedReports = useMemo(() => {
    const start = (page - 1) * PAGE_SIZE;
    return filteredReports.slice(start, start + PAGE_SIZE);
  }, [filteredReports, page]);

  const analytics = useMemo(() => {
    const completed = filteredReports
      .filter((r) => r.status.toLowerCase() === "completed")
      .sort(
        (a, b) =>
          new Date(a.scan_date).getTime() - new Date(b.scan_date).getTime()
      );

    const uniqueProjects = new Set(completed.map((r) => r.project_id));

    const severityTotals = completed.reduce(
      (acc, r) => ({
        total: acc.total + r.total_findings,
        critical: acc.critical + r.critical_count,
        high: acc.high + r.high_count,
        medium: acc.medium + r.medium_count,
        low: acc.low + r.low_count,
      }),
      { total: 0, critical: 0, high: 0, medium: 0, low: 0 }
    );

    // Real ActivityRibbon series 1: completed reports grouped by date
    const reportsByDate = new Map<string, number>();
    completed.forEach((r) => {
      const key = formatShortDate(r.scan_date);
      reportsByDate.set(key, (reportsByDate.get(key) ?? 0) + 1);
    });
    const reportsRibbonData: ActivityPoint[] = Array.from(
      reportsByDate.entries()
    ).map(([label, value]) => ({ label, value }));

    // Real ActivityRibbon series 2: total findings per completed scan
    const findingsRibbonData: ActivityPoint[] = completed.map((r) => ({
      label: r.project_name.slice(0, 14),
      value: r.total_findings,
    }));

    // Categories aggregated from real /report by_category data
    const catMap = new Map<string, number>();
    completed.forEach((r) => {
      r.by_category.forEach((c) => {
        if (c.count > 0) {
          const key = c.category.toLowerCase();
          catMap.set(key, (catMap.get(key) ?? 0) + c.count);
        }
      });
    });

    const totalCatFindings = Array.from(catMap.values()).reduce(
      (sum, v) => sum + v,
      0
    );

    const categories = Array.from(catMap.entries())
      .map(([category, count]) => ({
        category,
        label: formatCategoryLabel(category),
        count,
        percent:
          totalCatFindings > 0
            ? Math.round((count / totalCatFindings) * 100)
            : 0,
      }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 4);

    return {
      totalReports: completed.length,
      projectsAnalyzed: uniqueProjects.size,
      criticalFindings: severityTotals.critical,
      totalFindings: severityTotals.total,
      severityTotals,
      reportsRibbonData,
      findingsRibbonData,
      categories,
    };
  }, [filteredReports]);

  const hasActiveFilter =
    Boolean(searchQuery.trim()) ||
    projectFilter !== "all" ||
    statusFilter !== "all" ||
    Boolean(dateFilter);

  function resetFilters() {
    setSearchQuery("");
    setProjectFilter("all");
    setStatusFilter("all");
    setDateFilter("");
  }

  return (
    <AppShell title="Reports" action={<></>}>
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h1 className="text-xl font-semibold tracking-tight text-white">
              Reports
            </h1>
            <p className="text-xs text-zinc-400 mt-1">
              Review, manage, and export your software analysis reports.
            </p>
          </div>
          <button
            type="button"
            disabled={loading}
            onClick={loadReports}
            className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 text-xs text-zinc-200 hover:border-zinc-700 hover:text-white disabled:opacity-50 transition self-start sm:self-auto"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
              strokeWidth={1.5}
            />
            <span>Refresh</span>
          </button>
        </div>

        {/* Feedback Banners */}
        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-900/80 bg-red-950/30 px-4 py-3 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {exportError && (
          <div className="flex items-start justify-between gap-3 rounded-xl border border-red-900/80 bg-red-950/30 px-4 py-3 text-xs text-red-200">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
              <span>Export failed: {exportError}</span>
            </div>
            <button
              type="button"
              onClick={() => setExportError(null)}
              className="text-[11px] text-zinc-400 hover:text-white transition"
            >
              Dismiss
            </button>
          </div>
        )}
        {notice && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-900/70 bg-emerald-950/30 px-4 py-3 text-xs text-emerald-200">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-[11px] text-zinc-400 hover:text-white transition"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Interactive ActivityRibbon Charts (powered by real API data) */}
        <section className="grid grid-cols-1 lg:grid-cols-2 gap-3.5">
          {loading ? (
            <>
              <div className="h-[228px] rounded-xl border border-zinc-800 bg-zinc-950 animate-pulse" />
              <div className="h-[228px] rounded-xl border border-zinc-800 bg-zinc-950 animate-pulse" />
            </>
          ) : (
            <>
              {analytics.reportsRibbonData.length > 0 ? (
                <ActivityRibbon
                  label="Completed reports"
                  unit="reports"
                  color="#10b981"
                  height={92}
                  data={analytics.reportsRibbonData}
                  formatValue={(v) => String(Math.round(v))}
                />
              ) : (
                <div className="rounded-xl border border-zinc-800/90 bg-zinc-950 p-5 flex flex-col justify-between min-h-[200px]">
                  <p className="text-xs font-medium text-zinc-300">
                    Completed reports
                  </p>
                  <p className="text-xs text-zinc-500">
                    No completed reports available for this filter yet.
                  </p>
                </div>
              )}

              {analytics.findingsRibbonData.length > 0 ? (
                <ActivityRibbon
                  label="Findings per scan"
                  unit="findings"
                  color={
                    analytics.criticalFindings > 0 ? "#f43f5e" : "#9280ff"
                  }
                  height={92}
                  data={analytics.findingsRibbonData}
                  formatValue={(v) => String(Math.round(v))}
                />
              ) : (
                <div className="rounded-xl border border-zinc-800/90 bg-zinc-950 p-5 flex flex-col justify-between min-h-[200px]">
                  <p className="text-xs font-medium text-zinc-300">
                    Findings per scan
                  </p>
                  <p className="text-xs text-zinc-500">
                    Run a scan to visualize findings trends across projects.
                  </p>
                </div>
              )}
            </>
          )}
        </section>

        {/* Summary & Breakdown Row */}
        <section className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {/* Severity Bar Chart Card */}
          <div className="rounded-xl border border-zinc-800/90 bg-zinc-950 p-4 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <p className="text-xs text-zinc-400">Total reports</p>
                <p className="mt-1 text-2xl font-semibold text-white tabular-nums leading-none">
                  {loading ? "—" : analytics.totalReports}
                </p>
              </div>
              <MoreHorizontal className="h-4 w-4 text-zinc-600 shrink-0" />
            </div>

            {loading ? (
              <div className="h-14 rounded bg-zinc-900 animate-pulse" />
            ) : (
              <SeverityBarChart
                counts={{
                  reports: analytics.totalReports,
                  low: analytics.severityTotals.low,
                  medium: analytics.severityTotals.medium,
                  high: analytics.severityTotals.high,
                  critical: analytics.severityTotals.critical,
                }}
              />
            )}
          </div>

          {/* Projects & Critical Snapshot */}
          <div className="rounded-xl border border-zinc-800/90 bg-zinc-950 p-4 flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs text-zinc-400">Risk overview</p>
              <MoreHorizontal className="h-4 w-4 text-zinc-600 shrink-0" />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <p className="text-[11px] text-zinc-500">Projects analyzed</p>
                <p className="mt-1 text-2xl font-semibold text-emerald-400 tabular-nums">
                  {loading ? "—" : analytics.projectsAnalyzed}
                </p>
              </div>
              <div>
                <p className="text-[11px] text-zinc-500">Critical findings</p>
                <p
                  className={`mt-1 text-2xl font-semibold tabular-nums ${
                    analytics.criticalFindings > 0
                      ? "text-red-400"
                      : "text-white"
                  }`}
                >
                  {loading ? "—" : analytics.criticalFindings}
                </p>
              </div>
            </div>
            <p className="text-[11px] text-zinc-500 tabular-nums">
              {analytics.totalFindings} total findings across filtered reports
            </p>
          </div>

          {/* Findings by Type */}
          <div className="rounded-xl border border-zinc-800/90 bg-zinc-950 p-4 flex flex-col justify-between gap-2.5">
            <div className="flex items-start justify-between gap-2">
              <p className="text-xs text-zinc-400">Findings by type</p>
              <MoreHorizontal className="h-4 w-4 text-zinc-600 shrink-0" />
            </div>

            {loading ? (
              <div className="space-y-2">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-3 rounded bg-zinc-900 animate-pulse"
                  />
                ))}
              </div>
            ) : analytics.categories.length === 0 ? (
              <div className="flex-1 flex items-center text-[11px] text-zinc-500">
                No categorized findings detected across current reports.
              </div>
            ) : (
              <div className="space-y-2">
                {analytics.categories.map((cat, idx) => (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="text-zinc-200 truncate pr-2">
                        {cat.label}
                      </span>
                      <span className="text-zinc-400 tabular-nums shrink-0">
                        {cat.percent}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-zinc-900 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${categoryBarColor(idx)}`}
                        style={{ width: `${Math.max(4, cat.percent)}%` }}
                        title={`${cat.label}: ${cat.count} (${cat.percent}%)`}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Compact Search & Filter Toolbar */}
        <section className="space-y-2.5">
          <div className="flex flex-col lg:flex-row lg:items-center gap-2.5">
            <div className="relative flex-1 min-w-0">
              <Search
                className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.5}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by project name or Scan ID..."
                className="w-full h-9 rounded-lg border border-zinc-800 bg-zinc-950 pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none transition"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <select
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  aria-label="Filter by project"
                  className="appearance-none h-9 rounded-lg border border-zinc-800 bg-zinc-950 pl-3 pr-7 text-xs text-zinc-200 focus:border-zinc-600 focus:outline-none cursor-pointer"
                >
                  <option value="all" className="bg-zinc-950">
                    All Projects
                  </option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id} className="bg-zinc-950">
                      {p.name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="h-3.5 w-3.5 text-zinc-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <div className="relative">
                <select
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value)}
                  aria-label="Filter by status"
                  className="appearance-none h-9 rounded-lg border border-zinc-800 bg-zinc-950 pl-3 pr-7 text-xs text-zinc-200 focus:border-zinc-600 focus:outline-none cursor-pointer"
                >
                  <option value="all" className="bg-zinc-950">
                    All Status
                  </option>
                  <option value="completed" className="bg-zinc-950">
                    Completed
                  </option>
                  <option value="running" className="bg-zinc-950">
                    Running
                  </option>
                  <option value="queued" className="bg-zinc-950">
                    Queued
                  </option>
                  <option value="failed" className="bg-zinc-950">
                    Failed
                  </option>
                </select>
                <ChevronDown className="h-3.5 w-3.5 text-zinc-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <input
                type="date"
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                aria-label="Filter by date"
                className="h-9 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-200 focus:border-zinc-600 focus:outline-none"
              />

              <div className="relative">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="Sort reports"
                  className="appearance-none h-9 rounded-lg border border-zinc-800 bg-zinc-950 pl-3 pr-7 text-xs text-zinc-200 focus:border-zinc-600 focus:outline-none cursor-pointer"
                >
                  <option value="date_desc" className="bg-zinc-950">
                    Newest first
                  </option>
                  <option value="date_asc" className="bg-zinc-950">
                    Oldest first
                  </option>
                  <option value="findings_desc" className="bg-zinc-950">
                    Most findings
                  </option>
                  <option value="findings_asc" className="bg-zinc-950">
                    Least findings
                  </option>
                </select>
                <ChevronDown className="h-3.5 w-3.5 text-zinc-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              <div className="inline-flex h-9 items-center rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  aria-label="Report list view"
                  className={`h-full rounded-md px-2 inline-flex items-center justify-center transition ${
                    viewMode === "list"
                      ? "bg-zinc-800 text-white"
                      : "text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  <LayoutList className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("table")}
                  aria-label="Table view"
                  className={`h-full rounded-md px-2 inline-flex items-center justify-center transition ${
                    viewMode === "table"
                      ? "bg-zinc-800 text-white"
                      : "text-zinc-500 hover:text-zinc-200"
                  }`}
                >
                  <Table2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between text-[11px] text-zinc-500">
            <span className="tabular-nums">
              Recent Reports · {filteredReports.length}{" "}
              {filteredReports.length === 1 ? "report" : "reports"}
            </span>
            {hasActiveFilter && (
              <button
                type="button"
                onClick={resetFilters}
                className="inline-flex items-center gap-1 text-zinc-300 hover:text-white transition"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                <span>Reset Filters</span>
              </button>
            )}
          </div>
        </section>

        {/* Recent Reports */}
        <section className="space-y-3">
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-28 rounded-xl border border-zinc-800 bg-zinc-950 animate-pulse"
                />
              ))}
            </div>
          ) : reports.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950 px-6 py-16 text-center space-y-2">
              <FileText
                className="h-8 w-8 text-zinc-600 mx-auto"
                strokeWidth={1.25}
              />
              <p className="text-sm font-medium text-white">No reports yet</p>
              <p className="text-xs text-zinc-500 max-w-md mx-auto">
                Reports are generated automatically after a project scan
                completes.
              </p>
            </div>
          ) : filteredReports.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950 px-6 py-14 text-center space-y-2">
              <Search
                className="h-7 w-7 text-zinc-600 mx-auto"
                strokeWidth={1.25}
              />
              <p className="text-sm font-medium text-white">
                No matching reports found
              </p>
              <p className="text-xs text-zinc-500">
                Try adjusting your search query or filters.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-2 h-8 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-zinc-100 hover:border-zinc-500 transition"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                <span>Clear Filters</span>
              </button>
            </div>
          ) : viewMode === "list" ? (
            <div className="space-y-3">
              {paginatedReports.map((row) => {
                const isCompleted = row.status.toLowerCase() === "completed";
                const isJsonBusy = exportingKey === `${row.scan_id}:json`;
                const isPdfBusy = exportingKey === `${row.scan_id}:pdf`;

                return (
                  <article
                    key={row.scan_id}
                    className="rounded-xl border border-zinc-800/90 bg-zinc-950 p-5 flex flex-col gap-4 hover:border-zinc-700 transition"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <Link
                            href={`/reports/${row.scan_id}`}
                            className="text-sm font-semibold text-white hover:underline underline-offset-4 truncate"
                          >
                            {row.project_name}
                          </Link>
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] capitalize ${statusBadgeClass(
                              row.status
                            )}`}
                          >
                            {row.status}
                          </span>
                        </div>
                        <p className="text-[11px] font-mono text-zinc-500 truncate">
                          Scan ID: {row.scan_id}
                        </p>
                      </div>

                      <div className="flex items-center gap-3 shrink-0">
                        <div className="text-left sm:text-right">
                          <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                            Total Findings
                          </p>
                          <p className="text-lg font-semibold text-white tabular-nums leading-tight">
                            {isCompleted ? row.total_findings : "—"}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-zinc-800/80 bg-black/60 px-3.5 py-2.5 text-xs">
                      {isCompleted ? (
                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 tabular-nums">
                          <span className="inline-flex items-center gap-1.5 text-red-400">
                            <span className="h-2 w-2 rounded-full bg-red-500" />
                            Critical{" "}
                            <strong className="font-semibold text-zinc-100">
                              {row.critical_count}
                            </strong>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-orange-400">
                            <span className="h-2 w-2 rounded-full bg-orange-500" />
                            High{" "}
                            <strong className="font-semibold text-zinc-100">
                              {row.high_count}
                            </strong>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-yellow-400">
                            <span className="h-2 w-2 rounded-full bg-yellow-500" />
                            Medium{" "}
                            <strong className="font-semibold text-zinc-100">
                              {row.medium_count}
                            </strong>
                          </span>
                          <span className="inline-flex items-center gap-1.5 text-blue-400">
                            <span className="h-2 w-2 rounded-full bg-blue-500" />
                            Low{" "}
                            <strong className="font-semibold text-zinc-100">
                              {row.low_count}
                            </strong>
                          </span>
                        </div>
                      ) : (
                        <p className="text-[11px] text-zinc-500">
                          {row.status.toLowerCase() === "failed"
                            ? "Scan failed — incomplete analysis report."
                            : "Scan still in progress — findings not finalized."}
                        </p>
                      )}

                      <div className="flex items-center gap-3 text-[11px] text-zinc-400 tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 text-zinc-500" />
                          {formatDuration(row.duration_ms)}
                        </span>
                        <span className="text-zinc-700">·</span>
                        <span>{formatDate(row.scan_date)}</span>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          disabled={!isCompleted || isJsonBusy}
                          onClick={() => handleExport(row.scan_id, "json")}
                          className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-black px-3 text-[11px] text-zinc-200 hover:border-zinc-600 hover:text-white disabled:opacity-40 transition"
                        >
                          <FileJson className="h-3.5 w-3.5" strokeWidth={1.5} />
                          <span>{isJsonBusy ? "Exporting..." : "JSON"}</span>
                        </button>
                        <button
                          type="button"
                          disabled={!isCompleted || isPdfBusy}
                          onClick={() => handleExport(row.scan_id, "pdf")}
                          className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-black px-3 text-[11px] text-zinc-200 hover:border-zinc-600 hover:text-white disabled:opacity-40 transition"
                        >
                          <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                          <span>{isPdfBusy ? "Generating..." : "PDF"}</span>
                        </button>
                      </div>

                      <Link
                        href={`/reports/${row.scan_id}`}
                        className="h-8 inline-flex items-center gap-1.5 rounded-lg bg-zinc-900 border border-zinc-800 px-3 text-xs font-medium text-white hover:border-zinc-600 transition"
                      >
                        <span>View Report</span>
                        <ArrowRight className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </Link>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-800 bg-black/50 text-[10px] uppercase tracking-wider text-zinc-500">
                      <th className="py-2.5 px-4 font-medium">Project</th>
                      <th className="py-2.5 px-4 font-medium">Scan ID</th>
                      <th className="py-2.5 px-4 font-medium">Date</th>
                      <th className="py-2.5 px-4 font-medium">Duration</th>
                      <th className="py-2.5 px-4 font-medium text-right">
                        Total
                      </th>
                      <th className="py-2.5 px-4 font-medium text-right">
                        Crit
                      </th>
                      <th className="py-2.5 px-4 font-medium text-right">
                        High
                      </th>
                      <th className="py-2.5 px-4 font-medium text-right">
                        Med
                      </th>
                      <th className="py-2.5 px-4 font-medium text-right">
                        Low
                      </th>
                      <th className="py-2.5 px-4 font-medium">Status</th>
                      <th className="py-2.5 px-4 font-medium text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/70 text-xs">
                    {paginatedReports.map((row) => {
                      const isCompleted =
                        row.status.toLowerCase() === "completed";
                      const isJsonBusy = exportingKey === `${row.scan_id}:json`;
                      const isPdfBusy = exportingKey === `${row.scan_id}:pdf`;

                      return (
                        <tr
                          key={row.scan_id}
                          className="hover:bg-zinc-900/40 transition"
                        >
                          <td className="py-3 px-4 font-medium text-white whitespace-nowrap">
                            <Link
                              href={`/reports/${row.scan_id}`}
                              className="hover:underline underline-offset-4"
                            >
                              {row.project_name}
                            </Link>
                          </td>
                          <td className="py-3 px-4 font-mono text-[11px] text-zinc-400 whitespace-nowrap">
                            {row.scan_id.slice(0, 8)}...
                          </td>
                          <td className="py-3 px-4 text-zinc-400 whitespace-nowrap tabular-nums">
                            {formatDate(row.scan_date)}
                          </td>
                          <td className="py-3 px-4 text-zinc-400 whitespace-nowrap tabular-nums">
                            {formatDuration(row.duration_ms)}
                          </td>
                          <td className="py-3 px-4 text-right font-medium text-zinc-100 tabular-nums">
                            {isCompleted ? row.total_findings : "—"}
                          </td>
                          <td className="py-3 px-4 text-right text-red-400 tabular-nums">
                            {isCompleted ? row.critical_count : "—"}
                          </td>
                          <td className="py-3 px-4 text-right text-orange-400 tabular-nums">
                            {isCompleted ? row.high_count : "—"}
                          </td>
                          <td className="py-3 px-4 text-right text-yellow-400 tabular-nums">
                            {isCompleted ? row.medium_count : "—"}
                          </td>
                          <td className="py-3 px-4 text-right text-blue-400 tabular-nums">
                            {isCompleted ? row.low_count : "—"}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] capitalize ${statusBadgeClass(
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
                                className="h-7 inline-flex items-center rounded-md border border-zinc-800 bg-black px-2.5 text-[11px] text-zinc-200 hover:border-zinc-600 hover:text-white transition"
                              >
                                View
                              </Link>
                              <button
                                type="button"
                                disabled={!isCompleted || isJsonBusy}
                                onClick={() => handleExport(row.scan_id, "json")}
                                className="h-7 inline-flex items-center rounded-md border border-zinc-800 bg-black px-2 text-[11px] text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-40 transition"
                              >
                                JSON
                              </button>
                              <button
                                type="button"
                                disabled={!isCompleted || isPdfBusy}
                                onClick={() => handleExport(row.scan_id, "pdf")}
                                className="h-7 inline-flex items-center rounded-md border border-zinc-800 bg-black px-2 text-[11px] text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-40 transition"
                              >
                                PDF
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}

          {/* Pagination */}
          {!loading && totalPages > 1 && (
            <div className="flex items-center justify-between pt-2 text-xs text-zinc-400">
              <span className="tabular-nums">
                Page {page} of {totalPages}
              </span>
              <div className="inline-flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="h-8 inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 hover:border-zinc-600 hover:text-white disabled:opacity-40 transition"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                  <span>Prev</span>
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="h-8 inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 hover:border-zinc-600 hover:text-white disabled:opacity-40 transition"
                >
                  <span>Next</span>
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
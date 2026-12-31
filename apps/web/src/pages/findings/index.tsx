import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  AlertCircle,
  ArrowUpRight,
  Layers,
  RefreshCw,
  RotateCcw,
  Search,
  ShieldAlert,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import AppShell from "@/components/layout/AppShell";
import type { Finding, FindingSummaryStats } from "@/types/finding";

interface ProjectItem {
  id: string;
  name: string;
}

type GroupByOption = "none" | "project" | "severity" | "category" | "file";
type SortOption =
  | "severity_desc"
  | "severity_asc"
  | "date_desc"
  | "date_asc"
  | "file_asc"
  | "project_asc";

function severityBadgeClass(severity: string): string {
  switch (severity.toLowerCase()) {
    case "critical":
      return "border-red-900/80 bg-red-950/50 text-red-300 font-semibold";
    case "high":
      return "border-orange-900/80 bg-orange-950/50 text-orange-300 font-medium";
    case "medium":
      return "border-yellow-900/80 bg-yellow-950/50 text-yellow-300";
    case "low":
      return "border-emerald-900/80 bg-emerald-950/50 text-emerald-300";
    default:
      return "border-zinc-800 bg-zinc-900 text-zinc-300";
  }
}

function statusBadgeClass(status: string): string {
  switch (status.toLowerCase()) {
    case "open":
      return "border-zinc-700 bg-zinc-900 text-zinc-100";
    case "resolved":
      return "border-emerald-900/80 bg-emerald-950/40 text-emerald-300";
    case "ignored":
      return "border-zinc-800 bg-black text-zinc-500";
    default:
      return "border-zinc-800 bg-black text-zinc-400";
  }
}

function formatCategoryLabel(category: string): string {
  switch (category.toLowerCase()) {
    case "security":
      return "Security Analysis";
    case "quality":
    case "code_quality":
      return "Code Quality";
    case "secret":
    case "secrets":
      return "Secret Detection";
    case "dependency":
    case "dependencies":
      return "Dependency Analysis";
    default:
      return category;
  }
}

const EMPTY_SUMMARY: FindingSummaryStats = {
  total: 0,
  open: 0,
  resolved: 0,
  ignored: 0,
  critical: 0,
  high: 0,
  medium: 0,
  low: 0,
};

export default function FindingsPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [summary, setSummary] = useState<FindingSummaryStats>(EMPTY_SUMMARY);
  const [availableCategories, setAvailableCategories] = useState<string[]>([]);
  const [availableSources, setAvailableSources] = useState<string[]>([]);

  // Filter & Sort state
  const [search, setSearch] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [projectFilter, setProjectFilter] = useState("");
  const [scanIdFilter, setScanIdFilter] = useState("");
  const [severityFilter, setSeverityFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [sourceFilter, setSourceFilter] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("severity_desc");
  const [groupBy, setGroupBy] = useState<GroupByOption>("none");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);

  // Debounce search input
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(search.trim());
    }, 250);
    return () => clearTimeout(timer);
  }, [search]);

  // Read initial query params
  useEffect(() => {
    if (!router.isReady) return;
    if (!getToken()) {
      router.replace("/login");
      return;
    }

    if (typeof router.query.scan_id === "string") {
      setScanIdFilter(router.query.scan_id.trim());
    }
    if (typeof router.query.project_id === "string") {
      setProjectFilter(router.query.project_id.trim());
    }

    apiRequest<{ projects: ProjectItem[] }>("/projects")
      .then((res) => setProjects(res.projects ?? []))
      .catch(() => {
        // Project dropdown fallback handled gracefully
      });

    setInitialized(true);
  }, [router.isReady, router.query.scan_id, router.query.project_id, router]);

  const loadFindings = useCallback(async () => {
    if (!initialized) return;
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams();
      if (projectFilter) params.set("project_id", projectFilter);
      if (severityFilter) params.set("severity", severityFilter);
      if (categoryFilter) params.set("category", categoryFilter);
      if (statusFilter) params.set("status", statusFilter);
      if (sourceFilter) params.set("source", sourceFilter);
      if (debouncedSearch) params.set("search", debouncedSearch);
      if (sortBy) params.set("sort", sortBy);

      const query = params.toString();
      const endpoint = scanIdFilter
        ? `/scans/${scanIdFilter}/findings${query ? `?${query}` : ""}`
        : `/findings${query ? `?${query}` : ""}`;

      const data = await apiRequest<{
        findings?: Finding[];
        summary?: FindingSummaryStats;
      }>(endpoint);

      const items = data.findings ?? [];
      setFindings(items);
      setSummary(
        data.summary ?? {
          total: items.length,
          open: items.filter((f) => f.status === "open").length,
          resolved: items.filter((f) => f.status === "resolved").length,
          ignored: items.filter((f) => f.status === "ignored").length,
          critical: items.filter((f) => f.severity === "critical").length,
          high: items.filter((f) => f.severity === "high").length,
          medium: items.filter((f) => f.severity === "medium").length,
          low: items.filter((f) => f.severity === "low").length,
        }
      );

      // Keep category & source options populated
      setAvailableCategories((prev) =>
        Array.from(
          new Set([...prev, ...items.map((f) => f.category).filter(Boolean)])
        ).sort()
      );
      setAvailableSources((prev) =>
        Array.from(
          new Set([...prev, ...items.map((f) => f.source).filter(Boolean)])
        ).sort()
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal memuat daftar temuan dari backend."
      );
    } finally {
      setLoading(false);
    }
  }, [
    initialized,
    projectFilter,
    scanIdFilter,
    severityFilter,
    categoryFilter,
    statusFilter,
    sourceFilter,
    debouncedSearch,
    sortBy,
    router,
  ]);

  useEffect(() => {
    loadFindings();
  }, [loadFindings]);

  const hasActiveFilter =
    Boolean(search.trim()) ||
    Boolean(projectFilter) ||
    Boolean(scanIdFilter) ||
    Boolean(severityFilter) ||
    Boolean(categoryFilter) ||
    Boolean(statusFilter) ||
    Boolean(sourceFilter);

  function resetFilters() {
    setSearch("");
    setDebouncedSearch("");
    setProjectFilter("");
    setScanIdFilter("");
    setSeverityFilter("");
    setCategoryFilter("");
    setStatusFilter("");
    setSourceFilter("");
    if (router.query.scan_id || router.query.project_id) {
      router.replace("/findings", undefined, { shallow: true });
    }
  }

  const groupedFindings = useMemo(() => {
    if (groupBy === "none") {
      return [{ label: "", items: findings }];
    }

    const map = new Map<string, Finding[]>();
    for (const item of findings) {
      let key = "Lainnya";
      if (groupBy === "project") {
        key = item.project_name || "Unknown Project";
      } else if (groupBy === "severity") {
        key = item.severity.toUpperCase();
      } else if (groupBy === "category") {
        key = formatCategoryLabel(item.category);
      } else if (groupBy === "file") {
        key = item.file || "Unknown File";
      }

      const list = map.get(key) ?? [];
      list.push(item);
      map.set(key, list);
    }

    return Array.from(map.entries()).map(([label, items]) => ({
      label,
      items,
    }));
  }, [findings, groupBy]);

  const totalForBars = summary.total;
  const severityRows = [
    {
      label: "Critical",
      count: summary.critical,
      barClass: "bg-red-500",
      textClass: "text-red-400",
    },
    {
      label: "High",
      count: summary.high,
      barClass: "bg-orange-500",
      textClass: "text-orange-400",
    },
    {
      label: "Medium",
      count: summary.medium,
      barClass: "bg-yellow-500",
      textClass: "text-yellow-400",
    },
    {
      label: "Low",
      count: summary.low,
      barClass: "bg-emerald-500",
      textClass: "text-emerald-400",
    },
  ];

  return (
    <AppShell title="Findings">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white">Findings</h2>
            <p className="text-xs text-zinc-400 mt-1">
              Explore and manage software analysis findings across your
              projects.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-center">
            {scanIdFilter && (
              <span className="text-[11px] font-mono text-zinc-400 border border-zinc-800 bg-zinc-950 rounded-lg px-2.5 py-1.5">
                scan: {scanIdFilter.slice(0, 8)}...
              </span>
            )}
            <button
              type="button"
              disabled={loading}
              onClick={loadFindings}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 text-xs text-zinc-200 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Error State */}
        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-900/80 bg-red-950/40 px-4 py-3 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {/* 01 — Findings Overview */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-zinc-500">
            <span className="font-mono text-zinc-400">01</span>
            <span>Findings Overview</span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
              <p className="text-[11px] text-zinc-500">Total Findings</p>
              <p className="mt-2 text-2xl font-semibold text-white tabular-nums">
                {loading ? "—" : summary.total}
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
              <p className="text-[11px] text-zinc-500">Open Findings</p>
              <p className="mt-2 text-2xl font-semibold text-white tabular-nums">
                {loading ? "—" : summary.open}
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
              <p className="text-[11px] text-zinc-500">Critical</p>
              <p
                className={`mt-2 text-2xl font-semibold tabular-nums ${
                  summary.critical > 0 ? "text-red-400" : "text-white"
                }`}
              >
                {loading ? "—" : summary.critical}
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
              <p className="text-[11px] text-zinc-500">Resolved</p>
              <p
                className={`mt-2 text-2xl font-semibold tabular-nums ${
                  summary.resolved > 0 ? "text-emerald-400" : "text-white"
                }`}
              >
                {loading ? "—" : summary.resolved}
              </p>
            </div>
          </div>
        </section>

        {/* 02 — Severity Distribution */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-zinc-500">
            <span className="font-mono text-zinc-400">02</span>
            <span>Severity Distribution</span>
          </div>
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
            {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-10 rounded-lg bg-zinc-900 animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
                {severityRows.map((row) => {
                  const pct =
                    totalForBars > 0
                      ? Math.round((row.count / totalForBars) * 100)
                      : 0;
                  return (
                    <div key={row.label} className="space-y-1.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className={`font-medium ${row.textClass}`}>
                          {row.label}
                        </span>
                        <span className="text-zinc-300 tabular-nums">
                          {row.count}{" "}
                          <span className="text-zinc-500">({pct}%)</span>
                        </span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-zinc-900 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${row.barClass} transition-all`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 03 — Search & Filters */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-zinc-500">
              <span className="font-mono text-zinc-400">03</span>
              <span>Search & Filters</span>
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

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div className="md:col-span-4 relative">
                <Search
                  className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.5}
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari judul, rule ID, file, atau proyek..."
                  className="w-full h-9 rounded-lg border border-zinc-800 bg-black pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none transition"
                />
              </div>

              <div className="md:col-span-2">
                <select
                  value={projectFilter}
                  onChange={(e) => setProjectFilter(e.target.value)}
                  aria-label="Filter project"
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
                  value={severityFilter}
                  onChange={(e) => setSeverityFilter(e.target.value)}
                  aria-label="Filter severity"
                  className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
                >
                  <option value="">Semua Severity</option>
                  <option value="critical">Critical</option>
                  <option value="high">High</option>
                  <option value="medium">Medium</option>
                  <option value="low">Low</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  value={categoryFilter}
                  onChange={(e) => setCategoryFilter(e.target.value)}
                  aria-label="Filter category"
                  className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
                >
                  <option value="">Semua Kategori</option>
                  {availableCategories.map((cat) => (
                    <option key={cat} value={cat}>
                      {formatCategoryLabel(cat)}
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
                  <option value="">Semua Status</option>
                  <option value="open">Open</option>
                  <option value="resolved">Resolved</option>
                  <option value="ignored">Ignored</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-1">
              <select
                value={sourceFilter}
                onChange={(e) => setSourceFilter(e.target.value)}
                aria-label="Filter scanner source"
                className="h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
              >
                <option value="">Semua Scanner</option>
                {availableSources.map((src) => (
                  <option key={src} value={src}>
                    {src}
                  </option>
                ))}
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sort findings"
                className="h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
              >
                <option value="severity_desc">Sort: Severity Tertinggi</option>
                <option value="severity_asc">Sort: Severity Terendah</option>
                <option value="date_desc">Sort: Terbaru</option>
                <option value="date_asc">Sort: Terlama</option>
                <option value="file_asc">Sort: Nama File</option>
                <option value="project_asc">Sort: Nama Proyek</option>
              </select>

              <div className="relative flex items-center">
                <Layers
                  className="h-3.5 w-3.5 text-zinc-500 absolute left-3 pointer-events-none"
                  strokeWidth={1.5}
                />
                <select
                  value={groupBy}
                  onChange={(e) => setGroupBy(e.target.value as GroupByOption)}
                  aria-label="Group findings"
                  className="w-full h-9 rounded-lg border border-zinc-800 bg-black pl-9 pr-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
                >
                  <option value="none">Group: Tidak Ada</option>
                  <option value="project">Group: By Project</option>
                  <option value="severity">Group: By Severity</option>
                  <option value="category">Group: By Category</option>
                  <option value="file">Group: By File</option>
                </select>
              </div>
            </div>
          </div>
        </section>

        {/* 04 — Findings Explorer */}
        <section className="space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-zinc-500">
              <span className="font-mono text-zinc-400">04</span>
              <span>Findings Explorer</span>
            </div>
            <span className="text-[11px] text-zinc-500 tabular-nums">
              {loading ? "Memuat..." : `${findings.length} temuan`}
            </span>
          </div>

          {loading ? (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 space-y-3">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className="h-11 rounded-lg bg-zinc-900 animate-pulse"
                />
              ))}
            </div>
          ) : findings.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-12 text-center space-y-2">
              <ShieldAlert
                className="h-7 w-7 text-zinc-600 mx-auto"
                strokeWidth={1.5}
              />
              <p className="text-sm font-medium text-zinc-200">
                {hasActiveFilter
                  ? "Tidak ada hasil sesuai filter"
                  : "Belum ada temuan"}
              </p>
              <p className="text-xs text-zinc-500 max-w-md mx-auto">
                {hasActiveFilter
                  ? "Tidak ada temuan yang cocok dengan kombinasi pencarian dan filter saat ini."
                  : "Temuan analisis akan muncul di sini setelah proyek selesai dipindai."}
              </p>
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-2 h-8 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-zinc-100 hover:border-zinc-500 transition"
                >
                  <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                  <span>Reset Filters</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-4">
              {groupedFindings.map((group) => (
                <div
                  key={group.label || "__all"}
                  className="rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden"
                >
                  {group.label && (
                    <div className="flex items-center justify-between px-4 py-2.5 border-b border-zinc-800/80 bg-black/60">
                      <span className="text-xs font-semibold text-white">
                        {group.label}
                      </span>
                      <span className="text-[11px] text-zinc-500 tabular-nums">
                        {group.items.length} temuan
                      </span>
                    </div>
                  )}

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-zinc-800/80 bg-black/40 text-[10px] uppercase tracking-wider text-zinc-500">
                          <th className="py-3 px-4 font-medium">Severity</th>
                          <th className="py-3 px-4 font-medium">Finding</th>
                          <th className="py-3 px-4 font-medium">Project</th>
                          <th className="py-3 px-4 font-medium">Category</th>
                          <th className="py-3 px-4 font-medium">Location</th>
                          <th className="py-3 px-4 font-medium">Status</th>
                          <th className="py-3 px-4 font-medium text-right">
                            Action
                          </th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/80 text-xs">
                        {group.items.map((item) => (
                          <tr
                            key={item.id}
                            className="hover:bg-zinc-900/40 transition"
                          >
                            <td className="py-3 px-4 whitespace-nowrap align-top">
                              <span
                                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-wider ${severityBadgeClass(
                                  item.severity
                                )}`}
                              >
                                {item.severity}
                              </span>
                            </td>
                            <td className="py-3 px-4 min-w-[260px] align-top">
                              <Link
                                href={`/findings/${item.id}`}
                                className="font-medium text-white hover:underline underline-offset-4 block"
                              >
                                {item.title}
                              </Link>
                              <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-zinc-500">
                                <span className="font-mono text-zinc-400">
                                  {item.rule_id}
                                </span>
                                {item.source && <span>· {item.source}</span>}
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap text-zinc-300 align-top">
                              {item.project_name || "—"}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap text-zinc-400 align-top">
                              {formatCategoryLabel(item.category)}
                            </td>
                            <td className="py-3 px-4 font-mono text-[11px] text-zinc-400 whitespace-nowrap align-top">
                              {item.file}
                              {item.line != null ? `:${item.line}` : ""}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap align-top">
                              <span
                                className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-wider ${statusBadgeClass(
                                  item.status
                                )}`}
                              >
                                {item.status}
                              </span>
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap align-top">
                              <Link
                                href={`/findings/${item.id}`}
                                className="h-7 inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-black px-2.5 text-[11px] text-zinc-200 hover:border-zinc-500 hover:text-white transition"
                              >
                                <span>Detail</span>
                                <ArrowUpRight
                                  className="h-3 w-3"
                                  strokeWidth={1.5}
                                />
                              </Link>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
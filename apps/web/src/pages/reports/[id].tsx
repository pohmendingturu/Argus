import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  Clock,
  Download,
  FileJson,
  FileWarning,
  Info,
  Search,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import AppShell from "@/components/layout/AppShell";

interface ReportPayload {
  argus_version?: string;
  project?: {
    id: string;
    name: string;
    description: string | null;
    languages: string[];
    frameworks: string[];
    total_files: number;
    total_dirs: number;
    size_bytes: number;
  };
  scan: {
    scan_id: string;
    project_id: string;
    project_name: string;
    status: string;
    duration_ms: number | null;
    error_message?: string | null;
    started_at: string | null;
    completed_at: string | null;
    created_at: string;
  };
  tools: {
    tool_name: string;
    tool_version: string | null;
    ruleset_version: string | null;
    status: string;
  }[];
  summary: {
    total_findings: number;
    critical_count: number;
    high_count: number;
    medium_count: number;
    low_count: number;
  };
  by_category: {
    category: string;
    count: number;
    critical_count?: number;
    high_count?: number;
    medium_count?: number;
    low_count?: number;
  }[];
  findings?: {
    id: string;
    rule_id: string;
    category: string;
    severity: string;
    title: string;
    file: string;
    line: number;
    description: string;
    recommendation: string;
    source: string;
    status: string;
    evidence_masked: string | null;
  }[];
}

type DetailTab = "findings" | "scanners" | "metadata";

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:8000"
).replace(/\/+$/, "");

const RESOLVED_API_BASE = API_BASE_URL.endsWith("/api/v1")
  ? API_BASE_URL
  : `${API_BASE_URL}/api/v1`;

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function formatDuration(ms: number | null): string {
  if (ms === null || ms === undefined || ms < 0) return "—";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatCategoryLabel(category: string): string {
  switch (category.toLowerCase()) {
    case "security":
      return "Security";
    case "quality":
    case "code_quality":
      return "Code Quality";
    case "secret":
    case "secrets":
      return "Secrets";
    case "dependency":
    case "dependencies":
      return "Dependencies";
    case "structure":
    case "project_structure":
      return "Project Structure";
    default:
      return category;
  }
}

function severityBadgeClass(severity: string): string {
  switch (severity.toLowerCase()) {
    case "critical":
      return "border-red-900/80 bg-red-950/60 text-red-300";
    case "high":
      return "border-orange-900/80 bg-orange-950/60 text-orange-300";
    case "medium":
      return "border-yellow-900/80 bg-yellow-950/60 text-yellow-300";
    case "low":
      return "border-blue-900/80 bg-blue-950/60 text-blue-300";
    default:
      return "border-zinc-800 bg-zinc-900 text-zinc-300";
  }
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

export default function ReportDetailPage() {
  const router = useRouter();
  const scanId =
    typeof router.query.id === "string" ? router.query.id.trim() : "";

  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"json" | "pdf" | null>(null);

  const [activeTab, setActiveTab] = useState<DetailTab>("findings");
  const [findingSearch, setFindingSearch] = useState("");
  const [severityFilter, setSeverityFilter] = useState("all");
  const [categoryFilter, setCategoryFilter] = useState("all");

  const loadReport = useCallback(async () => {
    if (!scanId) return;
    setLoading(true);
    setError(null);
    setExportError(null);
    try {
      const res = await apiRequest<{ report: ReportPayload }>(
        `/scans/${scanId}/report`
      );
      setReport(res.report ?? null);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to load analysis report."
      );
    } finally {
      setLoading(false);
    }
  }, [scanId, router]);

  useEffect(() => {
    if (!router.isReady) return;
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    if (scanId) loadReport();
  }, [router.isReady, scanId, router, loadReport]);

  async function handleExport(format: "json" | "pdf") {
    if (!scanId) return;
    const token = getToken();
    if (!token) {
      router.replace("/login");
      return;
    }

    setExporting(format);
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
        let message = `Failed to export report (${response.status})`;
        try {
          const data = await response.json();
          if (typeof data?.message === "string") message = data.message;
        } catch {
          // ignore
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
          : "An unexpected error occurred while exporting the report."
      );
    } finally {
      setExporting(null);
    }
  }

  const totalFindings = report?.summary.total_findings ?? 0;
  const severityRows = [
    {
      key: "critical",
      label: "Critical",
      count: report?.summary.critical_count ?? 0,
      barClass: "bg-red-500",
      textClass: "text-red-400",
    },
    {
      key: "high",
      label: "High",
      count: report?.summary.high_count ?? 0,
      barClass: "bg-orange-500",
      textClass: "text-orange-400",
    },
    {
      key: "medium",
      label: "Medium",
      count: report?.summary.medium_count ?? 0,
      barClass: "bg-yellow-500",
      textClass: "text-yellow-400",
    },
    {
      key: "low",
      label: "Low",
      count: report?.summary.low_count ?? 0,
      barClass: "bg-blue-500",
      textClass: "text-blue-400",
    },
  ];

  const categoriesWithData = useMemo(() => {
    return (report?.by_category ?? []).filter((c) => c.count > 0);
  }, [report?.by_category]);

  const filteredFindings = useMemo(() => {
    const q = findingSearch.trim().toLowerCase();
    return (report?.findings ?? []).filter((item) => {
      if (
        severityFilter !== "all" &&
        item.severity.toLowerCase() !== severityFilter
      ) {
        return false;
      }
      if (
        categoryFilter !== "all" &&
        item.category.toLowerCase() !== categoryFilter.toLowerCase()
      ) {
        return false;
      }
      if (q) {
        const hay = `${item.title} ${item.rule_id} ${item.file} ${item.source}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [report?.findings, findingSearch, severityFilter, categoryFilter]);

  const isCompleted = report?.scan.status.toLowerCase() === "completed";
  const isProcessing =
    report?.scan.status.toLowerCase() === "queued" ||
    report?.scan.status.toLowerCase() === "running";
  const isFailed = report?.scan.status.toLowerCase() === "failed";

  return (
    <AppShell title="Report Detail" action={<></>}>
      <div className="space-y-6">
        {/* A. Report Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <Link
              href="/reports"
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Back to Reports</span>
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-semibold tracking-tight text-white truncate">
                {report?.scan.project_name || "Report Detail"}
              </h1>
              {report && (
                <span
                  className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] capitalize ${statusBadgeClass(
                    report.scan.status
                  )}`}
                >
                  {report.scan.status}
                </span>
              )}
            </div>
            {scanId && (
              <p className="text-[11px] font-mono text-zinc-500">
                Report ID / Scan ID: {scanId}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={!report || !isCompleted || exporting !== null}
              onClick={() => handleExport("json")}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 text-xs font-medium text-zinc-100 hover:border-zinc-600 disabled:opacity-40 transition"
            >
              <FileJson className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>{exporting === "json" ? "Exporting..." : "Export JSON"}</span>
            </button>
            <button
              type="button"
              disabled={!report || !isCompleted || exporting !== null}
              onClick={() => handleExport("pdf")}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-40 transition"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{exporting === "pdf" ? "Generating..." : "Export PDF"}</span>
            </button>
          </div>
        </div>

        {/* Export Error */}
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

        {loading ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-4 gap-3">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-32 rounded-xl border border-zinc-800 bg-zinc-950 animate-pulse"
                />
              ))}
            </div>
            <div className="h-64 rounded-xl border border-zinc-800 bg-zinc-950 animate-pulse" />
          </div>
        ) : error || !report ? (
          <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950 p-12 text-center space-y-2">
            <FileWarning
              className="h-7 w-7 text-zinc-500 mx-auto"
              strokeWidth={1.5}
            />
            <p className="text-sm font-medium text-white">
              Report not available
            </p>
            <p className="text-xs text-zinc-500">
              {error || "This scan report does not exist or cannot be accessed."}
            </p>
          </div>
        ) : (
          <>
            {/* Status Notices */}
            {isProcessing && (
              <div className="flex items-start gap-2.5 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-xs text-zinc-200">
                <Clock className="h-4 w-4 shrink-0 text-zinc-300 mt-0.5" />
                <span>
                  This scan is still{" "}
                  <strong className="uppercase">{report.scan.status}</strong>.
                  Analysis results and exports will be finalized once scanning
                  completes.
                </span>
              </div>
            )}
            {isFailed && (
              <div className="flex items-start gap-2.5 rounded-xl border border-red-900/80 bg-red-950/30 px-4 py-3 text-xs text-red-200">
                <ShieldAlert className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
                <span>
                  This scan failed and is not a complete analysis report.{" "}
                  {report.scan.error_message ||
                    "Check your archive structure or worker logs."}
                </span>
              </div>
            )}

            {/* B/C/D. Inspectiv-inspired Executive Strip */}
            <section className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {/* Total Findings + Mini Stacked Distribution */}
              <div className="rounded-xl border border-zinc-800/90 bg-zinc-950 p-4 flex flex-col justify-between gap-4">
                <div>
                  <p className="text-[11px] text-zinc-400">Total Findings</p>
                  <p className="text-3xl font-semibold text-white tabular-nums mt-1">
                    {totalFindings}
                  </p>
                </div>
                <div className="space-y-1.5">
                  <div className="h-3 w-full rounded bg-zinc-900 overflow-hidden flex">
                    {severityRows.map((row) => {
                      const pct =
                        totalFindings > 0
                          ? (row.count / totalFindings) * 100
                          : 0;
                      if (pct === 0) return null;
                      return (
                        <div
                          key={row.key}
                          className={row.barClass}
                          style={{ width: `${pct}%` }}
                          title={`${row.label}: ${row.count}`}
                        />
                      );
                    })}
                  </div>
                  <p className="text-[10px] text-zinc-500">
                    Generated {formatDateTime(report.scan.completed_at || report.scan.created_at)}
                  </p>
                </div>
              </div>

              {/* Critical & High Snapshot */}
              <div className="rounded-xl border border-zinc-800/90 bg-zinc-950 p-4 flex flex-col justify-between gap-3">
                <p className="text-[11px] text-zinc-400">High-Priority Risk</p>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <p className="text-[11px] text-red-400">Critical</p>
                    <p className="text-2xl font-semibold text-white tabular-nums mt-0.5">
                      {report.summary.critical_count}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-orange-400">High</p>
                    <p className="text-2xl font-semibold text-white tabular-nums mt-0.5">
                      {report.summary.high_count}
                    </p>
                  </div>
                </div>
                <p className="text-[10px] text-zinc-500">
                  Medium: {report.summary.medium_count} · Low:{" "}
                  {report.summary.low_count}
                </p>
              </div>

              {/* Severity Distribution Bars */}
              <div className="rounded-xl border border-zinc-800/90 bg-zinc-950 p-4 space-y-2.5">
                <p className="text-[11px] text-zinc-400">
                  Severity Distribution
                </p>
                <div className="space-y-2">
                  {severityRows.map((row) => {
                    const pct =
                      totalFindings > 0
                        ? Math.round((row.count / totalFindings) * 100)
                        : 0;
                    return (
                      <div key={row.key} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className={row.textClass}>{row.label}</span>
                          <span className="text-zinc-300 tabular-nums">
                            {row.count} ({pct}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full rounded-full bg-zinc-900 overflow-hidden">
                          <div
                            className={`h-full rounded-full ${row.barClass}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Categories Overview (only categories with actual data) */}
              <div className="rounded-xl border border-zinc-800/90 bg-zinc-950 p-4 space-y-2.5">
                <p className="text-[11px] text-zinc-400">Findings by Category</p>
                {categoriesWithData.length === 0 ? (
                  <p className="text-xs text-zinc-500 pt-2">
                    No category findings recorded.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {categoriesWithData.slice(0, 4).map((cat) => {
                      const pct =
                        totalFindings > 0
                          ? Math.round((cat.count / totalFindings) * 100)
                          : 0;
                      return (
                        <div key={cat.category} className="space-y-1">
                          <div className="flex items-center justify-between text-[11px]">
                            <span className="text-zinc-200 truncate">
                              {formatCategoryLabel(cat.category)}
                            </span>
                            <span className="text-zinc-400 tabular-nums">
                              {cat.count} ({pct}%)
                            </span>
                          </div>
                          <div className="h-1.5 w-full rounded-full bg-zinc-900 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-zinc-400"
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

            {/* Tab Bar (Inspectiv-style switcher) */}
            <div className="grid grid-cols-3 rounded-xl border border-zinc-800 bg-zinc-950 p-1 text-xs">
              {(
                [
                  {
                    key: "findings",
                    label: "Detailed Findings",
                    icon: ShieldAlert,
                    count: report.findings?.length ?? 0,
                  },
                  {
                    key: "scanners",
                    label: "Scanners",
                    icon: Wrench,
                    count: report.tools.length,
                  },
                  {
                    key: "metadata",
                    label: "Report Metadata",
                    icon: Info,
                  },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = activeTab === tab.key;
                return (
                  <button
                    key={tab.key}
                    type="button"
                    onClick={() => setActiveTab(tab.key)}
                    className={`h-9 inline-flex items-center justify-center gap-2 rounded-lg transition ${
                      active
                        ? "bg-zinc-900 text-white font-medium border border-zinc-800"
                        : "text-zinc-400 hover:text-zinc-200 border border-transparent"
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" strokeWidth={1.5} />
                    <span className="truncate">{tab.label}</span>
                    {"count" in tab && (
                      <span className="text-[10px] text-zinc-500 tabular-nums">
                        ({tab.count})
                      </span>
                    )}
                  </button>
                );
              })}
            </div>

            {/* Tab Content */}
            {activeTab === "findings" && (
              <section className="space-y-4">
                {/* Compact finding filter bar */}
                <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                  <div className="relative flex-1">
                    <Search
                      className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      strokeWidth={1.5}
                    />
                    <input
                      type="text"
                      value={findingSearch}
                      onChange={(e) => setFindingSearch(e.target.value)}
                      placeholder="Filter findings by title, rule ID, file, or scanner..."
                      className="w-full h-9 rounded-lg border border-zinc-800 bg-zinc-950 pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none"
                    />
                  </div>
                  <select
                    value={severityFilter}
                    onChange={(e) => setSeverityFilter(e.target.value)}
                    aria-label="Filter by severity"
                    className="h-9 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-200 focus:border-zinc-600 focus:outline-none"
                  >
                    <option value="all">All Severities</option>
                    <option value="critical">Critical</option>
                    <option value="high">High</option>
                    <option value="medium">Medium</option>
                    <option value="low">Low</option>
                  </select>
                  {categoriesWithData.length > 0 && (
                    <select
                      value={categoryFilter}
                      onChange={(e) => setCategoryFilter(e.target.value)}
                      aria-label="Filter by category"
                      className="h-9 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-200 focus:border-zinc-600 focus:outline-none"
                    >
                      <option value="all">All Categories</option>
                      {categoriesWithData.map((cat) => (
                        <option key={cat.category} value={cat.category}>
                          {formatCategoryLabel(cat.category)}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {filteredFindings.length === 0 ? (
                  <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950 p-12 text-center text-xs text-zinc-500">
                    {(report.findings?.length ?? 0) === 0
                      ? "No findings recorded for this scan."
                      : "No findings match the current filter."}
                  </div>
                ) : (
                  <div className="space-y-3">
                    {filteredFindings.map((item) => (
                      <article
                        key={item.id}
                        className="rounded-xl border border-zinc-800/90 bg-zinc-950 p-4 sm:p-5 space-y-3"
                      >
                        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                          <div className="space-y-1.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-2">
                              <span
                                className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${severityBadgeClass(
                                  item.severity
                                )}`}
                              >
                                {item.severity}
                              </span>
                              <span className="inline-flex rounded-md border border-zinc-800 bg-black px-2 py-0.5 text-[10px] text-zinc-300">
                                {formatCategoryLabel(item.category)}
                              </span>
                              <span className="text-[10px] font-mono text-zinc-500">
                                {item.rule_id}
                              </span>
                              <span className="text-[10px] text-zinc-500">
                                · {item.source}
                              </span>
                            </div>
                            <h3 className="text-sm font-semibold text-white">
                              {item.title}
                            </h3>
                            <p className="text-[11px] font-mono text-zinc-400">
                              {item.file}
                              {item.line ? `:${item.line}` : ""}
                            </p>
                          </div>

                          <Link
                            href={`/findings/${item.id}`}
                            className="h-7 inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-black px-2.5 text-[11px] text-zinc-200 hover:border-zinc-600 hover:text-white transition shrink-0 self-start"
                          >
                            <span>Open Finding</span>
                            <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
                          </Link>
                        </div>

                        <div className="space-y-2 text-xs">
                          <p className="text-zinc-400 leading-relaxed">
                            <strong className="text-zinc-200">
                              Description:
                            </strong>{" "}
                            {item.description}
                          </p>
                          {item.evidence_masked && (
                            <pre className="overflow-x-auto rounded-lg border border-zinc-800 bg-black p-3 text-[11px] font-mono text-zinc-300">
                              {item.evidence_masked}
                            </pre>
                          )}
                          <p className="text-zinc-300 leading-relaxed">
                            <strong className="text-white">
                              Recommendation:
                            </strong>{" "}
                            {item.recommendation}
                          </p>
                        </div>
                      </article>
                    ))}
                  </div>
                )}
              </section>
            )}

            {activeTab === "scanners" && (
              <section className="rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden">
                {report.tools.length === 0 ? (
                  <p className="p-8 text-center text-xs text-zinc-500">
                    No scanner metadata recorded for this scan.
                  </p>
                ) : (
                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse">
                      <thead>
                        <tr className="border-b border-zinc-800 bg-black/50 text-[10px] uppercase tracking-wider text-zinc-500">
                          <th className="py-2.5 px-4 font-medium">Scanner</th>
                          <th className="py-2.5 px-4 font-medium">Version</th>
                          <th className="py-2.5 px-4 font-medium">Ruleset</th>
                          <th className="py-2.5 px-4 font-medium">Status</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-zinc-800/70 text-xs">
                        {report.tools.map((tool) => (
                          <tr key={tool.tool_name}>
                            <td className="py-3 px-4 font-medium text-white">
                              {tool.tool_name}
                            </td>
                            <td className="py-3 px-4 font-mono text-zinc-300">
                              {tool.tool_version ? `v${tool.tool_version}` : "—"}
                            </td>
                            <td className="py-3 px-4 font-mono text-zinc-400">
                              {tool.ruleset_version || "default"}
                            </td>
                            <td className="py-3 px-4">
                              <span
                                className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] capitalize ${statusBadgeClass(
                                  tool.status
                                )}`}
                              >
                                {tool.status}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </section>
            )}

            {activeTab === "metadata" && (
              <section className="rounded-xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6">
                <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5 text-xs">
                  <div>
                    <dt className="text-zinc-500">Project ID</dt>
                    <dd className="text-zinc-200 font-mono text-[11px] mt-1 break-all">
                      {report.project?.id || report.scan.project_id}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Scan ID</dt>
                    <dd className="text-zinc-200 font-mono text-[11px] mt-1 break-all">
                      {report.scan.scan_id}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Argus Version</dt>
                    <dd className="text-zinc-200 font-mono mt-1">
                      v{report.argus_version || "0.1.0"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Started At</dt>
                    <dd className="text-zinc-200 tabular-nums mt-1">
                      {formatDateTime(report.scan.started_at)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Completed At</dt>
                    <dd className="text-zinc-200 tabular-nums mt-1">
                      {formatDateTime(report.scan.completed_at)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Scan Duration</dt>
                    <dd className="text-zinc-200 tabular-nums mt-1">
                      {formatDuration(report.scan.duration_ms)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Languages</dt>
                    <dd className="text-zinc-200 mt-1">
                      {(report.project?.languages?.length ?? 0) > 0
                        ? report.project!.languages.join(", ")
                        : "Not detected"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Frameworks</dt>
                    <dd className="text-zinc-200 mt-1">
                      {(report.project?.frameworks?.length ?? 0) > 0
                        ? report.project!.frameworks.join(", ")
                        : "Not detected"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Files / Dirs / Size</dt>
                    <dd className="text-zinc-200 tabular-nums mt-1">
                      {report.project?.total_files ?? 0} files ·{" "}
                      {report.project?.total_dirs ?? 0} dirs ·{" "}
                      {formatBytes(report.project?.size_bytes ?? 0)}
                    </dd>
                  </div>
                </dl>
              </section>
            )}
          </>
        )}
      </div>
    </AppShell>
  );
}
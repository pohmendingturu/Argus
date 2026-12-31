import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  Clock,
  Download,
  FileJson,
  FileText,
  RefreshCw,
  ShieldAlert,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import AppShell from "@/components/layout/AppShell";

interface ReportPayload {
  argus_version?: string;
  project?: {
    id: string;
    name: string;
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
  findings?: {
    id: string;
    title: string;
    severity: string;
    category: string;
    file: string;
    line: number | null;
    status: string;
  }[];
}

const API_BASE_URL = (
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:8000"
).replace(/\/+$/, "");

const RESOLVED_API_BASE = API_BASE_URL.endsWith("/api/v1")
  ? API_BASE_URL
  : `${API_BASE_URL}/api/v1`;

function statusBadgeClass(status: string): string {
  switch (status.toLowerCase()) {
    case "completed":
      return "border-emerald-900/80 bg-emerald-950/40 text-emerald-300";
    case "running":
      return "border-blue-900/80 bg-blue-950/40 text-blue-300";
    case "queued":
    case "skipped":
      return "border-yellow-900/80 bg-yellow-950/40 text-yellow-300";
    case "failed":
      return "border-red-900/80 bg-red-950/40 text-red-300";
    default:
      return "border-zinc-800 bg-black text-zinc-400";
  }
}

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

function formatDuration(ms: number | null): string {
  if (ms === null || ms === undefined || ms < 0) return "—";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  return new Date(value).toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

export default function ScanDetailPage() {
  const router = useRouter();
  const scanId =
    typeof router.query.id === "string" ? router.query.id.trim() : "";

  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exporting, setExporting] = useState<"json" | "pdf" | null>(null);

  const loadScanDetail = useCallback(async () => {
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
        err instanceof ApiError ? err.message : "Gagal memuat detail scan."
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
    if (scanId) loadScanDetail();
  }, [router.isReady, scanId, router, loadScanDetail]);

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
        { headers: { Authorization: `Bearer ${token}` } }
      );
      if (!response.ok) {
        let message = `Gagal mengekspor laporan (${response.status})`;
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
        err instanceof Error ? err.message : "Gagal mengekspor laporan."
      );
    } finally {
      setExporting(null);
    }
  }

  const scanStatus = report?.scan.status.toLowerCase() ?? "";
  const isActive = scanStatus === "queued" || scanStatus === "running";
  const isFailed = scanStatus === "failed";
  const isCompleted = scanStatus === "completed";
  const totalFindings = report?.summary.total_findings ?? 0;
  const previewFindings = (report?.findings ?? []).slice(0, 6);

  const severityRows = [
    {
      label: "Critical",
      count: report?.summary.critical_count ?? 0,
      barClass: "bg-red-500",
      textClass: "text-red-400",
    },
    {
      label: "High",
      count: report?.summary.high_count ?? 0,
      barClass: "bg-orange-500",
      textClass: "text-orange-400",
    },
    {
      label: "Medium",
      count: report?.summary.medium_count ?? 0,
      barClass: "bg-yellow-500",
      textClass: "text-yellow-400",
    },
    {
      label: "Low",
      count: report?.summary.low_count ?? 0,
      barClass: "bg-emerald-500",
      textClass: "text-emerald-400",
    },
  ];

  return (
    <AppShell title="Scan Detail">
      <div className="space-y-6">
        {/* A. Scan Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <Link
              href="/scans"
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Back to Scans</span>
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h2 className="text-lg font-semibold text-white">
                {report?.scan.project_name || "Scan Detail"}
              </h2>
              {report && (
                <span
                  className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-wider ${statusBadgeClass(
                    report.scan.status
                  )}`}
                >
                  {report.scan.status}
                </span>
              )}
            </div>
            {scanId && (
              <p className="text-[11px] font-mono text-zinc-500">
                Scan ID: {scanId}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
            <button
              type="button"
              disabled={loading}
              onClick={loadScanDetail}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-xs text-zinc-200 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Refresh</span>
            </button>
            {isCompleted && (
              <>
                <Link
                  href={`/reports/${scanId}`}
                  className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-100 hover:border-zinc-500 transition"
                >
                  <FileText className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>Open Report</span>
                </Link>
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => handleExport("json")}
                  className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-black px-3 text-xs text-zinc-200 hover:border-zinc-500 disabled:opacity-50 transition"
                >
                  <FileJson className="h-3.5 w-3.5" strokeWidth={1.5} />
                  <span>{exporting === "json" ? "..." : "JSON"}</span>
                </button>
                <button
                  type="button"
                  disabled={exporting !== null}
                  onClick={() => handleExport("pdf")}
                  className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-50 transition"
                >
                  <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>{exporting === "pdf" ? "..." : "PDF"}</span>
                </button>
              </>
            )}
          </div>
        </div>

        {exportError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-900/80 bg-red-950/40 px-4 py-3 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
            <span>Export gagal: {exportError}</span>
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            <div className="h-36 rounded-2xl border border-zinc-800 bg-zinc-950 animate-pulse" />
            <div className="h-44 rounded-2xl border border-zinc-800 bg-zinc-950 animate-pulse" />
          </div>
        ) : error || !report ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-12 text-center space-y-2">
            <AlertCircle className="h-7 w-7 text-zinc-600 mx-auto" strokeWidth={1.5} />
            <p className="text-sm font-medium text-white">Scan tidak ditemukan</p>
            <p className="text-xs text-zinc-500">
              {error || "Data scan tidak tersedia atau kamu tidak memiliki akses."}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* Active notice */}
            {isActive && (
              <div className="flex items-start gap-2.5 rounded-xl border border-blue-900/80 bg-blue-950/30 px-4 py-3 text-xs text-blue-200">
                <Clock className="h-4 w-4 shrink-0 text-blue-400 mt-0.5" />
                <span>
                  Scan masih berstatus{" "}
                  <strong className="uppercase">{report.scan.status}</strong>.
                  Ringkasan dan daftar temuan final akan tersedia setelah
                  analisis selesai.
                </span>
              </div>
            )}

            {/* E. Error Information */}
            {isFailed && (
              <div className="rounded-2xl border border-red-900/80 bg-red-950/40 p-5 space-y-2">
                <div className="flex items-center gap-2 text-red-300 text-sm font-semibold">
                  <ShieldAlert className="h-4 w-4" strokeWidth={1.75} />
                  <span>Scan Failed</span>
                </div>
                <p className="text-xs text-red-200/90 leading-relaxed">
                  {report.scan.error_message ||
                    "Proses pemindaian gagal diselesaikan oleh worker. Periksa kembali arsip proyek atau log backend."}
                </p>
                {report.scan.completed_at && (
                  <p className="text-[11px] text-red-300/70 tabular-nums">
                    Waktu gagal: {formatDateTime(report.scan.completed_at)}
                  </p>
                )}
              </div>
            )}

            {/* B. Scan Information & C. Scan Summary */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6 space-y-4">
                <div className="pb-3 border-b border-zinc-800/80">
                  <h3 className="text-sm font-semibold text-white">
                    Scan Information
                  </h3>
                </div>
                <dl className="grid grid-cols-2 gap-y-3 gap-x-4 text-xs">
                  <div>
                    <dt className="text-zinc-500">Project Name</dt>
                    <dd className="text-zinc-100 font-medium mt-0.5">
                      <Link
                        href={`/projects/${report.scan.project_id}`}
                        className="hover:underline underline-offset-4"
                      >
                        {report.scan.project_name}
                      </Link>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Project ID</dt>
                    <dd className="text-zinc-300 font-mono text-[11px] mt-0.5 truncate">
                      {report.scan.project_id}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Started At</dt>
                    <dd className="text-zinc-200 tabular-nums mt-0.5">
                      {formatDateTime(
                        report.scan.started_at || report.scan.created_at
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Completed At</dt>
                    <dd className="text-zinc-200 tabular-nums mt-0.5">
                      {formatDateTime(report.scan.completed_at)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Duration</dt>
                    <dd className="text-zinc-100 tabular-nums mt-0.5">
                      {formatDuration(report.scan.duration_ms)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Argus Version</dt>
                    <dd className="text-zinc-200 font-mono mt-0.5">
                      v{report.argus_version || "0.1.0"}
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80">
                  <h3 className="text-sm font-semibold text-white">
                    Scan Summary
                  </h3>
                  {isCompleted && (
                    <span className="text-xs text-zinc-400 tabular-nums">
                      Total: <strong className="text-white">{totalFindings}</strong>
                    </span>
                  )}
                </div>

                {!isCompleted ? (
                  <p className="text-xs text-zinc-500 py-4">
                    {isActive
                      ? "Menunggu pemindaian selesai sebelum menampilkan ringkasan akhir."
                      : "Ringkasan temuan tidak tersedia untuk scan yang gagal."}
                  </p>
                ) : (
                  <div className="space-y-3.5">
                    {severityRows.map((row) => {
                      const pct =
                        totalFindings > 0
                          ? Math.round((row.count / totalFindings) * 100)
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
                              className={`h-full rounded-full ${row.barClass}`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* D. Scanner Execution */}
            <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6 space-y-4">
              <div className="pb-3 border-b border-zinc-800/80">
                <h3 className="text-sm font-semibold text-white">
                  Scanner Execution
                </h3>
              </div>

              {report.tools.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  Belum ada metadata eksekusi scanner yang dilaporkan worker.
                </p>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {report.tools.map((tool) => {
                    const isSkipped = tool.status.toLowerCase() === "skipped";
                    return (
                      <div
                        key={tool.tool_name}
                        className="rounded-xl border border-zinc-800 bg-black p-4 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-semibold text-white">
                            {tool.tool_name}
                          </span>
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wider ${statusBadgeClass(
                              tool.status
                            )}`}
                          >
                            {tool.status}
                          </span>
                        </div>
                        <div className="text-[11px] font-mono text-zinc-400 space-y-0.5">
                          <p>
                            Version: {tool.tool_version ? `v${tool.tool_version}` : "—"}
                          </p>
                          <p>Ruleset: {tool.ruleset_version || "default"}</p>
                        </div>
                        {isSkipped && (
                          <p className="text-[11px] text-yellow-300/80">
                            Scanner tidak dijalankan atau tidak tersedia.
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </section>

            {/* E. Findings Preview */}
            <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6 space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80">
                <h3 className="text-sm font-semibold text-white">
                  Findings Preview
                </h3>
                {isCompleted && (
                  <Link
                    href={`/findings?scan_id=${scanId}`}
                    className="inline-flex items-center gap-1 text-xs text-zinc-200 hover:text-white transition"
                  >
                    <span>View All Findings</span>
                    <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </Link>
                )}
              </div>

              {!isCompleted ? (
                <p className="text-xs text-zinc-500 py-4">
                  {isActive
                    ? "Temuan akan ditampilkan setelah proses analisis selesai."
                    : "Tidak ada temuan karena pemindaian gagal."}
                </p>
              ) : previewFindings.length === 0 ? (
                <p className="text-xs text-zinc-500 py-4">
                  Tidak ada temuan yang terdeteksi pada scan ini.
                </p>
              ) : (
                <div className="divide-y divide-zinc-800/80">
                  {previewFindings.map((item) => (
                    <div
                      key={item.id}
                      className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wider ${severityBadgeClass(
                              item.severity
                            )}`}
                          >
                            {item.severity}
                          </span>
                          <Link
                            href={`/findings/${item.id}`}
                            className="font-medium text-white hover:underline underline-offset-4 truncate"
                          >
                            {item.title}
                          </Link>
                        </div>
                        <p className="font-mono text-[11px] text-zinc-500 truncate">
                          {item.file}
                          {item.line != null ? `:${item.line}` : ""}
                        </p>
                      </div>
                      <span className="text-[11px] text-zinc-400 capitalize shrink-0">
                        {item.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}
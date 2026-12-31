import { useEffect, useState } from "react";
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
  if (ms === null || ms === undefined || ms < 0) return "N/A";
  if (ms < 1000) return `${ms}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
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

function severityBadgeClass(severity: string): string {
  switch (severity.toLowerCase()) {
    case "critical":
      return "border-red-900/80 bg-red-950/50 text-red-300";
    case "high":
      return "border-orange-900/80 bg-orange-950/50 text-orange-300";
    case "medium":
      return "border-yellow-900/80 bg-yellow-950/50 text-yellow-300";
    case "low":
      return "border-blue-900/80 bg-blue-950/50 text-blue-300";
    default:
      return "border-zinc-800 bg-zinc-900 text-zinc-300";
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

  async function loadReport() {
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
          : "Gagal memuat detail laporan analisis."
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
    if (scanId) loadReport();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, scanId]);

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
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat mengekspor laporan."
      );
    } finally {
      setExporting(null);
    }
  }

  const totalFindings = report?.summary.total_findings ?? 0;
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
      barClass: "bg-blue-500",
      textClass: "text-blue-400",
    },
  ];

  const isProcessing =
    report?.scan.status === "queued" || report?.scan.status === "running";
  const isFailed = report?.scan.status === "failed";

  return (
    <AppShell title="Report Detail">
      <div className="space-y-6">
        {/* Top Navigation & Export Buttons */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <Link
              href="/reports"
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Kembali ke Reports</span>
            </Link>
            <h2 className="text-lg font-semibold text-white">
              {report?.scan.project_name || "Report Detail"}
            </h2>
            {scanId && (
              <p className="text-[11px] font-mono text-zinc-500">
                Scan ID: {scanId}
              </p>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={!report || exporting !== null}
              onClick={() => handleExport("json")}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-100 hover:border-zinc-500 disabled:opacity-50 transition"
            >
              <FileJson className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>
                {exporting === "json" ? "Exporting..." : "Export JSON"}
              </span>
            </button>
            <button
              type="button"
              disabled={!report || exporting !== null}
              onClick={() => handleExport("pdf")}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-50 transition"
            >
              <Download className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>{exporting === "pdf" ? "Generating..." : "Export PDF"}</span>
            </button>
          </div>
        </div>

        {/* Export Error */}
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

        {loading ? (
          <div className="space-y-4">
            <div className="h-40 rounded-2xl border border-zinc-800 bg-zinc-950 animate-pulse" />
            <div className="h-56 rounded-2xl border border-zinc-800 bg-zinc-950 animate-pulse" />
          </div>
        ) : error || !report ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-12 text-center space-y-2">
            <FileWarning
              className="h-7 w-7 text-zinc-500 mx-auto"
              strokeWidth={1.5}
            />
            <p className="text-sm font-medium text-white">
              Data laporan tidak tersedia
            </p>
            <p className="text-xs text-zinc-500">
              {error || "Laporan scan ini tidak ditemukan atau belum tersedia."}
            </p>
          </div>
        ) : (
          <>
            {/* Status Notice if processing or failed */}
            {isProcessing && (
              <div className="flex items-start gap-2.5 rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-xs text-zinc-200">
                <Clock className="h-4 w-4 shrink-0 text-zinc-300 mt-0.5" />
                <span>
                  Laporan sedang diproses (status:{" "}
                  <strong className="uppercase">{report.scan.status}</strong>).
                  Data temuan akan lengkap setelah analisis selesai.
                </span>
              </div>
            )}
            {isFailed && (
              <div className="flex items-start gap-2.5 rounded-xl border border-red-900/80 bg-red-950/40 px-4 py-3 text-xs text-red-200">
                <ShieldAlert className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
                <span>
                  Scan gagal dijalankan.{" "}
                  {report.scan.error_message ||
                    "Periksa kembali struktur arsip proyek atau log worker."}
                </span>
              </div>
            )}

            {/* A. Project Information & B. Scan Information */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6 space-y-4">
                <div className="pb-3 border-b border-zinc-800/80">
                  <h3 className="text-sm font-semibold text-white">
                    A. Project Information
                  </h3>
                </div>
                <dl className="grid grid-cols-2 gap-y-3 gap-x-4 text-xs">
                  <div>
                    <dt className="text-zinc-500">Project Name</dt>
                    <dd className="text-zinc-100 font-medium mt-0.5">
                      {report.project?.name || report.scan.project_name}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Project ID</dt>
                    <dd className="text-zinc-300 font-mono text-[11px] mt-0.5 truncate">
                      {report.project?.id || report.scan.project_id}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Programming Languages</dt>
                    <dd className="text-zinc-200 mt-0.5">
                      {(report.project?.languages?.length ?? 0) > 0
                        ? report.project!.languages.join(", ")
                        : "Tidak terdeteksi"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Frameworks</dt>
                    <dd className="text-zinc-200 mt-0.5">
                      {(report.project?.frameworks?.length ?? 0) > 0
                        ? report.project!.frameworks.join(", ")
                        : "Tidak terdeteksi"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Total Files</dt>
                    <dd className="text-zinc-100 tabular-nums mt-0.5">
                      {report.project?.total_files ?? 0}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Total Directories</dt>
                    <dd className="text-zinc-100 tabular-nums mt-0.5">
                      {report.project?.total_dirs ?? 0}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-zinc-500">Project Size</dt>
                    <dd className="text-zinc-100 tabular-nums mt-0.5">
                      {formatBytes(report.project?.size_bytes ?? 0)}
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6 space-y-4">
                <div className="pb-3 border-b border-zinc-800/80">
                  <h3 className="text-sm font-semibold text-white">
                    B. Scan Information
                  </h3>
                </div>
                <dl className="grid grid-cols-2 gap-y-3 gap-x-4 text-xs">
                  <div>
                    <dt className="text-zinc-500">Scan Status</dt>
                    <dd className="mt-1">
                      <span className="inline-flex rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold uppercase text-black">
                        {report.scan.status}
                      </span>
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Argus Version</dt>
                    <dd className="text-zinc-200 font-mono mt-0.5">
                      v{report.argus_version || "0.1.0"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Start Time</dt>
                    <dd className="text-zinc-200 tabular-nums mt-0.5">
                      {report.scan.started_at
                        ? new Date(report.scan.started_at).toLocaleString(
                            "id-ID"
                          )
                        : "—"}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Completion Time</dt>
                    <dd className="text-zinc-200 tabular-nums mt-0.5">
                      {report.scan.completed_at
                        ? new Date(report.scan.completed_at).toLocaleString(
                            "id-ID"
                          )
                        : "—"}
                    </dd>
                  </div>
                  <div className="col-span-2">
                    <dt className="text-zinc-500">Scan Duration</dt>
                    <dd className="text-zinc-100 tabular-nums mt-0.5">
                      {formatDuration(report.scan.duration_ms)}
                    </dd>
                  </div>
                  <div className="col-span-2 pt-2 border-t border-zinc-800/80">
                    <dt className="text-zinc-500 mb-2">
                      Scanner Engines, Versions & Ruleset
                    </dt>
                    {report.tools.length === 0 ? (
                      <dd className="text-zinc-500">
                        Belum ada metadata scanner yang dilaporkan worker.
                      </dd>
                    ) : (
                      <div className="flex flex-wrap gap-2">
                        {report.tools.map((tool) => (
                          <span
                            key={tool.tool_name}
                            className="inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-black px-2.5 py-1 text-[11px] font-mono text-zinc-200"
                          >
                            <span>{tool.tool_name}</span>
                            <span className="text-zinc-500">
                              {tool.tool_version
                                ? `v${tool.tool_version}`
                                : "v?"}
                            </span>
                            {tool.ruleset_version && (
                              <span className="text-zinc-500">
                                ({tool.ruleset_version})
                              </span>
                            )}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </dl>
              </section>
            </div>

            {/* C. Findings Summary & D. Findings Breakdown */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80">
                  <h3 className="text-sm font-semibold text-white">
                    C. Findings Summary
                  </h3>
                  <span className="text-xs text-zinc-400 tabular-nums">
                    Total: <strong className="text-white">{totalFindings}</strong>
                  </span>
                </div>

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
                            className={`h-full rounded-full ${row.barClass} transition-all`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6 space-y-4">
                <div className="pb-3 border-b border-zinc-800/80">
                  <h3 className="text-sm font-semibold text-white">
                    D. Findings Breakdown
                  </h3>
                </div>

                {report.by_category.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-4">
                    Tidak ada temuan berdasarkan kategori untuk scan ini.
                  </p>
                ) : (
                  <div className="divide-y divide-zinc-800/80">
                    {report.by_category.map((cat) => (
                      <div
                        key={cat.category}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                      >
                        <div>
                          <p className="text-xs font-medium text-zinc-100">
                            {formatCategoryLabel(cat.category)}
                          </p>
                          <div className="mt-1 flex flex-wrap gap-2 text-[10px] tabular-nums">
                            <span className="text-red-400">
                              C: {cat.critical_count ?? 0}
                            </span>
                            <span className="text-orange-400">
                              H: {cat.high_count ?? 0}
                            </span>
                            <span className="text-yellow-400">
                              M: {cat.medium_count ?? 0}
                            </span>
                            <span className="text-blue-400">
                              L: {cat.low_count ?? 0}
                            </span>
                          </div>
                        </div>
                        <span className="text-sm font-semibold text-white tabular-nums">
                          {cat.count}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* E. Recommendations */}
            <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6 space-y-4">
              <div className="pb-3 border-b border-zinc-800/80">
                <h3 className="text-sm font-semibold text-white">
                  E. Recommendations & Findings
                </h3>
                <p className="text-xs text-zinc-400 mt-1">
                  Rekomendasi perbaikan berdasarkan hasil scanner. Nilai secret
                  disamarkan secara otomatis.
                </p>
              </div>

              {(report.findings?.length ?? 0) === 0 ? (
                <p className="text-xs text-zinc-500 py-6 text-center">
                  Tidak ada temuan atau rekomendasi perbaikan pada scan ini.
                </p>
              ) : (
                <div className="space-y-3">
                  {report.findings!.map((item) => (
                    <article
                      key={item.id}
                      className="rounded-xl border border-zinc-800 bg-black p-4 space-y-2.5"
                    >
                      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
                        <div className="space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase ${severityBadgeClass(
                                item.severity
                              )}`}
                            >
                              {item.severity}
                            </span>
                            <span className="inline-flex rounded-full border border-zinc-800 bg-zinc-950 px-2 py-0.5 text-[10px] text-zinc-300">
                              {formatCategoryLabel(item.category)}
                            </span>
                            <span className="text-[10px] font-mono text-zinc-500">
                              {item.rule_id}
                            </span>
                          </div>
                          <h4 className="text-xs font-semibold text-white">
                            {item.title}
                          </h4>
                          <p className="text-[11px] font-mono text-zinc-400">
                            {item.file}
                            {item.line ? `:${item.line}` : ""}
                          </p>
                        </div>

                        <Link
                          href={`/findings/${item.id}`}
                          className="h-7 inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 text-[11px] text-zinc-200 hover:border-zinc-500 hover:text-white transition shrink-0 self-start"
                        >
                          <span>Finding Detail</span>
                          <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
                        </Link>
                      </div>

                      <div className="space-y-1.5 text-xs">
                        <p className="text-zinc-400 leading-relaxed">
                          <strong className="text-zinc-200">Description:</strong>{" "}
                          {item.description}
                        </p>
                        <p className="text-zinc-300 leading-relaxed">
                          <strong className="text-white">Recommendation:</strong>{" "}
                          {item.recommendation}
                        </p>
                        {item.evidence_masked && (
                          <pre className="mt-2 overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-950 p-2.5 text-[11px] font-mono text-zinc-300">
                            {item.evidence_masked}
                          </pre>
                        )}
                      </div>
                    </article>
                  ))}
                </div>
              )}
            </section>
          </>
        )}
      </div>
    </AppShell>
  );
}
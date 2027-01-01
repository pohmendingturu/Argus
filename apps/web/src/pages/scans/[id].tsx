import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  AlertCircle,
  ArrowLeft,
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FileText,
  KeyRound,
  Package,
  RefreshCw,
  Shield,
  ShieldAlert,
  XCircle,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import AppShell from "@/components/layout/AppShell";

interface ReportTool {
  tool_name: string;
  tool_version: string | null;
  ruleset_version: string | null;
  status: string;
}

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
  tools: ReportTool[];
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

const EXPECTED_SCANNERS = [
  { key: "semgrep", label: "Semgrep", category: "SAST", icon: Shield },
  { key: "gitleaks", label: "Gitleaks", category: "SECRETS", icon: KeyRound },
  { key: "osv", label: "OSV Scanner", category: "DEPS", icon: Package },
] as const;

function matchTool(tools: ReportTool[], scannerKey: string): ReportTool | null {
  const norm = scannerKey.toLowerCase();
  return (
    tools.find((t) => {
      const name = t.tool_name.toLowerCase();
      if (norm === "osv") return name.includes("osv");
      return name.includes(norm);
    }) ?? null
  );
}

function statusBadgeClass(status: string): string {
  switch (status.toLowerCase()) {
    case "completed":
      return "border-emerald-900/70 bg-emerald-950/40 text-emerald-300";
    case "running":
      return "border-sky-900/70 bg-sky-950/40 text-sky-300";
    case "queued":
      return "border-yellow-900/70 bg-yellow-950/40 text-yellow-300";
    case "skipped":
      return "border-zinc-700 bg-zinc-900 text-zinc-300";
    case "failed":
      return "border-red-900/80 bg-red-950/40 text-red-300";
    default:
      return "border-zinc-800 bg-zinc-900/70 text-zinc-400";
  }
}

function statusDotClass(status: string): string {
  switch (status.toLowerCase()) {
    case "completed":
      return "bg-emerald-400";
    case "running":
      return "bg-sky-400 animate-pulse";
    case "queued":
      return "bg-yellow-400";
    case "failed":
      return "bg-red-400";
    case "skipped":
      return "bg-zinc-500";
    default:
      return "bg-zinc-600";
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

function formatDuration(ms: number | null): string {
  if (ms === null || ms === undefined || ms < 0) return "—";
  if (ms < 1000) return `${ms}ms`;
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins > 0) return `${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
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
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const loadScanDetail = useCallback(
    async (mode: "initial" | "refresh" | "poll" = "initial") => {
      if (!scanId || inFlightRef.current) return;
      inFlightRef.current = true;

      if (mode === "initial") {
        setLoading(true);
        setError(null);
      } else if (mode === "refresh") {
        setRefreshing(true);
        setError(null);
      }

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
        if (mode !== "poll") {
          setError(
            err instanceof ApiError
              ? err.message
              : "Failed to load scan details."
          );
        }
      } finally {
        inFlightRef.current = false;
        if (mode === "initial") setLoading(false);
        if (mode === "refresh") setRefreshing(false);
      }
    },
    [scanId, router]
  );

  useEffect(() => {
    if (!router.isReady) return;
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    if (scanId) loadScanDetail("initial");
  }, [router.isReady, scanId, router, loadScanDetail]);

  const scanStatus = report?.scan.status.toLowerCase() ?? "";
  const isActive = scanStatus === "queued" || scanStatus === "running";
  const isFailed = scanStatus === "failed";
  const isCompleted = scanStatus === "completed";

  useEffect(() => {
    if (!isActive) return;
    const timer = setInterval(() => loadScanDetail("poll"), 5000);
    return () => clearInterval(timer);
  }, [isActive, loadScanDetail]);

  const timelineSteps = useMemo(() => {
    if (!report) return [];
    const steps: {
      key: string;
      label: string;
      detail: string;
      timestamp: string | null;
      state: "done" | "active" | "failed" | "pending";
    }[] = [];

    steps.push({
      key: "queued",
      label: "Scan queued",
      detail: "Job registered in PostgreSQL queue.",
      timestamp: report.scan.created_at,
      state: "done",
    });

    if (report.scan.started_at) {
      steps.push({
        key: "started",
        label: "Scan started",
        detail: "Worker picked up the scan job.",
        timestamp: report.scan.started_at,
        state: isActive ? "active" : "done",
      });
    } else if (scanStatus === "queued") {
      steps.push({
        key: "started",
        label: "Waiting for worker",
        detail: "Scan has not started yet.",
        timestamp: null,
        state: "pending",
      });
    }

    if (report.tools.length > 0) {
      const doneCount = report.tools.filter(
        (t) => t.status.toLowerCase() === "completed"
      ).length;
      const failCount = report.tools.filter(
        (t) => t.status.toLowerCase() === "failed"
      ).length;
      steps.push({
        key: "scanners",
        label: "Scanner execution",
        detail: `${doneCount}/${report.tools.length} completed${
          failCount > 0 ? `, ${failCount} failed` : ""
        }`,
        timestamp: null,
        state: failCount > 0 ? "failed" : isActive ? "active" : "done",
      });
    }

    if (isCompleted) {
      steps.push({
        key: "completed",
        label: "Scan completed",
        detail: `Duration: ${formatDuration(report.scan.duration_ms)}`,
        timestamp: report.scan.completed_at,
        state: "done",
      });
    } else if (isFailed) {
      steps.push({
        key: "failed",
        label: "Scan failed",
        detail: report.scan.error_message || "Worker encountered an error.",
        timestamp: report.scan.completed_at,
        state: "failed",
      });
    }

    return steps;
  }, [report, isActive, isCompleted, isFailed, scanStatus]);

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

  const previewFindings = (report?.findings ?? []).slice(0, 6);

  return (
    <AppShell title="Scan Detail" action={<></>}>
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <Link
              href="/scans"
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Back to Scans</span>
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-semibold tracking-tight text-white truncate">
                {report?.scan.project_name || "Scan Detail"}
              </h1>
              {report && (
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-wider ${statusBadgeClass(
                    report.scan.status
                  )}`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${statusDotClass(
                      report.scan.status
                    )}`}
                  />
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

          <div className="flex flex-wrap items-center gap-2 self-start sm:self-center shrink-0">
            <button
              type="button"
              disabled={loading || refreshing}
              onClick={() => loadScanDetail("refresh")}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-xs text-zinc-200 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  loading || refreshing ? "animate-spin" : ""
                }`}
                strokeWidth={1.5}
              />
              <span>Refresh</span>
            </button>
            {isCompleted && (
              <>
                <Link
                  href={`/findings?scan_id=${scanId}`}
                  className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 text-xs text-zinc-100 hover:border-zinc-600 transition"
                >
                  <span>View All Findings</span>
                  <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                </Link>
                <Link
                  href={`/reports/${scanId}`}
                  className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-black hover:bg-zinc-200 transition"
                >
                  <FileText className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>View Report</span>
                </Link>
              </>
            )}
          </div>
        </div>

        {loading ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <div className="h-44 rounded-xl border border-zinc-800 bg-zinc-950 animate-pulse" />
              <div className="h-44 rounded-xl border border-zinc-800 bg-zinc-950 animate-pulse" />
            </div>
            <div className="h-36 rounded-xl border border-zinc-800 bg-zinc-950 animate-pulse" />
          </div>
        ) : error || !report ? (
          <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950 p-12 text-center space-y-2">
            <AlertCircle
              className="h-7 w-7 text-zinc-600 mx-auto"
              strokeWidth={1.5}
            />
            <p className="text-sm font-medium text-white">Scan not found</p>
            <p className="text-xs text-zinc-500">
              {error || "This scan does not exist or cannot be accessed."}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {isActive && (
              <div className="flex items-start gap-2.5 rounded-xl border border-sky-900/70 bg-sky-950/30 px-4 py-3 text-xs text-sky-200">
                <Clock className="h-4 w-4 shrink-0 text-sky-400 mt-0.5" />
                <span>
                  This scan is currently{" "}
                  <strong className="uppercase">{report.scan.status}</strong>.
                  Final findings and report exports will be available once the
                  worker completes analysis. Auto-refreshing every 5s.
                </span>
              </div>
            )}

            {isFailed && (
              <div className="rounded-xl border border-red-900/80 bg-red-950/30 p-4 space-y-1.5">
                <div className="flex items-center gap-2 text-red-300 text-xs font-semibold">
                  <ShieldAlert className="h-4 w-4" strokeWidth={1.75} />
                  <span>Scan Failed</span>
                </div>
                <p className="text-xs text-red-200/90 leading-relaxed">
                  {report.scan.error_message ||
                    "The worker could not complete this scan. Check the project archive or worker logs."}
                </p>
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              <section className="rounded-xl border border-zinc-800/90 bg-zinc-950 p-5 space-y-4">
                <div className="pb-2.5 border-b border-zinc-800/80">
                  <h2 className="text-sm font-semibold text-white">
                    Execution Timeline
                  </h2>
                </div>

                <ol className="space-y-3">
                  {timelineSteps.map((step, idx) => (
                    <li key={step.key} className="flex items-start gap-3">
                      <div className="mt-0.5 shrink-0">
                        {step.state === "done" ? (
                          <CheckCircle2
                            className="h-4 w-4 text-emerald-400"
                            strokeWidth={1.75}
                          />
                        ) : step.state === "failed" ? (
                          <XCircle
                            className="h-4 w-4 text-red-400"
                            strokeWidth={1.75}
                          />
                        ) : step.state === "active" ? (
                          <span className="h-4 w-4 rounded-full border border-sky-400 flex items-center justify-center">
                            <span className="h-1.5 w-1.5 rounded-full bg-sky-400 animate-pulse" />
                          </span>
                        ) : (
                          <span className="h-4 w-4 rounded-full border border-zinc-700 bg-zinc-900 flex items-center justify-center text-[9px] text-zinc-500">
                            {idx + 1}
                          </span>
                        )}
                      </div>
                      <div className="flex-1 min-w-0 flex flex-col sm:flex-row sm:items-start justify-between gap-1">
                        <div>
                          <p className="text-xs font-medium text-white">
                            {step.label}
                          </p>
                          <p className="text-[11px] text-zinc-500">
                            {step.detail}
                          </p>
                        </div>
                        {step.timestamp && (
                          <span className="text-[11px] font-mono text-zinc-400 tabular-nums shrink-0">
                            {formatDateTime(step.timestamp)}
                          </span>
                        )}
                      </div>
                    </li>
                  ))}
                </ol>
              </section>

              <section className="rounded-xl border border-zinc-800/90 bg-zinc-950 p-5 space-y-4">
                <div className="flex items-center justify-between pb-2.5 border-b border-zinc-800/80">
                  <h2 className="text-sm font-semibold text-white">
                    Findings Summary
                  </h2>
                  {isCompleted && (
                    <span className="text-xs text-zinc-400 tabular-nums">
                      Total:{" "}
                      <strong className="text-white">{totalFindings}</strong>
                    </span>
                  )}
                </div>

                {!isCompleted ? (
                  <p className="text-xs text-zinc-500 py-4">
                    {isActive
                      ? "Final findings distribution will appear after scan completion."
                      : "Final findings summary is not available for failed scans."}
                  </p>
                ) : (
                  <div className="space-y-3">
                    {severityRows.map((row) => {
                      const pct =
                        totalFindings > 0
                          ? Math.round((row.count / totalFindings) * 100)
                          : 0;
                      return (
                        <div key={row.label} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className={`font-medium ${row.textClass}`}>
                              {row.label}
                            </span>
                            <span className="text-zinc-300 tabular-nums">
                              {row.count}{" "}
                              <span className="text-zinc-500">({pct}%)</span>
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
                )}
              </section>
            </div>

            <section className="rounded-xl border border-zinc-800/90 bg-zinc-950 p-5 space-y-4">
              <div className="flex items-center justify-between pb-2.5 border-b border-zinc-800/80">
                <h2 className="text-sm font-semibold text-white">
                  Scanner Execution
                </h2>
                <span className="text-[11px] text-zinc-500 tabular-nums">
                  {report.tools.length} reported
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {EXPECTED_SCANNERS.map((scanner) => {
                  const Icon = scanner.icon;
                  const matched = matchTool(report.tools, scanner.key);
                  const displayStatus = matched ? matched.status : "not reported";

                  return (
                    <div
                      key={scanner.key}
                      className="rounded-xl border border-zinc-800 bg-black p-4 space-y-2.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-zinc-500">
                          <Icon className="h-3.5 w-3.5" strokeWidth={1.5} />
                          {scanner.category}
                        </span>
                        <span
                          className={`h-2 w-2 rounded-full ${
                            matched ? statusDotClass(matched.status) : "bg-zinc-700"
                          }`}
                        />
                      </div>

                      <div>
                        <p className="text-sm font-semibold text-white">
                          {scanner.label}
                        </p>
                        <span
                          className={`mt-1.5 inline-flex rounded-full border px-2 py-0.5 text-[10px] capitalize ${
                            matched
                              ? statusBadgeClass(matched.status)
                              : "border-zinc-800 bg-zinc-900/60 text-zinc-500"
                          }`}
                        >
                          {displayStatus}
                        </span>
                      </div>

                      <div className="text-[11px] font-mono text-zinc-500 space-y-0.5 pt-2 border-t border-zinc-900">
                        <p>
                          Version:{" "}
                          {matched?.tool_version
                            ? `v${matched.tool_version}`
                            : "—"}
                        </p>
                        <p>
                          Ruleset: {matched?.ruleset_version || "—"}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            <section className="rounded-xl border border-zinc-800/90 bg-zinc-950 p-5 space-y-4">
              <div className="pb-2.5 border-b border-zinc-800/80">
                <h2 className="text-sm font-semibold text-white">
                  Scan Metadata
                </h2>
              </div>
              <dl className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 text-xs">
                <div>
                  <dt className="text-zinc-500">Project ID</dt>
                  <dd className="text-zinc-200 font-mono text-[11px] mt-1 break-all">
                    {report.scan.project_id}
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
                    {formatDateTime(
                      report.scan.started_at || report.scan.created_at
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Completed At</dt>
                  <dd className="text-zinc-200 tabular-nums mt-1">
                    {formatDateTime(report.scan.completed_at)}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Duration</dt>
                  <dd className="text-zinc-100 font-mono tabular-nums mt-1">
                    {formatDuration(report.scan.duration_ms)}
                  </dd>
                </div>
              </dl>
            </section>

            {isCompleted && (
              <section className="rounded-xl border border-zinc-800/90 bg-zinc-950 p-5 space-y-4">
                <div className="flex items-center justify-between pb-2.5 border-b border-zinc-800/80">
                  <h2 className="text-sm font-semibold text-white">
                    Findings Preview
                  </h2>
                  <Link
                    href={`/findings?scan_id=${scanId}`}
                    className="inline-flex items-center gap-1 text-xs text-zinc-200 hover:text-white transition"
                  >
                    <span>View All Findings</span>
                    <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </Link>
                </div>

                {previewFindings.length === 0 ? (
                  <p className="text-xs text-zinc-500 py-2">
                    No findings detected in this scan.
                  </p>
                ) : (
                  <div className="divide-y divide-zinc-800/70">
                    {previewFindings.map((item) => (
                      <div
                        key={item.id}
                        className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 space-y-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex rounded-md border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${severityBadgeClass(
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
            )}
          </div>
        )}
      </div>
    </AppShell>
  );
}
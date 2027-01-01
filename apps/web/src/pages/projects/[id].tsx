import { ChangeEvent, FormEvent, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  ArrowUpRight,
  FolderTree,
  Play,
  RefreshCw,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import type { Project } from "@/types/project";
import AppShell from "@/components/layout/AppShell";
import Modal from "@/components/ui/Modal";

const MAX_ZIP_BYTES = 50 * 1024 * 1024; // 50 MB (matches backend MAX_ZIP_BYTES)

interface ScanItem {
  id: string;
  project_id: string;
  status: string;
  duration_ms: number | null;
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

interface ScanHistoryRow extends ScanItem {
  summary: ScanSummary | null;
}

function toStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item)).filter(Boolean);
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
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
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function projectStatusBadgeClass(status: string): string {
  if (status.toLowerCase() === "active") {
    return "border-emerald-900/70 bg-emerald-950/40 text-emerald-300";
  }
  return "border-zinc-800 bg-zinc-900 text-zinc-400";
}

function scanStatusBadgeClass(status: string): string {
  switch (status.toLowerCase()) {
    case "completed":
      return "border-emerald-900/70 bg-emerald-950/40 text-emerald-300";
    case "running":
      return "border-sky-900/70 bg-sky-950/40 text-sky-300";
    case "queued":
      return "border-yellow-900/70 bg-yellow-950/40 text-yellow-300";
    case "failed":
      return "border-red-900/70 bg-red-950/40 text-red-300";
    default:
      return "border-zinc-800 bg-black text-zinc-400";
  }
}

export default function ProjectDetailPage() {
  const router = useRouter();
  const projectId =
    typeof router.query.id === "string" ? router.query.id.trim() : "";

  const [project, setProject] = useState<Project | null>(null);
  const [scans, setScans] = useState<ScanHistoryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const loadAll = useCallback(async () => {
    if (!projectId) return;
    setLoading(true);
    setError(null);
    try {
      const [projRes, scanRes] = await Promise.all([
        apiRequest<{ project: Project }>(`/projects/${projectId}`),
        apiRequest<{ scans: ScanItem[] }>(`/projects/${projectId}/scans`),
      ]);

      setProject(projRes.project);

      const scanList = scanRes.scans ?? [];
      const withSummary = await Promise.all(
        scanList.map(async (scan): Promise<ScanHistoryRow> => {
          let summary: ScanSummary | null = null;
          if (scan.status.toLowerCase() === "completed") {
            try {
              const detail = await apiRequest<{ summary: ScanSummary | null }>(
                `/scans/${scan.id}`
              );
              summary = detail.summary ?? null;
            } catch {
              summary = null;
            }
          }
          return { ...scan, summary };
        })
      );

      withSummary.sort(
        (a, b) =>
          new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      );
      setScans(withSummary);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(err instanceof ApiError ? err.message : "Project not found.");
    } finally {
      setLoading(false);
    }
  }, [projectId, router]);

  useEffect(() => {
    if (!router.isReady) return;
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    if (projectId) loadAll();
  }, [router.isReady, projectId, router, loadAll]);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setError(null);
    setNotice(null);
    const selected = e.target.files?.[0] ?? null;
    if (!selected) {
      setFile(null);
      return;
    }
    if (!selected.name.toLowerCase().endsWith(".zip")) {
      setError("Only .zip archives are accepted.");
      setFile(null);
      return;
    }
    if (selected.size > MAX_ZIP_BYTES) {
      setError("ZIP file exceeds the 50 MB backend limit.");
      setFile(null);
      return;
    }
    setFile(selected);
  }

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!file || !projectId) return;
    setUploading(true);
    setError(null);
    setNotice(null);
    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await apiRequest<{ message: string; size_bytes: number }>(
        `/projects/${projectId}/upload`,
        {
          method: "POST",
          body: formData,
        }
      );
      setFile(null);
      setNotice(
        `${res.message} (${formatBytes(
          res.size_bytes
        )}). Start a scan to analyze the uploaded source code.`
      );
      await loadAll();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(
        err instanceof ApiError ? err.message : "Failed to upload ZIP archive."
      );
    } finally {
      setUploading(false);
    }
  }

  async function handleStartScan() {
    if (!project) return;
    setScanning(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/projects/${project.id}/scans`, { method: "POST" });
      setNotice("Scan queued for worker execution.");
      await loadAll();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(err instanceof ApiError ? err.message : "Failed to start scan.");
    } finally {
      setScanning(false);
    }
  }

  async function handleToggleArchive() {
    if (!project) return;
    setUpdatingStatus(true);
    setError(null);
    setNotice(null);
    const nextStatus =
      project.status.toLowerCase() === "archived" ? "active" : "archived";
    try {
      const res = await apiRequest<{ project: Project }>(
        `/projects/${project.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      setProject(res.project);
      setNotice(
        nextStatus === "archived"
          ? "Project archived."
          : "Project restored to active."
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(
        err instanceof ApiError
          ? err.message
          : "Failed to update project status."
      );
    } finally {
      setUpdatingStatus(false);
    }
  }

  async function handleDelete() {
    if (!project) return;
    setDeleting(true);
    setError(null);
    try {
      await apiRequest<void>(`/projects/${project.id}`, { method: "DELETE" });
      router.replace("/projects");
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Failed to delete project."
      );
      setDeleting(false);
      setDeleteOpen(false);
    }
  }

  const languages = project ? toStringList(project.languages) : [];
  const frameworks = project ? toStringList(project.frameworks) : [];

  const latestScan = scans[0] ?? null;
  const latestCompletedScan =
    scans.find(
      (s) => s.status.toLowerCase() === "completed" && s.summary !== null
    ) ?? null;
  const latestSummary = latestCompletedScan?.summary ?? null;
  const totalFindings = latestSummary?.total_findings ?? 0;

  const severityRows = [
    {
      label: "Critical",
      count: latestSummary?.critical_count ?? 0,
      barClass: "bg-red-500",
      textClass: "text-red-400",
    },
    {
      label: "High",
      count: latestSummary?.high_count ?? 0,
      barClass: "bg-orange-500",
      textClass: "text-orange-400",
    },
    {
      label: "Medium",
      count: latestSummary?.medium_count ?? 0,
      barClass: "bg-yellow-500",
      textClass: "text-yellow-400",
    },
    {
      label: "Low",
      count: latestSummary?.low_count ?? 0,
      barClass: "bg-emerald-500",
      textClass: "text-emerald-400",
    },
  ];

  return (
    <AppShell title={project ? project.name : "Project Detail"}>
      <div className="space-y-6">
        {/* A. Project Header */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="space-y-1.5 min-w-0">
            <Link
              href="/projects"
              className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition"
            >
              <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Back to Projects</span>
            </Link>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-semibold tracking-tight text-white truncate">
                {project?.name || "Project Detail"}
              </h1>
              {project && (
                <span
                  className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] capitalize ${projectStatusBadgeClass(
                    project.status
                  )}`}
                >
                  {project.status}
                </span>
              )}
            </div>
            {project?.description && (
              <p className="text-xs text-zinc-400">{project.description}</p>
            )}
          </div>

          {project && (
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={loading}
                onClick={loadAll}
                className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-xs text-zinc-200 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`}
                  strokeWidth={1.5}
                />
                <span>Refresh</span>
              </button>
              <button
                type="button"
                disabled={scanning || project.size_bytes === 0}
                onClick={handleStartScan}
                className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-40 transition"
              >
                <Play className="h-3.5 w-3.5" strokeWidth={2} />
                <span>{scanning ? "Starting..." : "Start Scan"}</span>
              </button>
              <button
                type="button"
                disabled={updatingStatus}
                onClick={handleToggleArchive}
                className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-xs text-zinc-200 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
              >
                <Archive className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>
                  {project.status.toLowerCase() === "archived"
                    ? "Restore"
                    : "Archive"}
                </span>
              </button>
              <button
                type="button"
                onClick={() => setDeleteOpen(true)}
                className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-red-900/80 bg-red-950/30 px-3 text-xs text-red-300 hover:bg-red-950/60 transition"
              >
                <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                <span>Delete</span>
              </button>
            </div>
          )}
        </div>

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-900/80 bg-red-950/30 px-4 py-3 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
            <span>{error}</span>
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

        {loading ? (
          <div className="space-y-4">
            <div className="h-40 rounded-xl border border-zinc-800 bg-zinc-950 animate-pulse" />
            <div className="h-44 rounded-xl border border-zinc-800 bg-zinc-950 animate-pulse" />
          </div>
        ) : !project ? (
          <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950 p-12 text-center space-y-2">
            <AlertCircle
              className="h-7 w-7 text-zinc-600 mx-auto"
              strokeWidth={1.5}
            />
            <p className="text-sm font-medium text-white">Project not found</p>
            <p className="text-xs text-zinc-500">
              This project does not exist or you do not have access.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* B. Project Information */}
            <section className="rounded-xl border border-zinc-800 bg-zinc-950 p-5 space-y-4">
              <div className="pb-3 border-b border-zinc-800/80">
                <h2 className="text-sm font-semibold text-white">
                  Project Information
                </h2>
              </div>
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs">
                <div className="col-span-2 sm:col-span-2">
                  <dt className="text-zinc-500">Project ID</dt>
                  <dd className="text-zinc-200 font-mono text-[11px] mt-1 break-all">
                    {project.id}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Created Date</dt>
                  <dd className="text-zinc-200 tabular-nums mt-1">
                    {formatDateTime(project.created_at)}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Last Scan</dt>
                  <dd className="text-zinc-200 tabular-nums mt-1">
                    {project.last_scan_at
                      ? formatDateTime(project.last_scan_at)
                      : "Not scanned"}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Languages</dt>
                  <dd className="mt-1">
                    {languages.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {languages.map((l) => (
                          <span
                            key={l}
                            className="rounded border border-zinc-800 bg-black px-2 py-0.5 text-[10px] font-mono text-zinc-300"
                          >
                            {l}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-zinc-500">Not detected</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Frameworks</dt>
                  <dd className="mt-1">
                    {frameworks.length > 0 ? (
                      <div className="flex flex-wrap gap-1">
                        {frameworks.map((f) => (
                          <span
                            key={f}
                            className="rounded border border-zinc-800 bg-black px-2 py-0.5 text-[10px] font-mono text-zinc-300"
                          >
                            {f}
                          </span>
                        ))}
                      </div>
                    ) : (
                      <span className="text-zinc-500">Not detected</span>
                    )}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Total Files / Directories</dt>
                  <dd className="text-zinc-200 font-medium tabular-nums mt-1">
                    {project.total_files} / {project.total_dirs}
                  </dd>
                </div>
                <div>
                  <dt className="text-zinc-500">Project Size</dt>
                  <dd className="text-zinc-200 font-medium tabular-nums mt-1">
                    {formatBytes(project.size_bytes)}
                  </dd>
                </div>
              </dl>
            </section>

            {/* D. Latest Scan & E. Findings Summary */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <section className="rounded-xl border border-zinc-800 bg-zinc-950 p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80">
                  <h2 className="text-sm font-semibold text-white">
                    Latest Scan
                  </h2>
                  {latestScan && (
                    <Link
                      href={`/scans/${latestScan.id}`}
                      className="inline-flex items-center gap-1 text-xs text-zinc-300 hover:text-white transition"
                    >
                      <span>View Details</span>
                      <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                    </Link>
                  )}
                </div>

                {!latestScan ? (
                  <div className="py-5 space-y-3">
                    <p className="text-xs text-zinc-500">
                      This project has not been scanned yet.
                    </p>
                    <button
                      type="button"
                      disabled={scanning || project.size_bytes === 0}
                      onClick={handleStartScan}
                      className="h-8 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-40 transition"
                    >
                      <Play className="h-3 w-3" strokeWidth={2} />
                      <span>Start First Scan</span>
                    </button>
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="grid grid-cols-3 gap-3 text-xs">
                      <div>
                        <p className="text-zinc-500">Status</p>
                        <div className="mt-1">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wider ${scanStatusBadgeClass(
                              latestScan.status
                            )}`}
                          >
                            {latestScan.status}
                          </span>
                        </div>
                      </div>
                      <div>
                        <p className="text-zinc-500">Duration</p>
                        <p className="text-zinc-100 font-medium tabular-nums mt-1">
                          {formatDuration(latestScan.duration_ms)}
                        </p>
                      </div>
                      <div>
                        <p className="text-zinc-500">Total Findings</p>
                        <p className="text-zinc-100 font-medium tabular-nums mt-1">
                          {latestScan.summary
                            ? latestScan.summary.total_findings
                            : "—"}
                        </p>
                      </div>
                    </div>

                    {latestScan.summary && (
                      <div className="grid grid-cols-4 gap-2 pt-3 border-t border-zinc-800/80 text-center">
                        <div>
                          <p className="text-[10px] text-red-400">Critical</p>
                          <p className="text-sm font-semibold text-white tabular-nums mt-0.5">
                            {latestScan.summary.critical_count}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-orange-400">High</p>
                          <p className="text-sm font-semibold text-white tabular-nums mt-0.5">
                            {latestScan.summary.high_count}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-yellow-400">Medium</p>
                          <p className="text-sm font-semibold text-white tabular-nums mt-0.5">
                            {latestScan.summary.medium_count}
                          </p>
                        </div>
                        <div>
                          <p className="text-[10px] text-emerald-400">Low</p>
                          <p className="text-sm font-semibold text-white tabular-nums mt-0.5">
                            {latestScan.summary.low_count}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </section>

              <section className="rounded-xl border border-zinc-800 bg-zinc-950 p-5 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80">
                  <h2 className="text-sm font-semibold text-white">
                    Findings Summary
                  </h2>
                  <Link
                    href={`/findings?project_id=${project.id}`}
                    className="inline-flex items-center gap-1 text-xs text-zinc-300 hover:text-white transition"
                  >
                    <span>Open Findings</span>
                    <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </Link>
                </div>

                {!latestSummary ? (
                  <p className="text-xs text-zinc-500 py-5">
                    No completed scan available yet. Running or failed scans are
                    not treated as final analysis results.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span>Latest completed scan findings</span>
                      <span className="font-semibold text-white tabular-nums">
                        {totalFindings}
                      </span>
                    </div>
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

            {/* C. Project Structure */}
            <section className="rounded-xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
              <div className="flex items-center gap-2 pb-3 border-b border-zinc-800/80">
                <FolderTree
                  className="h-4 w-4 text-zinc-400"
                  strokeWidth={1.5}
                />
                <h2 className="text-sm font-semibold text-white">
                  Project Structure
                </h2>
              </div>
              <p className="text-xs text-zinc-500">
                A directory tree endpoint is not currently provided by the
                backend API. Actual file and folder structure will render here
                once the backend exposes it.
              </p>
            </section>

            {/* Upload Source Code (.zip) */}
            <section className="rounded-xl border border-zinc-800 bg-zinc-950 p-5 space-y-3">
              <div className="flex items-center gap-2">
                <Upload className="h-4 w-4 text-zinc-400" strokeWidth={1.5} />
                <h2 className="text-sm font-semibold text-white">
                  Upload Source Code (.zip)
                </h2>
              </div>
              <p className="text-xs text-zinc-400">
                Maximum 50 MB. Uploading a new archive replaces the previous
                ZIP stored for this project.
              </p>
              <form
                onSubmit={handleUpload}
                className="flex flex-col sm:flex-row sm:items-center gap-3"
              >
                <input
                  type="file"
                  accept=".zip,application/zip"
                  onChange={handleFileChange}
                  className="flex-1 text-xs text-zinc-200 file:mr-3 file:rounded-lg file:border file:border-zinc-700 file:bg-black file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-zinc-200 hover:file:border-zinc-500 transition"
                />
                {file && (
                  <button
                    type="button"
                    onClick={() => setFile(null)}
                    className="h-8 inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-black px-2.5 text-[11px] text-zinc-300 hover:text-white self-start sm:self-center"
                  >
                    <X className="h-3 w-3" />
                    <span>Remove</span>
                  </button>
                )}
                <button
                  type="submit"
                  disabled={!file || uploading}
                  className="h-9 inline-flex items-center justify-center gap-1.5 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-40 transition"
                >
                  <Upload className="h-3.5 w-3.5" strokeWidth={2} />
                  <span>{uploading ? "Uploading..." : "Upload ZIP"}</span>
                </button>
              </form>
            </section>

            {/* F. Scan History */}
            <section className="rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden">
              <div className="px-5 py-3.5 border-b border-zinc-800/80 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">
                  Scan History
                </h2>
                <span className="text-[11px] text-zinc-500 tabular-nums">
                  {scans.length} {scans.length === 1 ? "scan" : "scans"}
                </span>
              </div>

              {scans.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500">
                  No scans recorded for this project yet.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-800/80 bg-black/50 text-[10px] uppercase tracking-wider text-zinc-500">
                        <th className="py-2.5 px-4 font-medium">Scan ID</th>
                        <th className="py-2.5 px-4 font-medium">Status</th>
                        <th className="py-2.5 px-4 font-medium">Started At</th>
                        <th className="py-2.5 px-4 font-medium">Completed At</th>
                        <th className="py-2.5 px-4 font-medium">Duration</th>
                        <th className="py-2.5 px-4 font-medium text-right">
                          Findings
                        </th>
                        <th className="py-2.5 px-4 font-medium text-right">
                          Details
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/70 text-xs">
                      {scans.map((scan) => (
                        <tr
                          key={scan.id}
                          className="hover:bg-zinc-900/40 transition"
                        >
                          <td className="py-3 px-4 font-mono text-[11px] text-zinc-300">
                            {scan.id.slice(0, 8)}...
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wider ${scanStatusBadgeClass(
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
                          <td className="py-3 px-4 text-right text-zinc-100 tabular-nums">
                            {scan.summary ? scan.summary.total_findings : "—"}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <Link
                              href={`/scans/${scan.id}`}
                              className="h-7 inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-black px-2.5 text-[11px] text-zinc-200 hover:border-zinc-500 hover:text-white transition"
                            >
                              <span>View Details</span>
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
              )}
            </section>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      <Modal
        open={deleteOpen}
        onClose={() => !deleting && setDeleteOpen(false)}
        title="Delete Project"
        description="This permanently removes the project and its associated scan records."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteOpen(false)}
              className="h-9 rounded-lg border border-zinc-800 bg-black px-4 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleDelete}
              className="h-9 rounded-lg bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50 transition"
            >
              {deleting ? "Deleting..." : "Delete Project"}
            </button>
          </>
        }
      >
        <p className="text-xs text-zinc-300">
          Are you sure you want to permanently delete{" "}
          <strong className="text-white">{project?.name}</strong>?
        </p>
      </Modal>
    </AppShell>
  );
}
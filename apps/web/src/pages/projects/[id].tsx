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

const MAX_ZIP_BYTES = 50 * 1024 * 1024; // 50 MB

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
  return date.toLocaleString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function projectStatusBadgeClass(status: string): string {
  if (status.toLowerCase() === "active") {
    return "border-emerald-900/80 bg-emerald-950/40 text-emerald-300";
  }
  return "border-zinc-800 bg-zinc-900 text-zinc-400";
}

function scanStatusBadgeClass(status: string): string {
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
      setError(
        err instanceof ApiError ? err.message : "Proyek tidak ditemukan."
      );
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
      setError("Hanya file .zip yang diizinkan.");
      setFile(null);
      return;
    }
    if (selected.size > MAX_ZIP_BYTES) {
      setError("Ukuran file ZIP melebihi batas maksimum 50 MB.");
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
        )}). Jalankan scan untuk menganalisis keamanan proyek.`
      );
      await loadAll();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(
        err instanceof ApiError ? err.message : "Gagal mengunggah arsip ZIP."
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
      setNotice("Scan berhasil dimasukkan ke antrean worker.");
      await loadAll();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(err instanceof ApiError ? err.message : "Gagal memulai scan.");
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
          ? "Proyek berhasil diarsipkan."
          : "Proyek berhasil dipulihkan ke status active."
      );
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal memperbarui status proyek."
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
        err instanceof ApiError ? err.message : "Gagal menghapus proyek."
      );
      setDeleting(false);
      setDeleteOpen(false);
    }
  }

  const languages = project ? toStringList(project.languages) : [];
  const frameworks = project ? toStringList(project.frameworks) : [];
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
              <h2 className="text-lg font-semibold text-white truncate">
                {project?.name || "Project Detail"}
              </h2>
              {project && (
                <span
                  className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-wider ${projectStatusBadgeClass(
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
            {project && (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-zinc-500">
                <span className="font-mono">ID: {project.id}</span>
                <span className="tabular-nums">
                  Created: {formatDateTime(project.created_at)}
                </span>
                <span className="tabular-nums">
                  Last Scan:{" "}
                  {project.last_scan_at
                    ? formatDateTime(project.last_scan_at)
                    : "Belum pernah"}
                </span>
              </div>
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
                <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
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
          <div className="flex items-start gap-2.5 rounded-xl border border-red-900/80 bg-red-950/40 px-4 py-3 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-900/80 bg-emerald-950/40 px-4 py-3 text-xs text-emerald-200">
            <span>{notice}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-[11px] text-zinc-400 hover:text-white transition"
            >
              Tutup
            </button>
          </div>
        )}

        {loading ? (
          <div className="space-y-4">
            <div className="h-36 rounded-2xl border border-zinc-800 bg-zinc-950 animate-pulse" />
            <div className="h-44 rounded-2xl border border-zinc-800 bg-zinc-950 animate-pulse" />
          </div>
        ) : !project ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-12 text-center space-y-2">
            <AlertCircle
              className="h-7 w-7 text-zinc-600 mx-auto"
              strokeWidth={1.5}
            />
            <p className="text-sm font-medium text-white">
              Proyek tidak ditemukan
            </p>
            <p className="text-xs text-zinc-500">
              Proyek tidak tersedia atau kamu tidak memiliki akses.
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {/* B. Project Information & E. Findings Summary */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6 space-y-4">
                <div className="pb-3 border-b border-zinc-800/80">
                  <h3 className="text-sm font-semibold text-white">
                    Project Information
                  </h3>
                </div>
                <dl className="grid grid-cols-2 gap-4 text-xs">
                  <div>
                    <dt className="text-zinc-500">Detected Languages</dt>
                    <dd className="text-zinc-100 mt-1">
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
                        <span className="text-zinc-500">Belum terdeteksi</span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Detected Frameworks</dt>
                    <dd className="text-zinc-100 mt-1">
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
                        <span className="text-zinc-500">Belum terdeteksi</span>
                      )}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Total Files</dt>
                    <dd className="text-zinc-100 font-medium tabular-nums mt-0.5">
                      {project.total_files}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Total Directories</dt>
                    <dd className="text-zinc-100 font-medium tabular-nums mt-0.5">
                      {project.total_dirs}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Project Size</dt>
                    <dd className="text-zinc-100 font-medium tabular-nums mt-0.5">
                      {formatBytes(project.size_bytes)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-zinc-500">Entry Points &amp; Configs</dt>
                    <dd className="text-zinc-500 mt-0.5">
                      Belum disediakan oleh backend
                    </dd>
                  </div>
                </dl>
              </section>

              <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6 space-y-4">
                <div className="flex items-center justify-between pb-3 border-b border-zinc-800/80">
                  <h3 className="text-sm font-semibold text-white">
                    Findings Summary
                  </h3>
                  <Link
                    href={`/findings?project_id=${project.id}`}
                    className="inline-flex items-center gap-1 text-xs text-zinc-200 hover:text-white transition"
                  >
                    <span>View Findings</span>
                    <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                  </Link>
                </div>

                {!latestSummary ? (
                  <p className="text-xs text-zinc-500 py-4">
                    Belum ada scan yang selesai untuk menampilkan ringkasan
                    temuan final.
                  </p>
                ) : (
                  <div className="space-y-3">
                    <div className="flex items-center justify-between text-xs text-zinc-400">
                      <span>Total Findings (scan selesai terakhir)</span>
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

            {/* Upload ZIP */}
            <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6 space-y-3">
              <div className="flex items-center gap-2">
                <Upload className="h-4 w-4 text-zinc-400" strokeWidth={1.5} />
                <h3 className="text-sm font-semibold text-white">
                  Upload Source Code (.zip)
                </h3>
              </div>
              <p className="text-xs text-zinc-400">
                Maksimum 50 MB. Mengunggah arsip baru akan menggantikan arsip
                proyek sebelumnya.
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

            {/* C. Project Structure */}
            <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6 space-y-3">
              <div className="flex items-center gap-2 pb-3 border-b border-zinc-800/80">
                <FolderTree
                  className="h-4 w-4 text-zinc-400"
                  strokeWidth={1.5}
                />
                <h3 className="text-sm font-semibold text-white">
                  Project Structure
                </h3>
              </div>
              <p className="text-xs text-zinc-500">
                Endpoint struktur direktori proyek belum tersedia di backend
                Argus. Tree explorer akan ditampilkan secara otomatis setelah
                backend menyediakan daftar file dan direktori aktual.
              </p>
            </section>

            {/* D. Scan History */}
            <section className="rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden">
              <div className="px-5 py-4 border-b border-zinc-800/80 flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">
                  Scan History
                </h3>
                <span className="text-[11px] text-zinc-500 tabular-nums">
                  {scans.length} scan
                </span>
              </div>

              {scans.length === 0 ? (
                <div className="p-8 text-center text-xs text-zinc-500">
                  Proyek ini belum pernah dipindai.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-800/80 bg-black/50 text-[10px] uppercase tracking-wider text-zinc-500">
                        <th className="py-3 px-4 font-medium">Scan ID</th>
                        <th className="py-3 px-4 font-medium">Status</th>
                        <th className="py-3 px-4 font-medium">Started At</th>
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
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-wider ${scanStatusBadgeClass(
                                scan.status
                              )}`}
                            >
                              {scan.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-zinc-400 whitespace-nowrap tabular-nums">
                            {formatDateTime(scan.started_at || scan.created_at)}
                          </td>
                          <td className="py-3 px-4 text-zinc-300 whitespace-nowrap tabular-nums">
                            {formatDuration(scan.duration_ms)}
                          </td>
                          <td className="py-3 px-4 text-right text-zinc-100 tabular-nums">
                            {scan.summary ? scan.summary.total_findings : "—"}
                          </td>
                          <td
                            className={`py-3 px-4 text-right tabular-nums ${
                              scan.summary && scan.summary.critical_count > 0
                                ? "text-red-400 font-semibold"
                                : "text-zinc-500"
                            }`}
                          >
                            {scan.summary ? scan.summary.critical_count : "—"}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <Link
                              href={`/scans/${scan.id}`}
                              className="h-7 inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-black px-2.5 text-[11px] text-zinc-200 hover:border-zinc-500 hover:text-white transition"
                            >
                              <span>View Scan</span>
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
        description="Tindakan ini tidak dapat dibatalkan dan akan menghapus proyek beserta riwayat scan terkait di database."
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
          Apakah kamu yakin ingin menghapus proyek{" "}
          <strong className="text-white">{project?.name}</strong> secara
          permanen?
        </p>
      </Modal>
    </AppShell>
  );
}
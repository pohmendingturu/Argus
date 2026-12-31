import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  Archive,
  ArrowLeft,
  Clock,
  Code2,
  Files,
  FolderTree,
  HardDrive,
  Layers,
  Play,
  Trash2,
  Upload,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import type { Project } from "@/types/project";
import AppShell from "@/components/layout/AppShell";

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  );
  return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

function formatDateTime(value: string | null): string {
  if (!value) return "Belum pernah";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("id-ID", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

function toStringList(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  return value.map((item) => String(item)).filter(Boolean);
}

export default function ProjectDetailPage() {
  const router = useRouter();
  const { id } = router.query;
  const [project, setProject] = useState<Project | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [updatingStatus, setUpdatingStatus] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadProject(projectId: string) {
    try {
      const data = await apiRequest<{ project: Project }>(
        `/projects/${projectId}`
      );
      setProject(data.project);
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
  }

  useEffect(() => {
    if (!router.isReady || typeof id !== "string") return;
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    loadProject(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, id]);

  function handleFileChange(e: ChangeEvent<HTMLInputElement>) {
    setMessage(null);
    setError(null);
    const selected = e.target.files?.[0] ?? null;
    if (selected && !selected.name.toLowerCase().endsWith(".zip")) {
      setError("Hanya file .zip yang diizinkan.");
      setFile(null);
      return;
    }
    setFile(selected);
  }

  async function handleUpload(e: FormEvent) {
    e.preventDefault();
    if (!file || typeof id !== "string") return;

    setUploading(true);
    setMessage(null);
    setError(null);

    try {
      const formData = new FormData();
      formData.append("file", file);
      const res = await apiRequest<{ message: string; size_bytes: number }>(
        `/projects/${id}/upload`,
        {
          method: "POST",
          body: formData,
        }
      );
      setMessage(`${res.message} (${formatBytes(res.size_bytes)})`);
      setFile(null);
      await loadProject(id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal mengunggah ZIP.");
    } finally {
      setUploading(false);
    }
  }

  async function handleStartScan() {
    if (!project) return;
    setScanning(true);
    setMessage(null);
    setError(null);

    try {
      await apiRequest(`/projects/${project.id}/scans`, {
        method: "POST",
      });
      setMessage("Scan berhasil dimasukkan ke antrean worker.");
      await loadProject(project.id);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal memulai scan.");
    } finally {
      setScanning(false);
    }
  }

  async function handleToggleArchive() {
    if (!project) return;
    setUpdatingStatus(true);
    setMessage(null);
    setError(null);

    const nextStatus = project.status === "archived" ? "active" : "archived";
    try {
      const data = await apiRequest<{ project: Project }>(
        `/projects/${project.id}`,
        {
          method: "PATCH",
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      setProject(data.project);
      setMessage(
        nextStatus === "archived"
          ? "Proyek berhasil diarsipkan."
          : "Proyek berhasil diaktifkan kembali."
      );
    } catch (err) {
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
    setError(null);
    try {
      await apiRequest<void>(`/projects/${project.id}`, { method: "DELETE" });
      router.replace("/projects");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menghapus proyek.");
    }
  }

  const languages = project ? toStringList(project.languages) : [];
  const frameworks = project ? toStringList(project.frameworks) : [];

  return (
    <AppShell
      title={project ? project.name : "Project Detail"}
      action={
        <Link
          href="/projects"
          className="h-8 inline-flex items-center gap-1.5 rounded-md border border-[#293241] bg-[#141923] px-3 text-xs text-[#E8EDF5] hover:border-[#56B9E9]/60 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>Back</span>
        </Link>
      }
    >
      {loading ? (
        <div className="space-y-4">
          <div className="h-24 rounded-[10px] border border-[#293241] bg-[#141923] animate-pulse" />
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div
                key={i}
                className="h-20 rounded-[10px] border border-[#293241] bg-[#141923] animate-pulse"
              />
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          {error && (
            <div className="rounded-md border border-[#F16D78]/40 bg-[#F16D78]/10 px-3 py-2 text-xs text-[#F16D78]">
              {error}
            </div>
          )}

          {message && (
            <div className="rounded-md border border-[#38C995]/40 bg-[#38C995]/10 px-3 py-2 text-xs text-[#38C995]">
              {message}
            </div>
          )}

          {project && (
            <>
              <section className="rounded-[10px] border border-[#293241] bg-[#141923] p-5 sm:p-6">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 mb-1.5">
                      <span
                        className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 text-[10px] font-medium capitalize ${
                          project.status === "active"
                            ? "border-[#38C995]/30 bg-[#38C995]/10 text-[#38C995]"
                            : "border-[#293241] bg-[#0B0E13] text-[#8B96A8]"
                        }`}
                      >
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            project.status === "active"
                              ? "bg-[#38C995]"
                              : "bg-[#8B96A8]"
                          }`}
                        />
                        {project.status}
                      </span>
                    </div>
                    <h2 className="text-xl font-semibold tracking-tight text-[#E8EDF5]">
                      {project.name}
                    </h2>
                    {project.description && (
                      <p className="text-xs text-[#8B96A8] mt-1">
                        {project.description}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={handleStartScan}
                      disabled={scanning || project.size_bytes === 0}
                      className="h-8 inline-flex items-center gap-1.5 rounded-md bg-[#56B9E9] px-3.5 text-xs font-medium text-[#0B0E13] hover:bg-[#6ec6f0] disabled:opacity-50 transition"
                    >
                      <Play className="h-3.5 w-3.5" strokeWidth={2} />
                      <span>{scanning ? "Memulai..." : "Jalankan Scan"}</span>
                    </button>
                    <button
                      type="button"
                      onClick={handleToggleArchive}
                      disabled={updatingStatus}
                      className="h-8 inline-flex items-center gap-1.5 rounded-md border border-[#293241] bg-[#0B0E13] px-3 text-xs text-[#E8EDF5] hover:border-[#56B9E9]/60 disabled:opacity-50 transition"
                    >
                      <Archive className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>
                        {project.status === "archived"
                          ? "Aktifkan"
                          : "Arsipkan"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={handleDelete}
                      className="h-8 inline-flex items-center gap-1.5 rounded-md border border-[#F16D78]/40 bg-[#F16D78]/10 px-3 text-xs text-[#F16D78] hover:bg-[#F16D78]/20 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              </section>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-[10px] border border-[#293241] bg-[#141923] p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-[#8B96A8]">Status</p>
                    <Layers
                      className="h-3.5 w-3.5 text-[#56B9E9]"
                      strokeWidth={1.5}
                    />
                  </div>
                  <p className="text-sm font-medium text-[#E8EDF5] mt-2 capitalize">
                    {project.status}
                  </p>
                </div>
                <div className="rounded-[10px] border border-[#293241] bg-[#141923] p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-[#8B96A8]">Ukuran Arsip</p>
                    <HardDrive
                      className="h-3.5 w-3.5 text-[#8B7CF6]"
                      strokeWidth={1.5}
                    />
                  </div>
                  <p className="text-sm font-medium text-[#E8EDF5] mt-2 tabular-nums">
                    {formatBytes(project.size_bytes)}
                  </p>
                </div>
                <div className="rounded-[10px] border border-[#293241] bg-[#141923] p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-[#8B96A8]">Total Files</p>
                    <Files
                      className="h-3.5 w-3.5 text-[#68A8F5]"
                      strokeWidth={1.5}
                    />
                  </div>
                  <p className="text-sm font-medium text-[#E8EDF5] mt-2 tabular-nums">
                    {project.total_files}
                  </p>
                </div>
                <div className="rounded-[10px] border border-[#293241] bg-[#141923] p-4">
                  <div className="flex items-center justify-between">
                    <p className="text-xs text-[#8B96A8]">Total Direktori</p>
                    <FolderTree
                      className="h-3.5 w-3.5 text-[#38C995]"
                      strokeWidth={1.5}
                    />
                  </div>
                  <p className="text-sm font-medium text-[#E8EDF5] mt-2 tabular-nums">
                    {project.total_dirs}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="rounded-[10px] border border-[#293241] bg-[#141923] p-4">
                  <div className="flex items-center gap-1.5 text-xs text-[#8B96A8]">
                    <Code2
                      className="h-3.5 w-3.5 text-[#56B9E9]"
                      strokeWidth={1.5}
                    />
                    <span>Bahasa Pemrograman</span>
                  </div>
                  <p className="text-sm text-[#E8EDF5] mt-2">
                    {languages.length > 0
                      ? languages.join(", ")
                      : "Belum terdeteksi"}
                  </p>
                </div>
                <div className="rounded-[10px] border border-[#293241] bg-[#141923] p-4">
                  <div className="flex items-center gap-1.5 text-xs text-[#8B96A8]">
                    <Layers
                      className="h-3.5 w-3.5 text-[#8B7CF6]"
                      strokeWidth={1.5}
                    />
                    <span>Framework</span>
                  </div>
                  <p className="text-sm text-[#E8EDF5] mt-2">
                    {frameworks.length > 0
                      ? frameworks.join(", ")
                      : "Belum terdeteksi"}
                  </p>
                </div>
                <div className="rounded-[10px] border border-[#293241] bg-[#141923] p-4">
                  <div className="flex items-center gap-1.5 text-xs text-[#8B96A8]">
                    <Clock
                      className="h-3.5 w-3.5 text-[#68A8F5]"
                      strokeWidth={1.5}
                    />
                    <span>Last Scan</span>
                  </div>
                  <p className="text-sm text-[#E8EDF5] mt-2 tabular-nums">
                    {formatDateTime(project.last_scan_at)}
                  </p>
                </div>
              </div>

              <section className="rounded-[10px] border border-[#293241] bg-[#141923] p-5 sm:p-6">
                <div className="flex items-center gap-2 mb-1">
                  <Upload
                    className="h-4 w-4 text-[#56B9E9]"
                    strokeWidth={1.5}
                  />
                  <h3 className="text-sm font-medium text-[#E8EDF5]">
                    Upload Source Code (.zip)
                  </h3>
                </div>
                <p className="text-xs text-[#8B96A8] mb-4">
                  Maksimum 50 MB. Arsip akan disimpan secara privat untuk proses
                  inspeksi dan scan.
                </p>
                <form
                  onSubmit={handleUpload}
                  className="flex flex-col sm:flex-row gap-3"
                >
                  <input
                    type="file"
                    accept=".zip,application/zip"
                    onChange={handleFileChange}
                    className="flex-1 text-xs text-[#E8EDF5] file:mr-3 file:rounded-md file:border file:border-[#293241] file:bg-[#0B0E13] file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-[#E8EDF5] hover:file:border-[#56B9E9]/60 transition"
                  />
                  <button
                    type="submit"
                    disabled={!file || uploading}
                    className="h-9 inline-flex items-center justify-center gap-1.5 rounded-md bg-[#56B9E9] px-4 text-xs font-medium text-[#0B0E13] hover:bg-[#6ec6f0] disabled:opacity-50 transition"
                  >
                    <Upload className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>{uploading ? "Mengunggah..." : "Upload ZIP"}</span>
                  </button>
                </form>
              </section>
            </>
          )}
        </div>
      )}
    </AppShell>
  );
}
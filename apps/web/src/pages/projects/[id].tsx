import { ChangeEvent, FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import type { Project } from "@/types/project";

function formatBytes(bytes: number): string {
  if (bytes === 0) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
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
      const data = await apiRequest<{ project: Project }>(`/projects/${projectId}`);
      setProject(data.project);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(err instanceof ApiError ? err.message : "Proyek tidak ditemukan.");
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
      const data = await apiRequest<{ project: Project }>(`/projects/${project.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setProject(data.project);
      setMessage(
        nextStatus === "archived"
          ? "Proyek berhasil diarsipkan."
          : "Proyek berhasil diaktifkan kembali."
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Gagal memperbarui status proyek."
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

  if (loading) {
    return (
      <main className="min-h-screen bg-zinc-950 text-zinc-400 p-8 text-sm">
        Memuat detail proyek...
      </main>
    );
  }

  const languages = project ? toStringList(project.languages) : [];
  const frameworks = project ? toStringList(project.frameworks) : [];

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 p-6 md:p-8 max-w-4xl mx-auto">
      <Link href="/projects" className="text-xs text-zinc-400 hover:text-zinc-200">
        ← Kembali ke Projects
      </Link>

      {error && (
        <div className="mt-4 rounded-md border border-red-900/60 bg-red-950/40 px-3 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      {message && (
        <div className="mt-4 rounded-md border border-emerald-900/60 bg-emerald-950/40 px-3 py-2 text-sm text-emerald-300">
          {message}
        </div>
      )}

      {project && (
        <>
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4 mt-2">
            <div className="min-w-0">
              <h1 className="text-2xl font-semibold">{project.name}</h1>
              {project.description && (
                <p className="text-sm text-zinc-400 mt-1">{project.description}</p>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={handleStartScan}
                disabled={scanning || project.size_bytes === 0}
                className="rounded-md bg-emerald-500 px-3.5 py-1.5 text-sm font-medium text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 transition"
              >
                {scanning ? "Memulai..." : "Jalankan Scan"}
              </button>
              <button
                type="button"
                onClick={handleToggleArchive}
                disabled={updatingStatus}
                className="rounded-md border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-800 disabled:opacity-50 transition"
              >
                {project.status === "archived" ? "Aktifkan" : "Arsipkan"}
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className="rounded-md border border-red-900/60 px-3 py-1.5 text-sm text-red-300 hover:bg-red-950/50 transition"
              >
                Hapus
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-6">
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3">
              <p className="text-xs text-zinc-400">Status</p>
              <p className="text-sm font-medium mt-1 capitalize">{project.status}</p>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3">
              <p className="text-xs text-zinc-400">Ukuran Arsip</p>
              <p className="text-sm font-medium mt-1 tabular-nums">
                {formatBytes(project.size_bytes)}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3">
              <p className="text-xs text-zinc-400">Total Files</p>
              <p className="text-sm font-medium mt-1 tabular-nums">{project.total_files}</p>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3">
              <p className="text-xs text-zinc-400">Total Direktori</p>
              <p className="text-sm font-medium mt-1 tabular-nums">{project.total_dirs}</p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3">
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3">
              <p className="text-xs text-zinc-400">Bahasa Pemrograman</p>
              <p className="text-sm text-zinc-200 mt-1">
                {languages.length > 0 ? languages.join(", ") : "Belum terdeteksi"}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3">
              <p className="text-xs text-zinc-400">Framework</p>
              <p className="text-sm text-zinc-200 mt-1">
                {frameworks.length > 0 ? frameworks.join(", ") : "Belum terdeteksi"}
              </p>
            </div>
            <div className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-3">
              <p className="text-xs text-zinc-400">Last Scan</p>
              <p className="text-sm text-zinc-200 mt-1 tabular-nums">
                {formatDateTime(project.last_scan_at)}
              </p>
            </div>
          </div>

          <section className="mt-8 rounded-lg border border-zinc-800 bg-zinc-900/50 p-5">
            <h2 className="text-sm font-medium text-zinc-200 mb-1">
              Upload Source Code (.zip)
            </h2>
            <p className="text-xs text-zinc-400 mb-4">
              Maksimum 50 MB. Arsip akan disimpan secara privat untuk proses inspeksi dan scan.
            </p>
            <form onSubmit={handleUpload} className="flex flex-col sm:flex-row gap-3">
              <input
                type="file"
                accept=".zip,application/zip"
                onChange={handleFileChange}
                className="flex-1 text-sm text-zinc-300 file:mr-3 file:rounded-md file:border-0 file:bg-zinc-800 file:px-3 file:py-1.5 file:text-sm file:text-zinc-100 hover:file:bg-zinc-700"
              />
              <button
                type="submit"
                disabled={!file || uploading}
                className="rounded-md bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 transition"
              >
                {uploading ? "Mengunggah..." : "Upload ZIP"}
              </button>
            </form>
          </section>
        </>
      )}
    </main>
  );
}
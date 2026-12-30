import { FormEvent, useEffect, useState } from "react";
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

export default function ProjectsPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<Project[]>([]);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | "active" | "archived">("all");
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadProjects() {
    try {
      const data = await apiRequest<{ projects: Project[] }>("/projects");
      setProjects(data.projects);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(err instanceof ApiError ? err.message : "Gagal memuat proyek.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    loadProjects();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await apiRequest<{ project: Project }>("/projects", {
        method: "POST",
        body: JSON.stringify({ name, description: description || null }),
      });
      setName("");
      setDescription("");
      await loadProjects();
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal membuat proyek.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleToggleArchive(project: Project) {
    setError(null);
    const nextStatus = project.status === "archived" ? "active" : "archived";
    try {
      const data = await apiRequest<{ project: Project }>(`/projects/${project.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setProjects((prev) =>
        prev.map((p) => (p.id === project.id ? data.project : p))
      );
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Gagal memperbarui status proyek."
      );
    }
  }

  async function handleDelete(projectId: string) {
    setError(null);
    try {
      await apiRequest<void>(`/projects/${projectId}`, { method: "DELETE" });
      setProjects((prev) => prev.filter((p) => p.id !== projectId));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Gagal menghapus proyek.");
    }
  }

  const filteredProjects = projects.filter((p) =>
    statusFilter === "all" ? true : p.status === statusFilter
  );

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 p-6 md:p-8 max-w-5xl mx-auto">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <Link href="/dashboard" className="text-xs text-zinc-400 hover:text-zinc-200">
            ← Dashboard
          </Link>
          <h1 className="text-xl font-semibold mt-1">Projects</h1>
        </div>
        <div className="flex items-center gap-2 text-xs">
          {(["all", "active", "archived"] as const).map((status) => (
            <button
              key={status}
              type="button"
              onClick={() => setStatusFilter(status)}
              className={`rounded-md border px-3 py-1.5 capitalize transition ${
                statusFilter === status
                  ? "border-emerald-500 bg-emerald-500/10 text-emerald-300"
                  : "border-zinc-800 text-zinc-400 hover:text-zinc-200"
              }`}
            >
              {status === "all" ? "Semua" : status}
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-md border border-red-900/60 bg-red-950/40 px-3 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      <form
        onSubmit={handleCreate}
        className="mb-8 rounded-lg border border-zinc-800 bg-zinc-900/50 p-4 space-y-3"
      >
        <h2 className="text-sm font-medium text-zinc-200">Buat Proyek Baru</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          <input
            type="text"
            required
            maxLength={150}
            placeholder="Nama proyek"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
          />
          <input
            type="text"
            placeholder="Deskripsi singkat (opsional)"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            className="rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
          />
        </div>
        <button
          type="submit"
          disabled={submitting}
          className="rounded-md bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 transition"
        >
          {submitting ? "Menyimpan..." : "Tambah Proyek"}
        </button>
      </form>

      {loading ? (
        <p className="text-sm text-zinc-400">Memuat daftar proyek...</p>
      ) : filteredProjects.length === 0 ? (
        <div className="rounded-lg border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-400">
          {projects.length === 0
            ? "Belum ada proyek. Buat proyek pertama untuk mulai mengunggah ZIP."
            : "Tidak ada proyek dengan status tersebut."}
        </div>
      ) : (
        <div className="space-y-3">
          {filteredProjects.map((project) => (
            <div
              key={project.id}
              className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <Link
                  href={`/projects/${project.id}`}
                  className="font-medium text-zinc-100 hover:text-emerald-400 transition"
                >
                  {project.name}
                </Link>
                {project.description && (
                  <p className="text-sm text-zinc-400 mt-0.5 truncate">{project.description}</p>
                )}
                <p className="text-xs text-zinc-500 mt-1 tabular-nums">
                  Status: {project.status} · Ukuran: {formatBytes(project.size_bytes)}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Link
                  href={`/projects/${project.id}`}
                  className="rounded-md border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-800 transition"
                >
                  Detail
                </Link>
                <button
                  type="button"
                  onClick={() => handleToggleArchive(project)}
                  className="rounded-md border border-zinc-700 px-3 py-1.5 text-sm text-zinc-300 hover:bg-zinc-800 transition"
                >
                  {project.status === "archived" ? "Aktifkan" : "Arsipkan"}
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(project.id)}
                  className="rounded-md border border-red-900/60 px-3 py-1.5 text-sm text-red-300 hover:bg-red-950/50 transition"
                >
                  Hapus
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
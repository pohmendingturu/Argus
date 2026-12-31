import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  Archive,
  ArrowUpRight,
  FolderKanban,
  Plus,
  Trash2,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import AppShell from "@/components/layout/AppShell";

interface ProjectItem {
  id: string;
  name: string;
  status: string;
  last_scan_at: string | null;
  created_at: string;
}

const STATUS_TABS = [
  { key: "all", label: "Semua" },
  { key: "active", label: "Active" },
  { key: "archived", label: "Archived" },
] as const;

export default function ProjectsPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [filter, setFilter] = useState<string>("all");
  const [newName, setNewName] = useState("");
  const [creating, setCreating] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  async function loadProjects() {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ projects: ProjectItem[] }>("/projects");
      setProjects(data.projects ?? []);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(
        err instanceof ApiError ? err.message : "Gagal memuat daftar proyek."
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
    loadProjects();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);

  async function handleCreate(e: FormEvent) {
    e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) return;
    setCreating(true);
    setError(null);
    try {
      await apiRequest("/projects", {
        method: "POST",
        body: JSON.stringify({ name: trimmed }),
      });
      setNewName("");
      await loadProjects();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Gagal membuat proyek baru."
      );
    } finally {
      setCreating(false);
    }
  }

  async function handleToggleArchive(project: ProjectItem) {
    const nextStatus = project.status === "archived" ? "active" : "archived";
    try {
      await apiRequest(`/projects/${project.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      await loadProjects();
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal memperbarui status proyek."
      );
    }
  }

  async function handleDelete(project: ProjectItem) {
    if (!window.confirm(`Hapus proyek "${project.name}" secara permanen?`)) {
      return;
    }
    try {
      await apiRequest(`/projects/${project.id}`, { method: "DELETE" });
      await loadProjects();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Gagal menghapus proyek."
      );
    }
  }

  const filtered = projects.filter((p) => {
    if (filter === "all") return true;
    return p.status.toLowerCase() === filter;
  });

  return (
    <AppShell title="Projects">
      <div className="space-y-5">
        {/* Form Tambah Proyek */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <h2 className="text-lg font-semibold text-white">Projects</h2>
              <p className="text-xs text-zinc-400 mt-1">
                Kelola proyek, unggah arsip ZIP, dan jalankan analisis keamanan.
              </p>
            </div>

            <form
              onSubmit={handleCreate}
              className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full md:w-auto"
            >
              <input
                type="text"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Nama proyek baru..."
                required
                className="h-9 sm:w-64 rounded-full border border-zinc-800 bg-black px-4 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none transition"
              />
              <button
                type="submit"
                disabled={creating || !newName.trim()}
                className="h-9 inline-flex items-center justify-center gap-1.5 rounded-full bg-white px-4 text-xs font-medium text-black hover:bg-zinc-200 disabled:opacity-50 transition shrink-0"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                <span>{creating ? "Membuat..." : "Tambah Proyek"}</span>
              </button>
            </form>
          </div>
        </section>

        {/* Filter Tabs */}
        <div className="flex items-center justify-between gap-3">
          <div className="inline-flex rounded-full border border-zinc-800 bg-zinc-950 p-1">
            {STATUS_TABS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`rounded-full px-3.5 py-1 text-xs font-medium transition ${
                  filter === tab.key
                    ? "bg-white text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
          <span className="text-xs text-zinc-500 tabular-nums">
            {filtered.length} proyek
          </span>
        </div>

        {error && (
          <div className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-xs text-zinc-200">
            {error}
          </div>
        )}

        {loading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {Array.from({ length: 3 }).map((_, i) => (
              <div
                key={i}
                className="h-36 rounded-2xl border border-zinc-800 bg-zinc-950 animate-pulse"
              />
            ))}
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-10 text-center">
            <FolderKanban
              className="h-6 w-6 text-zinc-600 mx-auto mb-2"
              strokeWidth={1.5}
            />
            <p className="text-xs text-zinc-500">
              Belum ada proyek pada filter ini.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((project) => {
              const isArchived = project.status.toLowerCase() === "archived";
              return (
                <article
                  key={project.id}
                  className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 flex flex-col justify-between gap-4 hover:border-zinc-600 transition"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <Link
                        href={`/projects/${project.id}`}
                        className="text-sm font-medium text-white hover:underline underline-offset-4 truncate"
                      >
                        {project.name}
                      </Link>
                      <span
                        className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] uppercase tracking-wider border ${
                          isArchived
                            ? "border-zinc-800 bg-black text-zinc-500"
                            : "border-white bg-white text-black font-semibold"
                        }`}
                      >
                        {project.status}
                      </span>
                    </div>
                    <p className="mt-2 text-xs text-zinc-500 tabular-nums">
                      Scan terakhir:{" "}
                      {project.last_scan_at
                        ? new Date(project.last_scan_at).toLocaleString("id-ID")
                        : "Belum pernah"}
                    </p>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-800/80">
                    <Link
                      href={`/projects/${project.id}`}
                      className="inline-flex items-center gap-1 rounded-full bg-zinc-900 border border-zinc-800 px-3 py-1 text-xs text-zinc-200 hover:border-zinc-500 hover:text-white transition"
                    >
                      <span>Buka</span>
                      <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
                    </Link>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleToggleArchive(project)}
                        title={isArchived ? "Aktifkan" : "Arsipkan"}
                        className="rounded-full border border-zinc-800 bg-black p-1.5 text-zinc-400 hover:border-zinc-600 hover:text-white transition"
                      >
                        <Archive className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDelete(project)}
                        title="Hapus proyek"
                        className="rounded-full border border-zinc-800 bg-black p-1.5 text-zinc-400 hover:border-zinc-600 hover:text-white transition"
                      >
                        <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
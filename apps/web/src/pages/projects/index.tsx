import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import AppShell from "@/components/layout/AppShell";

interface ProjectItem {
  id: string;
  name: string;
  description?: string | null;
  status: string;
  last_scan_at?: string | null;
  created_at: string;
}

export default function ProjectsIndexPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [filter, setFilter] = useState<"all" | "active" | "archived">("all");
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [loading, setLoading] = useState(true);
  const [creating, setCreating] = useState(false);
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
    if (!name.trim()) return;
    setCreating(true);
    setError(null);
    try {
      const data = await apiRequest<{ project: ProjectItem }>("/projects", {
        method: "POST",
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || undefined,
        }),
      });
      setName("");
      setDescription("");
      if (data.project) {
        setProjects((prev) => [data.project, ...prev]);
      } else {
        await loadProjects();
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Gagal membuat proyek baru."
      );
    } finally {
      setCreating(false);
    }
  }

  const visibleProjects = projects.filter((p) => {
    if (filter === "all") return true;
    return p.status?.toLowerCase() === filter;
  });

  return (
    <AppShell title="Projects">
      <div className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-white">Projects</h2>
            <p className="text-xs text-neutral-400 mt-1">
              Kelola proyek, unggah arsip ZIP, dan pantau status analisis.
            </p>
          </div>

          {/* Filter Tab gaya Vercel */}
          <div className="inline-flex rounded-md border border-neutral-800 bg-[#0a0a0a] p-0.5 self-start">
            {(
              [
                { key: "all", label: "Semua" },
                { key: "active", label: "Active" },
                { key: "archived", label: "Archived" },
              ] as const
            ).map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setFilter(tab.key)}
                className={`rounded px-3 py-1 text-xs font-medium transition ${
                  filter === tab.key
                    ? "bg-white text-black"
                    : "text-neutral-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {/* Form Buat Proyek Baru */}
        <form
          onSubmit={handleCreate}
          className="rounded-lg border border-neutral-800 bg-[#0a0a0a] p-5 space-y-4"
        >
          <h3 className="text-sm font-medium text-white">Buat Proyek Baru</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Nama proyek"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="h-9 rounded-md border border-neutral-800 bg-black px-3 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-neutral-600 focus:outline-none"
            />
            <input
              type="text"
              placeholder="Deskripsi singkat (opsional)"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="h-9 rounded-md border border-neutral-800 bg-black px-3 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-neutral-600 focus:outline-none"
            />
          </div>
          <div>
            <button
              type="submit"
              disabled={creating}
              className="h-8 rounded-md bg-white px-4 text-xs font-medium text-black hover:bg-neutral-200 disabled:opacity-50 transition"
            >
              {creating ? "Menyimpan..." : "Tambah Proyek"}
            </button>
          </div>
        </form>

        {error && (
          <div className="rounded-md border border-red-900/70 bg-red-950/40 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        {loading ? (
          <p className="text-xs text-neutral-500">Memuat proyek...</p>
        ) : visibleProjects.length === 0 ? (
          <div className="rounded-lg border border-dashed border-neutral-800 bg-[#0a0a0a] p-10 text-center text-xs text-neutral-500">
            Belum ada proyek. Buat proyek pertama untuk mulai mengunggah ZIP.
          </div>
        ) : (
          <div className="rounded-lg border border-neutral-800 bg-[#0a0a0a] divide-y divide-neutral-800/80 overflow-hidden">
            {visibleProjects.map((project) => (
              <div
                key={project.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-neutral-900/40 transition"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/projects/${project.id}`}
                      className="text-sm font-medium text-white hover:underline truncate"
                    >
                      {project.name}
                    </Link>
                    <span className="rounded border border-neutral-800 bg-black px-1.5 py-0.5 text-[10px] text-neutral-400 capitalize">
                      {project.status}
                    </span>
                  </div>
                  {project.description && (
                    <p className="text-xs text-neutral-400 mt-1 truncate">
                      {project.description}
                    </p>
                  )}
                </div>

                <Link
                  href={`/projects/${project.id}`}
                  className="h-8 inline-flex items-center rounded-md border border-neutral-800 bg-black px-3 text-xs text-neutral-200 hover:border-neutral-600 hover:text-white transition shrink-0"
                >
                  Buka Proyek
                </Link>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
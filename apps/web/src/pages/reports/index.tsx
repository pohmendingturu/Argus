import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { Archive, ArrowUpRight, FolderKanban, Trash2 } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import AppShell from "@/components/layout/AppShell";
import Modal from "@/components/ui/Modal";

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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Popup konfirmasi hapus (type-to-confirm)
  const [deleteTarget, setDeleteTarget] = useState<ProjectItem | null>(null);
  const [confirmText, setConfirmText] = useState("");
  const [deleting, setDeleting] = useState(false);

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

  function openDeleteModal(project: ProjectItem) {
    setConfirmText("");
    setDeleteTarget(project);
  }

  async function handleConfirmDelete() {
    if (!deleteTarget || confirmText.trim() !== deleteTarget.name) return;
    setDeleting(true);
    setError(null);
    try {
      await apiRequest(`/projects/${deleteTarget.id}`, { method: "DELETE" });
      setDeleteTarget(null);
      setConfirmText("");
      await loadProjects();
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Gagal menghapus proyek."
      );
    } finally {
      setDeleting(false);
    }
  }

  const filtered = projects.filter((p) => {
    if (filter === "all") return true;
    return p.status.toLowerCase() === filter;
  });

  const canConfirmDelete =
    Boolean(deleteTarget) && confirmText.trim() === deleteTarget?.name;

  return (
    <AppShell title="Projects">
      <div className="space-y-5">
        <div>
          <h2 className="text-lg font-semibold text-white">Projects</h2>
          <p className="text-xs text-zinc-400 mt-1">
            Kelola proyek, unggah arsip ZIP, dan jalankan analisis keamanan.
            Klik <span className="text-white">New Project</span> di header atas
            untuk membuat proyek baru.
          </p>
        </div>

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
                        onClick={() => openDeleteModal(project)}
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

      {/* Popup Delete — gaya type-to-confirm */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title={`Delete ${deleteTarget?.name ?? "project"}?`}
        description="Ini akan menghapus proyek beserta seluruh riwayat scan dan temuannya secara permanen. Tidak dapat dibatalkan."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteTarget(null)}
              className="h-9 rounded-lg border border-zinc-800 bg-black px-4 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deleting || !canConfirmDelete}
              onClick={handleConfirmDelete}
              className={`h-9 rounded-lg px-4 text-xs font-semibold transition ${
                canConfirmDelete
                  ? "bg-white text-black hover:bg-zinc-200"
                  : "bg-zinc-900 border border-zinc-800 text-zinc-500 cursor-not-allowed"
              }`}
            >
              {deleting ? "Deleting..." : "Delete project"}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div className="rounded-xl border border-zinc-800 bg-black p-4 grid grid-cols-2 gap-4 text-xs">
            <div>
              <p className="text-sm font-semibold text-white capitalize">
                {deleteTarget?.status}
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5">Status proyek</p>
            </div>
            <div>
              <p className="text-sm font-semibold text-white tabular-nums">
                {deleteTarget?.last_scan_at ? "Scanned" : "Never"}
              </p>
              <p className="text-[11px] text-zinc-500 mt-0.5">Riwayat scan</p>
            </div>
          </div>

          <div>
            <label
              htmlFor="confirm-delete-input"
              className="block text-xs text-zinc-300 mb-2"
            >
              Type{" "}
              <span className="rounded bg-zinc-900 border border-zinc-800 px-1.5 py-0.5 font-mono text-[11px] text-white">
                {deleteTarget?.name}
              </span>{" "}
              to confirm
            </label>
            <input
              id="confirm-delete-input"
              type="text"
              autoFocus
              value={confirmText}
              onChange={(e) => setConfirmText(e.target.value)}
              placeholder={deleteTarget?.name}
              className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 font-mono text-xs text-white placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none transition"
            />
          </div>
        </div>
      </Modal>
    </AppShell>
  );
}
import {
  ChangeEvent,
  DragEvent,
  FormEvent,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  AlertCircle,
  Archive,
  ArrowUpRight,
  FolderKanban,
  LayoutGrid,
  List,
  MoreVertical,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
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

type ViewMode = "grid" | "list";
type SortOption =
  | "created_desc"
  | "created_asc"
  | "name_asc"
  | "name_desc"
  | "last_scan_desc";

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

function formatRelativeOrDate(value: string | null): string {
  if (!value) return "Belum pernah";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin >= 0 && diffMin < 1) return "Baru saja";
  if (diffMin >= 1 && diffMin < 60) return `${diffMin}m lalu`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours >= 1 && diffHours < 24) return `${diffHours}j lalu`;
  return date.toLocaleDateString("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function statusBadgeClass(status: string): string {
  if (status.toLowerCase() === "active") {
    return "border-emerald-900/80 bg-emerald-950/40 text-emerald-300";
  }
  return "border-zinc-800 bg-zinc-900 text-zinc-400";
}

export default function ProjectsPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Explorer view & filters
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [languageFilter, setLanguageFilter] = useState("");
  const [frameworkFilter, setFrameworkFilter] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("created_desc");

  // Card action dropdown
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [busyProjectId, setBusyProjectId] = useState<string | null>(null);

  // New Project & ZIP Upload Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [createStep, setCreateStep] = useState<
    "idle" | "creating" | "uploading"
  >("idle");
  const [createError, setCreateError] = useState<string | null>(null);

  // Delete confirmation modal
  const [deleteTarget, setDeleteTarget] = useState<Project | null>(null);
  const [deleting, setDeleting] = useState(false);

  const loadProjects = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ projects: Project[] }>("/projects");
      setProjects(data.projects ?? []);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal memuat daftar proyek dari backend."
      );
    } finally {
      setLoading(false);
    }
  }, [router]);

  useEffect(() => {
    if (!router.isReady) return;
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    loadProjects();
  }, [router.isReady, router, loadProjects]);

  // Close action menu on outside click
  useEffect(() => {
    if (!openMenuId) return;
    function closeMenu() {
      setOpenMenuId(null);
    }
    window.addEventListener("click", closeMenu);
    return () => window.removeEventListener("click", closeMenu);
  }, [openMenuId]);

  const overview = useMemo(() => {
    return {
      total: projects.length,
      active: projects.filter((p) => p.status.toLowerCase() === "active")
        .length,
      archived: projects.filter((p) => p.status.toLowerCase() === "archived")
        .length,
      scanned: projects.filter((p) => Boolean(p.last_scan_at)).length,
    };
  }, [projects]);

  const availableLanguages = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      toStringList(p.languages).forEach((l) => set.add(l));
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [projects]);

  const availableFrameworks = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => {
      toStringList(p.frameworks).forEach((f) => set.add(f));
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [projects]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...projects]
      .filter((p) => {
        if (statusFilter && p.status.toLowerCase() !== statusFilter) {
          return false;
        }
        if (
          languageFilter &&
          !toStringList(p.languages).includes(languageFilter)
        ) {
          return false;
        }
        if (
          frameworkFilter &&
          !toStringList(p.frameworks).includes(frameworkFilter)
        ) {
          return false;
        }
        if (q && !p.name.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case "name_asc":
            return a.name.localeCompare(b.name);
          case "name_desc":
            return b.name.localeCompare(a.name);
          case "created_asc":
            return (
              new Date(a.created_at).getTime() -
              new Date(b.created_at).getTime()
            );
          case "last_scan_desc": {
            const ta = a.last_scan_at ? new Date(a.last_scan_at).getTime() : 0;
            const tb = b.last_scan_at ? new Date(b.last_scan_at).getTime() : 0;
            return tb - ta;
          }
          case "created_desc":
          default:
            return (
              new Date(b.created_at).getTime() -
              new Date(a.created_at).getTime()
            );
        }
      });
  }, [
    projects,
    search,
    statusFilter,
    languageFilter,
    frameworkFilter,
    sortBy,
  ]);

  const hasActiveFilter =
    Boolean(search.trim()) ||
    Boolean(statusFilter) ||
    Boolean(languageFilter) ||
    Boolean(frameworkFilter);

  function resetFilters() {
    setSearch("");
    setStatusFilter("");
    setLanguageFilter("");
    setFrameworkFilter("");
  }

  function openCreateModal() {
    setNewName("");
    setNewDescription("");
    setZipFile(null);
    setCreateError(null);
    setCreateStep("idle");
    setCreateOpen(true);
  }

  function validateAndSetZip(file: File | null) {
    setCreateError(null);
    if (!file) {
      setZipFile(null);
      return;
    }
    if (!file.name.toLowerCase().endsWith(".zip")) {
      setCreateError("Hanya file arsip dengan ekstensi .zip yang diizinkan.");
      return;
    }
    if (file.size > MAX_ZIP_BYTES) {
      setCreateError("Ukuran file ZIP melebihi batas maksimum 50 MB.");
      return;
    }
    setZipFile(file);
  }

  function handleFileInput(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] ?? null;
    validateAndSetZip(file);
    e.target.value = "";
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0] ?? null;
    validateAndSetZip(file);
  }

  async function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedName = newName.trim();
    if (!trimmedName) {
      setCreateError("Nama proyek wajib diisi.");
      return;
    }
    if (trimmedName.length > 150) {
      setCreateError("Nama proyek maksimal 150 karakter.");
      return;
    }

    setCreateError(null);
    setCreateStep("creating");
    let createdProject: Project | null = null;

    try {
      const res = await apiRequest<{ project: Project }>("/projects", {
        method: "POST",
        body: JSON.stringify({
          name: trimmedName,
          description: newDescription.trim() || undefined,
        }),
      });
      createdProject = res.project;

      if (zipFile && createdProject) {
        setCreateStep("uploading");
        const formData = new FormData();
        formData.append("file", zipFile);
        await apiRequest<{
          message: string;
          project_id: string;
          size_bytes: number;
        }>(`/projects/${createdProject.id}/upload`, {
          method: "POST",
          body: formData,
        });
      }

      setCreateOpen(false);
      setNotice(
        zipFile
          ? `Proyek "${createdProject.name}" berhasil dibuat dan arsip ZIP telah diunggah. Deteksi struktur & scan keamanan belum dijalankan otomatis.`
          : `Proyek "${createdProject.name}" berhasil dibuat.`
      );
      await loadProjects();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      if (createdProject) {
        setCreateError(
          `Proyek "${createdProject.name}" berhasil dibuat, tetapi upload ZIP gagal: ${
            err instanceof ApiError ? err.message : "Terjadi kesalahan jaringan."
          }`
        );
        await loadProjects();
      } else {
        setCreateError(
          err instanceof ApiError
            ? err.message
            : "Gagal membuat proyek baru. Periksa koneksi backend."
        );
      }
    } finally {
      setCreateStep("idle");
    }
  }

  async function handleStartScan(project: Project) {
    setOpenMenuId(null);
    setBusyProjectId(project.id);
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/projects/${project.id}/scans`, { method: "POST" });
      setNotice(
        `Scan untuk proyek "${project.name}" telah dimasukkan ke antrean worker.`
      );
      await loadProjects();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal memulai scan untuk proyek tersebut."
      );
    } finally {
      setBusyProjectId(null);
    }
  }

  async function handleToggleArchive(project: Project) {
    setOpenMenuId(null);
    setBusyProjectId(project.id);
    setError(null);
    setNotice(null);
    const nextStatus =
      project.status.toLowerCase() === "archived" ? "active" : "archived";
    try {
      await apiRequest<{ project: Project }>(`/projects/${project.id}`, {
        method: "PATCH",
        body: JSON.stringify({ status: nextStatus }),
      });
      setNotice(
        nextStatus === "archived"
          ? `Proyek "${project.name}" berhasil diarsipkan.`
          : `Proyek "${project.name}" berhasil dipulihkan ke status active.`
      );
      await loadProjects();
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
      setBusyProjectId(null);
    }
  }

  async function confirmDeleteProject() {
    if (!deleteTarget) return;
    setDeleting(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest<void>(`/projects/${deleteTarget.id}`, {
        method: "DELETE",
      });
      const deletedName = deleteTarget.name;
      setDeleteTarget(null);
      setNotice(`Proyek "${deletedName}" telah dihapus.`);
      await loadProjects();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(
        err instanceof ApiError ? err.message : "Gagal menghapus proyek."
      );
    } finally {
      setDeleting(false);
    }
  }

  return (
    <AppShell title="Projects">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-white">Projects</h2>
            <p className="text-xs text-zinc-400 mt-1">
              Manage and analyze your software projects.
            </p>
          </div>
          <div className="flex items-center gap-2 self-start sm:self-center">
            <button
              type="button"
              disabled={loading}
              onClick={loadProjects}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 text-xs text-zinc-200 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
            >
              <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-black hover:bg-zinc-200 transition"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              <span>New Project</span>
            </button>
          </div>
        </div>

        {/* Alerts */}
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

        {/* 01 — Project Overview */}
        <section className="space-y-2.5">
          <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-zinc-500">
            <span className="font-mono text-zinc-400">01</span>
            <span>Project Overview</span>
          </div>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
              <p className="text-[11px] text-zinc-500">Total Projects</p>
              <p className="mt-2 text-2xl font-semibold text-white tabular-nums">
                {loading ? "—" : overview.total}
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
              <p className="text-[11px] text-zinc-500">Active Projects</p>
              <p
                className={`mt-2 text-2xl font-semibold tabular-nums ${
                  overview.active > 0 ? "text-emerald-400" : "text-white"
                }`}
              >
                {loading ? "—" : overview.active}
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
              <p className="text-[11px] text-zinc-500">Archived Projects</p>
              <p className="mt-2 text-2xl font-semibold text-zinc-300 tabular-nums">
                {loading ? "—" : overview.archived}
              </p>
            </div>
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 sm:p-5">
              <p className="text-[11px] text-zinc-500">Scanned Projects</p>
              <p className="mt-2 text-2xl font-semibold text-white tabular-nums">
                {loading ? "—" : overview.scanned}
              </p>
            </div>
          </div>
        </section>

        {/* 02 — Search & Advanced Filters */}
        <section className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-zinc-500">
              <span className="font-mono text-zinc-400">02</span>
              <span>Search &amp; Filters</span>
            </div>
            <div className="flex items-center gap-2">
              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="inline-flex items-center gap-1 text-[11px] text-zinc-300 hover:text-white transition"
                >
                  <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                  <span>Reset Filters</span>
                </button>
              )}
              <div className="inline-flex rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
                <button
                  type="button"
                  onClick={() => setViewMode("grid")}
                  aria-label="Grid View"
                  className={`rounded-md p-1.5 transition ${
                    viewMode === "grid"
                      ? "bg-white text-black"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  <LayoutGrid className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode("list")}
                  aria-label="List View"
                  className={`rounded-md p-1.5 transition ${
                    viewMode === "list"
                      ? "bg-white text-black"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  <List className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              </div>
            </div>
          </div>

          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 grid grid-cols-1 md:grid-cols-12 gap-3">
            <div className="md:col-span-4 relative">
              <Search
                className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.5}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama proyek..."
                className="w-full h-9 rounded-lg border border-zinc-800 bg-black pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none transition"
              />
            </div>

            <div className="md:col-span-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                aria-label="Filter status"
                className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
              >
                <option value="">Semua Status</option>
                <option value="active">Active</option>
                <option value="archived">Archived</option>
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={languageFilter}
                onChange={(e) => setLanguageFilter(e.target.value)}
                disabled={availableLanguages.length === 0}
                aria-label="Filter bahasa"
                className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none disabled:opacity-50"
              >
                <option value="">Semua Bahasa</option>
                {availableLanguages.map((lang) => (
                  <option key={lang} value={lang}>
                    {lang}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={frameworkFilter}
                onChange={(e) => setFrameworkFilter(e.target.value)}
                disabled={availableFrameworks.length === 0}
                aria-label="Filter framework"
                className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none disabled:opacity-50"
              >
                <option value="">Semua Framework</option>
                {availableFrameworks.map((fw) => (
                  <option key={fw} value={fw}>
                    {fw}
                  </option>
                ))}
              </select>
            </div>

            <div className="md:col-span-2">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Urutkan proyek"
                className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
              >
                <option value="created_desc">Terbaru</option>
                <option value="created_asc">Terlama</option>
                <option value="name_asc">Nama A–Z</option>
                <option value="name_desc">Nama Z–A</option>
                <option value="last_scan_desc">Terakhir Dipindai</option>
              </select>
            </div>
          </div>
        </section>

        {/* 03 — Project Explorer */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-wider text-zinc-500">
              <span className="font-mono text-zinc-400">03</span>
              <span>Project Explorer</span>
            </div>
            <span className="text-[11px] text-zinc-500 tabular-nums">
              {filteredProjects.length} proyek
            </span>
          </div>

          {loading ? (
            viewMode === "grid" ? (
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-48 rounded-2xl border border-zinc-800 bg-zinc-950 animate-pulse"
                  />
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-6 space-y-3">
                {Array.from({ length: 5 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-10 rounded-lg bg-zinc-900 animate-pulse"
                  />
                ))}
              </div>
            )
          ) : projects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-12 text-center space-y-2.5">
              <FolderKanban
                className="h-7 w-7 text-zinc-600 mx-auto"
                strokeWidth={1.5}
              />
              <p className="text-sm font-medium text-zinc-200">
                No projects yet.
              </p>
              <p className="text-xs text-zinc-500">
                Upload your first project to begin software analysis.
              </p>
              <button
                type="button"
                onClick={openCreateModal}
                className="mt-2 h-8 inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-black hover:bg-zinc-200 transition"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                <span>Create Project</span>
              </button>
            </div>
          ) : filteredProjects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-12 text-center space-y-2">
              <Search
                className="h-7 w-7 text-zinc-600 mx-auto"
                strokeWidth={1.5}
              />
              <p className="text-sm font-medium text-zinc-200">
                Tidak ada proyek yang cocok dengan filter
              </p>
              <p className="text-xs text-zinc-500">
                Ubah kata kunci atau reset filter untuk melihat seluruh proyek.
              </p>
              <button
                type="button"
                onClick={resetFilters}
                className="mt-2 h-8 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-zinc-100 hover:border-zinc-500 transition"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                <span>Reset Filters</span>
              </button>
            </div>
          ) : viewMode === "grid" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {filteredProjects.map((project) => {
                const languages = toStringList(project.languages);
                const frameworks = toStringList(project.frameworks);
                const techLabels = [...frameworks, ...languages];
                const isArchived = project.status.toLowerCase() === "archived";
                const isBusy = busyProjectId === project.id;

                return (
                  <article
                    key={project.id}
                    className="relative rounded-2xl border border-zinc-800 bg-zinc-950 p-5 flex flex-col justify-between gap-4 hover:border-zinc-700 transition"
                  >
                    <div className="space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <Link
                            href={`/projects/${project.id}`}
                            className="text-sm font-semibold text-white hover:underline underline-offset-4 truncate block"
                          >
                            {project.name}
                          </Link>
                          {project.description && (
                            <p className="mt-1 text-xs text-zinc-400 line-clamp-2">
                              {project.description}
                            </p>
                          )}
                        </div>
                        <span
                          className={`inline-flex shrink-0 rounded-full border px-2 py-0.5 text-[10px] uppercase tracking-wider ${statusBadgeClass(
                            project.status
                          )}`}
                        >
                          {project.status}
                        </span>
                      </div>

                      {techLabels.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5">
                          {techLabels.slice(0, 4).map((tag) => (
                            <span
                              key={tag}
                              className="rounded border border-zinc-800 bg-black px-2 py-0.5 text-[10px] font-mono text-zinc-300"
                            >
                              {tag}
                            </span>
                          ))}
                        </div>
                      ) : (
                        <p className="text-[11px] text-zinc-600">
                          Stack belum terdeteksi
                        </p>
                      )}

                      <div className="grid grid-cols-3 gap-2 pt-2 border-t border-zinc-800/80 text-[11px]">
                        <div>
                          <p className="text-zinc-500">Files</p>
                          <p className="text-zinc-200 font-medium tabular-nums mt-0.5">
                            {project.total_files}
                          </p>
                        </div>
                        <div>
                          <p className="text-zinc-500">Dirs</p>
                          <p className="text-zinc-200 font-medium tabular-nums mt-0.5">
                            {project.total_dirs}
                          </p>
                        </div>
                        <div>
                          <p className="text-zinc-500">Last Scan</p>
                          <p className="text-zinc-200 font-medium tabular-nums mt-0.5 truncate">
                            {formatRelativeOrDate(project.last_scan_at)}
                          </p>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-3 border-t border-zinc-800/80">
                      <Link
                        href={`/projects/${project.id}`}
                        className="h-8 inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-200 hover:border-zinc-500 hover:text-white transition"
                      >
                        <span>Open Project</span>
                        <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={1.5} />
                      </Link>

                      <div className="relative">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={(e) => {
                            e.stopPropagation();
                            setOpenMenuId((prev) =>
                              prev === project.id ? null : project.id
                            );
                          }}
                          aria-label="More actions"
                          className="h-8 w-8 inline-flex items-center justify-center rounded-lg border border-zinc-800 bg-black text-zinc-400 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </button>

                        {openMenuId === project.id && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 bottom-10 z-20 w-44 rounded-xl border border-zinc-800 bg-[#0c0c0d] p-1 shadow-xl text-xs"
                          >
                            <Link
                              href={`/projects/${project.id}`}
                              className="flex items-center gap-2 rounded-lg px-3 py-2 text-zinc-200 hover:bg-zinc-900"
                            >
                              <ArrowUpRight className="h-3.5 w-3.5" />
                              <span>Open Project</span>
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleStartScan(project)}
                              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-zinc-200 hover:bg-zinc-900"
                            >
                              <Play className="h-3.5 w-3.5" />
                              <span>Start Scan</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleArchive(project)}
                              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-zinc-200 hover:bg-zinc-900"
                            >
                              <Archive className="h-3.5 w-3.5" />
                              <span>
                                {isArchived
                                  ? "Restore Project"
                                  : "Archive Project"}
                              </span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setDeleteTarget(project);
                              }}
                              className="w-full flex items-center gap-2 rounded-lg px-3 py-2 text-left text-red-400 hover:bg-red-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete Project</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          ) : (
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden">
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-zinc-800/80 bg-black/50 text-[10px] uppercase tracking-wider text-zinc-500">
                      <th className="py-3 px-4 font-medium">Project Name</th>
                      <th className="py-3 px-4 font-medium">Languages</th>
                      <th className="py-3 px-4 font-medium">Frameworks</th>
                      <th className="py-3 px-4 font-medium text-right">
                        Total Files
                      </th>
                      <th className="py-3 px-4 font-medium text-right">
                        Total Dirs
                      </th>
                      <th className="py-3 px-4 font-medium">Status</th>
                      <th className="py-3 px-4 font-medium">Last Scan</th>
                      <th className="py-3 px-4 font-medium text-right">
                        Actions
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-zinc-800/80 text-xs">
                    {filteredProjects.map((project) => {
                      const languages = toStringList(project.languages);
                      const frameworks = toStringList(project.frameworks);
                      const isArchived =
                        project.status.toLowerCase() === "archived";

                      return (
                        <tr
                          key={project.id}
                          className="hover:bg-zinc-900/40 transition"
                        >
                          <td className="py-3 px-4 font-medium text-white whitespace-nowrap">
                            <Link
                              href={`/projects/${project.id}`}
                              className="hover:underline underline-offset-4"
                            >
                              {project.name}
                            </Link>
                          </td>
                          <td className="py-3 px-4 text-zinc-300 font-mono text-[11px]">
                            {languages.length > 0 ? languages.join(", ") : "—"}
                          </td>
                          <td className="py-3 px-4 text-zinc-300 font-mono text-[11px]">
                            {frameworks.length > 0
                              ? frameworks.join(", ")
                              : "—"}
                          </td>
                          <td className="py-3 px-4 text-right text-zinc-300 tabular-nums">
                            {project.total_files}
                          </td>
                          <td className="py-3 px-4 text-right text-zinc-300 tabular-nums">
                            {project.total_dirs}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <span
                              className={`inline-flex rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-wider ${statusBadgeClass(
                                project.status
                              )}`}
                            >
                              {project.status}
                            </span>
                          </td>
                          <td className="py-3 px-4 text-zinc-400 whitespace-nowrap tabular-nums">
                            {formatRelativeOrDate(project.last_scan_at)}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <Link
                                href={`/projects/${project.id}`}
                                className="h-7 inline-flex items-center rounded-lg border border-zinc-800 bg-black px-2.5 text-[11px] text-zinc-200 hover:border-zinc-500 hover:text-white transition"
                              >
                                Open
                              </Link>
                              <button
                                type="button"
                                onClick={() => handleToggleArchive(project)}
                                title={
                                  isArchived
                                    ? "Restore Project"
                                    : "Archive Project"
                                }
                                className="h-7 w-7 inline-flex items-center justify-center rounded-lg border border-zinc-800 bg-black text-zinc-400 hover:border-zinc-600 hover:text-white transition"
                              >
                                <Archive className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteTarget(project)}
                                title="Delete Project"
                                className="h-7 w-7 inline-flex items-center justify-center rounded-lg border border-zinc-800 bg-black text-zinc-400 hover:border-red-900 hover:text-red-400 transition"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </section>
      </div>

      {/* New Project & ZIP Upload Modal */}
      <Modal
        open={createOpen}
        onClose={() => createStep === "idle" && setCreateOpen(false)}
        title="New Project"
        description="Buat proyek baru dan unggah source code dalam format ZIP (opsional, dapat diunggah nanti)."
        maxWidthClass="max-w-lg"
        footer={
          <>
            <button
              type="button"
              disabled={createStep !== "idle"}
              onClick={() => setCreateOpen(false)}
              className="h-9 rounded-lg border border-zinc-800 bg-black px-4 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
            >
              Cancel
            </button>
            <button
              type="submit"
              form="create-project-form"
              disabled={createStep !== "idle" || !newName.trim()}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-40 transition"
            >
              <span>
                {createStep === "creating"
                  ? "Creating project..."
                  : createStep === "uploading"
                  ? "Uploading ZIP..."
                  : "Create Project"}
              </span>
            </button>
          </>
        }
      >
        <form
          id="create-project-form"
          onSubmit={handleCreateSubmit}
          className="space-y-4"
        >
          {createError && (
            <div className="rounded-xl border border-red-900/80 bg-red-950/40 px-3 py-2 text-xs text-red-200">
              {createError}
            </div>
          )}

          <div>
            <label
              htmlFor="new-project-name"
              className="block text-xs text-zinc-300 mb-1.5"
            >
              Project Name <span className="text-red-400">*</span>
            </label>
            <input
              id="new-project-name"
              type="text"
              required
              maxLength={150}
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="Contoh: argus-web"
              className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
            />
          </div>

          <div>
            <label
              htmlFor="new-project-desc"
              className="block text-xs text-zinc-300 mb-1.5"
            >
              Description
            </label>
            <textarea
              id="new-project-desc"
              rows={2}
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="Deskripsi singkat proyek (opsional)..."
              className="w-full rounded-lg border border-zinc-800 bg-black px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none resize-none"
            />
          </div>

          <div>
            <p className="text-xs text-zinc-300 mb-1.5">
              Source Code Upload (.zip)
            </p>
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={handleDrop}
              className={`rounded-xl border border-dashed p-5 text-center transition ${
                dragActive
                  ? "border-white bg-zinc-900"
                  : "border-zinc-800 bg-black"
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept=".zip,application/zip"
                onChange={handleFileInput}
                className="hidden"
              />
              {zipFile ? (
                <div className="flex items-center justify-between gap-3 text-left">
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white truncate">
                      {zipFile.name}
                    </p>
                    <p className="text-[11px] text-zinc-500 tabular-nums mt-0.5">
                      {formatBytes(zipFile.size)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setZipFile(null)}
                    className="inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] text-zinc-300 hover:border-zinc-600 hover:text-white transition shrink-0"
                  >
                    <X className="h-3 w-3" />
                    <span>Remove</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2">
                  <Upload
                    className="h-5 w-5 text-zinc-500 mx-auto"
                    strokeWidth={1.5}
                  />
                  <p className="text-xs text-zinc-300">
                    Drag &amp; drop file ZIP di sini, atau{" "}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-white underline underline-offset-4 hover:text-zinc-300"
                    >
                      browse files
                    </button>
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Maksimum 50 MB · Hanya file .zip
                  </p>
                </div>
              )}
            </div>
          </div>

          <p className="text-[11px] text-zinc-500 leading-relaxed">
            Upload ZIP tidak otomatis menyelesaikan analisis keamanan. Jalankan
            scan melalui tombol <strong className="text-zinc-300">Start Scan</strong>{" "}
            setelah arsip berhasil diunggah.
          </p>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete Project"
        description="Tindakan ini tidak dapat dibatalkan dan akan menghapus proyek beserta riwayat scan terkait di database."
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
              disabled={deleting}
              onClick={confirmDeleteProject}
              className="h-9 rounded-lg bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50 transition"
            >
              {deleting ? "Deleting..." : "Delete Project"}
            </button>
          </>
        }
      >
        <p className="text-xs text-zinc-300">
          Apakah kamu yakin ingin menghapus proyek{" "}
          <strong className="text-white">{deleteTarget?.name}</strong> secara
          permanen?
        </p>
      </Modal>
    </AppShell>
  );
}
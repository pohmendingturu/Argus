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
  ChevronDown,
  Clock,
  Folder,
  FolderGit2,
  LayoutGrid,
  Link2,
  List,
  MoreVertical,
  Play,
  Plus,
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
  if (!value) return "Not scanned";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const diffMs = Date.now() - date.getTime();
  const diffMin = Math.floor(diffMs / 60000);
  if (diffMin >= 0 && diffMin < 1) return "Just now";
  if (diffMin >= 1 && diffMin < 60) return `${diffMin}m ago`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours >= 1 && diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays >= 1 && diffDays < 30) return `${diffDays}d ago`;
  return date.toLocaleDateString("en-US", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  });
}

function getBadgeInitials(name: string): string {
  const parts = name
    .trim()
    .split(/[\s-_]+/)
    .filter(Boolean);
  if (parts.length === 0) return "P";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

function statusDotColor(status: string): string {
  return status.toLowerCase() === "active" ? "bg-emerald-400" : "bg-zinc-500";
}

function statusPillClass(status: string): string {
  if (status.toLowerCase() === "active") {
    return "border-emerald-900/70 bg-emerald-950/40 text-emerald-300";
  }
  return "border-zinc-800 bg-zinc-900/80 text-zinc-400";
}

export default function ProjectsPage() {
  const router = useRouter();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  // Explorer state
  const [viewMode, setViewMode] = useState<ViewMode>("grid");
  const [search, setSearch] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("created_desc");

  // Card action menu
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [busyProjectId, setBusyProjectId] = useState<string | null>(null);

  // New Project Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [zipFile, setZipFile] = useState<File | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [createStep, setCreateStep] = useState<"idle" | "creating" | "uploading">("idle");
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
          : "Failed to load projects from the API."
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

  useEffect(() => {
    if (!openMenuId) return;
    const close = () => setOpenMenuId(null);
    window.addEventListener("click", close);
    return () => window.removeEventListener("click", close);
  }, [openMenuId]);

  const filteredProjects = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...projects]
      .filter((p) => {
        if (!q) return true;
        const langs = toStringList(p.languages).join(" ");
        const fws = toStringList(p.frameworks).join(" ");
        const hay = `${p.name} ${p.description ?? ""} ${langs} ${fws}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        switch (sortBy) {
          case "name_asc":
            return a.name.localeCompare(b.name);
          case "name_desc":
            return b.name.localeCompare(a.name);
          case "created_asc":
            return new Date(a.created_at).getTime() - new Date(b.created_at).getTime();
          case "last_scan_desc": {
            const ta = a.last_scan_at ? new Date(a.last_scan_at).getTime() : 0;
            const tb = b.last_scan_at ? new Date(b.last_scan_at).getTime() : 0;
            return tb - ta;
          }
          case "created_desc":
          default:
            return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
        }
      });
  }, [projects, search, sortBy]);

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
      setCreateError("Only .zip archives are accepted.");
      return;
    }
    if (file.size > MAX_ZIP_BYTES) {
      setCreateError("ZIP file exceeds the 50 MB backend limit.");
      return;
    }
    setZipFile(file);
  }

  function handleFileInput(e: ChangeEvent<HTMLInputElement>) {
    validateAndSetZip(e.target.files?.[0] ?? null);
    e.target.value = "";
  }

  function handleDrop(e: DragEvent<HTMLDivElement>) {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    validateAndSetZip(e.dataTransfer.files?.[0] ?? null);
  }

  async function handleCreateSubmit(e: FormEvent) {
    e.preventDefault();
    const trimmedName = newName.trim();
    if (!trimmedName) {
      setCreateError("Project name is required.");
      return;
    }
    if (trimmedName.length > 150) {
      setCreateError("Project name must be at most 150 characters.");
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
        await apiRequest<{ message: string; project_id: string; size_bytes: number }>(
          `/projects/${createdProject.id}/upload`,
          {
            method: "POST",
            body: formData,
          }
        );
      }

      setCreateOpen(false);
      setNotice(
        zipFile
          ? `Project "${createdProject.name}" created and ZIP uploaded. Start a scan to analyze it.`
          : `Project "${createdProject.name}" created.`
      );
      await loadProjects();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      if (createdProject) {
        setCreateError(
          `Project "${createdProject.name}" was created, but ZIP upload failed: ${
            err instanceof ApiError ? err.message : "Network error."
          }`
        );
        await loadProjects();
      } else {
        setCreateError(
          err instanceof ApiError ? err.message : "Failed to create project."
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
      setNotice(`Scan queued for "${project.name}".`);
      await loadProjects();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(err instanceof ApiError ? err.message : "Failed to start scan.");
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
          ? `Project "${project.name}" archived.`
          : `Project "${project.name}" restored.`
      );
      await loadProjects();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(
        err instanceof ApiError ? err.message : "Failed to update project status."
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
      await apiRequest<void>(`/projects/${deleteTarget.id}`, { method: "DELETE" });
      const deletedName = deleteTarget.name;
      setDeleteTarget(null);
      setNotice(`Project "${deletedName}" deleted.`);
      await loadProjects();
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(err instanceof ApiError ? err.message : "Failed to delete project.");
    } finally {
      setDeleting(false);
    }
  }

  return (
    <AppShell title="Projects" action={<></>}>
      <div className="space-y-5">
        {/* Feedback banners */}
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

        {/* Toolbar (matches reference layout) */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-xl">
            <Search
              className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              strokeWidth={1.5}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search repositories and projects..."
              className="w-full h-9 rounded-lg border border-zinc-800 bg-zinc-950 pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none transition"
            />
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="relative">
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortOption)}
                aria-label="Sort projects"
                className="appearance-none h-9 rounded-lg border border-zinc-800 bg-zinc-950 pl-3 pr-8 text-xs text-zinc-200 hover:border-zinc-700 focus:border-zinc-600 focus:outline-none transition cursor-pointer"
              >
                <option value="created_desc" className="bg-zinc-950 text-zinc-100">
                  Sort by newest
                </option>
                <option value="created_asc" className="bg-zinc-950 text-zinc-100">
                  Sort by oldest
                </option>
                <option value="name_asc" className="bg-zinc-950 text-zinc-100">
                  Sort by name (A–Z)
                </option>
                <option value="name_desc" className="bg-zinc-950 text-zinc-100">
                  Sort by name (Z–A)
                </option>
                <option value="last_scan_desc" className="bg-zinc-950 text-zinc-100">
                  Sort by last scan
                </option>
              </select>
              <ChevronDown
                className="h-3.5 w-3.5 text-zinc-500 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                strokeWidth={1.75}
              />
            </div>

            <div className="inline-flex h-9 items-center rounded-lg border border-zinc-800 bg-zinc-950 p-0.5">
              <button
                type="button"
                onClick={() => setViewMode("grid")}
                aria-label="Grid view"
                className={`h-full rounded-md px-2 inline-flex items-center justify-center transition ${
                  viewMode === "grid"
                    ? "bg-zinc-800 text-white"
                    : "text-zinc-500 hover:text-zinc-200"
                }`}
              >
                <LayoutGrid className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode("list")}
                aria-label="List view"
                className={`h-full rounded-md px-2 inline-flex items-center justify-center transition ${
                  viewMode === "list"
                    ? "bg-zinc-800 text-white"
                    : "text-zinc-500 hover:text-zinc-200"
                }`}
              >
                <List className="h-3.5 w-3.5" strokeWidth={1.75} />
              </button>
            </div>

            <button
              type="button"
              onClick={openCreateModal}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-black hover:bg-zinc-200 transition whitespace-nowrap"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              <span>New project</span>
            </button>
          </div>
        </div>

        {/* Content */}
        {loading ? (
          viewMode === "grid" ? (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {Array.from({ length: 6 }).map((_, i) => (
                <div
                  key={i}
                  className="h-[132px] rounded-xl border border-zinc-800 bg-zinc-950 animate-pulse"
                />
              ))}
            </div>
          ) : (
            <div className="rounded-xl border border-zinc-800 bg-zinc-950 p-4 space-y-2.5">
              {Array.from({ length: 5 }).map((_, i) => (
                <div
                  key={i}
                  className="h-10 rounded-lg bg-zinc-900 animate-pulse"
                />
              ))}
            </div>
          )
        ) : projects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950 px-6 py-16 text-center space-y-2.5">
            <Folder
              className="h-8 w-8 text-zinc-600 mx-auto"
              strokeWidth={1.25}
            />
            <p className="text-sm font-medium text-white">No projects yet</p>
            <p className="text-xs text-zinc-500">
              Upload your first project to begin software analysis.
            </p>
            <button
              type="button"
              onClick={openCreateModal}
              className="mt-2 h-8 inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-black hover:bg-zinc-200 transition"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Create project</span>
            </button>
          </div>
        ) : filteredProjects.length === 0 ? (
          <div className="rounded-xl border border-dashed border-zinc-800 bg-zinc-950 px-6 py-14 text-center space-y-2">
            <Search
              className="h-7 w-7 text-zinc-600 mx-auto"
              strokeWidth={1.25}
            />
            <p className="text-sm font-medium text-white">
              No matching projects found
            </p>
            <p className="text-xs text-zinc-500">
              Try adjusting your search query.
            </p>
            <button
              type="button"
              onClick={() => setSearch("")}
              className="mt-2 h-8 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-zinc-100 hover:border-zinc-500 transition"
            >
              <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
              <span>Clear search</span>
            </button>
          </div>
        ) : viewMode === "grid" ? (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
            {filteredProjects.map((project) => {
              const languages = toStringList(project.languages);
              const frameworks = toStringList(project.frameworks);
              const stackLabel =
                frameworks.length > 0
                  ? `Framework: ${frameworks.slice(0, 2).join(", ")}`
                  : languages.length > 0
                  ? `Language: ${languages.slice(0, 2).join(", ")}`
                  : "Framework: Not detected";
              const isArchived = project.status.toLowerCase() === "archived";
              const isBusy = busyProjectId === project.id;

              return (
                <article
                  key={project.id}
                  className="group relative rounded-xl border border-zinc-800/90 bg-zinc-950 p-4 flex flex-col gap-3.5 hover:border-zinc-700 transition"
                >
                  {/* Row 1: Icon + Title/Subtitle + Link & Menu */}
                  <div className="flex items-center justify-between gap-2.5 min-w-0">
                    <Link
                      href={`/projects/${project.id}`}
                      className="flex items-center gap-3 min-w-0 flex-1"
                    >
                      <div className="h-9 w-9 shrink-0 rounded-full border border-zinc-700/80 bg-zinc-900 flex items-center justify-center text-[11px] font-semibold text-zinc-200 group-hover:border-zinc-500 transition">
                        {getBadgeInitials(project.name)}
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-white truncate group-hover:underline underline-offset-4">
                          {project.name}
                        </p>
                        <p className="text-[11px] text-zinc-500 truncate mt-0.5">
                          {project.description || "No description provided"}
                        </p>
                      </div>
                    </Link>

                    <div className="flex items-center gap-1 shrink-0">
                      <Link
                        href={`/projects/${project.id}`}
                        title="Open project"
                        aria-label={`Open ${project.name}`}
                        className="h-7 w-7 inline-flex items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-900 hover:text-zinc-200 transition"
                      >
                        <Link2 className="h-3.5 w-3.5" strokeWidth={1.75} />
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
                          aria-label="Project actions"
                          className="h-7 w-7 inline-flex items-center justify-center rounded-md text-zinc-500 hover:bg-zinc-900 hover:text-zinc-200 disabled:opacity-50 transition"
                        >
                          <MoreVertical className="h-3.5 w-3.5" />
                        </button>

                        {openMenuId === project.id && (
                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="absolute right-0 top-8 z-20 w-40 rounded-lg border border-zinc-800 bg-[#0b0b0c] p-1 shadow-xl text-xs"
                          >
                            <button
                              type="button"
                              disabled={project.size_bytes === 0}
                              onClick={() => handleStartScan(project)}
                              className="w-full flex items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-zinc-200 hover:bg-zinc-900 disabled:opacity-40"
                            >
                              <Play className="h-3.5 w-3.5" />
                              <span>Start Scan</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleArchive(project)}
                              className="w-full flex items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-zinc-200 hover:bg-zinc-900"
                            >
                              <Archive className="h-3.5 w-3.5" />
                              <span>{isArchived ? "Restore" : "Archive"}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setOpenMenuId(null);
                                setDeleteTarget(project);
                              }}
                              className="w-full flex items-center gap-2 rounded-md px-2.5 py-1.5 text-left text-red-400 hover:bg-red-950/40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Delete</span>
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Row 2: Compact info pill + status */}
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <Link
                      href={`/projects/${project.id}`}
                      className="inline-flex items-center gap-2 rounded-full border border-zinc-800/80 bg-zinc-900/70 px-2.5 py-1 text-zinc-300 hover:border-zinc-700 transition min-w-0 truncate tabular-nums"
                    >
                      <FolderGit2 className="h-3.5 w-3.5 text-zinc-400 shrink-0" />
                      <span className="truncate">
                        {project.total_files} files · {formatBytes(project.size_bytes)}
                      </span>
                    </Link>

                    <div className="flex items-center gap-2.5 shrink-0 text-zinc-400">
                      <span
                        title={
                          project.last_scan_at
                            ? `Last scan: ${formatRelativeOrDate(project.last_scan_at)}`
                            : "Not scanned yet"
                        }
                        className="inline-flex items-center gap-1 text-[10px] text-zinc-500 tabular-nums"
                      >
                        <Clock className="h-3 w-3" strokeWidth={1.5} />
                        {project.last_scan_at
                          ? formatRelativeOrDate(project.last_scan_at)
                          : "—"}
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-black px-2 py-0.5 text-[10px] capitalize text-zinc-300">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${statusDotColor(
                            project.status
                          )}`}
                        />
                        {project.status}
                      </span>
                    </div>
                  </div>

                  {/* Row 3: Subtle footer label */}
                  <p className="text-[11px] text-zinc-500 truncate">
                    {stackLabel}
                  </p>
                </article>
              );
            })}
          </div>
        ) : (
          <div className="rounded-xl border border-zinc-800 bg-zinc-950 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800 bg-black/50 text-[10px] uppercase tracking-wider text-zinc-500">
                    <th className="py-2.5 px-4 font-medium">Project</th>
                    <th className="py-2.5 px-4 font-medium">Stack</th>
                    <th className="py-2.5 px-4 font-medium text-right">Files</th>
                    <th className="py-2.5 px-4 font-medium text-right">Dirs</th>
                    <th className="py-2.5 px-4 font-medium text-right">Size</th>
                    <th className="py-2.5 px-4 font-medium">Status</th>
                    <th className="py-2.5 px-4 font-medium">Last Scan</th>
                    <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/70 text-xs">
                  {filteredProjects.map((project) => {
                    const languages = toStringList(project.languages);
                    const frameworks = toStringList(project.frameworks);
                    const stack = [...languages, ...frameworks];
                    const isArchived =
                      project.status.toLowerCase() === "archived";

                    return (
                      <tr
                        key={project.id}
                        className="hover:bg-zinc-900/40 transition"
                      >
                        <td className="py-3 px-4 min-w-[200px]">
                          <Link
                            href={`/projects/${project.id}`}
                            className="font-medium text-white hover:underline underline-offset-4 block"
                          >
                            {project.name}
                          </Link>
                          {project.description && (
                            <p className="text-[11px] text-zinc-500 truncate max-w-xs mt-0.5">
                              {project.description}
                            </p>
                          )}
                        </td>
                        <td className="py-3 px-4 text-[11px] text-zinc-400">
                          {stack.length > 0 ? stack.slice(0, 3).join(", ") : "—"}
                        </td>
                        <td className="py-3 px-4 text-right text-zinc-300 tabular-nums">
                          {project.total_files}
                        </td>
                        <td className="py-3 px-4 text-right text-zinc-300 tabular-nums">
                          {project.total_dirs}
                        </td>
                        <td className="py-3 px-4 text-right text-zinc-400 tabular-nums whitespace-nowrap">
                          {formatBytes(project.size_bytes)}
                        </td>
                        <td className="py-3 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] capitalize ${statusPillClass(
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
                              className="h-7 inline-flex items-center rounded-md border border-zinc-800 bg-black px-2.5 text-[11px] text-zinc-200 hover:border-zinc-600 hover:text-white transition"
                            >
                              Open
                            </Link>
                            <button
                              type="button"
                              onClick={() => handleToggleArchive(project)}
                              title={isArchived ? "Restore" : "Archive"}
                              className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-zinc-800 bg-black text-zinc-400 hover:border-zinc-600 hover:text-white transition"
                            >
                              <Archive className="h-3.5 w-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeleteTarget(project)}
                              title="Delete"
                              className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-zinc-800 bg-black text-zinc-400 hover:border-red-900 hover:text-red-400 transition"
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
      </div>

      {/* New Project Modal */}
      <Modal
        open={createOpen}
        onClose={() => createStep === "idle" && setCreateOpen(false)}
        title="New Project"
        description="Create a project record and optionally upload a ZIP archive. Scanning is started separately after upload."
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
                  ? "Creating..."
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
            <div className="rounded-lg border border-red-900/80 bg-red-950/40 px-3 py-2 text-xs text-red-200">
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
              placeholder="e.g. argus-web"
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
              placeholder="Short description of the repository (optional)"
              className="w-full rounded-lg border border-zinc-800 bg-black px-3 py-2 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none resize-none"
            />
          </div>

          <div>
            <p className="text-xs text-zinc-300 mb-1.5">
              Upload ZIP File <span className="text-zinc-500">(optional)</span>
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
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="rounded-md border border-zinc-800 bg-zinc-950 px-2.5 py-1 text-[11px] text-zinc-300 hover:border-zinc-600 hover:text-white transition"
                    >
                      Replace
                    </button>
                    <button
                      type="button"
                      onClick={() => setZipFile(null)}
                      className="inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-zinc-950 px-2 py-1 text-[11px] text-zinc-300 hover:border-zinc-600 hover:text-white transition"
                    >
                      <X className="h-3 w-3" />
                      <span>Remove</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-1.5">
                  <Upload
                    className="h-5 w-5 text-zinc-500 mx-auto"
                    strokeWidth={1.5}
                  />
                  <p className="text-xs text-zinc-300">
                    Drag and drop a .zip archive here, or{" "}
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-white underline underline-offset-4 hover:text-zinc-300"
                    >
                      browse files
                    </button>
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Maximum 50 MB · .zip only
                  </p>
                </div>
              )}
            </div>
          </div>

          <p className="text-[11px] text-zinc-500 leading-relaxed">
            Creating a project, uploading source code, and running a scan are
            separate steps. Trigger a scan from the project page or card menu
            once your archive is uploaded.
          </p>
        </form>
      </Modal>

      {/* Delete Confirmation Modal */}
      <Modal
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete Project"
        description="This permanently removes the project and its associated scan records."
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
          Are you sure you want to permanently delete{" "}
          <strong className="text-white">{deleteTarget?.name}</strong>?
        </p>
      </Modal>
    </AppShell>
  );
}
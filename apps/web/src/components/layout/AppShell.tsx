import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  Check,
  ChevronsUpDown,
  FileText,
  FolderKanban,
  LayoutDashboard,
  LogOut,
  Menu,
  Plus,
  ScanLine,
  Search,
  Settings,
  ShieldAlert,
  X,
  type LucideIcon,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { clearToken, getToken } from "@/lib/auth";
import Modal from "@/components/ui/Modal";

interface ProjectOption {
  id: string;
  name: string;
  status?: string;
}

interface AppShellProps {
  title: string;
  children: ReactNode;
  userEmail?: string;
  action?: ReactNode;
}

interface NavItem {
  label: string;
  href: string;
  icon: LucideIcon;
}

const ACTIVE_PROJECT_KEY = "argus_active_project_id";
const SCANNER_OPTIONS = ["Semgrep", "Gitleaks", "OSV-Scanner"] as const;

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Projects", href: "/projects", icon: FolderKanban },
  { label: "Scans", href: "/scans", icon: ScanLine },
  { label: "Findings", href: "/findings", icon: ShieldAlert },
  { label: "Reports", href: "/reports", icon: FileText },
  { label: "Settings", href: "/settings", icon: Settings },
];

export default function AppShell({
  title,
  children,
  userEmail,
  action,
}: AppShellProps) {
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [search, setSearch] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);

  // Project list & active project
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");

  // Popup Pilih Project
  const [projectPickerOpen, setProjectPickerOpen] = useState(false);
  const [projectFilter, setProjectFilter] = useState("");

  // Popup New Project (2-kolom dengan Live Preview)
  const [newProjectOpen, setNewProjectOpen] = useState(false);
  const [newName, setNewName] = useState("");
  const [newDescription, setNewDescription] = useState("");
  const [selectedScanners, setSelectedScanners] = useState<string[]>([
    "Semgrep",
    "Gitleaks",
    "OSV-Scanner",
  ]);
  const [previewMode, setPreviewMode] = useState<"card" | "summary">("card");
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    function onKeyDown(e: KeyboardEvent) {
      const target = e.target as HTMLElement | null;
      const isInput =
        target?.tagName === "INPUT" ||
        target?.tagName === "TEXTAREA" ||
        target?.tagName === "SELECT" ||
        target?.isContentEditable;

      if (!isInput && e.key.toLowerCase() === "f") {
        e.preventDefault();
        searchInputRef.current?.focus();
      } else if (e.key === "Escape") {
        setMobileOpen(false);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
    };
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    let active = true;

    (async () => {
      try {
        const data = await apiRequest<{ projects: ProjectOption[] }>(
          "/projects"
        );
        if (!active) return;
        const list = data.projects ?? [];
        setProjects(list);

        const routeId =
          typeof router.query.id === "string"
            ? router.query.id
            : typeof router.query.project_id === "string"
              ? router.query.project_id
              : "";

        const saved =
          typeof window !== "undefined"
            ? window.localStorage.getItem(ACTIVE_PROJECT_KEY) ?? ""
            : "";

        if (routeId && list.some((p) => p.id === routeId)) {
          setSelectedProjectId(routeId);
          window.localStorage.setItem(ACTIVE_PROJECT_KEY, routeId);
        } else if (saved && list.some((p) => p.id === saved)) {
          setSelectedProjectId(saved);
        } else if (list.length > 0) {
          setSelectedProjectId(list[0].id);
        }
      } catch {
        // Abaikan jika belum login atau API belum siap
      }
    })();

    return () => {
      active = false;
    };
  }, [router.query.id, router.query.project_id]);

  const activeProject = projects.find((p) => p.id === selectedProjectId);
  const filteredProjects = projects.filter((p) =>
    p.name.toLowerCase().includes(projectFilter.trim().toLowerCase())
  );

  const filteredNav = NAV_ITEMS.filter((item) =>
    item.label.toLowerCase().includes(search.trim().toLowerCase())
  );

  function isActive(href: string) {
    if (href === "/dashboard") return router.pathname === "/dashboard";
    return router.pathname.startsWith(href);
  }

  function openProjectPicker() {
    setProjectFilter("");
    setProjectPickerOpen(true);
  }

  function handleSelectProject(project: ProjectOption) {
    setSelectedProjectId(project.id);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(ACTIVE_PROJECT_KEY, project.id);
    }
    setProjectPickerOpen(false);
    setProjectFilter("");
    router.push(`/projects/${project.id}`);
  }

  function toggleScanner(scanner: string) {
    setSelectedScanners((prev) =>
      prev.includes(scanner)
        ? prev.length > 1
          ? prev.filter((s) => s !== scanner)
          : prev
        : [...prev, scanner]
    );
  }

  function openNewProjectModal() {
    setProjectPickerOpen(false);
    setCreateError(null);
    setNewName("");
    setNewDescription("");
    setSelectedScanners(["Semgrep", "Gitleaks", "OSV-Scanner"]);
    setPreviewMode("card");
    setNewProjectOpen(true);
  }

  async function handleCreateProject(e?: FormEvent) {
    if (e) e.preventDefault();
    const trimmed = newName.trim();
    if (!trimmed) {
      setCreateError("Nama proyek wajib diisi.");
      return;
    }

    setCreating(true);
    setCreateError(null);
    try {
      const res = await apiRequest<{ project: ProjectOption }>("/projects", {
        method: "POST",
        body: JSON.stringify({
          name: trimmed,
          description: newDescription.trim() || null,
        }),
      });
      const created = res.project;
      setProjects((prev) => [created, ...prev]);
      setSelectedProjectId(created.id);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(ACTIVE_PROJECT_KEY, created.id);
      }
      setNewProjectOpen(false);
      setNewName("");
      setNewDescription("");
      router.push(`/projects/${created.id}`);
    } catch (err) {
      setCreateError(
        err instanceof ApiError ? err.message : "Gagal membuat proyek baru."
      );
    } finally {
      setCreating(false);
    }
  }

  function handleLogout() {
    clearToken();
    router.push("/login");
  }

  const previewInitials = (newName.trim() || "AP")
    .split(/[\s-_]+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div className="argus-app min-h-screen bg-black text-zinc-100 flex">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/80 backdrop-blur-xs md:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 bg-zinc-950 border-r border-zinc-800/80 flex flex-col justify-between transition-transform md:static md:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-3.5 space-y-4">
          <div className="flex items-center justify-between px-2 py-1">
            <Link
              href="/dashboard"
              className="flex items-center gap-2 text-xs font-semibold tracking-wider uppercase text-white"
            >
              <img
                src="/logo.svg"
                alt="Argus Logo"
                className="h-5 w-5 object-contain"
              />
              <span>Argus Free</span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="md:hidden rounded-md border border-zinc-800 bg-zinc-900 p-1 text-zinc-400 hover:text-white transition"
              aria-label="Tutup menu"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>
          </div>

          <div className="relative px-0.5">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find..."
              aria-label="Cari menu navigasi"
              className="w-full h-8 rounded-lg border border-zinc-800 bg-black pl-8 pr-7 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none transition"
            />
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-zinc-800 bg-zinc-950 px-1.5 text-[10px] font-mono text-zinc-500">
              F
            </span>
          </div>

          <nav className="space-y-1" aria-label="Navigasi utama">
            {filteredNav.map((item) => {
              const active = isActive(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] transition ${
                    active
                      ? "bg-zinc-900 text-white font-medium border border-zinc-800"
                      : "border border-transparent text-zinc-400 hover:bg-zinc-900/50 hover:text-white"
                  }`}
                >
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active ? "text-white" : "text-zinc-500"
                    }`}
                    strokeWidth={1.5}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="p-3.5 border-t border-zinc-800/80 space-y-2">
          {userEmail && (
            <p className="px-2 text-xs text-zinc-500 truncate">{userEmail}</p>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-between rounded-lg border border-zinc-800 bg-black px-3 py-1.5 text-xs text-zinc-400 hover:border-zinc-600 hover:text-white transition"
          >
            <span>Sign out</span>
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 border-b border-zinc-800/80 bg-black/85 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden rounded-lg border border-zinc-800 bg-zinc-950 p-1.5 text-zinc-300 hover:text-white transition"
              aria-label="Buka menu"
            >
              <Menu className="h-4 w-4" strokeWidth={1.5} />
            </button>

            <button
              type="button"
              onClick={openProjectPicker}
              className="flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-zinc-300 hover:bg-zinc-900 hover:text-white transition"
              title="Pilih atau ganti proyek aktif"
            >
              <span className="h-2 w-2 rounded-full bg-white shrink-0" />
              <span className="max-w-[140px] truncate">
                {activeProject ? activeProject.name : "argus"}
              </span>
              <ChevronsUpDown
                className="h-3.5 w-3.5 text-zinc-500"
                strokeWidth={1.5}
                aria-hidden="true"
              />
            </button>

            <span className="text-zinc-700">/</span>
            <h1 className="text-sm font-medium text-white truncate">{title}</h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {action ?? (
              <button
                type="button"
                onClick={openNewProjectModal}
                className="h-8 inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-medium text-black hover:bg-zinc-200 transition"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                <span>New Project</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Popup Pilih Project */}
      <Modal
        open={projectPickerOpen}
        onClose={() => setProjectPickerOpen(false)}
        title="Switch project"
        description="Pilih proyek aktif untuk membuka detail, upload ZIP, atau melihat riwayat scan."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setProjectPickerOpen(false)}
              className="h-9 rounded-lg border border-zinc-800 bg-black px-4 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-white transition"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={openNewProjectModal}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-zinc-200 transition"
            >
              <Plus className="h-3.5 w-3.5" strokeWidth={2} />
              <span>New project</span>
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
              strokeWidth={1.5}
              aria-hidden="true"
            />
            <input
              type="text"
              autoFocus
              value={projectFilter}
              onChange={(e) => setProjectFilter(e.target.value)}
              placeholder="Cari nama proyek..."
              className="w-full h-9 rounded-lg border border-zinc-800 bg-black pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none transition"
            />
          </div>

          <div className="max-h-72 overflow-y-auto space-y-1 pr-0.5">
            {filteredProjects.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-800 bg-black/50 px-4 py-8 text-center">
                <p className="text-xs text-zinc-500">
                  {projects.length === 0
                    ? "Belum ada proyek. Klik New project untuk mulai."
                    : "Tidak ada proyek yang cocok dengan pencarian."}
                </p>
              </div>
            ) : (
              filteredProjects.map((project) => {
                const isSelected = project.id === selectedProjectId;
                return (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => handleSelectProject(project)}
                    className={`w-full flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition ${
                      isSelected
                        ? "border-white bg-zinc-900 text-white"
                        : "border-zinc-800/80 bg-black text-zinc-300 hover:border-zinc-600 hover:text-white"
                    }`}
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-medium truncate">
                        {project.name}
                      </p>
                      <p className="text-[11px] text-zinc-500 capitalize mt-0.5">
                        {project.status || "active"}
                      </p>
                    </div>
                    {isSelected && (
                      <Check
                        className="h-4 w-4 shrink-0 text-white"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      </Modal>

      {/* Popup New Project */}
      <Modal
        open={newProjectOpen}
        onClose={() => !creating && setNewProjectOpen(false)}
        title="New project"
        description="Buat proyek baru untuk analisis kualitas kode, keamanan, secret, dan dependensi."
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              disabled={creating}
              onClick={() => setNewProjectOpen(false)}
              className="h-9 rounded-lg border border-zinc-800 bg-black px-4 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={creating || !newName.trim()}
              onClick={() => handleCreateProject()}
              className="h-9 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-40 transition"
            >
              {creating ? "Creating..." : "Create project"}
            </button>
          </>
        }
      >
        <form
          onSubmit={handleCreateProject}
          className="grid grid-cols-1 md:grid-cols-12 gap-6"
        >
          <div className="md:col-span-7 space-y-4">
            {createError && (
              <div className="rounded-lg border border-zinc-700 bg-zinc-900 px-3 py-2 text-xs text-zinc-200">
                {createError}
              </div>
            )}

            <div>
              <label
                htmlFor="modal-project-name"
                className="block text-xs font-medium text-zinc-200 mb-1.5"
              >
                Project name
              </label>
              <input
                id="modal-project-name"
                type="text"
                required
                autoFocus
                maxLength={150}
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="e.g. argus-web-app"
                className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none transition"
              />
            </div>

            <div>
              <p className="text-xs font-medium text-zinc-200 mb-1.5">
                Scanners
              </p>
              <div className="flex flex-wrap gap-2">
                {SCANNER_OPTIONS.map((scanner) => {
                  const active = selectedScanners.includes(scanner);
                  return (
                    <button
                      key={scanner}
                      type="button"
                      onClick={() => toggleScanner(scanner)}
                      className={`h-8 rounded-lg border px-3 text-xs font-medium transition ${
                        active
                          ? "border-white bg-zinc-900 text-white"
                          : "border-zinc-800 bg-black text-zinc-500 hover:border-zinc-600 hover:text-zinc-300"
                      }`}
                    >
                      {scanner}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="modal-project-desc"
                  className="text-xs font-medium text-zinc-200"
                >
                  Description
                </label>
                <span className="text-[11px] text-zinc-500 tabular-nums">
                  {newDescription.length} of 300
                </span>
              </div>
              <textarea
                id="modal-project-desc"
                rows={4}
                maxLength={300}
                value={newDescription}
                onChange={(e) => setNewDescription(e.target.value)}
                placeholder="Deskripsi singkat tentang repository atau ruang lingkup scan proyek ini..."
                className="w-full rounded-lg border border-zinc-800 bg-black px-3 py-2.5 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none transition resize-none leading-relaxed"
              />
              <p className="mt-1.5 text-[11px] text-zinc-500">
                Upload ZIP source code dilakukan pada langkah berikutnya di
                halaman proyek.
              </p>
            </div>
          </div>

          <div className="md:col-span-5 space-y-3">
            <div className="flex items-center justify-between">
              <p className="text-xs font-medium text-zinc-200">Preview</p>
              <div className="inline-flex rounded-lg border border-zinc-800 bg-black p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPreviewMode("card")}
                  className={`rounded-md px-2 py-0.5 transition ${
                    previewMode === "card"
                      ? "bg-zinc-800 text-white"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  Card
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode("summary")}
                  className={`rounded-md px-2 py-0.5 transition ${
                    previewMode === "summary"
                      ? "bg-zinc-800 text-white"
                      : "text-zinc-500 hover:text-zinc-300"
                  }`}
                >
                  Config
                </button>
              </div>
            </div>

            {previewMode === "card" ? (
              <div className="rounded-xl border border-zinc-800 bg-black p-4 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div className="h-8 w-8 rounded-lg border border-zinc-800 bg-zinc-900 flex items-center justify-center text-xs font-semibold text-white shrink-0">
                    {previewInitials || "AP"}
                  </div>
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-white truncate">
                      {newName.trim() || "argus-project"}
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Status: Active · Siap upload ZIP
                    </p>
                  </div>
                </div>

                <p className="text-xs text-zinc-300 leading-relaxed line-clamp-4 min-h-[48px]">
                  {newDescription.trim() ||
                    "Belum ada deskripsi proyek. Tambahkan catatan singkat agar mudah dikenali."}
                </p>

                <div className="rounded-lg border border-zinc-800/80 bg-zinc-950 px-3 py-2 flex items-center justify-between text-[11px]">
                  <span className="text-zinc-400">Scanners aktif</span>
                  <span className="font-mono text-white">
                    {selectedScanners.length} tools
                  </span>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-zinc-800 bg-black p-4 space-y-2.5 text-xs">
                <p className="text-[11px] uppercase tracking-wider text-zinc-500">
                  Scan Pipeline
                </p>
                {SCANNER_OPTIONS.map((scanner) => {
                  const enabled = selectedScanners.includes(scanner);
                  return (
                    <div
                      key={scanner}
                      className="flex items-center justify-between border-b border-zinc-800/80 pb-2 last:border-b-0 last:pb-0"
                    >
                      <span
                        className={enabled ? "text-zinc-200" : "text-zinc-600"}
                      >
                        {scanner}
                      </span>
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] ${
                          enabled
                            ? "bg-white text-black font-semibold"
                            : "bg-zinc-900 text-zinc-500"
                        }`}
                      >
                        {enabled ? "ON" : "OFF"}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </form>
      </Modal>
    </div>
  );
}
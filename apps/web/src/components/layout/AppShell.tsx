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
  Bell,
  Check,
  ChevronDown,
  ChevronsUpDown,
  Database,
  FileText,
  FolderKanban,
  Info,
  LayoutDashboard,
  LogOut,
  Menu,
  Palette,
  Plus,
  ScanLine,
  Search,
  Settings,
  Shield,
  ShieldAlert,
  User,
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

interface NotificationItem {
  id: string;
  category: string;
  title: string;
  message: string;
  link: string | null;
  is_read: boolean;
  created_at: string;
}

interface CurrentUser {
  id: string;
  name: string;
  username: string | null;
  email: string;
  avatar_path: string | null;
}

interface AppShellProps {
  title: string;
  children: ReactNode;
  userEmail?: string;
  action?: ReactNode;
  secondarySidebar?: ReactNode;
}

interface NavItem {
  label: string;
  en: string;
  href: string;
  icon: LucideIcon;
}

interface ProfileMenuGroup {
  heading: string;
  headingEn: string;
  items: {
    tab: string;
    label: string;
    labelEn: string;
    icon: LucideIcon;
  }[];
}

export const ACTIVE_PROJECT_KEY = "argus_active_project_id";
const PREFS_STORAGE_KEY = "argus_user_preferences";
const SCANNER_OPTIONS = ["Semgrep", "Gitleaks", "OSV-Scanner"] as const;

const RAW_API_ORIGIN = (
  process.env.NEXT_PUBLIC_API_BASE_URL ||
  process.env.NEXT_PUBLIC_API_URL ||
  "http://localhost:8000"
)
  .replace(/\/+$/, "")
  .replace(/\/api\/v1$/, "");

const NAV_ITEMS: NavItem[] = [
  { label: "Dashboard", en: "Dashboard", href: "/dashboard", icon: LayoutDashboard },
  { label: "Projects", en: "Projects", href: "/projects", icon: FolderKanban },
  { label: "Scans", en: "Scans", href: "/scans", icon: ScanLine },
  { label: "Findings", en: "Findings", href: "/findings", icon: ShieldAlert },
  { label: "Reports", en: "Reports", href: "/reports", icon: FileText },
  { label: "Settings", en: "Settings", href: "/settings", icon: Settings },
];

const PROFILE_MENU_GROUPS: ProfileMenuGroup[] = [
  {
    heading: "Akun",
    headingEn: "Account",
    items: [
      { tab: "profile", label: "Profil", labelEn: "Profile", icon: User },
      { tab: "security", label: "Keamanan", labelEn: "Security", icon: Shield },
    ],
  },
  {
    heading: "Preferensi",
    headingEn: "Preferences",
    items: [
      {
        tab: "appearance",
        label: "Tampilan & Preferensi",
        labelEn: "Appearance & Preferences",
        icon: Palette,
      },
      {
        tab: "notifications",
        label: "Notifikasi",
        labelEn: "Notifications",
        icon: Bell,
      },
    ],
  },
  {
    heading: "Privasi",
    headingEn: "Privacy",
    items: [
      {
        tab: "privacy",
        label: "Data & Privasi",
        labelEn: "Data & Privacy",
        icon: Database,
      },
    ],
  },
  {
    heading: "Informasi",
    headingEn: "Information",
    items: [
      {
        tab: "about",
        label: "Tentang Argus",
        labelEn: "About Argus",
        icon: Info,
      },
    ],
  },
];

function resolveAvatarUrl(avatarPath: string | null | undefined): string | null {
  if (!avatarPath) return null;
  const trimmed = avatarPath.trim();
  if (!trimmed) return null;
  if (
    trimmed.startsWith("http://") ||
    trimmed.startsWith("https://") ||
    trimmed.startsWith("data:")
  ) {
    return trimmed;
  }
  return `${RAW_API_ORIGIN}${trimmed.startsWith("/") ? trimmed : `/${trimmed}`}`;
}

function getInitials(name: string): string {
  const parts = name
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return "U";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function applyUiPreferences(prefs: {
  theme?: string;
  compact_mode?: boolean;
  language?: string;
}) {
  if (typeof window === "undefined") return;
  const root = document.documentElement;
  const theme = prefs.theme || "dark";
  const resolved =
    theme === "system"
      ? window.matchMedia("(prefers-color-scheme: light)").matches
        ? "light"
        : "dark"
      : theme;

  root.classList.remove("dark", "light");
  root.classList.add(resolved === "light" ? "light" : "dark");

  window.localStorage.setItem(
    PREFS_STORAGE_KEY,
    JSON.stringify({
      theme,
      compact_mode: Boolean(prefs.compact_mode),
      language: prefs.language || "id",
    })
  );

  window.dispatchEvent(new CustomEvent("argus:preferences-updated"));
}

export default function AppShell({
  title,
  children,
  userEmail,
  action,
  secondarySidebar,
}: AppShellProps) {
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const notifRef = useRef<HTMLDivElement>(null);
  const profileMenuRef = useRef<HTMLDivElement>(null);

  const [search, setSearch] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);

  // Current logged-in user (name & avatar) & dropdown
  const [currentUser, setCurrentUser] = useState<CurrentUser | null>(null);
  const [avatarFailed, setAvatarFailed] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);

  // UI Preferences (Theme / Language / Compact)
  const [compactMode, setCompactMode] = useState(false);
  const [language, setLanguage] = useState<"id" | "en">("id");

  // Notifications
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  // Project list & active project
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");

  // Popup Pilih Project
  const [projectPickerOpen, setProjectPickerOpen] = useState(false);
  const [projectFilter, setProjectFilter] = useState("");

  // Popup New Project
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

  async function fetchNotifications() {
    if (!getToken()) return;
    try {
      const res = await apiRequest<{
        notifications: NotificationItem[];
        unread_count: number;
      }>("/settings/notifications");
      setNotifications(res.notifications ?? []);
      setUnreadCount(res.unread_count ?? 0);
    } catch {
      // Abaikan jika backend belum migrasi Fase 3
    }
  }

  useEffect(() => {
    function syncLocalPrefs() {
      if (typeof window === "undefined") return;
      try {
        const raw = window.localStorage.getItem(PREFS_STORAGE_KEY);
        if (!raw) return;
        const parsed = JSON.parse(raw) as {
          theme?: string;
          compact_mode?: boolean;
          language?: string;
        };
        setCompactMode(Boolean(parsed.compact_mode));
        setLanguage(parsed.language === "en" ? "en" : "id");

        const root = document.documentElement;
        const theme = parsed.theme || "dark";
        const resolved =
          theme === "system"
            ? window.matchMedia("(prefers-color-scheme: light)").matches
              ? "light"
              : "dark"
            : theme;
        root.classList.remove("dark", "light");
        root.classList.add(resolved === "light" ? "light" : "dark");
      } catch {
        // ignore invalid cached prefs
      }
    }

    syncLocalPrefs();
    window.addEventListener("argus:preferences-updated", syncLocalPrefs);
    return () => {
      window.removeEventListener("argus:preferences-updated", syncLocalPrefs);
    };
  }, []);

  useEffect(() => {
    function handleOpenPicker() {
      setProjectFilter("");
      setProjectPickerOpen(true);
    }
    function handleOpenNew() {
      setProjectPickerOpen(false);
      setCreateError(null);
      setNewName("");
      setNewDescription("");
      setSelectedScanners(["Semgrep", "Gitleaks", "OSV-Scanner"]);
      setPreviewMode("card");
      setNewProjectOpen(true);
    }

    window.addEventListener("argus:open-project-picker", handleOpenPicker);
    window.addEventListener("argus:open-new-project", handleOpenNew);
    return () => {
      window.removeEventListener("argus:open-project-picker", handleOpenPicker);
      window.removeEventListener("argus:open-new-project", handleOpenNew);
    };
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    let active = true;

    (async () => {
      try {
        const meRes = await apiRequest<{ user: CurrentUser }>("/auth/me");
        if (!active || !meRes.user) return;
        setCurrentUser(meRes.user);
        setAvatarFailed(false);
      } catch {
        // Abaikan jika belum login atau token tidak valid
      }
    })();

    (async () => {
      try {
        const res = await apiRequest<{
          preferences: {
            theme: string;
            language: string;
            compact_mode: boolean;
          };
        }>("/settings/preferences");
        if (!active || !res.preferences) return;
        applyUiPreferences(res.preferences);
      } catch {
        // Abaikan jika backend belum migrasi Fase 2
      }
    })();

    fetchNotifications();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (notifRef.current && !notifRef.current.contains(e.target as Node)) {
        setNotifOpen(false);
      }
      if (
        profileMenuRef.current &&
        !profileMenuRef.current.contains(e.target as Node)
      ) {
        setProfileMenuOpen(false);
      }
    }
    if (notifOpen || profileMenuOpen) {
      document.addEventListener("mousedown", onClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", onClickOutside);
    };
  }, [notifOpen, profileMenuOpen]);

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
        setNotifOpen(false);
        setProfileMenuOpen(false);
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

        let nextId = "";
        if (routeId && list.some((p) => p.id === routeId)) {
          nextId = routeId;
        } else if (saved && list.some((p) => p.id === saved)) {
          nextId = saved;
        } else if (list.length > 0) {
          nextId = list[0].id;
        }

        setSelectedProjectId(nextId);
        if (typeof window !== "undefined") {
          if (nextId) {
            window.localStorage.setItem(ACTIVE_PROJECT_KEY, nextId);
          } else {
            window.localStorage.removeItem(ACTIVE_PROJECT_KEY);
          }
          window.dispatchEvent(
            new CustomEvent("argus:active-project-changed", {
              detail: { projectId: nextId },
            })
          );
        }
      } catch {
        // Abaikan jika belum login atau API belum siap
      }
    })();

    return () => {
      active = false;
    };
  }, [router.query.id, router.query.project_id]);

  async function handleToggleNotif() {
    const next = !notifOpen;
    setNotifOpen(next);
    if (next) {
      fetchNotifications();
    }
  }

  async function handleMarkRead(item: NotificationItem) {
    if (!item.is_read) {
      try {
        await apiRequest(`/settings/notifications/${item.id}/read`, {
          method: "POST",
        });
        setNotifications((prev) =>
          prev.map((n) => (n.id === item.id ? { ...n, is_read: true } : n))
        );
        setUnreadCount((c) => Math.max(0, c - 1));
      } catch {
        // ignore
      }
    }
    if (item.link) {
      setNotifOpen(false);
      router.push(item.link);
    }
  }

  async function handleMarkAllRead() {
    try {
      await apiRequest("/settings/notifications/read-all", {
        method: "POST",
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  }

  const activeProject = projects.find((p) => p.id === selectedProjectId);
  const filteredProjects = projects.filter((p) =>
    p.name.toLowerCase().includes(projectFilter.trim().toLowerCase())
  );

  const filteredNav = NAV_ITEMS.filter((item) =>
    item.label.toLowerCase().includes(search.trim().toLowerCase())
  );

  const currentTab =
    typeof router.query.tab === "string" ? router.query.tab : "";
  const isProfileSettingsRoute =
    router.pathname === "/settings" &&
    ["profile", "security", "appearance", "notifications", "privacy", "about"].includes(
      currentTab
    );

  function isActive(href: string) {
    if (href === "/dashboard") return router.pathname === "/dashboard";
    if (href === "/settings") {
      return router.pathname.startsWith("/settings") && !isProfileSettingsRoute;
    }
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
      window.dispatchEvent(
        new CustomEvent("argus:active-project-changed", {
          detail: { projectId: project.id },
        })
      );
    }
    setProjectPickerOpen(false);
    setProjectFilter("");

    // Saat berada di halaman Settings Project, tetap di sana agar langsung memuat settings proyek terpilih
    if (router.pathname === "/settings" && !isProfileSettingsRoute) {
      return;
    }
    router.push(`/projects/${project.id}`);
  }

  function handleOpenProfileTab(tab: string) {
    setProfileMenuOpen(false);
    setMobileOpen(false);
    router.push({ pathname: "/settings", query: { tab } });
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
      setCreateError(
        language === "en"
          ? "Project name is required."
          : "Nama proyek wajib diisi."
      );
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
        window.dispatchEvent(
          new CustomEvent("argus:active-project-changed", {
            detail: { projectId: created.id },
          })
        );
      }
      setNewProjectOpen(false);
      setNewName("");
      setNewDescription("");
      if (router.pathname === "/settings" && !isProfileSettingsRoute) {
        return;
      }
      router.push(`/projects/${created.id}`);
    } catch (err) {
      setCreateError(
        err instanceof ApiError
          ? err.message
          : language === "en"
            ? "Failed to create project."
            : "Gagal membuat proyek baru."
      );
    } finally {
      setCreating(false);
    }
  }

  function handleLogout() {
    clearToken();
    router.push("/login");
  }

  const displayName =
    currentUser?.name ||
    currentUser?.username ||
    userEmail ||
    currentUser?.email ||
    "Account";
  const resolvedAvatar = !avatarFailed
    ? resolveAvatarUrl(currentUser?.avatar_path)
    : null;
  const userInitials = getInitials(displayName);

  const previewInitials = (newName.trim() || "AP")
    .split(/[\s-_]+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");

  return (
    <div
      className={`argus-app h-screen overflow-hidden bg-black text-zinc-100 flex ${
        compactMode ? "argus-compact" : ""
      }`}
    >
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/80 backdrop-blur-xs md:hidden"
          onClick={() => setMobileOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Sidebar Utama */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 h-full overflow-hidden bg-zinc-950 border-r border-zinc-800/80 flex flex-col transition-transform md:static md:translate-x-0 shrink-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Header Sidebar + Profile Dropdown */}
        <div className="shrink-0 p-3.5 pb-2 space-y-4">
          <div
            className="relative flex items-center justify-between gap-2"
            ref={profileMenuRef}
          >
            <button
              type="button"
              onClick={() => setProfileMenuOpen((v) => !v)}
              className="flex-1 flex items-center justify-between gap-2 min-w-0 rounded-lg px-2 py-1.5 text-xs font-semibold text-white hover:bg-zinc-900 transition"
              title={displayName}
              aria-expanded={profileMenuOpen}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                {resolvedAvatar ? (
                  <img
                    src={resolvedAvatar}
                    alt={displayName}
                    onError={() => setAvatarFailed(true)}
                    className="h-6 w-6 rounded-full object-cover border border-zinc-700 shrink-0"
                  />
                ) : (
                  <span className="h-6 w-6 rounded-full border border-zinc-700 bg-zinc-900 flex items-center justify-center text-[10px] font-semibold text-zinc-100 shrink-0">
                    {userInitials}
                  </span>
                )}
                <span className="truncate">{displayName}</span>
              </span>
              <ChevronDown
                className={`h-3.5 w-3.5 text-zinc-500 shrink-0 transition-transform ${
                  profileMenuOpen ? "rotate-180" : ""
                }`}
                strokeWidth={1.75}
              />
            </button>

            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="md:hidden rounded-md border border-zinc-800 bg-zinc-900 p-1 text-zinc-400 hover:text-white transition shrink-0"
              aria-label="Tutup menu"
            >
              <X className="h-3.5 w-3.5" strokeWidth={1.5} />
            </button>

            {profileMenuOpen && (
              <div className="absolute left-0 top-full mt-2 w-56 rounded-xl border border-zinc-800 bg-zinc-950 shadow-2xl p-2 z-50 space-y-2.5">
                <div className="px-2.5 py-1.5 border-b border-zinc-800/80">
                  <p className="text-xs font-semibold text-white truncate">
                    {displayName}
                  </p>
                  {(userEmail || currentUser?.email) && (
                    <p className="text-[11px] text-zinc-500 truncate">
                      {userEmail || currentUser?.email}
                    </p>
                  )}
                </div>

                {PROFILE_MENU_GROUPS.map((group) => (
                  <div key={group.heading} className="space-y-0.5">
                    <p className="px-2.5 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                      {language === "en" ? group.headingEn : group.heading}
                    </p>
                    {group.items.map((item) => {
                      const Icon = item.icon;
                      const active =
                        router.pathname === "/settings" &&
                        currentTab === item.tab;
                      return (
                        <button
                          key={item.tab}
                          type="button"
                          onClick={() => handleOpenProfileTab(item.tab)}
                          className={`w-full flex items-center gap-2 rounded-lg px-2.5 py-1.5 text-xs text-left transition ${
                            active
                              ? "bg-zinc-900 text-white font-medium border border-zinc-800"
                              : "border border-transparent text-zinc-300 hover:bg-zinc-900/70 hover:text-white"
                          }`}
                        >
                          <Icon
                            className={`h-3.5 w-3.5 shrink-0 ${
                              active ? "text-white" : "text-zinc-500"
                            }`}
                            strokeWidth={1.5}
                          />
                          <span className="truncate">
                            {language === "en" ? item.labelEn : item.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                ))}
              </div>
            )}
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
              placeholder={language === "en" ? "Find..." : "Cari..."}
              aria-label="Cari menu navigasi"
              className="w-full h-8 rounded-lg border border-zinc-800 bg-black pl-8 pr-7 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none transition"
            />
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-zinc-800 bg-zinc-950 px-1.5 text-[10px] font-mono text-zinc-500">
              F
            </span>
          </div>
        </div>

        {/* Menu Navigasi (Scroll sendiri) */}
        <nav
          className="flex-1 min-h-0 overflow-y-auto px-3.5 py-2 space-y-1"
          aria-label="Navigasi utama"
        >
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
                <span className="truncate">
                  {language === "en" ? item.en : item.label}
                </span>
              </Link>
            );
          })}
        </nav>

        {/* Footer Sidebar (Tetap menempel di bawah) */}
        <div className="shrink-0 p-3.5 border-t border-zinc-800/80 space-y-2 pb-12 md:pb-3.5 bg-zinc-950">
          {(userEmail || currentUser?.email) && (
            <p className="px-2 text-xs text-zinc-500 truncate">
              {userEmail || currentUser?.email}
            </p>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-between rounded-lg border border-zinc-800 bg-black px-3 py-1.5 text-xs text-zinc-400 hover:border-zinc-600 hover:text-white transition"
          >
            <span>{language === "en" ? "Sign out" : "Keluar"}</span>
            <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      </aside>

      {/* Sidebar Kedua (Muncul persis di kanan sidebar utama, mis. Settings Project) */}
      {secondarySidebar && (
        <aside className="hidden md:flex flex-col w-56 h-full shrink-0 border-r border-zinc-800/80 bg-zinc-950/90 overflow-y-auto">
          {secondarySidebar}
        </aside>
      )}

      {/* Main Content (Header tetap, isi halaman scroll sendiri) */}
      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <header className="shrink-0 z-30 h-14 border-b border-zinc-800/80 bg-black/85 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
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
                {activeProject ? activeProject.name : "None"}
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
            {/* Notification Bell Dropdown */}
            <div className="relative" ref={notifRef}>
              <button
                type="button"
                onClick={handleToggleNotif}
                aria-label={language === "en" ? "Notifications" : "Notifikasi"}
                className="relative h-8 w-8 rounded-full border border-zinc-800 bg-zinc-950 flex items-center justify-center text-zinc-300 hover:border-zinc-600 hover:text-white transition"
              >
                <Bell className="h-3.5 w-3.5" strokeWidth={1.75} />
                {unreadCount > 0 && (
                  <span className="absolute -top-0.5 -right-0.5 h-4 min-w-[16px] rounded-full bg-white px-1 text-[10px] font-bold text-black flex items-center justify-center leading-none">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </button>

              {notifOpen && (
                <div className="absolute right-0 mt-2 w-80 rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl overflow-hidden z-50">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-zinc-800/80">
                    <span className="text-xs font-semibold text-white">
                      {language === "en" ? "Notifications" : "Notifikasi"}
                    </span>
                    {unreadCount > 0 && (
                      <button
                        type="button"
                        onClick={handleMarkAllRead}
                        className="text-[11px] text-zinc-400 hover:text-white transition"
                      >
                        {language === "en" ? "Mark all read" : "Tandai semua"}
                      </button>
                    )}
                  </div>

                  <div className="max-h-72 overflow-y-auto divide-y divide-zinc-800/70">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-8 text-center text-xs text-zinc-500">
                        {language === "en"
                          ? "No notifications yet."
                          : "Belum ada notifikasi."}
                      </div>
                    ) : (
                      notifications.map((item) => (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleMarkRead(item)}
                          className={`w-full text-left px-4 py-3 hover:bg-zinc-900/70 transition ${
                            !item.is_read ? "bg-zinc-900/40" : ""
                          }`}
                        >
                          <div className="flex items-start gap-2">
                            {!item.is_read && (
                              <span className="mt-1.5 h-1.5 w-1.5 rounded-full bg-white shrink-0" />
                            )}
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-medium text-zinc-100 truncate">
                                {item.title}
                              </p>
                              <p className="text-[11px] text-zinc-400 mt-0.5 line-clamp-2">
                                {item.message}
                              </p>
                              <p className="text-[10px] text-zinc-600 mt-1 tabular-nums">
                                {new Date(item.created_at).toLocaleString(
                                  language === "en" ? "en-US" : "id-ID"
                                )}
                              </p>
                            </div>
                          </div>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>

            {action ?? (
              <button
                type="button"
                onClick={openNewProjectModal}
                className="h-8 inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-medium text-black hover:bg-zinc-200 transition"
              >
                <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                <span>{language === "en" ? "New Project" : "Proyek Baru"}</span>
              </button>
            )}
          </div>
        </header>

        <main className="flex-1 min-h-0 overflow-y-auto">
          <div className="p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
            {children}
          </div>
        </main>
      </div>

      {/* Popup Pilih Project */}
      <Modal
        open={projectPickerOpen}
        onClose={() => setProjectPickerOpen(false)}
        title={language === "en" ? "Switch project" : "Ganti proyek"}
        description={
          language === "en"
            ? "Select an active project to open details, configure scan settings, or view scan history."
            : "Pilih proyek aktif untuk membuka detail, mengatur konfigurasi scan, atau melihat riwayat scan."
        }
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
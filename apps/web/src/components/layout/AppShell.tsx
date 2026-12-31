import { useEffect, useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { apiRequest } from "@/lib/api";
import { clearToken, getToken } from "@/lib/auth";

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

const ACTIVE_PROJECT_KEY = "argus_active_project_id";

const NAV_ITEMS = [
  {
    label: "Dashboard",
    href: "/dashboard",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
        <rect x="2" y="2" width="5" height="5" rx="1" />
        <rect x="9" y="2" width="5" height="5" rx="1" />
        <rect x="2" y="9" width="5" height="5" rx="1" />
        <rect x="9" y="9" width="5" height="5" rx="1" />
      </svg>
    ),
  },
  {
    label: "Projects",
    href: "/projects",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
        <path d="M2 4.5A1.5 1.5 0 0 1 3.5 3h2.6l1.2 1.5h5.2A1.5 1.5 0 0 1 14 6v5.5a1.5 1.5 0 0 1-1.5 1.5h-9A1.5 1.5 0 0 1 2 11.5v-7Z" />
      </svg>
    ),
  },
  {
    label: "Scans",
    href: "/scans",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
        <path d="M2.5 5V3.5A1 1 0 0 1 3.5 2.5H5M11 2.5h1.5a1 1 0 0 1 1 1V5M13.5 11v1.5a1 1 0 0 1-1 1H11M5 13.5H3.5a1 1 0 0 1-1-1V11" />
        <path d="M2 8h12" />
      </svg>
    ),
  },
  {
    label: "Findings",
    href: "/findings",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
        <path d="M8 2.2 13.8 12.5a.8.8 0 0 1-.7 1.2H2.9a.8.8 0 0 1-.7-1.2L8 2.2Z" />
        <path d="M8 6.2v3M8 11.2h.01" />
      </svg>
    ),
  },
  {
    label: "Reports",
    href: "/reports",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
        <path d="M4 2.5h5.5L12.5 5.5v8a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1v-10a1 1 0 0 1 1-1Z" />
        <path d="M9.5 2.5V6H13M5.5 9h5M5.5 11.5h3.5" />
      </svg>
    ),
  },
  {
    label: "Settings",
    href: "/settings",
    icon: (
      <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-3.5 h-3.5 shrink-0" aria-hidden="true">
        <circle cx="8" cy="8" r="2.2" />
        <path d="M8 1.8v1.4M8 12.8v1.4M1.8 8h1.4M12.8 8h1.4M3.6 3.6l1 1M11.4 11.4l1 1M12.4 3.6l-1 1M4.6 11.4l-1 1" />
      </svg>
    ),
  },
];

export default function AppShell({
  title,
  children,
  userEmail,
  action,
}: AppShellProps) {
  const router = useRouter();
  const searchInputRef = useRef<HTMLInputElement>(null);
  const switcherRef = useRef<HTMLDivElement>(null);

  const [search, setSearch] = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);

  // Project switcher state
  const [projects, setProjects] = useState<ProjectOption[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");
  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [projectFilter, setProjectFilter] = useState("");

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
        setSwitcherOpen(false);
        setMobileOpen(false);
      }
    }

    function onClickOutside(e: MouseEvent) {
      if (
        switcherRef.current &&
        !switcherRef.current.contains(e.target as Node)
      ) {
        setSwitcherOpen(false);
      }
    }

    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("mousedown", onClickOutside);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("mousedown", onClickOutside);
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
        // Abaikan jika belum login atau endpoint sedang dimuat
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

  function handleSelectProject(project: ProjectOption) {
    setSelectedProjectId(project.id);
    if (typeof window !== "undefined") {
      window.localStorage.setItem(ACTIVE_PROJECT_KEY, project.id);
    }
    setSwitcherOpen(false);
    setProjectFilter("");
    router.push(`/projects/${project.id}`);
  }

  function handleLogout() {
    clearToken();
    router.push("/login");
  }

  return (
    <div className="min-h-screen bg-black text-neutral-100 flex selection:bg-white selection:text-black">
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/70 md:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Sidebar Kiri */}
      <aside
        className={`fixed inset-y-0 left-0 z-50 w-60 bg-black border-r border-neutral-800/80 flex flex-col justify-between transition-transform md:static md:translate-x-0 ${
          mobileOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="p-3 space-y-3">
          <div className="flex items-center justify-between px-2 py-1.5">
            <Link
              href="/dashboard"
              className="flex items-center gap-2 text-sm font-medium text-white"
            >
              <img
                src="/logo.svg"
                alt="Argus Logo"
                className="h-5 w-5 object-contain"
              />
              <span>Argus</span>
              <span className="rounded-full border border-neutral-800 bg-neutral-900 px-2 py-0.5 text-[10px] font-medium text-neutral-400">
                Free
              </span>
            </Link>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="md:hidden text-neutral-400 hover:text-white text-xs px-1.5 py-0.5 rounded border border-neutral-800"
              aria-label="Tutup menu"
            >
              ✕
            </button>
          </div>

          {/* Search menu ("Find F") */}
          <div className="relative px-1">
            <input
              ref={searchInputRef}
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Find..."
              className="w-full h-8 rounded-md border border-neutral-800 bg-[#0a0a0a] pl-3 pr-7 text-xs text-neutral-200 placeholder:text-neutral-500 focus:border-neutral-600 focus:outline-none transition"
            />
            <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-neutral-800 bg-black px-1.5 py-0.2 text-[10px] text-neutral-500 font-mono">
              F
            </span>
          </div>

          {/* Navigasi dengan Icon */}
          <nav className="space-y-0.5 pt-1">
            {filteredNav.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] transition ${
                    active
                      ? "bg-neutral-900 text-white font-medium"
                      : "text-neutral-400 hover:bg-neutral-900/60 hover:text-neutral-200"
                  }`}
                >
                  <span className={active ? "text-white" : "text-neutral-500"}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </div>

        {/* Footer Akun */}
        <div className="p-3 border-t border-neutral-800/80 space-y-2">
          {userEmail && (
            <p className="px-2 text-xs text-neutral-500 truncate">{userEmail}</p>
          )}
          <button
            type="button"
            onClick={handleLogout}
            className="w-full flex items-center justify-between rounded-md border border-neutral-800 bg-[#0a0a0a] px-3 py-1.5 text-xs text-neutral-400 hover:border-neutral-600 hover:text-white transition"
          >
            <span>Sign out</span>
            <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-3.5 h-3.5" aria-hidden="true">
              <path d="M6 13.5H3.5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1H6M10.5 11l3-3-3-3M13.5 8h-7" />
            </svg>
          </button>
        </div>
      </aside>

      {/* Konten Utama */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="sticky top-0 z-30 h-14 border-b border-neutral-800/80 bg-black/85 backdrop-blur-md px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="md:hidden rounded-md border border-neutral-800 bg-[#0a0a0a] px-2 py-1 text-xs text-neutral-300"
              aria-label="Buka menu"
            >
              ☰
            </button>

            {/* Project Switcher Dropdown */}
            <div ref={switcherRef} className="relative">
              <button
                type="button"
                onClick={() => setSwitcherOpen((prev) => !prev)}
                className="flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium text-neutral-300 hover:bg-neutral-900 hover:text-white transition"
                title="Ganti proyek aktif"
              >
                <span className="h-2 w-2 rounded-full bg-white/80 shrink-0" />
                <span className="max-w-[140px] truncate">
                  {activeProject ? activeProject.name : "argus"}
                </span>
                <svg viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.5" className="w-3 h-3 text-neutral-500" aria-hidden="true">
                  <path d="m5 6.5 3-3 3 3M5 9.5l3 3 3-3" />
                </svg>
              </button>

              {switcherOpen && (
                <div className="absolute left-0 mt-1.5 w-64 rounded-lg border border-neutral-800 bg-[#0a0a0a] shadow-2xl p-2 z-50">
                  <input
                    type="text"
                    value={projectFilter}
                    onChange={(e) => setProjectFilter(e.target.value)}
                    placeholder="Cari proyek..."
                    className="w-full h-8 rounded-md border border-neutral-800 bg-black px-2.5 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-neutral-600 focus:outline-none mb-1.5"
                  />

                  <div className="max-h-52 overflow-y-auto space-y-0.5">
                    {filteredProjects.length === 0 ? (
                      <p className="px-2.5 py-2 text-[11px] text-neutral-500">
                        Tidak ada proyek ditemukan.
                      </p>
                    ) : (
                      filteredProjects.map((project) => {
                        const isSelected = project.id === selectedProjectId;
                        return (
                          <button
                            key={project.id}
                            type="button"
                            onClick={() => handleSelectProject(project)}
                            className={`w-full flex items-center justify-between rounded-md px-2.5 py-1.5 text-left text-xs transition ${
                              isSelected
                                ? "bg-neutral-900 text-white font-medium"
                                : "text-neutral-300 hover:bg-neutral-900/60 hover:text-white"
                            }`}
                          >
                            <span className="truncate">{project.name}</span>
                            {isSelected && (
                              <span className="text-[10px] text-neutral-400">
                                Active
                              </span>
                            )}
                          </button>
                        );
                      })
                    )}
                  </div>

                  <div className="mt-1.5 pt-1.5 border-t border-neutral-800/80">
                    <Link
                      href="/projects"
                      onClick={() => setSwitcherOpen(false)}
                      className="block rounded-md px-2.5 py-1.5 text-xs text-neutral-400 hover:bg-neutral-900 hover:text-white transition"
                    >
                      + Kelola / Buat Proyek
                    </Link>
                  </div>
                </div>
              )}
            </div>

            <span className="text-neutral-700">/</span>
            <h1 className="text-sm font-medium text-white truncate">{title}</h1>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {action ?? (
              <Link
                href="/projects"
                className="h-8 inline-flex items-center rounded-md bg-white px-3 text-xs font-medium text-black hover:bg-neutral-200 transition"
              >
                + New Project
              </Link>
            )}
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { apiRequest } from "@/lib/api";
import { clearToken, getToken } from "@/lib/auth";

interface User {
  id: string;
  name: string;
  email: string;
}

interface ProjectItem {
  id: string;
  name: string;
  status: string;
  last_scan_at: string | null;
  created_at: string;
}

interface ScanItem {
  id: string;
  project_id: string;
  status: string;
  duration_ms: number | null;
  created_at: string;
}

interface ReportSummary {
  total_findings: number;
  critical_count: number;
  high_count: number;
  medium_count: number;
  low_count: number;
}

interface ScanWithProject extends ScanItem {
  project_name: string;
}

const NAV_ITEMS = [
  { label: "Dashboard", href: "/dashboard" },
  { label: "Projects", href: "/projects" },
  { label: "Scans", href: "/scans" },
  { label: "Findings", href: "/findings" },
  { label: "Reports", href: "/reports" },
  { label: "Settings", href: "/settings" },
];

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [recentScans, setRecentScans] = useState<ScanWithProject[]>([]);
  const [totals, setTotals] = useState({
    projects: 0,
    scans: 0,
    findings: 0,
    critical: 0,
    high: 0,
  });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
      return;
    }

    async function loadDashboard() {
      try {
        const me = await apiRequest<{ user: User }>("/auth/me");
        setUser(me.user);

        const projData = await apiRequest<{ projects: ProjectItem[] }>(
          "/projects"
        );
        const allProjects = projData.projects ?? [];
        setProjects(allProjects);

        const perProject = await Promise.all(
          allProjects.map(async (project) => {
            try {
              const scanData = await apiRequest<{ scans: ScanItem[] }>(
                `/projects/${project.id}/scans`
              );
              return (scanData.scans ?? []).map((scan) => ({
                ...scan,
                project_name: project.name,
              }));
            } catch {
              return [];
            }
          })
        );

        const allScans = perProject
          .flat()
          .sort(
            (a, b) =>
              new Date(b.created_at).getTime() -
              new Date(a.created_at).getTime()
          );

        setRecentScans(allScans.slice(0, 5));

        const completedScans = allScans.filter(
          (s) => s.status.toLowerCase() === "completed"
        );

        const summaries = await Promise.all(
          completedScans.map(async (scan) => {
            try {
              const data = await apiRequest<{
                report: { summary: ReportSummary };
              }>(`/scans/${scan.id}/report`);
              return data.report.summary;
            } catch {
              return null;
            }
          })
        );

        let totalFindings = 0;
        let criticalFindings = 0;
        let highFindings = 0;
        for (const s of summaries) {
          if (!s) continue;
          totalFindings += s.total_findings ?? 0;
          criticalFindings += s.critical_count ?? 0;
          highFindings += s.high_count ?? 0;
        }

        setTotals({
          projects: allProjects.length,
          scans: allScans.length,
          findings: totalFindings,
          critical: criticalFindings,
          high: highFindings,
        });
      } catch {
        clearToken();
        router.replace("/login");
      } finally {
        setLoading(false);
      }
    }

    loadDashboard();
  }, [router]);

  function handleLogout() {
    clearToken();
    router.push("/login");
  }

  if (loading) {
    return (
      <main className="min-h-screen flex items-center justify-center bg-zinc-950 text-sm text-zinc-400">
        Memuat dashboard...
      </main>
    );
  }

  const activeProjects = projects.filter((p) => p.status === "active").length;
  const archivedProjects = projects.filter(
    (p) => p.status === "archived"
  ).length;
  const scannedProjects = projects.filter((p) => Boolean(p.last_scan_at)).length;

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-zinc-950 text-zinc-100">
      <aside className="w-full md:w-60 border-b md:border-b-0 md:border-r border-zinc-800 bg-zinc-950 p-4 pb-16 md:pb-14 flex flex-col justify-between">
        <div>
          <Link
            href="/"
            className="flex items-center gap-2.5 px-2 mb-6 text-sm font-semibold tracking-wide text-white"
          >
            <img
              src="/logo.svg"
              alt="Argus Logo"
              className="h-6 w-6 object-contain"
            />
            <span>ARGUS FREE</span>
          </Link>
          <nav className="space-y-1">
            {NAV_ITEMS.map((item) => (
              <Link
                key={item.href}
                href={item.href}
                className="block rounded-md px-3 py-2 text-sm text-zinc-300 hover:bg-zinc-900 hover:text-white transition"
              >
                {item.label}
              </Link>
            ))}
          </nav>
        </div>

        <div className="pt-6 border-t border-zinc-800 mt-6">
          <p className="text-xs text-zinc-400 px-2 truncate">{user?.email}</p>
          <button
            type="button"
            onClick={handleLogout}
            className="mt-2 w-full rounded-md border border-zinc-800 px-3 py-1.5 text-left text-sm text-zinc-300 hover:bg-zinc-900 hover:text-white transition"
          >
            Keluar
          </button>
        </div>
      </aside>

      <main className="flex-1 p-6 md:p-8 space-y-8">
        <div>
          <h1 className="text-xl font-semibold text-white">
            Selamat datang{user?.name ? `, ${user.name}` : ""}
          </h1>
          <p className="text-sm text-zinc-400 mt-1">
            Ringkasan proyek, scan, dan temuan keamanan Argus Free.
          </p>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
          {[
            { label: "Total Projects", value: totals.projects },
            { label: "Total Scans", value: totals.scans },
            { label: "Total Findings", value: totals.findings },
            { label: "Critical Findings", value: totals.critical },
            { label: "High Findings", value: totals.high },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-lg border border-zinc-800 bg-gradient-to-br from-zinc-900 to-zinc-950 p-4"
            >
              <p className="text-xs text-zinc-400">{stat.label}</p>
              <p className="mt-2 text-2xl font-semibold text-white tabular-nums">
                {stat.value}
              </p>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          <section className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-5">
            <h2 className="text-sm font-medium text-zinc-200 mb-3">
              Project Health Summary
            </h2>
            <ul className="space-y-2 text-sm">
              <li className="flex items-center justify-between border-b border-zinc-800/70 pb-1.5">
                <span className="text-zinc-400">Active Projects</span>
                <span className="font-medium text-white tabular-nums">
                  {activeProjects}
                </span>
              </li>
              <li className="flex items-center justify-between border-b border-zinc-800/70 pb-1.5">
                <span className="text-zinc-400">Archived Projects</span>
                <span className="font-medium text-white tabular-nums">
                  {archivedProjects}
                </span>
              </li>
              <li className="flex items-center justify-between">
                <span className="text-zinc-400">Sudah Pernah Discan</span>
                <span className="font-medium text-white tabular-nums">
                  {scannedProjects} / {projects.length}
                </span>
              </li>
            </ul>
          </section>

          <section className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-medium text-zinc-200">
                Recent Projects
              </h2>
              <Link
                href="/projects"
                className="text-xs text-zinc-300 underline underline-offset-4 hover:text-white"
              >
                Lihat semua
              </Link>
            </div>
            {projects.length === 0 ? (
              <p className="text-sm text-zinc-400">Belum ada proyek.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {projects.slice(0, 5).map((project) => (
                  <li
                    key={project.id}
                    className="flex items-center justify-between gap-2 border-b border-zinc-800/70 pb-1.5 last:border-b-0"
                  >
                    <Link
                      href={`/projects/${project.id}`}
                      className="text-zinc-200 hover:text-white truncate"
                    >
                      {project.name}
                    </Link>
                    <span className="text-xs text-zinc-500 capitalize shrink-0">
                      {project.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>

          <section className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-5">
            <div className="flex items-center justify-between mb-3">
              <h2 className="text-sm font-medium text-zinc-200">
                Recent Scans
              </h2>
              <Link
                href="/scans"
                className="text-xs text-zinc-300 underline underline-offset-4 hover:text-white"
              >
                Lihat semua
              </Link>
            </div>
            {recentScans.length === 0 ? (
              <p className="text-sm text-zinc-400">Belum ada riwayat scan.</p>
            ) : (
              <ul className="space-y-2 text-sm">
                {recentScans.map((scan) => (
                  <li
                    key={scan.id}
                    className="flex items-center justify-between gap-2 border-b border-zinc-800/70 pb-1.5 last:border-b-0"
                  >
                    <Link
                      href={`/reports?scan_id=${scan.id}`}
                      className="text-zinc-200 hover:text-white truncate"
                    >
                      {scan.project_name}
                    </Link>
                    <span className="text-xs text-zinc-500 capitalize shrink-0">
                      {scan.status}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
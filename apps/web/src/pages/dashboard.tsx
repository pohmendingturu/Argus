import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { apiRequest } from "@/lib/api";
import { clearToken, getToken } from "@/lib/auth";
import AppShell from "@/components/layout/AppShell";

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

  const activeProjects = projects.filter((p) => p.status === "active").length;
  const archivedProjects = projects.filter(
    (p) => p.status === "archived"
  ).length;
  const scannedProjects = projects.filter((p) => Boolean(p.last_scan_at)).length;

  return (
    <AppShell title="Overview" userEmail={user?.email}>
      {loading ? (
        <p className="text-sm text-neutral-500">Memuat dashboard...</p>
      ) : (
        <div className="space-y-6">
          {/* Header Card gaya Production Deployment Vercel */}
          <section className="rounded-lg border border-neutral-800 bg-[#0a0a0a] p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-neutral-800/80 pb-5">
              <div>
                <p className="text-xs text-neutral-500 mb-1">Overview</p>
                <h2 className="text-xl font-semibold text-white tracking-tight">
                  Selamat datang{user?.name ? `, ${user.name}` : ""}
                </h2>
                <p className="text-xs text-neutral-400 mt-1">
                  Ringkasan proyek, scan, dan temuan keamanan Argus Free.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <Link
                  href="/findings"
                  className="h-8 inline-flex items-center rounded-md border border-neutral-800 bg-black px-3 text-xs font-medium text-neutral-200 hover:border-neutral-600 hover:text-white transition"
                >
                  Findings
                </Link>
                <Link
                  href="/reports"
                  className="h-8 inline-flex items-center rounded-md bg-white px-3 text-xs font-medium text-black hover:bg-neutral-200 transition"
                >
                  View Reports
                </Link>
              </div>
            </div>

            {/* 5 Stat Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-4 pt-5">
              {[
                { label: "Total Projects", value: totals.projects },
                { label: "Total Scans", value: totals.scans },
                { label: "Total Findings", value: totals.findings },
                { label: "Critical Findings", value: totals.critical },
                { label: "High Findings", value: totals.high },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-md border border-neutral-800/80 bg-black p-4"
                >
                  <p className="text-xs text-neutral-500">{stat.label}</p>
                  <p className="mt-2 text-2xl font-semibold text-white tabular-nums">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>
          </section>

          {/* 3-Column Bento Grid gaya Vercel */}
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <section className="rounded-lg border border-neutral-800 bg-[#0a0a0a] p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-white">
                  Project Health
                </h3>
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
              </div>
              <ul className="space-y-3 text-xs">
                <li className="flex items-center justify-between border-b border-neutral-800/70 pb-2.5">
                  <span className="text-neutral-400">Active Projects</span>
                  <span className="font-medium text-white tabular-nums">
                    {activeProjects}
                  </span>
                </li>
                <li className="flex items-center justify-between border-b border-neutral-800/70 pb-2.5">
                  <span className="text-neutral-400">Archived Projects</span>
                  <span className="font-medium text-white tabular-nums">
                    {archivedProjects}
                  </span>
                </li>
                <li className="flex items-center justify-between">
                  <span className="text-neutral-400">Scanned</span>
                  <span className="font-medium text-white tabular-nums">
                    {scannedProjects} / {projects.length}
                  </span>
                </li>
              </ul>
            </section>

            <section className="rounded-lg border border-neutral-800 bg-[#0a0a0a] p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-white">
                  Recent Projects
                </h3>
                <Link
                  href="/projects"
                  className="text-xs text-neutral-400 hover:text-white transition"
                >
                  View all →
                </Link>
              </div>
              {projects.length === 0 ? (
                <p className="text-xs text-neutral-500">Belum ada proyek.</p>
              ) : (
                <ul className="space-y-2.5 text-xs">
                  {projects.slice(0, 5).map((project) => (
                    <li
                      key={project.id}
                      className="flex items-center justify-between gap-2 border-b border-neutral-800/70 pb-2 last:border-b-0"
                    >
                      <Link
                        href={`/projects/${project.id}`}
                        className="text-neutral-200 hover:text-white truncate"
                      >
                        {project.name}
                      </Link>
                      <span className="rounded border border-neutral-800 px-1.5 py-0.5 text-[10px] text-neutral-400 capitalize shrink-0">
                        {project.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-lg border border-neutral-800 bg-[#0a0a0a] p-5">
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-sm font-medium text-white">Recent Scans</h3>
                <Link
                  href="/scans"
                  className="text-xs text-neutral-400 hover:text-white transition"
                >
                  View all →
                </Link>
              </div>
              {recentScans.length === 0 ? (
                <p className="text-xs text-neutral-500">
                  Belum ada riwayat scan.
                </p>
              ) : (
                <ul className="space-y-2.5 text-xs">
                  {recentScans.map((scan) => (
                    <li
                      key={scan.id}
                      className="flex items-center justify-between gap-2 border-b border-neutral-800/70 pb-2 last:border-b-0"
                    >
                      <Link
                        href={`/reports?scan_id=${scan.id}`}
                        className="text-neutral-200 hover:text-white truncate"
                      >
                        {scan.project_name}
                      </Link>
                      <span className="flex items-center gap-1.5 text-[10px] text-neutral-400 capitalize shrink-0">
                        <span
                          className={`h-1.5 w-1.5 rounded-full ${
                            scan.status.toLowerCase() === "completed"
                              ? "bg-emerald-400"
                              : "bg-neutral-500"
                          }`}
                        />
                        {scan.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </AppShell>
  );
}
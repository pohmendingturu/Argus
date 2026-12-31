import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  Activity,
  ArrowUpRight,
  Clock,
  FolderKanban,
  Lock,
  ScanLine,
  ShieldAlert,
} from "lucide-react";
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

interface RecentFinding {
  id: string;
  title: string;
  file: string;
  line: number | null;
  severity: string;
  source?: string;
}

function getSeverityPill(severity: string) {
  const s = severity.toLowerCase();
  if (s === "critical") {
    return "bg-white text-black font-semibold border border-white";
  }
  if (s === "high") {
    return "bg-zinc-900 text-zinc-100 border border-zinc-500 font-medium";
  }
  return "bg-zinc-950 text-zinc-400 border border-zinc-800";
}

export default function DashboardPage() {
  const router = useRouter();
  const [user, setUser] = useState<User | null>(null);
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [recentScans, setRecentScans] = useState<ScanWithProject[]>([]);
  const [recentFindings, setRecentFindings] = useState<RecentFinding[]>([]);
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

        // Muat temuan terbaru dari scan completed paling baru
        if (completedScans.length > 0) {
          try {
            const latestScan = completedScans[0];
            const fData = await apiRequest<
              { findings?: RecentFinding[] } | RecentFinding[]
            >(`/scans/${latestScan.id}/findings`);
            const list = Array.isArray(fData) ? fData : fData.findings ?? [];
            setRecentFindings(list.slice(0, 4));
          } catch {
            setRecentFindings([]);
          }
        }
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

  const kpiCards = [
    { label: "Total Projects", value: totals.projects },
    { label: "Total Scans", value: totals.scans },
    { label: "Total Findings", value: totals.findings },
    { label: "Critical", value: totals.critical },
    { label: "High Findings", value: totals.high },
  ];

  return (
    <AppShell title="Dashboard" userEmail={user?.email}>
      {loading ? (
        <div className="space-y-5">
          <div className="h-24 rounded-2xl border border-zinc-800 bg-zinc-950 animate-pulse" />
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {Array.from({ length: 5 }).map((_, i) => (
              <div
                key={i}
                className="h-24 rounded-xl border border-zinc-800 bg-zinc-950 animate-pulse"
              />
            ))}
          </div>
          <div className="h-44 rounded-2xl border border-zinc-800 bg-zinc-950 animate-pulse" />
        </div>
      ) : (
        <div className="space-y-5">
          {/* Header Welcome */}
          <section className="rounded-2xl border border-zinc-800 bg-gradient-to-br from-zinc-900/90 via-zinc-950 to-black p-5 sm:p-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <p className="text-[11px] uppercase tracking-widest text-zinc-500">
                  Argus Free Edition
                </p>
                <h2 className="mt-1 text-2xl font-semibold tracking-tight text-white">
                  Selamat datang{user?.name ? `, ${user.name}` : ""}
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  Understand. Analyze. Improve. Protect.
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <Link
                  href="/findings"
                  className="h-8 inline-flex items-center rounded-full border border-zinc-700 bg-zinc-900 px-3.5 text-xs font-medium text-zinc-200 hover:border-zinc-500 hover:text-white transition"
                >
                  Findings
                </Link>
                <Link
                  href="/reports"
                  className="h-8 inline-flex items-center gap-1 rounded-full bg-white px-3.5 text-xs font-medium text-black hover:bg-zinc-200 transition"
                >
                  <span>View Reports</span>
                  <ArrowUpRight className="h-3.5 w-3.5" strokeWidth={2} />
                </Link>
              </div>
            </div>
          </section>

          {/* 5 KPI Cards — gaya mockup hero */}
          <section className="grid grid-cols-2 lg:grid-cols-5 gap-3">
            {kpiCards.map((stat) => (
              <div
                key={stat.label}
                className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-4 flex flex-col justify-between hover:border-zinc-600 transition"
              >
                <p className="text-[11px] text-zinc-400">{stat.label}</p>
                <p className="mt-2 text-2xl font-semibold tracking-tight text-white tabular-nums">
                  {stat.value}
                </p>
              </div>
            ))}
          </section>

          {/* Temuan Terbaru — sama persis dengan card utama di mockup screenshot */}
          <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div className="flex items-center gap-2">
                <ShieldAlert
                  className="h-4 w-4 text-zinc-400"
                  strokeWidth={1.5}
                />
                <h3 className="text-sm font-medium text-white">
                  Temuan Terbaru
                </h3>
              </div>
              <div className="flex items-center gap-3 text-xs text-zinc-500">
                <span className="hidden sm:inline">
                  Semgrep · Gitleaks · OSV
                </span>
                <Link
                  href="/findings"
                  className="inline-flex items-center gap-0.5 text-zinc-300 hover:text-white transition"
                >
                  <span>Lihat semua</span>
                  <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
                </Link>
              </div>
            </div>

            {recentFindings.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-800 bg-black/40 px-4 py-6 text-center">
                <p className="text-xs text-zinc-500">
                  Belum ada temuan dari scan selesai. Jalankan scan dari halaman{" "}
                  <Link
                    href="/projects"
                    className="text-white underline underline-offset-4 hover:text-zinc-300"
                  >
                    Projects
                  </Link>
                  .
                </p>
              </div>
            ) : (
              <div className="space-y-2">
                {recentFindings.map((item) => (
                  <Link
                    key={item.id}
                    href={`/findings/${item.id}`}
                    className="flex items-center justify-between gap-3 rounded-xl border border-zinc-800/80 bg-zinc-900/70 px-3.5 py-2.5 text-xs hover:border-zinc-600 transition"
                  >
                    <span className="text-zinc-200 truncate">
                      {item.title}
                      {item.file && (
                        <span className="text-zinc-500 font-mono">
                          {" "}
                          — {item.file}
                          {item.line != null ? `:${item.line}` : ""}
                        </span>
                      )}
                    </span>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] uppercase tracking-wider ${getSeverityPill(
                        item.severity
                      )}`}
                    >
                      {item.severity}
                    </span>
                  </Link>
                ))}
              </div>
            )}
          </section>

          {/* Bento Grid — gaya section fitur di screenshot */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            {/* Project Health */}
            <section className="lg:col-span-4 rounded-2xl border border-zinc-800 bg-zinc-950 p-5 flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <Activity
                      className="h-4 w-4 text-zinc-400"
                      strokeWidth={1.5}
                    />
                    <h3 className="text-sm font-medium text-white">
                      Project Health
                    </h3>
                  </div>
                  <span className="h-2 w-2 rounded-full bg-white" />
                </div>
                <ul className="space-y-3 text-xs">
                  <li className="flex items-center justify-between border-b border-zinc-800/80 pb-2.5">
                    <span className="text-zinc-400">Active Projects</span>
                    <span className="font-medium text-white tabular-nums">
                      {activeProjects}
                    </span>
                  </li>
                  <li className="flex items-center justify-between border-b border-zinc-800/80 pb-2.5">
                    <span className="text-zinc-400">Archived Projects</span>
                    <span className="font-medium text-white tabular-nums">
                      {archivedProjects}
                    </span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span className="text-zinc-400">Scanned</span>
                    <span className="font-medium text-white tabular-nums">
                      {scannedProjects} / {projects.length}
                    </span>
                  </li>
                </ul>
              </div>
            </section>

            {/* Recent Projects */}
            <section className="lg:col-span-4 rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <FolderKanban
                    className="h-4 w-4 text-zinc-400"
                    strokeWidth={1.5}
                  />
                  <h3 className="text-sm font-medium text-white">
                    Recent Projects
                  </h3>
                </div>
                <Link
                  href="/projects"
                  className="inline-flex items-center gap-0.5 text-xs text-zinc-400 hover:text-white transition"
                >
                  <span>View all</span>
                  <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
                </Link>
              </div>
              {projects.length === 0 ? (
                <p className="text-xs text-zinc-500">Belum ada proyek.</p>
              ) : (
                <ul className="space-y-2.5 text-xs">
                  {projects.slice(0, 5).map((project) => (
                    <li
                      key={project.id}
                      className="flex items-center justify-between gap-2 border-b border-zinc-800/80 pb-2 last:border-b-0 last:pb-0"
                    >
                      <Link
                        href={`/projects/${project.id}`}
                        className="text-zinc-200 hover:text-white truncate transition"
                      >
                        {project.name}
                      </Link>
                      <span className="rounded-full border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-300 capitalize shrink-0">
                        {project.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* Recent Scans */}
            <section className="lg:col-span-4 rounded-2xl border border-zinc-800 bg-zinc-950 p-5">
              <div className="flex items-center justify-between mb-4">
                <div className="flex items-center gap-2">
                  <Clock
                    className="h-4 w-4 text-zinc-400"
                    strokeWidth={1.5}
                  />
                  <h3 className="text-sm font-medium text-white">
                    Recent Scans
                  </h3>
                </div>
                <Link
                  href="/scans"
                  className="inline-flex items-center gap-0.5 text-xs text-zinc-400 hover:text-white transition"
                >
                  <span>View all</span>
                  <ArrowUpRight className="h-3 w-3" strokeWidth={1.5} />
                </Link>
              </div>
              {recentScans.length === 0 ? (
                <p className="text-xs text-zinc-500">
                  Belum ada riwayat scan.
                </p>
              ) : (
                <ul className="space-y-2.5 text-xs">
                  {recentScans.map((scan) => {
                    const isCompleted =
                      scan.status.toLowerCase() === "completed";
                    return (
                      <li
                        key={scan.id}
                        className="flex items-center justify-between gap-2 border-b border-zinc-800/80 pb-2 last:border-b-0 last:pb-0"
                      >
                        <Link
                          href={`/reports?scan_id=${scan.id}`}
                          className="text-zinc-200 hover:text-white truncate transition"
                        >
                          {scan.project_name}
                        </Link>
                        <span className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-900 px-2 py-0.5 text-[10px] text-zinc-200 capitalize shrink-0">
                          <span
                            className={`h-1.5 w-1.5 rounded-full ${
                              isCompleted ? "bg-white" : "bg-zinc-600"
                            }`}
                          />
                          {scan.status}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          {/* Strip bawah: Multi-Tool & Secret Masking — selaras dengan Bento di screenshot */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-zinc-800 bg-zinc-900 text-zinc-200">
                <ScanLine className="h-4 w-4" strokeWidth={1.5} />
              </span>
              <div>
                <h3 className="text-sm font-medium text-white">
                  Automated Sandbox Scan
                </h3>
                <p className="mt-1 text-xs text-zinc-400 leading-relaxed">
                  Upload ZIP proyek lalu Semgrep, Gitleaks, dan OSV-Scanner
                  berjalan otomatis di lingkungan terisolasi.
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-gradient-to-br from-white via-zinc-100 to-zinc-300 text-zinc-950 p-5 flex items-start gap-3">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-zinc-950 text-white">
                <Lock className="h-4 w-4" strokeWidth={1.5} />
              </span>
              <div>
                <h3 className="text-sm font-semibold text-zinc-950">
                  Secret Masking &amp; Protection
                </h3>
                <p className="mt-1 text-xs text-zinc-700 leading-relaxed">
                  API key, token, dan kredensial sensitif otomatis disamarkan
                  pada dashboard maupun laporan ekspor JSON/PDF.
                </p>
              </div>
            </div>
          </div>
        </div>
      )}
    </AppShell>
  );
}
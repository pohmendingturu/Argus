import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  Activity,
  AlertCircle,
  ArrowUpRight,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  FileText,
  KeyRound,
  LayoutGrid,
  Package,
  Play,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Search,
  Shield,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import AppShell from "@/components/layout/AppShell";
import Modal from "@/components/ui/Modal";
import ActivityRibbon, {
  type ActivityPoint,
} from "@/components/ui/ActivityRibbon";
import ContextMeter, { type ContextItem } from "@/components/ui/ContextMeter";

interface ProjectItem {
  id: string;
  name: string;
  status?: string;
  total_files?: number;
  last_scan_at?: string | null;
}

interface ScanItem {
  id: string;
  project_id: string;
  status: string;
  duration_ms: number | null;
  error_message: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at?: string;
}

interface ScanSummary {
  total_findings: number;
  critical_count: number;
  high_count: number;
  medium_count: number;
  low_count: number;
  security_score: number | null;
}

interface ScanToolItem {
  tool_name: string;
  tool_version: string | null;
  ruleset_version: string | null;
  status: string;
}

interface ScanRow extends ScanItem {
  project_name: string;
  total_findings: number;
  critical_count: number;
  high_count: number;
  medium_count: number;
  low_count: number;
  security_score: number | null;
  tools: ScanToolItem[];
}

type SortOption =
  | "date_desc"
  | "date_asc"
  | "duration_desc"
  | "duration_asc"
  | "findings_desc"
  | "findings_asc";

type QuickTab = "all" | "completed" | "running" | "queued" | "failed";

const PAGE_SIZE = 10;

const EXPECTED_SCANNERS = [
  {
    key: "semgrep",
    category: "SAST",
    label: "Semgrep Security Scanner",
    shortLabel: "Semgrep",
    icon: Shield,
  },
  {
    key: "gitleaks",
    category: "SECRETS",
    label: "Credential & Secret Leak",
    shortLabel: "Gitleaks",
    icon: KeyRound,
  },
  {
    key: "osv",
    category: "DEPS",
    label: "OSV Dependency Scanner",
    shortLabel: "OSV Scanner",
    icon: Package,
  },
] as const;

function matchTool(
  tools: ScanToolItem[],
  scannerKey: string
): ScanToolItem | null {
  const norm = scannerKey.toLowerCase();
  return (
    tools.find((t) => {
      const name = t.tool_name.toLowerCase();
      if (norm === "osv") return name.includes("osv");
      return name.includes(norm);
    }) ?? null
  );
}

function statusBadgeClass(status: string): string {
  switch (status.toLowerCase()) {
    case "completed":
      return "border-emerald-900/70 bg-emerald-950/40 text-emerald-300";
    case "running":
      return "border-sky-900/70 bg-sky-950/40 text-sky-300";
    case "queued":
      return "border-yellow-900/70 bg-yellow-950/40 text-yellow-300";
    case "skipped":
      return "border-zinc-700 bg-zinc-900 text-zinc-300";
    case "failed":
      return "border-red-900/80 bg-red-950/40 text-red-300";
    default:
      return "border-zinc-800 bg-zinc-900/70 text-zinc-400";
  }
}

function statusDotClass(status: string): string {
  switch (status.toLowerCase()) {
    case "completed":
      return "bg-emerald-400";
    case "running":
      return "bg-sky-400 animate-pulse";
    case "queued":
      return "bg-yellow-400";
    case "failed":
      return "bg-red-400";
    case "skipped":
      return "bg-zinc-500";
    default:
      return "bg-zinc-600";
  }
}

function formatDuration(ms: number | null): string {
  if (ms === null || ms === undefined || ms < 0) return "—";
  if (ms < 1000) return `${ms}ms`;
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins > 0) {
    return `${String(mins).padStart(2, "0")}m ${String(secs).padStart(2, "0")}s`;
  }
  return `${(ms / 1000).toFixed(2)}s`;
}

function formatElapsed(
  startedAt: string | null,
  createdAt: string,
  nowMs: number
): string {
  const ref = startedAt || createdAt;
  const startMs = new Date(ref).getTime();
  if (Number.isNaN(startMs)) return "—";
  const diffSec = Math.max(0, Math.floor((nowMs - startMs) / 1000));
  const mins = Math.floor(diffSec / 60);
  const secs = diffSec % 60;
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function formatShortDateTime(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatDateTime(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString("en-US", {
    month: "short",
    day: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function SecurityScoreRing({ score }: { score: number | null }) {
  const hasData = typeof score === "number" && Number.isFinite(score);
  const radius = 36;
  const circumference = 2 * Math.PI * radius;
  const clamped = hasData ? Math.max(0, Math.min(10, score)) : 0;
  const offset = hasData
    ? circumference - (clamped / 10) * circumference
    : circumference;

  const strokeColor = !hasData
    ? "#3f3f46"
    : clamped >= 8
    ? "#10b981"
    : clamped >= 5
    ? "#f59e0b"
    : "#ef4444";

  const textColor = !hasData
    ? "text-zinc-500"
    : clamped >= 8
    ? "text-emerald-400"
    : clamped >= 5
    ? "text-amber-400"
    : "text-red-400";

  return (
    <div className="flex flex-col items-center justify-center py-2">
      <div className="relative h-24 w-24 flex items-center justify-center">
        <svg
          className="h-24 w-24 -rotate-90"
          viewBox="0 0 88 88"
          aria-hidden="true"
        >
          <circle
            cx="44"
            cy="44"
            r={radius}
            fill="none"
            stroke="#27272a"
            strokeWidth="6"
          />
          <circle
            cx="44"
            cy="44"
            r={radius}
            fill="none"
            stroke={strokeColor}
            strokeWidth="6"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className="transition-all duration-500"
          />
        </svg>
        <span
          className={`absolute text-xl font-semibold tabular-nums ${textColor}`}
        >
          {hasData ? clamped.toFixed(1) : "—"}
        </span>
      </div>
      <span className="mt-1.5 text-[11px] text-zinc-500">out of 10</span>
    </div>
  );
}

export default function ScansPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [scans, setScans] = useState<ScanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [selectedToolFilter, setSelectedToolFilter] = useState<string | null>(
    null
  );

  const inFlightRef = useRef(false);
  const [nowMs, setNowMs] = useState(() => Date.now());

  const [quickTab, setQuickTab] = useState<QuickTab>("all");
  const [search, setSearch] = useState("");
  const [projectFilter, setProjectFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [dateFilter, setDateFilter] = useState("");
  const [sortBy, setSortBy] = useState<SortOption>("date_desc");
  const [page, setPage] = useState(1);

  const [modalOpen, setModalOpen] = useState(false);
  const [selectedProjectId, setSelectedProjectId] = useState("");
  const [startingScan, setStartingScan] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const loadAllScans = useCallback(
    async (mode: "initial" | "refresh" | "poll" = "initial") => {
      if (inFlightRef.current) return;
      inFlightRef.current = true;

      if (mode === "initial") {
        setLoading(true);
        setError(null);
      } else if (mode === "refresh") {
        setRefreshing(true);
        setError(null);
      }

      try {
        const projData = await apiRequest<{ projects: ProjectItem[] }>(
          "/projects"
        );
        const projectList = projData.projects ?? [];
        setProjects(projectList);

        const perProject = await Promise.all(
          projectList.map(async (project) => {
            try {
              const scanData = await apiRequest<{ scans: ScanItem[] }>(
                `/projects/${project.id}/scans`
              );
              return (scanData.scans ?? []).map((scan) => ({ project, scan }));
            } catch {
              return [];
            }
          })
        );

        const flatScans = perProject.flat();

        const rows = await Promise.all(
          flatScans.map(async ({ project, scan }): Promise<ScanRow> => {
            let total_findings = 0;
            let critical_count = 0;
            let high_count = 0;
            let medium_count = 0;
            let low_count = 0;
            let security_score: number | null = null;
            let tools: ScanToolItem[] = [];

            const st = scan.status.toLowerCase();
            if (st === "completed" || st === "running" || st === "queued") {
              try {
                const detail = await apiRequest<{
                  summary: ScanSummary | null;
                }>(`/scans/${scan.id}`);
                if (detail.summary) {
                  total_findings = detail.summary.total_findings;
                  critical_count = detail.summary.critical_count;
                  high_count = detail.summary.high_count;
                  medium_count = detail.summary.medium_count;
                  low_count = detail.summary.low_count;
                  security_score =
                    typeof detail.summary.security_score === "number"
                      ? detail.summary.security_score
                      : null;
                }
              } catch {
                // Summary not available yet
              }
            }

            if (st === "completed" || st === "running" || st === "queued") {
              try {
                const reportRes = await apiRequest<{
                  report?: { tools?: ScanToolItem[] };
                }>(`/scans/${scan.id}/report`);
                if (Array.isArray(reportRes.report?.tools)) {
                  tools = reportRes.report!.tools;
                }
              } catch {
                // Worker has not reported tool metadata yet
              }
            }

            return {
              ...scan,
              project_name: project.name,
              total_findings,
              critical_count,
              high_count,
              medium_count,
              low_count,
              security_score,
              tools,
            };
          })
        );

        setScans(rows);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        if (mode !== "poll") {
          setError(
            err instanceof ApiError
              ? err.message
              : "Failed to load scan operations from the API."
          );
        }
      } finally {
        inFlightRef.current = false;
        if (mode === "initial") setLoading(false);
        if (mode === "refresh") setRefreshing(false);
      }
    },
    [router]
  );

  useEffect(() => {
    if (!router.isReady) return;
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    loadAllScans("initial");
  }, [router.isReady, router, loadAllScans]);

  const activeScans = useMemo(
    () =>
      scans
        .filter((s) => {
          const st = s.status.toLowerCase();
          return st === "queued" || st === "running";
        })
        .sort(
          (a, b) =>
            new Date(b.started_at || b.created_at).getTime() -
            new Date(a.started_at || a.created_at).getTime()
        ),
    [scans]
  );

  useEffect(() => {
    if (activeScans.length === 0) return;
    const clockTimer = setInterval(() => setNowMs(Date.now()), 1000);
    const pollTimer = setInterval(() => loadAllScans("poll"), 5000);
    return () => {
      clearInterval(clockTimer);
      clearInterval(pollTimer);
    };
  }, [activeScans.length, loadAllScans]);

  const effectiveStatus = quickTab !== "all" ? quickTab : statusFilter;

  const filteredScans = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...scans]
      .filter((s) => {
        if (projectFilter !== "all" && s.project_id !== projectFilter) {
          return false;
        }
        if (
          effectiveStatus !== "all" &&
          s.status.toLowerCase() !== effectiveStatus
        ) {
          return false;
        }
        if (dateFilter) {
          const d = new Date(s.created_at).toISOString().slice(0, 10);
          if (d !== dateFilter) return false;
        }
        if (q) {
          const matchName = s.project_name.toLowerCase().includes(q);
          const matchId = s.id.toLowerCase().includes(q);
          if (!matchName && !matchId) return false;
        }
        return true;
      })
      .sort((a, b) => {
        switch (sortBy) {
          case "date_asc":
            return (
              new Date(a.created_at).getTime() -
              new Date(b.created_at).getTime()
            );
          case "duration_desc":
            return (b.duration_ms ?? -1) - (a.duration_ms ?? -1);
          case "duration_asc":
            return (
              (a.duration_ms ?? Number.MAX_SAFE_INTEGER) -
              (b.duration_ms ?? Number.MAX_SAFE_INTEGER)
            );
          case "findings_desc":
            return b.total_findings - a.total_findings;
          case "findings_asc":
            return a.total_findings - b.total_findings;
          case "date_desc":
          default:
            return (
              new Date(b.created_at).getTime() -
              new Date(a.created_at).getTime()
            );
        }
      });
  }, [scans, search, projectFilter, effectiveStatus, dateFilter, sortBy]);

  const scopedScans = useMemo(
    () =>
      scans.filter((s) =>
        projectFilter === "all" ? true : s.project_id === projectFilter
      ),
    [scans, projectFilter]
  );

  const metrics = useMemo(() => {
    const completed = scopedScans.filter(
      (s) => s.status.toLowerCase() === "completed"
    );
    const failed = scopedScans.filter(
      (s) => s.status.toLowerCase() === "failed"
    );
    const running = scopedScans.filter((s) => {
      const st = s.status.toLowerCase();
      return st === "running" || st === "queued";
    });

    const totals = completed.reduce(
      (acc, s) => ({
        total: acc.total + s.total_findings,
        critical: acc.critical + s.critical_count,
        high: acc.high + s.high_count,
        medium: acc.medium + s.medium_count,
        low: acc.low + s.low_count,
      }),
      { total: 0, critical: 0, high: 0, medium: 0, low: 0 }
    );

    const durations = completed
      .map((s) => s.duration_ms)
      .filter((d): d is number => typeof d === "number" && d >= 0);
    const avgDurationMs =
      durations.length > 0
        ? Math.round(durations.reduce((a, b) => a + b, 0) / durations.length)
        : null;

    const scores = completed
      .map((s) => s.security_score)
      .filter((v): v is number => typeof v === "number" && Number.isFinite(v));
    const score =
      scores.length > 0
        ? scores.reduce((a, b) => a + b, 0) / scores.length
        : null;

    const latestScan =
      [...scopedScans].sort(
        (a, b) =>
          new Date(b.completed_at || b.started_at || b.created_at).getTime() -
          new Date(a.completed_at || a.started_at || a.created_at).getTime()
      )[0] ?? null;

    return {
      totalScans: scopedScans.length,
      completedCount: completed.length,
      failedCount: failed.length,
      runningCount: running.length,
      totals,
      avgDurationMs,
      score,
      latestScan,
    };
  }, [scopedScans]);

  const findingsRibbonData: ActivityPoint[] = useMemo(() => {
    return [...scopedScans]
      .filter((s) => s.status.toLowerCase() === "completed")
      .sort(
        (a, b) =>
          new Date(a.completed_at || a.started_at || a.created_at).getTime() -
          new Date(b.completed_at || b.started_at || b.created_at).getTime()
      )
      .map((s) => ({
        label: `${formatShortDateTime(
          s.completed_at || s.started_at || s.created_at
        )} · ${s.project_name}`,
        value: s.total_findings,
      }));
  }, [scopedScans]);

  const securityToolItems: ContextItem[] = useMemo(() => {
    const tools = metrics.latestScan?.tools ?? [];
    let completed = 0;
    let running = 0;
    let skipped = 0;
    let failed = 0;

    EXPECTED_SCANNERS.forEach((scanner) => {
      const matched = matchTool(tools, scanner.key);
      const st = matched?.status.toLowerCase() ?? "";
      if (st === "completed") completed += 1;
      else if (st === "running" || st === "queued") running += 1;
      else if (st === "skipped") skipped += 1;
      else if (st === "failed") failed += 1;
    });

    return [
      { label: "Completed", tokens: completed, color: "#10b981" },
      { label: "Running / Queued", tokens: running, color: "#38bdf8" },
      { label: "Skipped", tokens: skipped, color: "#71717a" },
      { label: "Failed", tokens: failed, color: "#ef4444" },
    ];
  }, [metrics.latestScan]);

  const totalPages = Math.max(1, Math.ceil(filteredScans.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedScans = filteredScans.slice(
    (currentPage - 1) * PAGE_SIZE,
    currentPage * PAGE_SIZE
  );

  const hasActiveFilter =
    quickTab !== "all" ||
    Boolean(search.trim()) ||
    projectFilter !== "all" ||
    statusFilter !== "all" ||
    Boolean(dateFilter);

  function resetFilters() {
    setQuickTab("all");
    setSearch("");
    setProjectFilter("all");
    setStatusFilter("all");
    setDateFilter("");
    setPage(1);
  }

  function openStartModal() {
    setStartError(null);
    setSelectedProjectId((prev) =>
      prev && projects.some((p) => p.id === prev)
        ? prev
        : projects[0]?.id ?? ""
    );
    setModalOpen(true);
  }

  async function handleStartScan() {
    if (!selectedProjectId) return;
    setStartingScan(true);
    setStartError(null);
    setSuccessMessage(null);
    try {
      const res = await apiRequest<{ scan: ScanItem }>(
        `/projects/${selectedProjectId}/scans`,
        { method: "POST" }
      );
      setModalOpen(false);
      setSuccessMessage(
        `Scan queued successfully (ID: ${res.scan.id.slice(
          0,
          8
        )}..., status: ${res.scan.status}).`
      );
      await loadAllScans("refresh");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setStartError(
        err instanceof ApiError
          ? err.message
          : "Failed to start scan. Please verify the selected project."
      );
    } finally {
      setStartingScan(false);
    }
  }

  const selectedProject = projects.find((p) => p.id === selectedProjectId);

  const ribbonColor =
    metrics.totals.critical > 0
      ? "#ef4444"
      : metrics.totals.high > 0
      ? "#f97316"
      : metrics.totals.medium > 0
      ? "#eab308"
      : "#10b981";

  return (
    <AppShell title="Scans" action={<></>}>
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold tracking-tight text-white">
                Scan Console.
              </h1>
              <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400 tabular-nums">
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    activeScans.length > 0
                      ? "bg-sky-400 animate-pulse"
                      : "bg-zinc-600"
                  }`}
                />
                {activeScans.length} active{" "}
                {activeScans.length === 1 ? "scan" : "scans"}
              </span>
              {metrics.latestScan &&
                metrics.latestScan.status.toLowerCase() === "completed" && (
                  <Link
                    href={`/reports/${metrics.latestScan.id}`}
                    className="inline-flex items-center gap-1 text-[11px] text-sky-400 hover:text-sky-300 transition"
                  >
                    <span>View latest report</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                )}
            </div>
            <p className="mt-1 text-xs text-zinc-400">
              Monitor and manage your software security analysis.
            </p>
          </div>

          <div className="flex items-center gap-2 self-start sm:self-auto">
            <button
              type="button"
              disabled={loading || refreshing}
              onClick={() => loadAllScans("refresh")}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-zinc-950 px-3.5 text-xs text-zinc-200 hover:border-zinc-700 hover:text-white disabled:opacity-50 transition"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${
                  loading || refreshing ? "animate-spin" : ""
                }`}
                strokeWidth={1.5}
              />
              <span>Refresh</span>
            </button>
            <button
              type="button"
              onClick={openStartModal}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-zinc-200 transition"
            >
              <Play className="h-3.5 w-3.5" strokeWidth={2} />
              <span>Start Scan</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 rounded-xl border border-red-900/80 bg-red-950/30 px-4 py-3 text-xs text-red-200">
            <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
            <span>{error}</span>
          </div>
        )}
        {successMessage && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-900/70 bg-emerald-950/30 px-4 py-3 text-xs text-emerald-200">
            <span>{successMessage}</span>
            <button
              type="button"
              onClick={() => setSuccessMessage(null)}
              className="text-[11px] text-zinc-400 hover:text-white transition"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="rounded-xl border border-zinc-800/90 bg-zinc-950 px-2 py-1.5 flex items-center gap-1.5 overflow-x-auto">
          {(
            [
              { id: "all", label: "All" },
              { id: "completed", label: "Completed" },
              { id: "running", label: "Running" },
              { id: "queued", label: "Queued" },
              { id: "failed", label: "Failed" },
            ] as const
          ).map((tab) => {
            const active = quickTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setQuickTab(tab.id);
                  setStatusFilter("all");
                  setPage(1);
                }}
                className={`h-7 rounded-lg px-3 text-xs whitespace-nowrap transition ${
                  active
                    ? "bg-zinc-800 text-white font-medium"
                    : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900"
                }`}
              >
                {tab.label}
              </button>
            );
          })}

          <span className="h-4 w-px bg-zinc-800 mx-1 shrink-0" />

          <button
            type="button"
            onClick={() => {
              setProjectFilter("all");
              setPage(1);
            }}
            className={`h-7 rounded-lg px-3 text-xs whitespace-nowrap transition ${
              projectFilter === "all"
                ? "bg-zinc-800/70 text-zinc-100"
                : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900"
            }`}
          >
            All Projects
          </button>

          {projects.map((p) => {
            const active = projectFilter === p.id;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => {
                  setProjectFilter(p.id);
                  setPage(1);
                }}
                className={`h-7 rounded-lg px-3 text-xs whitespace-nowrap transition ${
                  active
                    ? "bg-zinc-800 text-white font-medium"
                    : "text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900"
                }`}
              >
                {p.name}
              </button>
            );
          })}
        </div>

        <section className="rounded-2xl border border-zinc-800/90 bg-zinc-950/60 p-4 sm:p-5 space-y-5">
          <div className="flex items-start gap-3">
            <span className="h-8 w-8 rounded-lg border border-zinc-800 bg-black flex items-center justify-center shrink-0">
              <LayoutGrid className="h-4 w-4 text-zinc-300" strokeWidth={1.5} />
            </span>
            <div>
              <h2 className="text-sm font-semibold text-white">
                Security Overview
              </h2>
              <p className="text-[11px] text-zinc-500 mt-0.5">
                Consolidated scan status and findings posture across your
                projects.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3 items-stretch">
            <div className="lg:col-span-3 rounded-xl border border-zinc-800/90 bg-zinc-950 p-4 flex flex-col justify-between">
              <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                Security Score
              </p>
              {loading ? (
                <div className="h-24 rounded-lg bg-zinc-900 animate-pulse my-2" />
              ) : (
                <SecurityScoreRing score={metrics.score} />
              )}
              <div className="flex items-center justify-between text-[11px] text-zinc-500 pt-2 border-t border-zinc-900">
                <span>Posture</span>
                <span
                  className={
                    metrics.score === null
                      ? "text-zinc-500"
                      : metrics.score >= 8
                      ? "text-emerald-400"
                      : metrics.score >= 5
                      ? "text-amber-400"
                      : "text-red-400"
                  }
                >
                  {metrics.score === null
                    ? "Pending"
                    : metrics.score >= 8
                    ? "Strong"
                    : metrics.score >= 5
                    ? "Moderate"
                    : "At Risk"}
                </span>
              </div>
            </div>

            <div className="lg:col-span-6 flex flex-col gap-2">
              {loading ? (
                <div className="h-full min-h-[212px] rounded-xl border border-zinc-800/90 bg-zinc-950 animate-pulse" />
              ) : findingsRibbonData.length === 0 ? (
                <div className="h-full min-h-[212px] rounded-xl border border-dashed border-zinc-800/90 bg-zinc-950 p-6 flex flex-col items-center justify-center text-center gap-1.5">
                  <ScanLine
                    className="h-5 w-5 text-zinc-600"
                    strokeWidth={1.5}
                  />
                  <p className="text-xs font-medium text-zinc-300">
                    Belum ada scan yang selesai
                  </p>
                  <p className="text-[11px] text-zinc-500">
                    Tren temuan akan tampil setelah ada hasil scan selesai dari
                    backend.
                  </p>
                </div>
              ) : (
                <ActivityRibbon
                  data={findingsRibbonData}
                  label="Total Findings Trend"
                  unit={`findings · ${metrics.totals.critical} crit · ${metrics.totals.high} high · ${metrics.totals.medium} med · ${metrics.totals.low} low`}
                  color={ribbonColor}
                  height={92}
                  showDelta={findingsRibbonData.length > 1}
                  className="h-full flex flex-col justify-between"
                />
              )}
            </div>

            <div className="lg:col-span-3 flex flex-col gap-3">
              <div className="flex-1 rounded-xl border border-zinc-800/90 bg-zinc-950 p-4 flex flex-col justify-between">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                  Completed Scans
                </p>
                <div className="flex items-baseline gap-2 mt-2">
                  <p className="text-3xl font-semibold text-emerald-400 tabular-nums leading-none">
                    {loading ? "—" : metrics.completedCount}
                  </p>
                  <span className="text-xs text-zinc-500 tabular-nums">
                    / {metrics.totalScans} total
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 mt-2 tabular-nums">
                  Avg duration: {formatDuration(metrics.avgDurationMs)}
                  {metrics.failedCount > 0
                    ? ` · ${metrics.failedCount} failed`
                    : ""}
                </p>
              </div>

              <div className="flex-1 rounded-xl border border-zinc-800/90 bg-zinc-950 p-4 flex flex-col justify-between">
                <p className="text-[10px] uppercase tracking-wider text-zinc-500">
                  Scan Activity
                </p>
                <div className="flex items-center gap-2 mt-2">
                  <span
                    className={`h-2.5 w-2.5 rounded-full ${
                      metrics.runningCount > 0
                        ? "bg-sky-400 animate-pulse"
                        : "bg-emerald-400"
                    }`}
                  />
                  <span
                    className={`text-lg font-semibold ${
                      metrics.runningCount > 0
                        ? "text-sky-400"
                        : "text-emerald-400"
                    }`}
                  >
                    {metrics.runningCount > 0 ? "Scanning" : "Idle"}
                  </span>
                </div>
                <p className="text-[11px] text-zinc-500 mt-2 tabular-nums">
                  {activeScans.length > 0
                    ? `${activeScans.length} active · auto-refresh 5s`
                    : metrics.latestScan
                    ? `Last: ${formatShortDateTime(
                        metrics.latestScan.completed_at ||
                          metrics.latestScan.created_at
                      )}`
                    : "No scans yet"}
                </p>
              </div>
            </div>
          </div>

          <div className="pt-2 space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-white">Scan Health</h3>
              <span className="text-[11px] text-zinc-500">
                {metrics.latestScan
                  ? `Latest scan: ${metrics.latestScan.project_name}`
                  : "Awaiting first scan"}
              </span>
            </div>

            {activeScans.length > 0 && (
              <div className="space-y-2.5">
                {activeScans.map((scan) => (
                  <div
                    key={scan.id}
                    className="rounded-xl border border-sky-900/60 bg-sky-950/20 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <Activity
                        className="h-4 w-4 text-sky-400 shrink-0 animate-pulse"
                        strokeWidth={1.75}
                      />
                      <span className="font-medium text-white truncate">
                        {scan.project_name}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] capitalize ${statusBadgeClass(
                          scan.status
                        )}`}
                      >
                        {scan.status}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 text-[11px] text-zinc-300 font-mono tabular-nums shrink-0">
                      <span>
                        Elapsed:{" "}
                        {formatElapsed(scan.started_at, scan.created_at, nowMs)}
                      </span>
                      <Link
                        href={`/scans/${scan.id}`}
                        className="text-sky-400 hover:text-sky-300 inline-flex items-center gap-1 font-sans"
                      >
                        <span>Monitor</span>
                        <ArrowUpRight className="h-3 w-3" />
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-1 xl:grid-cols-12 gap-3 items-start">
              <div className="xl:col-span-4">
                <ContextMeter
                  title="Security Tools"
                  unitLabel="tools"
                  collapsedSuffix="reported"
                  remainingLabel="Not reported"
                  overLabel="Unexpected"
                  limit={EXPECTED_SCANNERS.length}
                  segments={48}
                  defaultOpen={true}
                  showRemaining={true}
                  surfaceColor="#09090b"
                  color="#fafafa"
                  duration={360}
                  width="100%"
                  radius={16}
                  items={securityToolItems}
                  onSelect={(item) =>
                    setSelectedToolFilter(item ? item.label.toLowerCase() : null)
                  }
                />
              </div>

              <div className="xl:col-span-8 grid grid-cols-1 sm:grid-cols-3 gap-3">
                {EXPECTED_SCANNERS.map((scanner) => {
                  const Icon = scanner.icon;
                  const matched = metrics.latestScan
                    ? matchTool(metrics.latestScan.tools, scanner.key)
                    : null;
                  const hasActual = Boolean(matched);
                  const statusText = hasActual
                    ? matched!.status
                    : metrics.latestScan
                    ? "not reported"
                    : "idle";

                  const isHighlighted =
                    !selectedToolFilter ||
                    (selectedToolFilter.includes("running")
                      ? statusText === "running" || statusText === "queued"
                      : statusText === selectedToolFilter);

                  return (
                    <div
                      key={scanner.key}
                      className={`rounded-xl border bg-zinc-950 p-4 flex flex-col justify-between gap-3 transition ${
                        isHighlighted
                          ? "border-zinc-800/90 hover:border-zinc-700 opacity-100"
                          : "border-zinc-900 opacity-45"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[10px] uppercase tracking-wider text-zinc-500">
                          <Icon className="h-3.5 w-3.5" strokeWidth={1.5} />
                          {scanner.category}
                        </span>
                        <span
                          className={`h-2 w-2 rounded-full ${
                            hasActual
                              ? statusDotClass(matched!.status)
                              : "bg-zinc-700"
                          }`}
                          title={statusText}
                        />
                      </div>

                      <div className="space-y-0.5">
                        <p className="text-xs font-semibold text-white truncate">
                          {scanner.label}
                        </p>
                        <p className="text-sm font-medium text-zinc-200 capitalize tabular-nums">
                          {statusText}
                        </p>
                      </div>

                      <div className="flex items-center justify-between text-[11px] text-zinc-500 tabular-nums pt-2 border-t border-zinc-900">
                        <span className="font-mono">
                          {matched?.tool_version
                            ? `v${matched.tool_version}`
                            : "—"}
                        </span>
                        <span>
                          {metrics.latestScan
                            ? formatShortDateTime(
                                metrics.latestScan.completed_at ||
                                  metrics.latestScan.created_at
                              )
                            : "—"}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </section>

        <section className="space-y-3">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
            <div className="flex items-center gap-2">
              <h2 className="text-sm font-semibold text-white">Scan History</h2>
              <span className="text-[11px] text-zinc-500 tabular-nums">
                · {filteredScans.length}{" "}
                {filteredScans.length === 1 ? "record" : "records"}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="relative flex-1 sm:w-56">
                <Search
                  className="h-3.5 w-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                  strokeWidth={1.5}
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => {
                    setSearch(e.target.value);
                    setPage(1);
                  }}
                  placeholder="Search project or ID..."
                  className="w-full h-8 rounded-lg border border-zinc-800 bg-zinc-950 pl-8 pr-3 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-600 focus:outline-none transition"
                />
              </div>

              <input
                type="date"
                value={dateFilter}
                onChange={(e) => {
                  setDateFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by date"
                className="h-8 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-200 focus:border-zinc-600 focus:outline-none"
              />

              <div className="relative">
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="Sort scans"
                  className="appearance-none h-8 rounded-lg border border-zinc-800 bg-zinc-950 pl-2.5 pr-7 text-xs text-zinc-200 focus:border-zinc-600 focus:outline-none cursor-pointer"
                >
                  <option value="date_desc" className="bg-zinc-950">
                    Newest first
                  </option>
                  <option value="date_asc" className="bg-zinc-950">
                    Oldest first
                  </option>
                  <option value="duration_desc" className="bg-zinc-950">
                    Longest duration
                  </option>
                  <option value="duration_asc" className="bg-zinc-950">
                    Shortest duration
                  </option>
                  <option value="findings_desc" className="bg-zinc-950">
                    Most findings
                  </option>
                  <option value="findings_asc" className="bg-zinc-950">
                    Least findings
                  </option>
                </select>
                <ChevronDown className="h-3.5 w-3.5 text-zinc-500 absolute right-2 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>

              {hasActiveFilter && (
                <button
                  type="button"
                  onClick={resetFilters}
                  className="h-8 inline-flex items-center gap-1 rounded-lg border border-zinc-800 bg-zinc-950 px-2.5 text-xs text-zinc-300 hover:border-zinc-600 hover:text-white transition"
                >
                  <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                  <span>Reset</span>
                </button>
              )}
            </div>
          </div>

          <div className="rounded-xl border border-zinc-800/90 bg-zinc-950 overflow-hidden">
            {loading ? (
              <div className="p-5 space-y-2.5">
                {Array.from({ length: 4 }).map((_, i) => (
                  <div
                    key={i}
                    className="h-10 rounded-lg bg-zinc-900 animate-pulse"
                  />
                ))}
              </div>
            ) : scans.length === 0 ? (
              <div className="p-12 text-center space-y-2.5">
                <ScanLine
                  className="h-7 w-7 text-zinc-600 mx-auto"
                  strokeWidth={1.5}
                />
                <p className="text-sm font-medium text-white">No scans yet</p>
                <p className="text-xs text-zinc-500">
                  Start your first project scan to populate the operations log.
                </p>
                <button
                  type="button"
                  onClick={openStartModal}
                  className="mt-2 h-8 inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-black hover:bg-zinc-200 transition"
                >
                  <Play className="h-3 w-3" strokeWidth={2} />
                  <span>Start Scan</span>
                </button>
              </div>
            ) : filteredScans.length === 0 ? (
              <div className="p-12 text-center space-y-2">
                <Search
                  className="h-6 w-6 text-zinc-600 mx-auto"
                  strokeWidth={1.5}
                />
                <p className="text-sm font-medium text-white">
                  No matching scans found
                </p>
                <p className="text-xs text-zinc-500">
                  Try adjusting your search query or filters.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-2 h-8 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-zinc-100 hover:border-zinc-500 transition"
                >
                  <RotateCcw className="h-3 w-3" strokeWidth={1.5} />
                  <span>Clear Filters</span>
                </button>
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-zinc-800 bg-black/50 text-[10px] uppercase tracking-wider text-zinc-500">
                        <th className="py-2.5 px-3.5 font-medium">Project</th>
                        <th className="py-2.5 px-3 font-medium">Scan ID</th>
                        <th className="py-2.5 px-3 font-medium">Status</th>
                        <th className="py-2.5 px-3 font-medium">Date</th>
                        <th className="py-2.5 px-3 font-medium">Duration</th>
                        <th className="py-2.5 px-3 font-medium text-right">
                          Findings
                        </th>
                        <th className="py-2.5 px-3 font-medium text-right">
                          Crit
                        </th>
                        <th className="py-2.5 px-3.5 font-medium text-right">
                          Actions
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-zinc-800/70 text-xs">
                      {paginatedScans.map((scan) => {
                        const isCompleted =
                          scan.status.toLowerCase() === "completed";
                        return (
                          <tr
                            key={scan.id}
                            className="hover:bg-zinc-900/40 transition"
                          >
                            <td className="py-3 px-3.5 font-medium text-white whitespace-nowrap">
                              <Link
                                href={`/scans/${scan.id}`}
                                className="hover:underline underline-offset-4"
                              >
                                {scan.project_name}
                              </Link>
                            </td>
                            <td className="py-3 px-3 font-mono text-[11px] text-zinc-400 whitespace-nowrap">
                              <Link
                                href={`/scans/${scan.id}`}
                                className="hover:text-zinc-200 transition"
                              >
                                {scan.id.slice(0, 8)}...
                              </Link>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span
                                className={`inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] capitalize ${statusBadgeClass(
                                  scan.status
                                )}`}
                              >
                                <span
                                  className={`h-1.5 w-1.5 rounded-full ${statusDotClass(
                                    scan.status
                                  )}`}
                                />
                                {scan.status}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-zinc-400 whitespace-nowrap tabular-nums">
                              {formatShortDateTime(
                                scan.completed_at ||
                                  scan.started_at ||
                                  scan.created_at
                              )}
                            </td>
                            <td className="py-3 px-3 text-zinc-300 font-mono text-[11px] whitespace-nowrap tabular-nums">
                              {formatDuration(scan.duration_ms)}
                            </td>
                            <td className="py-3 px-3 text-right font-medium text-zinc-100 tabular-nums">
                              {isCompleted ? scan.total_findings : "—"}
                            </td>
                            <td
                              className={`py-3 px-3 text-right tabular-nums ${
                                isCompleted && scan.critical_count > 0
                                  ? "text-red-400 font-semibold"
                                  : "text-zinc-500"
                              }`}
                            >
                              {isCompleted ? scan.critical_count : "—"}
                            </td>
                            <td className="py-3 px-3.5 text-right whitespace-nowrap">
                              <div className="inline-flex items-center gap-1.5">
                                <Link
                                  href={`/scans/${scan.id}`}
                                  className="h-7 inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-black px-2.5 text-[11px] text-zinc-200 hover:border-zinc-600 hover:text-white transition"
                                >
                                  <span>Detail</span>
                                  <ArrowUpRight
                                    className="h-3 w-3"
                                    strokeWidth={1.5}
                                  />
                                </Link>
                                {isCompleted && (
                                  <Link
                                    href={`/reports/${scan.id}`}
                                    className="h-7 inline-flex items-center gap-1 rounded-md border border-zinc-800 bg-black px-2.5 text-[11px] text-zinc-300 hover:border-zinc-600 hover:text-white transition"
                                  >
                                    <FileText
                                      className="h-3 w-3"
                                      strokeWidth={1.5}
                                    />
                                    <span>Report</span>
                                  </Link>
                                )}
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {totalPages > 1 && (
                  <div className="flex items-center justify-between px-4 py-3 border-t border-zinc-800/80 text-xs text-zinc-400">
                    <span className="tabular-nums">
                      Page {currentPage} of {totalPages} ({filteredScans.length}{" "}
                      scans)
                    </span>
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={currentPage <= 1}
                        onClick={() => setPage((p) => Math.max(1, p - 1))}
                        className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-zinc-800 bg-black text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-40 transition"
                        aria-label="Previous page"
                      >
                        <ChevronLeft className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={currentPage >= totalPages}
                        onClick={() =>
                          setPage((p) => Math.min(totalPages, p + 1))
                        }
                        className="h-7 w-7 inline-flex items-center justify-center rounded-md border border-zinc-800 bg-black text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-40 transition"
                        aria-label="Next page"
                      >
                        <ChevronRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </section>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => !startingScan && setModalOpen(false)}
        title="Start Scan"
        description="Select a project to queue a new security analysis scan."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={startingScan}
              onClick={() => setModalOpen(false)}
              className="h-9 rounded-lg border border-zinc-800 bg-black px-4 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={startingScan || !selectedProjectId}
              onClick={handleStartScan}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-40 transition"
            >
              <Play className="h-3.5 w-3.5" strokeWidth={2} />
              <span>{startingScan ? "Starting..." : "Start Scan"}</span>
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {startError && (
            <div className="flex items-start gap-2 rounded-xl border border-red-900/80 bg-red-950/40 px-3 py-2.5 text-xs text-red-200">
              <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
              <span>{startError}</span>
            </div>
          )}

          {projects.length === 0 ? (
            <div className="rounded-xl border border-dashed border-zinc-800 bg-black px-4 py-6 text-center space-y-2">
              <p className="text-xs text-zinc-400">
                No projects available to scan yet.
              </p>
              <Link
                href="/projects"
                onClick={() => setModalOpen(false)}
                className="inline-block text-xs text-white underline underline-offset-4 hover:text-zinc-300"
              >
                Create a project in Projects
              </Link>
            </div>
          ) : (
            <>
              <div>
                <label
                  htmlFor="start-scan-project"
                  className="block text-xs text-zinc-300 mb-1.5"
                >
                  Select Project
                </label>
                <select
                  id="start-scan-project"
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              {selectedProject && (
                <div className="rounded-xl border border-zinc-800 bg-black p-3.5 text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-500">Project ID</span>
                    <span className="font-mono text-[11px] text-zinc-300 truncate">
                      {selectedProject.id}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-500">Status</span>
                    <span className="capitalize text-zinc-200">
                      {selectedProject.status || "active"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-zinc-500">Last Scan</span>
                    <span className="text-zinc-300 tabular-nums">
                      {selectedProject.last_scan_at
                        ? formatDateTime(selectedProject.last_scan_at)
                        : "Never"}
                    </span>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </Modal>
    </AppShell>
  );
}
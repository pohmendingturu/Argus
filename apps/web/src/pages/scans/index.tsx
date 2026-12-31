import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  ArrowRight,
  Check,
  Plus,
  RefreshCw,
  ScanLine,
  Search,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import AppShell from "@/components/layout/AppShell";
import Modal from "@/components/ui/Modal";

interface ProjectItem {
  id: string;
  name: string;
  status?: string;
}

interface ScanItem {
  id: string;
  project_id: string;
  status: string;
  duration_ms: number | null;
  error_message: string | null;
  created_at: string;
}

interface ScanWithProject extends ScanItem {
  project_name: string;
}

const STATUS_FILTERS = [
  { key: "all", label: "Semua" },
  { key: "completed", label: "Completed" },
  { key: "running", label: "Running" },
  { key: "queued", label: "Queued" },
  { key: "failed", label: "Failed" },
] as const;

function getStatusPill(status: string) {
  const s = status.toLowerCase();
  if (s === "completed") {
    return "bg-white text-black border border-white font-semibold";
  }
  if (s === "running") {
    return "bg-zinc-900 text-zinc-100 border border-zinc-500 font-medium";
  }
  return "bg-black text-zinc-400 border border-zinc-800";
}

function formatDuration(ms?: number | null) {
  if (!ms || ms <= 0) return "-";
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

export default function ScansPage() {
  const router = useRouter();
  const [projects, setProjects] = useState<ProjectItem[]>([]);
  const [scans, setScans] = useState<ScanWithProject[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Popup pilih proyek untuk New Scan
  const [pickerOpen, setPickerOpen] = useState(false);
  const [projectSearch, setProjectSearch] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState<string>("");

  async function loadAllScans() {
    setLoading(true);
    setError(null);
    try {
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

      const merged = perProject
        .flat()
        .sort(
          (a, b) =>
            new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
        );

      setScans(merged);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal memuat riwayat scan. Pastikan API backend berjalan."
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
    loadAllScans();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);

  function openProjectPicker() {
    setProjectSearch("");
    setSelectedProjectId((prev) =>
      prev && projects.some((p) => p.id === prev)
        ? prev
        : projects[0]?.id ?? ""
    );
    setPickerOpen(true);
  }

  function handleContinueToProject(projectId?: string) {
    const targetId = projectId || selectedProjectId;
    if (!targetId) return;
    setPickerOpen(false);
    router.push(`/projects/${targetId}`);
  }

  const filteredScans = scans.filter((scan) => {
    const matchStatus =
      statusFilter === "all" || scan.status.toLowerCase() === statusFilter;
    const q = search.trim().toLowerCase();
    const matchSearch =
      !q ||
      scan.id.toLowerCase().includes(q) ||
      scan.project_name.toLowerCase().includes(q);
    return matchStatus && matchSearch;
  });

  const filteredProjects = projects.filter((p) =>
    p.name.toLowerCase().includes(projectSearch.trim().toLowerCase())
  );

  return (
    <AppShell
      title="Scans"
      action={
        <button
          type="button"
          onClick={openProjectPicker}
          className="h-8 inline-flex items-center gap-1.5 rounded-full bg-white px-3.5 text-xs font-medium text-black hover:bg-zinc-200 transition"
        >
          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
          <span>New Scan</span>
        </button>
      }
    >
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-white">Scan History</h2>
            <p className="text-xs text-zinc-400 mt-1">
              Pantau status, durasi, dan riwayat analisis sandbox seluruh proyek.
            </p>
          </div>
          <button
            type="button"
            onClick={loadAllScans}
            disabled={loading}
            className="h-8 inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-zinc-950 px-3.5 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white disabled:opacity-50 transition self-start"
          >
            <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Filter & Search */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="inline-flex flex-wrap rounded-full border border-zinc-800 bg-zinc-950 p-1 self-start">
            {STATUS_FILTERS.map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setStatusFilter(tab.key)}
                className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                  statusFilter === tab.key
                    ? "bg-white text-black"
                    : "text-zinc-400 hover:text-white"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari proyek atau scan ID..."
            className="h-8 w-full sm:w-64 rounded-full border border-zinc-800 bg-zinc-950 px-4 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none transition"
          />
        </div>

        {error && (
          <div className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-xs text-zinc-200">
            {error}
          </div>
        )}

        {loading ? (
          <div className="h-48 rounded-2xl border border-zinc-800 bg-zinc-950 animate-pulse" />
        ) : filteredScans.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-10 text-center space-y-2">
            <ScanLine
              className="h-6 w-6 text-zinc-600 mx-auto"
              strokeWidth={1.5}
            />
            <p className="text-xs text-zinc-500">
              {statusFilter !== "all"
                ? "Tidak ada scan dengan status tersebut."
                : "Belum ada scan yang dijalankan."}
            </p>
            <button
              type="button"
              onClick={openProjectPicker}
              className="inline-block text-xs text-white underline underline-offset-4 hover:text-zinc-300 transition"
            >
              Pilih proyek untuk menjalankan scan
            </button>
          </div>
        ) : (
          <div className="rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-800 text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
                    <th className="px-5 py-3">Proyek / Scan ID</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3">Durasi</th>
                    <th className="px-5 py-3">Waktu</th>
                    <th className="px-5 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-800/80 text-xs">
                  {filteredScans.map((scan) => (
                    <tr
                      key={scan.id}
                      className="hover:bg-zinc-900/50 transition"
                    >
                      <td className="px-5 py-3.5">
                        <Link
                          href={`/projects/${scan.project_id}`}
                          className="font-medium text-white hover:underline underline-offset-4"
                        >
                          {scan.project_name}
                        </Link>
                        <div className="text-[11px] text-zinc-500 font-mono mt-0.5">
                          {scan.id}
                        </div>
                        {scan.error_message && (
                          <p className="text-[11px] text-zinc-400 mt-1">
                            {scan.error_message}
                          </p>
                        )}
                      </td>
                      <td className="px-5 py-3.5">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] uppercase tracking-wider ${getStatusPill(
                            scan.status
                          )}`}
                        >
                          {scan.status}
                        </span>
                      </td>
                      <td className="px-5 py-3.5 text-zinc-300 tabular-nums">
                        {formatDuration(scan.duration_ms)}
                      </td>
                      <td className="px-5 py-3.5 text-zinc-400 whitespace-nowrap tabular-nums">
                        {new Date(scan.created_at).toLocaleString("id-ID")}
                      </td>
                      <td className="px-5 py-3.5 text-right whitespace-nowrap space-x-2">
                        <Link
                          href={`/findings?scan_id=${scan.id}`}
                          className="h-7 inline-flex items-center rounded-full border border-zinc-800 bg-black px-3 text-[11px] text-zinc-300 hover:border-zinc-500 hover:text-white transition"
                        >
                          Findings
                        </Link>
                        <Link
                          href={`/reports?scan_id=${scan.id}`}
                          className="h-7 inline-flex items-center rounded-full bg-white px-3 text-[11px] font-medium text-black hover:bg-zinc-200 transition"
                        >
                          Report
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>

      {/* Popup Pilih Proyek untuk Scan */}
      <Modal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        title="Pilih proyek untuk scan"
        description="Pilih proyek yang ingin dibuka untuk mengunggah ZIP atau menjalankan analisis keamanan."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPickerOpen(false)}
              className="h-9 rounded-lg border border-zinc-800 bg-black px-4 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-white transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={!selectedProjectId}
              onClick={() => handleContinueToProject()}
              className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-40 transition"
            >
              <span>Buka proyek</span>
              <ArrowRight className="h-3.5 w-3.5" strokeWidth={2} />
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
              value={projectSearch}
              onChange={(e) => setProjectSearch(e.target.value)}
              placeholder="Cari nama proyek..."
              className="w-full h-9 rounded-lg border border-zinc-800 bg-black pl-9 pr-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none transition"
            />
          </div>

          <div className="max-h-72 overflow-y-auto space-y-1 pr-0.5">
            {filteredProjects.length === 0 ? (
              <div className="rounded-xl border border-dashed border-zinc-800 bg-black/50 px-4 py-8 text-center space-y-2">
                <p className="text-xs text-zinc-500">
                  {projects.length === 0
                    ? "Belum ada proyek yang dibuat."
                    : "Tidak ada proyek yang cocok dengan pencarian."}
                </p>
                {projects.length === 0 && (
                  <Link
                    href="/projects"
                    onClick={() => setPickerOpen(false)}
                    className="inline-block text-xs text-white underline underline-offset-4 hover:text-zinc-300"
                  >
                    Buka halaman Projects
                  </Link>
                )}
              </div>
            ) : (
              filteredProjects.map((project) => {
                const isSelected = project.id === selectedProjectId;
                return (
                  <button
                    key={project.id}
                    type="button"
                    onClick={() => setSelectedProjectId(project.id)}
                    onDoubleClick={() => handleContinueToProject(project.id)}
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
    </AppShell>
  );
}
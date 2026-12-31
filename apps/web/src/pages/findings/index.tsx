import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { ShieldAlert } from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import AppShell from "@/components/layout/AppShell";

interface FindingItem {
  id: string;
  rule_id?: string;
  title: string;
  severity: string;
  category: string;
  status: string;
  file: string;
  line: number | null;
  source?: string;
}

interface ProjectItem {
  id: string;
  name: string;
}

interface ScanItem {
  id: string;
  status: string;
  created_at: string;
}

function getSeverityPill(severity: string) {
  const s = severity.toLowerCase();
  if (s === "critical") {
    return "bg-white text-black border border-white font-semibold";
  }
  if (s === "high") {
    return "bg-zinc-900 text-zinc-100 border border-zinc-500 font-medium";
  }
  return "bg-black text-zinc-400 border border-zinc-800";
}

export default function FindingsPage() {
  const router = useRouter();
  const [scanId, setScanId] = useState("");
  const [findings, setFindings] = useState<FindingItem[]>([]);
  const [severityFilter, setSeverityFilter] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!router.isReady) return;
    if (!getToken()) {
      router.replace("/login");
      return;
    }

    async function load() {
      setLoading(true);
      setError(null);
      try {
        let activeScanId =
          typeof router.query.scan_id === "string" ? router.query.scan_id : "";

        // Jika scan_id belum dipilih, ambil scan completed terbaru
        if (!activeScanId) {
          const projData = await apiRequest<{ projects: ProjectItem[] }>(
            "/projects"
          );
          const scanLists = await Promise.all(
            (projData.projects ?? []).map(async (p) => {
              try {
                const s = await apiRequest<{ scans: ScanItem[] }>(
                  `/projects/${p.id}/scans`
                );
                return s.scans ?? [];
              } catch {
                return [];
              }
            })
          );
          const completed = scanLists
            .flat()
            .filter((s) => s.status.toLowerCase() === "completed")
            .sort(
              (a, b) =>
                new Date(b.created_at).getTime() -
                new Date(a.created_at).getTime()
            );
          if (completed.length > 0) {
            activeScanId = completed[0].id;
          }
        }

        setScanId(activeScanId);
        if (!activeScanId) {
          setFindings([]);
          return;
        }

        const data = await apiRequest<
          { findings?: FindingItem[] } | FindingItem[]
        >(`/scans/${activeScanId}/findings`);
        setFindings(Array.isArray(data) ? data : data.findings ?? []);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setError(
          err instanceof ApiError ? err.message : "Gagal memuat daftar temuan."
        );
      } finally {
        setLoading(false);
      }
    }

    load();
  }, [router]);

  const categories = Array.from(
    new Set(findings.map((f) => f.category).filter(Boolean))
  );

  const filtered = findings.filter((f) => {
    if (severityFilter && f.severity.toLowerCase() !== severityFilter) {
      return false;
    }
    if (categoryFilter && f.category !== categoryFilter) {
      return false;
    }
    if (statusFilter && f.status.toLowerCase() !== statusFilter) {
      return false;
    }
    const q = search.trim().toLowerCase();
    if (q) {
      const hay = `${f.title} ${f.file} ${f.rule_id ?? ""} ${
        f.source ?? ""
      }`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  return (
    <AppShell title="Findings">
      <div className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-semibold text-white">
              Finding Explorer
            </h2>
            <p className="text-xs text-zinc-400 mt-1">
              Temuan keamanan, secret, kualitas kode, dan dependensi dari hasil
              scan.
            </p>
          </div>
          {scanId && (
            <span className="text-[11px] font-mono text-zinc-500 border border-zinc-800 bg-zinc-950 rounded-full px-3 py-1 self-start">
              scan: {scanId.slice(0, 12)}...
            </span>
          )}
        </div>

        {/* Filter Bar */}
        <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari judul, file, atau rule ID..."
            className="h-9 rounded-full border border-zinc-800 bg-black px-4 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-zinc-500 focus:outline-none transition"
          />

          <select
            value={severityFilter}
            onChange={(e) => setSeverityFilter(e.target.value)}
            aria-label="Filter severity"
            className="h-9 rounded-full border border-zinc-800 bg-black px-3.5 text-xs text-zinc-200 focus:border-zinc-500 focus:outline-none transition"
          >
            <option value="">Semua Severity</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value)}
            aria-label="Filter kategori"
            className="h-9 rounded-full border border-zinc-800 bg-black px-3.5 text-xs text-zinc-200 focus:border-zinc-500 focus:outline-none transition"
          >
            <option value="">Semua Kategori</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter status"
            className="h-9 rounded-full border border-zinc-800 bg-black px-3.5 text-xs text-zinc-200 focus:border-zinc-500 focus:outline-none transition"
          >
            <option value="">Semua Status</option>
            <option value="open">Open</option>
            <option value="resolved">Resolved</option>
            <option value="ignored">Ignored</option>
          </select>
        </section>

        {error && (
          <div className="rounded-xl border border-zinc-700 bg-zinc-900 px-4 py-3 text-xs text-zinc-200">
            {error}
          </div>
        )}

        {loading ? (
          <div className="h-48 rounded-2xl border border-zinc-800 bg-zinc-950 animate-pulse" />
        ) : filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-10 text-center space-y-2">
            <ShieldAlert
              className="h-6 w-6 text-zinc-600 mx-auto"
              strokeWidth={1.5}
            />
            <p className="text-xs text-zinc-500">
              {scanId
                ? "Tidak ada temuan yang cocok dengan filter."
                : "Belum ada scan selesai yang memiliki temuan."}
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filtered.map((item) => (
              <Link
                key={item.id}
                href={`/findings/${item.id}`}
                className="block rounded-2xl border border-zinc-800 bg-zinc-950 px-5 py-4 hover:border-zinc-600 transition"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[10px] uppercase tracking-wider ${getSeverityPill(
                          item.severity
                        )}`}
                      >
                        {item.severity}
                      </span>
                      {item.rule_id && (
                        <span className="text-[11px] font-mono text-zinc-400">
                          {item.rule_id}
                        </span>
                      )}
                      {item.source && (
                        <span className="text-[11px] text-zinc-500">
                          · {item.source}
                        </span>
                      )}
                    </div>
                    <h3 className="text-sm font-medium text-white truncate">
                      {item.title}
                    </h3>
                    <p className="mt-0.5 text-xs font-mono text-zinc-500 truncate">
                      {item.file}
                      {item.line != null ? `:${item.line}` : ""}
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <span className="rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 text-[10px] text-zinc-300 capitalize">
                      {item.category}
                    </span>
                    <span className="rounded-full border border-zinc-800 bg-black px-2.5 py-0.5 text-[10px] text-zinc-400 capitalize">
                      {item.status}
                    </span>
                  </div>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
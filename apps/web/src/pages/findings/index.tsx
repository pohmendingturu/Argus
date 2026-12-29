import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import type { Finding, FindingSeverity, FindingStatus } from "@/types/finding";

const SEVERITY_BADGE: Record<FindingSeverity, string> = {
  critical: "border-red-800/80 bg-red-950/60 text-red-300",
  high: "border-orange-800/80 bg-orange-950/60 text-orange-300",
  medium: "border-amber-800/80 bg-amber-950/60 text-amber-300",
  low: "border-sky-800/80 bg-sky-950/60 text-sky-300",
};

const STATUS_LABEL: Record<FindingStatus, string> = {
  open: "Open",
  resolved: "Resolved",
  ignored: "Ignored",
};

export default function FindingsPage() {
  const router = useRouter();
  const scanIdParam =
    typeof router.query.scan_id === "string" ? router.query.scan_id : "";

  const [scanIdInput, setScanIdInput] = useState("");
  const [severity, setSeverity] = useState("");
  const [category, setCategory] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");

  const [findings, setFindings] = useState<Finding[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadFindings(targetScanId: string) {
    if (!targetScanId.trim()) {
      setFindings([]);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (severity) params.set("severity", severity);
      if (category) params.set("category", category);
      if (status) params.set("status", status);
      if (search.trim()) params.set("search", search.trim());

      const qs = params.toString();
      const path = `/scans/${encodeURIComponent(targetScanId.trim())}/findings${
        qs ? `?${qs}` : ""
      }`;

      const data = await apiRequest<{ findings: Finding[] }>(path);
      setFindings(data.findings);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(err instanceof ApiError ? err.message : "Gagal memuat temuan.");
      setFindings([]);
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
    if (scanIdParam) {
      setScanIdInput(scanIdParam);
      loadFindings(scanIdParam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, scanIdParam]);

  function handleFilterSubmit(e: FormEvent) {
    e.preventDefault();
    if (!scanIdInput.trim()) {
      setError("Masukkan Scan ID terlebih dahulu.");
      return;
    }
    router.replace(
      { pathname: "/findings", query: { scan_id: scanIdInput.trim() } },
      undefined,
      { shallow: true }
    );
    loadFindings(scanIdInput);
  }

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 p-6 md:p-8 max-w-6xl mx-auto">
      <div className="mb-6">
        <Link href="/dashboard" className="text-xs text-zinc-400 hover:text-zinc-200">
          ← Dashboard
        </Link>
        <h1 className="text-xl font-semibold mt-1">Finding Explorer</h1>
        <p className="text-sm text-zinc-400 mt-1">
          Telusuri dan filter seluruh temuan analisis berdasarkan severity, kategori, status, atau kata kunci.
        </p>
      </div>

      <form
        onSubmit={handleFilterSubmit}
        className="mb-6 rounded-lg border border-zinc-800 bg-zinc-900/50 p-4 space-y-3"
      >
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
          <input
            type="text"
            placeholder="Scan ID (UUID)"
            value={scanIdInput}
            onChange={(e) => setScanIdInput(e.target.value)}
            className="lg:col-span-2 rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
          />

          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            className="rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
          >
            <option value="">Semua Severity</option>
            <option value="critical">Critical</option>
            <option value="high">High</option>
            <option value="medium">Medium</option>
            <option value="low">Low</option>
          </select>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
          >
            <option value="">Semua Kategori</option>
            <option value="security">Security</option>
            <option value="secret">Secret</option>
            <option value="dependency">Dependency</option>
            <option value="quality">Quality</option>
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            className="rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
          >
            <option value="">Semua Status</option>
            <option value="open">Open</option>
            <option value="resolved">Resolved</option>
            <option value="ignored">Ignored</option>
          </select>
        </div>

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            placeholder="Cari judul, file, atau rule ID..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="flex-1 rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="rounded-md bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 transition"
          >
            {loading ? "Memuat..." : "Terapkan Filter"}
          </button>
        </div>
      </form>

      {error && (
        <div className="mb-4 rounded-md border border-red-900/60 bg-red-950/40 px-3 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      {!scanIdParam && !loading && findings.length === 0 ? (
        <div className="rounded-lg border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-400">
          Masukkan Scan ID untuk menampilkan daftar temuan dari hasil analisis.
        </div>
      ) : loading ? (
        <p className="text-sm text-zinc-400">Memuat daftar temuan...</p>
      ) : findings.length === 0 ? (
        <div className="rounded-lg border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-400">
          Tidak ada temuan yang cocok dengan filter saat ini.
        </div>
      ) : (
        <div className="space-y-3">
          {findings.map((finding) => (
            <div
              key={finding.id}
              className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1.5">
                  <span
                    className={`rounded border px-2 py-0.5 text-xs font-medium uppercase ${
                      SEVERITY_BADGE[finding.severity] ?? SEVERITY_BADGE.low
                    }`}
                  >
                    {finding.severity}
                  </span>
                  <span className="text-xs text-zinc-400 uppercase">
                    {finding.category}
                  </span>
                  <span className="text-xs text-zinc-500">
                    {finding.rule_id}
                  </span>
                </div>

                <Link
                  href={`/findings/${finding.id}`}
                  className="font-medium text-zinc-100 hover:text-emerald-400 transition block truncate"
                >
                  {finding.title}
                </Link>

                <p className="text-xs text-zinc-400 mt-1 truncate tabular-nums">
                  {finding.file}
                  {finding.line > 0 ? `:${finding.line}` : ""} · Source:{" "}
                  {finding.source}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <span className="rounded border border-zinc-700 px-2 py-1 text-xs text-zinc-300">
                  {STATUS_LABEL[finding.status] ?? finding.status}
                </span>
                <Link
                  href={`/findings/${finding.id}`}
                  className="rounded-md border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-800 transition"
                >
                  Detail
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
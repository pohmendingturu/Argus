import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import type { Finding, FindingSeverity, FindingStatus } from "@/types/finding";
import AppShell from "@/components/layout/AppShell";

const SEVERITY_BADGE: Record<FindingSeverity, string> = {
  critical: "border-red-900 bg-red-950/60 text-red-400",
  high: "border-orange-900 bg-orange-950/60 text-orange-400",
  medium: "border-amber-900 bg-amber-950/60 text-amber-400",
  low: "border-sky-900 bg-sky-950/60 text-sky-400",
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
    <AppShell title="Findings">
      <div className="space-y-6">
        <div>
          <h2 className="text-lg font-semibold text-white">Finding Explorer</h2>
          <p className="text-xs text-neutral-400 mt-1">
            Telusuri dan filter seluruh temuan analisis berdasarkan severity,
            kategori, status, atau kata kunci.
          </p>
        </div>

        <form
          onSubmit={handleFilterSubmit}
          className="rounded-lg border border-neutral-800 bg-[#0a0a0a] p-4 space-y-3"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3">
            <input
              type="text"
              placeholder="Scan ID (UUID)"
              value={scanIdInput}
              onChange={(e) => setScanIdInput(e.target.value)}
              className="lg:col-span-2 h-9 rounded-md border border-neutral-800 bg-black px-3 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-neutral-600 focus:outline-none"
            />

            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              className="h-9 rounded-md border border-neutral-800 bg-black px-3 text-xs text-neutral-100 focus:border-neutral-600 focus:outline-none"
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
              className="h-9 rounded-md border border-neutral-800 bg-black px-3 text-xs text-neutral-100 focus:border-neutral-600 focus:outline-none"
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
              className="h-9 rounded-md border border-neutral-800 bg-black px-3 text-xs text-neutral-100 focus:border-neutral-600 focus:outline-none"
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
              className="flex-1 h-9 rounded-md border border-neutral-800 bg-black px-3 text-xs text-neutral-100 placeholder:text-neutral-500 focus:border-neutral-600 focus:outline-none"
            />
            <button
              type="submit"
              disabled={loading}
              className="h-9 rounded-md bg-white px-4 text-xs font-medium text-black hover:bg-neutral-200 disabled:opacity-50 transition"
            >
              {loading ? "Memuat..." : "Terapkan Filter"}
            </button>
          </div>
        </form>

        {error && (
          <div className="rounded-md border border-red-900/70 bg-red-950/40 px-3 py-2 text-xs text-red-300">
            {error}
          </div>
        )}

        {!scanIdParam && !loading && findings.length === 0 ? (
          <div className="rounded-lg border border-dashed border-neutral-800 bg-[#0a0a0a] p-10 text-center text-xs text-neutral-500">
            Masukkan Scan ID untuk menampilkan daftar temuan dari hasil
            analisis.
          </div>
        ) : loading ? (
          <p className="text-xs text-neutral-500">Memuat daftar temuan...</p>
        ) : findings.length === 0 ? (
          <div className="rounded-lg border border-dashed border-neutral-800 bg-[#0a0a0a] p-10 text-center text-xs text-neutral-500">
            Tidak ada temuan yang cocok dengan filter saat ini.
          </div>
        ) : (
          <div className="rounded-lg border border-neutral-800 bg-[#0a0a0a] divide-y divide-neutral-800/80 overflow-hidden">
            {findings.map((finding) => (
              <div
                key={finding.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-neutral-900/40 transition"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 mb-1.5">
                    <span
                      className={`rounded border px-1.5 py-0.5 text-[10px] font-medium uppercase ${
                        SEVERITY_BADGE[finding.severity] ?? SEVERITY_BADGE.low
                      }`}
                    >
                      {finding.severity}
                    </span>
                    <span className="text-[11px] text-neutral-400 uppercase">
                      {finding.category}
                    </span>
                    <span className="text-[11px] text-neutral-500 font-mono">
                      {finding.rule_id}
                    </span>
                  </div>

                  <Link
                    href={`/findings/${finding.id}`}
                    className="text-sm font-medium text-neutral-100 hover:text-white transition block truncate"
                  >
                    {finding.title}
                  </Link>

                  <p className="text-xs text-neutral-500 mt-1 truncate font-mono tabular-nums">
                    {finding.file}
                    {finding.line > 0 ? `:${finding.line}` : ""} · Source:{" "}
                    {finding.source}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="rounded border border-neutral-800 bg-black px-2 py-1 text-[11px] text-neutral-300">
                    {STATUS_LABEL[finding.status] ?? finding.status}
                  </span>
                  <Link
                    href={`/findings/${finding.id}`}
                    className="rounded-md border border-neutral-800 bg-black px-3 py-1 text-xs text-neutral-200 hover:border-neutral-600 hover:text-white transition"
                  >
                    Detail
                  </Link>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
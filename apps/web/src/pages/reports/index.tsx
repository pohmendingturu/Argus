import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:8000/api/v1";

interface ReportPayload {
  scan: {
    scan_id: string;
    project_id: string;
    project_name: string;
    status: string;
    duration_ms: number | null;
    started_at: string | null;
    completed_at: string | null;
    created_at: string;
  };
  tools: {
    tool_name: string;
    tool_version: string | null;
    ruleset_version: string | null;
    status: string;
  }[];
  summary: {
    total_findings: number;
    critical_count: number;
    high_count: number;
    medium_count: number;
    low_count: number;
  };
  by_category: {
    category: string;
    count: number;
  }[];
}

export default function ReportsPage() {
  const router = useRouter();
  const scanIdParam =
    typeof router.query.scan_id === "string" ? router.query.scan_id : "";

  const [scanIdInput, setScanIdInput] = useState("");
  const [report, setReport] = useState<ReportPayload | null>(null);
  const [loading, setLoading] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function loadReport(targetScanId: string) {
    if (!targetScanId.trim()) {
      setReport(null);
      return;
    }

    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ report: ReportPayload }>(
        `/scans/${encodeURIComponent(targetScanId.trim())}/report`
      );
      setReport(data.report);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(err instanceof ApiError ? err.message : "Gagal memuat laporan.");
      setReport(null);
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
      loadReport(scanIdParam);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, scanIdParam]);

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!scanIdInput.trim()) {
      setError("Masukkan Scan ID terlebih dahulu.");
      return;
    }
    router.replace(
      { pathname: "/reports", query: { scan_id: scanIdInput.trim() } },
      undefined,
      { shallow: true }
    );
    loadReport(scanIdInput);
  }

  async function handleExportJson() {
    if (!report) return;
    setExporting(true);
    setError(null);
    try {
      const token = getToken();
      const response = await fetch(
        `${API_BASE_URL}/scans/${encodeURIComponent(
          report.scan.scan_id
        )}/report/export?format=json`,
        {
          headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        }
      );

      if (!response.ok) {
        throw new Error(`Gagal mengekspor laporan (${response.status})`);
      }

      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `argus-report-${report.scan.scan_id}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengekspor laporan JSON."
      );
    } finally {
      setExporting(false);
    }
  }

  function handleExportPdf() {
    if (!report) return;
    window.print();
  }

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 p-6 md:p-8 max-w-5xl mx-auto print:bg-white print:text-black print:p-0">
      <div className="mb-6 print:mb-4">
        <Link
          href="/dashboard"
          className="text-xs text-zinc-400 hover:text-zinc-200 print:hidden"
        >
          ← Dashboard
        </Link>
        <h1 className="text-xl font-semibold mt-1">Scan Reports</h1>
        <p className="text-sm text-zinc-400 mt-1 print:text-zinc-600">
          Ringkasan hasil analisis proyek, versi scanner, dan ekspor laporan JSON / PDF.
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="mb-6 rounded-lg border border-zinc-800 bg-zinc-900/50 p-4 flex flex-col sm:flex-row gap-3 print:hidden"
      >
        <input
          type="text"
          placeholder="Masukkan Scan ID (UUID)"
          value={scanIdInput}
          onChange={(e) => setScanIdInput(e.target.value)}
          className="flex-1 rounded-md border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 focus:border-emerald-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-md bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 transition"
        >
          {loading ? "Memuat..." : "Muat Laporan"}
        </button>
      </form>

      {error && (
        <div className="mb-4 rounded-md border border-red-900/60 bg-red-950/40 px-3 py-2 text-sm text-red-300 print:hidden">
          {error}
        </div>
      )}

      {!report && !loading && (
        <div className="rounded-lg border border-dashed border-zinc-800 p-8 text-center text-sm text-zinc-400 print:hidden">
          Masukkan Scan ID untuk melihat ringkasan laporan analisis.
        </div>
      )}

      {report && (
        <div className="space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 rounded-lg border border-zinc-800 bg-zinc-900/50 p-5 print:border-zinc-300 print:bg-white">
            <div>
              <h2 className="text-lg font-semibold text-zinc-100 print:text-black">
                {report.scan.project_name}
              </h2>
              <p className="text-xs text-zinc-400 mt-1 tabular-nums print:text-zinc-600">
                Scan ID: {report.scan.scan_id} · Status:{" "}
                <span className="capitalize text-zinc-200 print:text-black">
                  {report.scan.status}
                </span>
                {report.scan.duration_ms !== null
                  ? ` · Durasi: ${report.scan.duration_ms} ms`
                  : ""}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0 print:hidden">
              <Link
                href={`/findings?scan_id=${report.scan.scan_id}`}
                className="rounded-md border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-800 transition"
              >
                Lihat Findings
              </Link>
              <button
                type="button"
                onClick={handleExportPdf}
                className="rounded-md border border-zinc-700 px-3 py-1.5 text-sm text-zinc-200 hover:bg-zinc-800 transition"
              >
                Export PDF
              </button>
              <button
                type="button"
                disabled={exporting}
                onClick={handleExportJson}
                className="rounded-md bg-emerald-500 px-3 py-1.5 text-sm font-medium text-zinc-950 hover:bg-emerald-400 disabled:opacity-50 transition"
              >
                {exporting ? "Mengekspor..." : "Export JSON"}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
            {[
              { label: "Total", value: report.summary.total_findings },
              { label: "Critical", value: report.summary.critical_count },
              { label: "High", value: report.summary.high_count },
              { label: "Medium", value: report.summary.medium_count },
              { label: "Low", value: report.summary.low_count },
            ].map((item) => (
              <div
                key={item.label}
                className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-4 print:border-zinc-300 print:bg-white"
              >
                <p className="text-xs text-zinc-400 print:text-zinc-600">{item.label}</p>
                <p className="text-2xl font-semibold text-zinc-100 mt-1 tabular-nums print:text-black">
                  {item.value}
                </p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <section className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-5 print:border-zinc-300 print:bg-white">
              <h3 className="text-sm font-medium text-zinc-200 mb-3 print:text-black">
                Temuan per Kategori
              </h3>
              {report.by_category.length === 0 ? (
                <p className="text-sm text-zinc-400 print:text-zinc-600">Belum ada temuan.</p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {report.by_category.map((row) => (
                    <li
                      key={row.category}
                      className="flex items-center justify-between border-b border-zinc-800/70 pb-1.5 last:border-b-0 print:border-zinc-300"
                    >
                      <span className="capitalize text-zinc-300 print:text-black">
                        {row.category}
                      </span>
                      <span className="font-medium text-zinc-100 tabular-nums print:text-black">
                        {row.count}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-5 print:border-zinc-300 print:bg-white">
              <h3 className="text-sm font-medium text-zinc-200 mb-3 print:text-black">
                Scanner &amp; Versi Aturan
              </h3>
              {report.tools.length === 0 ? (
                <p className="text-sm text-zinc-400 print:text-zinc-600">
                  Belum ada metadata scanner yang tercatat.
                </p>
              ) : (
                <ul className="space-y-2 text-sm">
                  {report.tools.map((tool) => (
                    <li
                      key={tool.tool_name}
                      className="flex items-center justify-between border-b border-zinc-800/70 pb-1.5 last:border-b-0 print:border-zinc-300"
                    >
                      <div>
                        <p className="text-zinc-200 font-medium print:text-black">
                          {tool.tool_name}
                        </p>
                        <p className="text-xs text-zinc-500 print:text-zinc-600">
                          Version: {tool.tool_version ?? "-"} · Ruleset:{" "}
                          {tool.ruleset_version ?? "-"}
                        </p>
                      </div>
                      <span className="text-xs capitalize text-zinc-400 print:text-zinc-600">
                        {tool.status}
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </div>
      )}
    </main>
  );
}
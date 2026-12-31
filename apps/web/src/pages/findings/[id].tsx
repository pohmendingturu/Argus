import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Code2,
  FileCode2,
  Info,
  ShieldAlert,
  Wrench,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { getToken } from "@/lib/auth";
import AppShell from "@/components/layout/AppShell";
import type { Finding, FindingStatus } from "@/types/finding";

function severityBadgeClass(severity: string): string {
  switch (severity.toLowerCase()) {
    case "critical":
      return "border-red-900/80 bg-red-950/50 text-red-300 font-semibold";
    case "high":
      return "border-orange-900/80 bg-orange-950/50 text-orange-300 font-medium";
    case "medium":
      return "border-yellow-900/80 bg-yellow-950/50 text-yellow-300";
    case "low":
      return "border-emerald-900/80 bg-emerald-950/50 text-emerald-300";
    default:
      return "border-zinc-800 bg-zinc-900 text-zinc-300";
  }
}

function statusBadgeClass(status: string): string {
  switch (status.toLowerCase()) {
    case "open":
      return "border-zinc-700 bg-zinc-900 text-zinc-100";
    case "resolved":
      return "border-emerald-900/80 bg-emerald-950/40 text-emerald-300";
    case "ignored":
      return "border-zinc-800 bg-black text-zinc-500";
    default:
      return "border-zinc-800 bg-black text-zinc-400";
  }
}

function formatCategoryLabel(category: string): string {
  switch (category.toLowerCase()) {
    case "security":
      return "Security Analysis";
    case "quality":
    case "code_quality":
      return "Code Quality";
    case "secret":
    case "secrets":
      return "Secret Detection";
    case "dependency":
    case "dependencies":
      return "Dependency Analysis";
    default:
      return category;
  }
}

export default function FindingDetailPage() {
  const router = useRouter();
  const { id } = router.query;
  const [finding, setFinding] = useState<Finding | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!router.isReady || typeof id !== "string") return;
    if (!getToken()) {
      router.replace("/login");
      return;
    }

    async function loadFinding() {
      setLoading(true);
      setError(null);
      try {
        const data = await apiRequest<{ finding: Finding }>(`/findings/${id}`);
        setFinding(data.finding ?? null);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setError(
          err instanceof ApiError ? err.message : "Finding tidak ditemukan."
        );
      } finally {
        setLoading(false);
      }
    }

    loadFinding();
  }, [router.isReady, id, router]);

  async function handleStatusChange(nextStatus: FindingStatus) {
    if (!finding || finding.status.toLowerCase() === nextStatus) return;
    setUpdating(true);
    setMessage(null);
    setError(null);
    try {
      const data = await apiRequest<{ finding: Finding }>(
        `/findings/${finding.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      setFinding(data.finding ?? { ...finding, status: nextStatus });
      const label =
        nextStatus === "resolved"
          ? "Resolved"
          : nextStatus === "ignored"
          ? "Ignored"
          : "Open";
      setMessage(`Status temuan berhasil diperbarui menjadi "${label}".`);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setError(
        err instanceof ApiError
          ? err.message
          : "Gagal memperbarui status temuan."
      );
    } finally {
      setUpdating(false);
    }
  }

  return (
    <AppShell title="Finding Detail">
      <div className="space-y-6">
        {/* Back Link */}
        <Link
          href="/findings"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>Kembali ke Findings</span>
        </Link>

        {loading ? (
          <div className="space-y-4">
            <div className="h-32 rounded-2xl border border-zinc-800 bg-zinc-950 animate-pulse" />
            <div className="h-44 rounded-2xl border border-zinc-800 bg-zinc-950 animate-pulse" />
            <div className="h-36 rounded-2xl border border-zinc-800 bg-zinc-950 animate-pulse" />
          </div>
        ) : !finding ? (
          <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 p-12 text-center space-y-2">
            <ShieldAlert
              className="h-7 w-7 text-zinc-600 mx-auto"
              strokeWidth={1.5}
            />
            <p className="text-sm font-medium text-white">
              Finding tidak ditemukan
            </p>
            <p className="text-xs text-zinc-500">
              {error || "Data temuan tidak tersedia atau kamu tidak memiliki akses."}
            </p>
          </div>
        ) : (
          <div className="space-y-5">
            {error && (
              <div className="flex items-start gap-2.5 rounded-xl border border-red-900/80 bg-red-950/40 px-4 py-3 text-xs text-red-200">
                <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
                <span>{error}</span>
              </div>
            )}

            {message && (
              <div className="flex items-start gap-2.5 rounded-xl border border-emerald-900/80 bg-emerald-950/40 px-4 py-3 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400 mt-0.5" />
                <span>{message}</span>
              </div>
            )}

            {/* A. Finding Header */}
            <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6 space-y-4">
              <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
                <div className="space-y-2.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span
                      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-wider ${severityBadgeClass(
                        finding.severity
                      )}`}
                    >
                      <ShieldAlert className="h-3 w-3" strokeWidth={1.75} />
                      {finding.severity}
                    </span>
                    <span className="rounded-full border border-zinc-800 bg-black px-2.5 py-0.5 text-[10px] text-zinc-300">
                      {formatCategoryLabel(finding.category)}
                    </span>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-[10px] uppercase tracking-wider ${statusBadgeClass(
                        finding.status
                      )}`}
                    >
                      {finding.status}
                    </span>
                    <span className="rounded border border-zinc-800 bg-black px-2 py-0.5 text-[10px] font-mono text-zinc-400">
                      {finding.rule_id}
                    </span>
                  </div>
                  <h2 className="text-xl font-semibold tracking-tight text-white">
                    {finding.title}
                  </h2>
                </div>

                {/* F. Status Management */}
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    disabled={updating || finding.status === "resolved"}
                    onClick={() => handleStatusChange("resolved")}
                    className={`h-9 rounded-lg px-3.5 text-xs font-medium transition ${
                      finding.status === "resolved"
                        ? "border border-emerald-900/80 bg-emerald-950/40 text-emerald-300 cursor-default"
                        : "bg-white text-black hover:bg-zinc-200 disabled:opacity-50"
                    }`}
                  >
                    Mark as Resolved
                  </button>
                  <button
                    type="button"
                    disabled={updating || finding.status === "ignored"}
                    onClick={() => handleStatusChange("ignored")}
                    className={`h-9 rounded-lg border px-3.5 text-xs font-medium transition ${
                      finding.status === "ignored"
                        ? "border-zinc-700 bg-zinc-900 text-zinc-400 cursor-default"
                        : "border-zinc-700 bg-zinc-900 text-zinc-200 hover:border-zinc-500 hover:text-white disabled:opacity-50"
                    }`}
                  >
                    Mark as Ignored
                  </button>
                  {finding.status !== "open" && (
                    <button
                      type="button"
                      disabled={updating}
                      onClick={() => handleStatusChange("open")}
                      className="h-9 rounded-lg border border-zinc-700 bg-black px-3.5 text-xs font-medium text-zinc-200 hover:border-zinc-500 hover:text-white disabled:opacity-50 transition"
                    >
                      Reopen Finding
                    </button>
                  )}
                </div>
              </div>

              {/* B. Project & Location */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4 border-t border-zinc-800/80 text-xs">
                <div>
                  <p className="text-[11px] text-zinc-500">Project Name</p>
                  <p className="mt-0.5 text-zinc-100 font-medium">
                    {finding.project_name || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-500">Project ID</p>
                  <p className="mt-0.5 font-mono text-[11px] text-zinc-400 truncate">
                    {finding.project_id || "—"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-500">Scanner Source</p>
                  <p className="mt-0.5 text-zinc-200 font-mono text-[11px]">
                    {finding.source}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] text-zinc-500">File Location</p>
                  <p className="mt-0.5 inline-flex items-center gap-1.5 font-mono text-[11px] text-white">
                    <FileCode2
                      className="h-3.5 w-3.5 text-zinc-400 shrink-0"
                      strokeWidth={1.5}
                    />
                    <span className="truncate">
                      {finding.file}
                      {finding.line != null ? `:${finding.line}` : ""}
                    </span>
                  </p>
                </div>
              </div>
            </section>

            {/* C. Description & E. Recommendation */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6 space-y-2.5">
                <div className="flex items-center gap-2 pb-2 border-b border-zinc-800/80">
                  <Info
                    className="h-4 w-4 text-zinc-300"
                    strokeWidth={1.5}
                  />
                  <h3 className="text-sm font-semibold text-white">
                    Description
                  </h3>
                </div>
                <p className="text-xs leading-relaxed text-zinc-300">
                  {finding.description}
                </p>
              </section>

              <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6 space-y-2.5">
                <div className="flex items-center gap-2 pb-2 border-b border-zinc-800/80">
                  <Wrench
                    className="h-4 w-4 text-emerald-400"
                    strokeWidth={1.5}
                  />
                  <h3 className="text-sm font-semibold text-white">
                    Recommendation
                  </h3>
                </div>
                <p className="text-xs leading-relaxed text-zinc-300">
                  {finding.recommendation}
                </p>
              </section>
            </div>

            {/* D. Evidence */}
            <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6 space-y-3">
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-zinc-800/80">
                <div className="flex items-center gap-2">
                  <Code2
                    className="h-4 w-4 text-zinc-300"
                    strokeWidth={1.5}
                  />
                  <h3 className="text-sm font-semibold text-white">
                    Evidence (Masked)
                  </h3>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full border border-emerald-900/80 bg-emerald-950/40 px-2.5 py-0.5 text-[10px] text-emerald-300">
                  <CheckCircle2 className="h-3 w-3" strokeWidth={1.5} />
                  <span>Secret Disamarkan</span>
                </span>
              </div>

              {finding.evidence_masked ? (
                <pre className="rounded-xl border border-zinc-800 bg-black p-4 text-xs font-mono text-zinc-200 overflow-x-auto leading-relaxed">
                  {finding.evidence_masked}
                </pre>
              ) : (
                <p className="text-xs text-zinc-500 py-2">
                  Bukti kode tidak disediakan oleh scanner untuk temuan ini.
                </p>
              )}
            </section>
          </div>
        )}
      </div>
    </AppShell>
  );
}
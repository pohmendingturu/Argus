import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import {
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

interface FindingDetail {
  id: string;
  scan_id: string;
  project_name?: string;
  rule_id: string;
  category: string;
  severity: string;
  title: string;
  description: string;
  recommendation: string;
  file: string;
  line: number | null;
  evidence_masked?: string | null;
  source: string;
  status: string;
}

function getSeverityBadge(severity: string) {
  switch (severity.toLowerCase()) {
    case "critical":
      return "border-[#F16D78]/40 bg-[#F16D78]/10 text-[#F16D78]";
    case "high":
      return "border-[#F0B45B]/40 bg-[#F0B45B]/10 text-[#F0B45B]";
    case "medium":
      return "border-[#56B9E9]/40 bg-[#56B9E9]/10 text-[#56B9E9]";
    case "low":
      return "border-[#38C995]/40 bg-[#38C995]/10 text-[#38C995]";
    default:
      return "border-[#293241] bg-[#0B0E13] text-[#8B96A8]";
  }
}

export default function FindingDetailPage() {
  const router = useRouter();
  const { id } = router.query;
  const [finding, setFinding] = useState<FindingDetail | null>(null);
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
        const data = await apiRequest<{ finding: FindingDetail }>(
          `/findings/${id}`
        );
        setFinding(data.finding);
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
          return;
        }
        setError(
          err instanceof ApiError ? err.message : "Temuan tidak ditemukan."
        );
      } finally {
        setLoading(false);
      }
    }

    loadFinding();
  }, [router.isReady, id, router]);

  async function handleStatusChange(nextStatus: "open" | "resolved" | "ignored") {
    if (!finding || finding.status === nextStatus) return;
    setUpdating(true);
    setMessage(null);
    setError(null);
    try {
      const data = await apiRequest<{ finding: FindingDetail }>(
        `/findings/${finding.id}/status`,
        {
          method: "PATCH",
          body: JSON.stringify({ status: nextStatus }),
        }
      );
      setFinding(data.finding ?? { ...finding, status: nextStatus });
      setMessage(`Status temuan diperbarui menjadi "${nextStatus}".`);
    } catch (err) {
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
    <AppShell
      title="Finding Detail"
      action={
        <Link
          href="/findings"
          className="h-8 inline-flex items-center gap-1.5 rounded-md border border-[#293241] bg-[#141923] px-3 text-xs text-[#E8EDF5] hover:border-[#56B9E9]/60 transition"
        >
          <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.5} />
          <span>Back</span>
        </Link>
      }
    >
      {loading ? (
        <div className="space-y-4">
          <div className="h-28 rounded-[10px] border border-[#293241] bg-[#141923] animate-pulse" />
          <div className="h-44 rounded-[10px] border border-[#293241] bg-[#141923] animate-pulse" />
        </div>
      ) : (
        <div className="space-y-5">
          {error && (
            <div className="rounded-md border border-[#F16D78]/40 bg-[#F16D78]/10 px-3 py-2 text-xs text-[#F16D78]">
              {error}
            </div>
          )}

          {message && (
            <div className="rounded-md border border-[#38C995]/40 bg-[#38C995]/10 px-3 py-2 text-xs text-[#38C995]">
              {message}
            </div>
          )}

          {finding && (
            <>
              <section className="rounded-[10px] border border-[#293241] bg-[#141923] p-5 sm:p-6 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-2 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[10px] font-medium uppercase ${getSeverityBadge(
                          finding.severity
                        )}`}
                      >
                        <ShieldAlert className="h-3 w-3" strokeWidth={1.75} />
                        {finding.severity}
                      </span>
                      <span className="rounded border border-[#293241] bg-[#0B0E13] px-2 py-0.5 text-[10px] font-mono text-[#8B96A8]">
                        {finding.rule_id}
                      </span>
                      <span className="rounded border border-[#293241] bg-[#0B0E13] px-2 py-0.5 text-[10px] text-[#8B96A8] capitalize">
                        {finding.category}
                      </span>
                      <span className="rounded border border-[#293241] bg-[#0B0E13] px-2 py-0.5 text-[10px] text-[#56B9E9]">
                        {finding.source}
                      </span>
                    </div>
                    <h2 className="text-xl font-semibold tracking-tight text-[#E8EDF5]">
                      {finding.title}
                    </h2>
                  </div>

                  {/* Status Controls */}
                  <div className="flex items-center gap-1.5 rounded-md border border-[#293241] bg-[#0B0E13] p-1 shrink-0">
                    {(["open", "resolved", "ignored"] as const).map((status) => {
                      const isActive = finding.status?.toLowerCase() === status;
                      return (
                        <button
                          key={status}
                          type="button"
                          disabled={updating}
                          onClick={() => handleStatusChange(status)}
                          className={`rounded px-2.5 py-1 text-xs font-medium capitalize transition ${
                            isActive
                              ? status === "resolved"
                                ? "bg-[#38C995] text-[#0B0E13]"
                                : status === "open"
                                  ? "bg-[#F0B45B] text-[#0B0E13]"
                                  : "bg-[#1B2230] text-[#E8EDF5]"
                              : "text-[#8B96A8] hover:text-[#E8EDF5]"
                          }`}
                        >
                          {status}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-4 pt-3 border-t border-[#293241] text-xs text-[#8B96A8]">
                  <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-[#E8EDF5]">
                    <FileCode2
                      className="h-3.5 w-3.5 text-[#56B9E9]"
                      strokeWidth={1.5}
                    />
                    <span>
                      {finding.file}
                      {finding.line != null ? `:${finding.line}` : ""}
                    </span>
                  </div>
                  {finding.project_name && (
                    <span>Project: {finding.project_name}</span>
                  )}
                </div>
              </section>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <section className="rounded-[10px] border border-[#293241] bg-[#141923] p-5 space-y-2">
                  <div className="flex items-center gap-2">
                    <Info
                      className="h-4 w-4 text-[#68A8F5]"
                      strokeWidth={1.5}
                    />
                    <h3 className="text-sm font-medium text-[#E8EDF5]">
                      Deskripsi & Dampak Potensial
                    </h3>
                  </div>
                  <p className="text-xs leading-relaxed text-[#8B96A8]">
                    {finding.description}
                  </p>
                </section>

                <section className="rounded-[10px] border border-[#293241] bg-[#141923] p-5 space-y-2">
                  <div className="flex items-center gap-2">
                    <Wrench
                      className="h-4 w-4 text-[#38C995]"
                      strokeWidth={1.5}
                    />
                    <h3 className="text-sm font-medium text-[#E8EDF5]">
                      Rekomendasi Perbaikan
                    </h3>
                  </div>
                  <p className="text-xs leading-relaxed text-[#8B96A8]">
                    {finding.recommendation}
                  </p>
                </section>
              </div>

              <section className="rounded-[10px] border border-[#293241] bg-[#141923] p-5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Code2
                      className="h-4 w-4 text-[#8B7CF6]"
                      strokeWidth={1.5}
                    />
                    <h3 className="text-sm font-medium text-[#E8EDF5]">
                      Bukti Kode (Disensor untuk Keamanan)
                    </h3>
                  </div>
                  <span className="inline-flex items-center gap-1 text-[10px] text-[#38C995]">
                    <CheckCircle2 className="h-3 w-3" strokeWidth={1.5} />
                    <span>Masked</span>
                  </span>
                </div>

                {finding.evidence_masked ? (
                  <pre className="rounded-md border border-[#293241] bg-[#0B0E13] p-4 text-xs font-mono text-[#E8EDF5] overflow-x-auto leading-relaxed">
                    {finding.evidence_masked}
                  </pre>
                ) : (
                  <p className="text-xs text-[#8B96A8]">
                    Tidak ada potongan kode yang disimpan untuk temuan ini.
                  </p>
                )}
              </section>
            </>
          )}
        </div>
      )}
    </AppShell>
  );
}
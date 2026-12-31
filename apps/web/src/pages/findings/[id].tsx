import { useEffect, useState } from "react";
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

export default function FindingDetailPage() {
  const router = useRouter();
  const { id } = router.query;

  const [finding, setFinding] = useState<Finding | null>(null);
  const [loading, setLoading] = useState(true);
  const [updating, setUpdating] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function loadFinding(findingId: string) {
    try {
      const data = await apiRequest<{ finding: Finding }>(
        `/findings/${findingId}`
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

  useEffect(() => {
    if (!router.isReady || typeof id !== "string") return;
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    loadFinding(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady, id]);

  async function handleStatusChange(nextStatus: FindingStatus) {
    if (!finding || finding.status === nextStatus) return;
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
      setFinding(data.finding);
      setMessage(`Status diperbarui menjadi "${nextStatus}".`);
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Gagal memperbarui status."
      );
    } finally {
      setUpdating(false);
    }
  }

  return (
    <AppShell
      title={finding ? finding.rule_id : "Finding Detail"}
      action={
        <Link
          href={
            finding ? `/findings?scan_id=${finding.scan_id}` : "/findings"
          }
          className="h-8 inline-flex items-center rounded-md border border-neutral-800 bg-[#0a0a0a] px-3 text-xs text-neutral-300 hover:border-neutral-600 hover:text-white transition"
        >
          ← Back
        </Link>
      }
    >
      {loading ? (
        <p className="text-xs text-neutral-500">Memuat detail temuan...</p>
      ) : (
        <div className="max-w-4xl space-y-5">
          {error && (
            <div className="rounded-md border border-red-900/70 bg-red-950/40 px-3 py-2 text-xs text-red-300">
              {error}
            </div>
          )}

          {message && (
            <div className="rounded-md border border-emerald-900/70 bg-emerald-950/40 px-3 py-2 text-xs text-emerald-300">
              {message}
            </div>
          )}

          {finding && (
            <>
              <div className="rounded-lg border border-neutral-800 bg-[#0a0a0a] p-5">
                <div className="flex flex-wrap items-center gap-2 mb-3">
                  <span
                    className={`rounded border px-2 py-0.5 text-[10px] font-medium uppercase ${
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
                <h2 className="text-xl font-semibold text-white">
                  {finding.title}
                </h2>
                <p className="text-xs text-neutral-400 mt-1.5 font-mono tabular-nums">
                  {finding.file}
                  {finding.line > 0 ? `:${finding.line}` : ""} · Scanner:{" "}
                  {finding.source}
                </p>
              </div>

              <section className="rounded-lg border border-neutral-800 bg-[#0a0a0a] p-5">
                <h3 className="text-xs font-medium uppercase tracking-wider text-neutral-500 mb-2">
                  Deskripsi
                </h3>
                <p className="text-sm text-neutral-200 leading-relaxed whitespace-pre-wrap">
                  {finding.description || "Tidak ada deskripsi tambahan."}
                </p>
              </section>

              {finding.evidence_masked && (
                <section className="rounded-lg border border-neutral-800 bg-[#0a0a0a] p-5">
                  <h3 className="text-xs font-medium uppercase tracking-wider text-neutral-500 mb-2">
                    Bukti (Disamarkan)
                  </h3>
                  <pre className="rounded-md bg-black border border-neutral-800 p-3 text-xs text-neutral-300 font-mono overflow-x-auto">
                    {finding.evidence_masked}
                  </pre>
                </section>
              )}

              <section className="rounded-lg border border-neutral-800 bg-[#0a0a0a] p-5">
                <h3 className="text-xs font-medium uppercase tracking-wider text-neutral-500 mb-2">
                  Rekomendasi Perbaikan
                </h3>
                <p className="text-sm text-neutral-200 leading-relaxed whitespace-pre-wrap">
                  {finding.recommendation ||
                    "Tinjau kode pada lokasi yang ditandai."}
                </p>
              </section>

              <section className="rounded-lg border border-neutral-800 bg-[#0a0a0a] p-5">
                <h3 className="text-xs font-medium uppercase tracking-wider text-neutral-500 mb-3">
                  Status Temuan
                </h3>
                <div className="flex flex-wrap gap-2">
                  {(["open", "resolved", "ignored"] as FindingStatus[]).map(
                    (st) => (
                      <button
                        key={st}
                        type="button"
                        disabled={updating}
                        onClick={() => handleStatusChange(st)}
                        className={`h-8 rounded-md border px-3 text-xs font-medium capitalize transition disabled:opacity-50 ${
                          finding.status === st
                            ? "border-white bg-white text-black"
                            : "border-neutral-800 bg-black text-neutral-300 hover:border-neutral-600 hover:text-white"
                        }`}
                      >
                        {st}
                      </button>
                    )
                  )}
                </div>
              </section>
            </>
          )}
        </div>
      )}
    </AppShell>
  );
}
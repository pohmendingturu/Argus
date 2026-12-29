import { useEffect, useState } from "react";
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

  if (loading) {
    return (
      <main className="min-h-screen bg-zinc-950 text-zinc-400 p-8 text-sm">
        Memuat detail temuan...
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-zinc-950 text-zinc-100 p-6 md:p-8 max-w-4xl mx-auto">
      <Link
        href={
          finding ? `/findings?scan_id=${finding.scan_id}` : "/findings"
        }
        className="text-xs text-zinc-400 hover:text-zinc-200"
      >
        ← Kembali ke Finding Explorer
      </Link>

      {error && (
        <div className="mt-4 rounded-md border border-red-900/60 bg-red-950/40 px-3 py-2 text-sm text-red-300">
          {error}
        </div>
      )}

      {message && (
        <div className="mt-4 rounded-md border border-emerald-900/60 bg-emerald-950/40 px-3 py-2 text-sm text-emerald-300">
          {message}
        </div>
      )}

      {finding && (
        <div className="mt-4 space-y-6">
          <div>
            <div className="flex flex-wrap items-center gap-2 mb-2">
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
              <span className="text-xs text-zinc-500">{finding.rule_id}</span>
            </div>
            <h1 className="text-2xl font-semibold text-zinc-100">
              {finding.title}
            </h1>
            <p className="text-sm text-zinc-400 mt-1 tabular-nums">
              {finding.file}
              {finding.line > 0 ? `:${finding.line}` : ""} · Scanner:{" "}
              {finding.source}
            </p>
          </div>

          <section className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-5">
            <h2 className="text-sm font-medium text-zinc-200 mb-2">
              Deskripsi
            </h2>
            <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-wrap">
              {finding.description || "Tidak ada deskripsi tambahan."}
            </p>
          </section>

          {finding.evidence_masked && (
            <section className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-5">
              <h2 className="text-sm font-medium text-zinc-200 mb-2">
                Bukti (Disamarkan)
              </h2>
              <pre className="rounded-md bg-zinc-950 border border-zinc-800 p-3 text-xs text-zinc-300 overflow-x-auto">
                {finding.evidence_masked}
              </pre>
            </section>
          )}

          <section className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-5">
            <h2 className="text-sm font-medium text-zinc-200 mb-2">
              Rekomendasi Perbaikan
            </h2>
            <p className="text-sm text-zinc-300 leading-relaxed whitespace-pre-wrap">
              {finding.recommendation || "Tinjau kode pada lokasi yang ditandai."}
            </p>
          </section>

          <section className="rounded-lg border border-zinc-800 bg-zinc-900/50 p-5">
            <h2 className="text-sm font-medium text-zinc-200 mb-3">
              Status Temuan
            </h2>
            <div className="flex flex-wrap gap-2">
              {(["open", "resolved", "ignored"] as FindingStatus[]).map(
                (st) => (
                  <button
                    key={st}
                    type="button"
                    disabled={updating}
                    onClick={() => handleStatusChange(st)}
                    className={`rounded-md border px-3 py-1.5 text-sm capitalize transition disabled:opacity-50 ${
                      finding.status === st
                        ? "border-emerald-500 bg-emerald-500/20 text-emerald-300"
                        : "border-zinc-700 text-zinc-300 hover:bg-zinc-800"
                    }`}
                  >
                    {st}
                  </button>
                )
              )}
            </div>
          </section>
        </div>
      )}
    </main>
  );
}
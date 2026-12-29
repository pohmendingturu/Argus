import Link from "next/link";

export default function HomePage() {
  return (
    <main className="min-h-screen flex flex-col items-center justify-center px-6">
      <div className="max-w-md w-full border border-zinc-800 bg-zinc-900/60 p-8 rounded-lg">
        <p className="text-xs uppercase tracking-widest text-emerald-400 mb-2">
          Argus Free Edition
        </p>
        <h1 className="text-2xl font-semibold text-zinc-100 mb-3">
          Software Intelligence &amp; Security
        </h1>
        <p className="text-sm text-zinc-400 mb-6 leading-relaxed">
          Periksa kualitas source code, potensi kerentanan keamanan, secret,
          dependensi, dan struktur proyek dalam satu dashboard.
        </p>
        <div className="flex gap-3">
          <Link
            href="/login"
            className="flex-1 text-center rounded-md bg-emerald-500 px-4 py-2 text-sm font-medium text-zinc-950 hover:bg-emerald-400 transition"
          >
            Masuk
          </Link>
          <Link
            href="/register"
            className="flex-1 text-center rounded-md border border-zinc-700 px-4 py-2 text-sm font-medium text-zinc-200 hover:bg-zinc-800 transition"
          >
            Daftar
          </Link>
        </div>
      </div>
    </main>
  );
}
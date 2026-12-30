import { useState, type MouseEvent } from "react";
import Head from "next/head";
import Link from "next/link";
import { useRouter } from "next/router";
import AnimatedContent from "@/components/ui/AnimatedContent";
import Dither from "@/components/ui/Dither";
import SpecularButton from "@/components/ui/SpecularButton";
import PixelCard from "@/components/ui/PixelCard";
import SpotlightCard from "@/components/ui/SpotlightCard";
import ShinyText from "@/components/ui/ShinyText";
import MagicBento, { type MagicBentoItem } from "@/components/ui/MagicBento";
import LogoLoop, { type LogoItem } from "@/components/ui/LogoLoop";

const FAQS = [
  {
    q: "Apakah Argus Free benar-benar gratis?",
    a: "Ya. Argus Free Edition dirancang gratis untuk developer individu, mahasiswa teknologi, dan freelancer untuk menganalisis kualitas kode, keamanan, secret, dan dependensi proyek.",
  },
  {
    q: "Bahasa dan file dependensi apa saja yang didukung?",
    a: "Argus mendukung berbagai manifest seperti package.json, package-lock.json, pnpm-lock.yaml, yarn.lock, composer.json, requirements.txt, pyproject.toml, Cargo.toml, dan Cargo.lock.",
  },
  {
    q: "Apakah source code saya aman saat diunggah?",
    a: "Setiap arsip ZIP diproses di dalam lingkungan terisolasi (sandbox) dengan batas ukuran dan waktu eksekusi. Secret yang terdeteksi juga disamarkan sehingga tidak pernah ditampilkan sebagai teks utuh.",
  },
  {
    q: "Scanner apa yang digunakan oleh Argus?",
    a: "Argus mengintegrasikan Semgrep untuk analisis statis dan pola keamanan, Gitleaks untuk deteksi secret, serta OSV-Scanner untuk memeriksa kerentanan dependensi dalam satu laporan terpadu.",
  },
];

const BENTO_ITEMS: MagicBentoItem[] = [
  {
    label: "Analysis",
    title: "Code Quality",
    description:
      "Deteksi code smell, duplicate code, dan pola bug potensial secara otomatis.",
    visual: "analytics",
  },
  {
    label: "Overview",
    title: "Unified Dashboard",
    description:
      "Pantau total proyek, scan, dan ringkasan severity dalam satu tempat.",
    visual: "dashboard",
  },
  {
    label: "Inspection",
    title: "Project Structure & Findings",
    description:
      "Deteksi otomatis bahasa, framework, struktur folder, serta eksplorasi temuan lengkap dengan status Open, Resolved, dan Ignored.",
    visual: "collaboration",
    colSpan: 2,
    rowSpan: 2,
  },
  {
    label: "Pipeline",
    title: "Automated Sandbox Scan",
    description:
      "Upload ZIP → isolasi Docker → Semgrep, Gitleaks, dan OSV-Scanner berjalan berurutan lalu dinormalisasi otomatis.",
    visual: "automation",
    colSpan: 2,
    rowSpan: 2,
  },
  {
    label: "Scanners",
    title: "Multi-Tool Integration",
    description:
      "Menggabungkan Semgrep, Gitleaks, dan OSV-Scanner dalam satu laporan.",
    visual: "integration",
  },
  {
    label: "Protection",
    title: "Secret Masking & Auth",
    description:
      "API key, token, dan kredensial sensitif otomatis disamarkan di laporan.",
    visual: "security",
  },
];

const MANIFEST_LOGOS: LogoItem[] = [
  "package.json",
  "package-lock.json",
  "pnpm-lock.yaml",
  "yarn.lock",
  "composer.json",
  "composer.lock",
  "requirements.txt",
  "poetry.lock",
  "pyproject.toml",
  "Cargo.toml",
  "Cargo.lock",
].map((file) => ({
  node: (
    <span className="inline-flex items-center rounded-xl border border-zinc-800 bg-zinc-950 px-5 py-2.5 font-mono text-xs sm:text-sm text-zinc-300 shadow-sm transition-colors hover:border-zinc-500 hover:text-white">
      {file}
    </span>
  ),
  title: file,
}));

export default function LandingPage() {
  const router = useRouter();
  const [openFaq, setOpenFaq] = useState<number | null>(0);

  const handleSmoothScroll = (
    e: MouseEvent<HTMLAnchorElement>,
    targetId: string
  ) => {
    e.preventDefault();
    const target = document.getElementById(targetId);
    if (!target) return;

    const navbarOffset = 64; // tinggi header h-16
    const startY = window.scrollY;
    const endY =
      target.getBoundingClientRect().top + window.scrollY - navbarOffset;
    const distance = endY - startY;
    const duration = 850;
    let startTime: number | null = null;

    const easeInOutCubic = (t: number) =>
      t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;

    const step = (currentTime: number) => {
      if (startTime === null) startTime = currentTime;
      const elapsed = currentTime - startTime;
      const progress = Math.min(elapsed / duration, 1);

      window.scrollTo(0, startY + distance * easeInOutCubic(progress));

      if (progress < 1) {
        requestAnimationFrame(step);
      } else {
        window.history.replaceState(null, "", `#${targetId}`);
      }
    };

    requestAnimationFrame(step);
  };

  return (
    <>
      <Head>
        <title>Argus — Software Intelligence & Security Platform</title>
        <meta
          name="description"
          content="Periksa kualitas source code, potensi kerentanan keamanan, secret, dependensi, dan struktur proyek dalam satu dashboard."
        />
        <link rel="icon" type="image/svg+xml" href="/favicon.svg" />
        <meta
          property="og:title"
          content="Argus — Software Intelligence & Security Platform"
        />
        <meta
          property="og:description"
          content="Understand. Analyze. Improve. Protect. Analisis kualitas kode, keamanan, secret, dan dependensi dalam satu dashboard."
        />
        <meta property="og:type" content="website" />
        <meta property="og:image" content="/sharedlink.png" />
        <meta name="twitter:card" content="summary_large_image" />
        <meta
          name="twitter:title"
          content="Argus — Software Intelligence & Security Platform"
        />
        <meta
          name="twitter:description"
          content="Understand. Analyze. Improve. Protect."
        />
        <meta name="twitter:image" content="/sharedlink.png" />
      </Head>

      <div className="min-h-screen bg-black text-white selection:bg-white selection:text-black">
        {/* NAVBAR */}
        <header className="sticky top-0 z-50 border-b border-zinc-200/80 bg-white/85 backdrop-blur-md text-zinc-950">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 sm:px-6 h-16">
            <Link
              href="/"
              className="flex items-center gap-2.5 font-semibold tracking-tight"
            >
              <img
                src="/logo.svg"
                alt="Argus Logo"
                className="h-7 w-7 object-contain"
              />
              <span className="text-base">Argus</span>
            </Link>

            <nav className="hidden md:flex items-center gap-7 text-sm text-zinc-600">
              <a
                href="#fitur"
                onClick={(e) => handleSmoothScroll(e, "fitur")}
                className="hover:text-zinc-950 transition"
              >
                Fitur
              </a>
              <a
                href="#cara-kerja"
                onClick={(e) => handleSmoothScroll(e, "cara-kerja")}
                className="hover:text-zinc-950 transition"
              >
                Cara Kerja
              </a>
              <a
                href="#faq"
                onClick={(e) => handleSmoothScroll(e, "faq")}
                className="hover:text-zinc-950 transition"
              >
                FAQ
              </a>
            </nav>

            <div className="flex items-center gap-2.5">
              <Link
                href="/login"
                className="rounded-full px-4 py-1.5 text-sm font-medium text-zinc-700 hover:text-zinc-950 transition"
              >
                Masuk
              </Link>
              <SpecularButton
                size="sm"
                radius={999}
                tint="#18181b"
                tintOpacity={1}
                textColor="#fafafa"
                lineColor="#ffffff"
                baseColor="#3f3f46"
                intensity={1}
                idleIntensity={0.35}
                shineSize={10}
                shineFade={34}
                thickness={1.2}
                glow={1}
                followMouse
                proximity={200}
                className="text-sm font-medium"
                onClick={() => router.push("/register")}
              >
                Daftar Gratis
              </SpecularButton>
            </div>
          </div>
        </header>

        {/* HERO SECTION (DITHER BACKGROUND) */}
        <section className="relative overflow-hidden bg-[#dedede] text-zinc-950 pt-20 pb-20 sm:pt-28 sm:pb-28">
          <div className="absolute inset-0 z-0 pointer-events-none">
            <Dither
              waveColor="#474747"
              backgroundColor="#dedede"
              ditherMode="bayer"
              colorNum={4}
              pixelSize={1}
              waveSpeed={0.095}
              waveFrequency={3}
              waveAmplitude={0.38}
              mouseEffect="erase"
              mouseRadius={0.41}
              scale={0.7}
              contrast={1.55}
              brightness={0.13}
              mouseStrength={0.7}
            />
          </div>

          <div
            aria-hidden="true"
            className="absolute inset-0 z-0 bg-gradient-to-b from-white/55 via-white/35 to-zinc-300/60 pointer-events-none"
          />

          <AnimatedContent
            trigger="mount"
            distance={40}
            duration={0.9}
            ease="power3.out"
            blur={4}
            stagger={0.08}
            className="relative z-10 mx-auto max-w-5xl px-4 sm:px-6 text-center"
          >
            <h1 className="text-4xl sm:text-6xl font-semibold tracking-tight leading-[1.08] text-zinc-950">
              Understand Code
              <br />
              Ship with{" "}
              <ShinyText
                text="Confidence"
                color="#3f3f46"
                shineColor="#ffffff"
                speed={2.8}
                delay={1}
                shineWidth={40}
                softness={0.8}
                trigger="loop"
                className="italic font-serif font-normal"
              />
            </h1>

            <p className="mx-auto mt-5 max-w-xl text-sm sm:text-base text-zinc-800 leading-relaxed">
              Platform Software Intelligence &amp; Security untuk memeriksa
              kualitas source code, kerentanan keamanan, secret, dependensi, dan
              struktur proyek dalam satu dashboard.
            </p>

            <div className="mt-8 flex items-center justify-center gap-3">
              <SpecularButton
                size="md"
                radius={999}
                tint="#18181b"
                tintOpacity={1}
                textColor="#fafafa"
                lineColor="#ffffff"
                baseColor="#3f3f46"
                intensity={1}
                idleIntensity={0.35}
                shineSize={10}
                shineFade={34}
                thickness={1.2}
                glow={1}
                followMouse
                proximity={250}
                className="text-sm font-medium"
                onClick={() => router.push("/register")}
              >
                Mulai Analisis
                <span aria-hidden="true">→</span>
              </SpecularButton>
              <Link
                href="/login"
                className="inline-flex items-center rounded-full border border-zinc-500 bg-white/85 px-6 py-3.5 text-sm font-medium text-zinc-900 hover:bg-white transition"
              >
                Masuk
              </Link>
            </div>
          </AnimatedContent>

          {/* DASHBOARD MOCKUP PREVIEW */}
          <div className="relative z-10 mx-auto mt-14 max-w-5xl px-4 sm:px-6">
            <AnimatedContent
              distance={60}
              duration={1}
              ease="power3.out"
              scale={0.98}
              threshold={0.1}
            >
              <div className="rounded-3xl bg-gradient-to-br from-zinc-950 via-zinc-800 to-zinc-500 p-2 sm:p-3 shadow-2xl">
                <div className="rounded-2xl border border-zinc-800 bg-zinc-950 text-zinc-100 p-4 sm:p-6">
                  <div className="flex flex-col sm:flex-row gap-6">
                    <div className="hidden sm:flex w-44 shrink-0 flex-col gap-2 border-r border-zinc-800 pr-4 text-xs text-zinc-400">
                      <div className="flex items-center gap-2 font-semibold text-white tracking-wide mb-2">
                        <img
                          src="/logo.svg"
                          alt="Argus Logo"
                          className="h-4 w-4 object-contain"
                        />
                        <ShinyText
                          text="ARGUS FREE"
                          color="#a1a1aa"
                          shineColor="#ffffff"
                          speed={2.4}
                          shineWidth={45}
                          softness={0.8}
                          trigger="loop"
                        />
                      </div>
                      <div className="rounded-md bg-zinc-900 px-3 py-2 text-white">
                        Dashboard
                      </div>
                      <div className="px-3 py-1.5">Projects</div>
                      <div className="px-3 py-1.5">Scans</div>
                      <div className="px-3 py-1.5">Findings</div>
                      <div className="px-3 py-1.5">Reports</div>
                    </div>

                    <div className="flex-1 space-y-4">
                      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                        {[
                          { label: "Total Projects", val: "12" },
                          { label: "Total Scans", val: "48" },
                          { label: "Critical", val: "2" },
                          { label: "High Findings", val: "7" },
                        ].map((item) => (
                          <div
                            key={item.label}
                            className="rounded-xl border border-zinc-800 bg-zinc-900/70 p-3.5"
                          >
                            <p className="text-[11px] text-zinc-400">
                              {item.label}
                            </p>
                            <p className="mt-1 text-xl font-semibold tabular-nums text-white">
                              {item.val}
                            </p>
                          </div>
                        ))}
                      </div>

                      <div className="rounded-xl border border-zinc-800 bg-zinc-900/40 p-4">
                        <div className="flex items-center justify-between text-xs text-zinc-400 mb-3">
                          <span>Temuan Terbaru</span>
                          <span>Semgrep · Gitleaks · OSV</span>
                        </div>
                        <div className="space-y-2 text-xs">
                          <div className="flex items-center justify-between rounded-lg bg-zinc-900/80 px-3 py-2">
                            <span className="text-zinc-200 truncate">
                              Potential SQL Injection — src/db/query.ts:42
                            </span>
                            <span className="rounded-full border border-zinc-600 px-2 py-0.5 text-[10px] uppercase text-zinc-200">
                              High
                            </span>
                          </div>
                          <div className="flex items-center justify-between rounded-lg bg-zinc-900/80 px-3 py-2">
                            <span className="text-zinc-200 truncate">
                              Hardcoded API Key (masked) — config/env.py:14
                            </span>
                            <span className="rounded-full bg-white px-2 py-0.5 text-[10px] font-medium uppercase text-black">
                              Critical
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </AnimatedContent>

            <AnimatedContent
              distance={24}
              duration={0.7}
              delay={0.15}
              threshold={0.1}
              className="mt-8 flex flex-wrap items-center justify-center gap-6 sm:gap-12 text-xs font-medium uppercase tracking-widest text-zinc-800"
            >
              <span>Semgrep</span>
              <span>Gitleaks</span>
              <span>OSV-Scanner</span>
              <span>Docker Sandbox</span>
            </AnimatedContent>
          </div>
        </section>

        {/* STATEMENT + MAGIC BENTO FEATURES */}
        <section id="fitur" className="scroll-mt-16 bg-zinc-950 py-20 sm:py-28">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <AnimatedContent
              distance={50}
              duration={0.9}
              blur={4}
              threshold={0.15}
            >
              <p className="max-w-3xl text-2xl sm:text-4xl font-medium tracking-tight leading-snug text-zinc-100">
                Argus menyatukan berbagai alat analisis keamanan dan kualitas
                kode dalam satu alur terpadu — agar developer bisa memahami,
                memperbaiki, dan melindungi proyek lebih cepat.
              </p>
            </AnimatedContent>

            <div className="mt-12">
              <MagicBento
                items={BENTO_ITEMS}
                columns={4}
                rowHeight={200}
                gap={14}
                radius={20}
                theme="dark"
                glowColor="#e4e4e7"
                enableBorderGlow
                enableSpotlight
                spotlightRadius={300}
                clickEffect
                intro
              />
            </div>
          </div>
        </section>

        {/* SECTION: TANPA ARGUS VS DENGAN ARGUS */}
        <section className="bg-black border-t border-zinc-900 py-20 sm:py-24">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <AnimatedContent
              distance={40}
              duration={0.8}
              threshold={0.15}
              className="text-center mb-12"
            >
              <p className="text-xs uppercase tracking-widest">
                <ShinyText
                  text="MENGAPA ARGUS"
                  color="#71717a"
                  shineColor="#ffffff"
                  speed={2.5}
                  shineWidth={40}
                  softness={0.8}
                  trigger="loop"
                />
              </p>
              <h2 className="mt-2 text-3xl sm:text-4xl font-semibold tracking-tight text-white">
                Berhenti mengecek keamanan kode secara manual
              </h2>
            </AnimatedContent>

            <AnimatedContent
              distance={50}
              duration={0.9}
              stagger={0.1}
              threshold={0.1}
              className="grid grid-cols-1 md:grid-cols-2 gap-5"
            >
              <SpotlightCard
                theme="dark"
                spotlightColor="#a1a1aa"
                intensity={0.1}
                spotlightSize={260}
                className="!p-7 flex flex-col justify-between border border-zinc-800/80"
              >
                <div>
                  <span className="inline-block rounded-full border border-zinc-700 px-3 py-1 text-[11px] uppercase tracking-wider text-zinc-400">
                    Cara Lama
                  </span>
                  <h3 className="mt-4 text-xl font-semibold text-zinc-200">
                    Tanpa Argus
                  </h3>
                  <ul className="mt-4 space-y-3 text-sm text-zinc-400">
                    <li className="flex gap-2.5">
                      <span className="text-zinc-600">✕</span>
                      <span>
                        Install dan konfigurasi Semgrep, Gitleaks, dan
                        OSV-Scanner satu per satu.
                      </span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="text-zinc-600">✕</span>
                      <span>
                        Output terminal berantakan dan format temuan berbeda di
                        tiap tool.
                      </span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="text-zinc-600">✕</span>
                      <span>
                        Risiko API key atau token ikut tersebar saat laporan
                        dibagikan.
                      </span>
                    </li>
                  </ul>
                </div>
              </SpotlightCard>

              <PixelCard
                colors={["#18181b", "#52525b", "#a1a1aa"]}
                glowColor="#71717a"
                shape="square"
                origin="center"
                gap={5}
                pixelSize={2}
                speed={35}
                revealDuration={600}
                spotlight={0.5}
                glow={0.5}
                opacity={0.35}
                fade={0.7}
                trigger="hover"
                radius={24}
                clickPulse
                intro
                theme="light"
                className="!w-full !h-full !grid-cols-1 !place-items-stretch text-zinc-950 p-7"
              >
                <div className="w-full">
                  <span className="inline-block rounded-full bg-zinc-950 px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-white">
                    Direkomendasikan
                  </span>
                  <h3 className="mt-4 text-xl font-semibold text-zinc-950">
                    Dengan Argus Free
                  </h3>
                  <ul className="mt-4 space-y-3 text-sm text-zinc-800">
                    <li className="flex gap-2.5">
                      <span className="font-bold text-zinc-950">✓</span>
                      <span>
                        Cukup upload ZIP proyek — semua scanner berjalan
                        otomatis di sandbox terisolasi.
                      </span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="font-bold text-zinc-950">✓</span>
                      <span>
                        Seluruh temuan dinormalisasi ke 1 skema rapi lengkap
                        dengan severity &amp; rekomendasi.
                      </span>
                    </li>
                    <li className="flex gap-2.5">
                      <span className="font-bold text-zinc-950">✓</span>
                      <span>
                        Secret otomatis disamarkan (masked) di dashboard maupun
                        saat export PDF/JSON.
                      </span>
                    </li>
                  </ul>
                </div>
              </PixelCard>
            </AnimatedContent>
          </div>
        </section>

        {/* SECTION: CONTOH HASIL TEMUAN */}
        <section className="bg-zinc-950 border-t border-zinc-900 py-20 sm:py-24">
          <div className="mx-auto max-w-5xl px-4 sm:px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-center">
              <AnimatedContent
                distance={40}
                duration={0.8}
                threshold={0.15}
                className="lg:col-span-5"
              >
                <p className="text-xs uppercase tracking-widest">
                  <ShinyText
                    text="TRANSPARAN & TERUKUR"
                    color="#71717a"
                    shineColor="#ffffff"
                    speed={2.5}
                    shineWidth={40}
                    softness={0.8}
                    trigger="loop"
                  />
                </p>
                <h2 className="mt-2 text-3xl sm:text-4xl font-semibold tracking-tight text-white">
                  Temuan jelas, lengkap dengan solusi perbaikan
                </h2>
                <p className="mt-4 text-sm text-zinc-400 leading-relaxed">
                  Setiap masalah yang ditemukan scanner disusun rapi dengan
                  Rule ID, lokasi file, nomor baris, tingkat keparahan, dan
                  rekomendasi perbaikan yang langsung bisa dieksekusi.
                </p>
              </AnimatedContent>

              <AnimatedContent
                distance={50}
                duration={0.9}
                threshold={0.1}
                className="lg:col-span-7"
              >
                <SpotlightCard
                  theme="dark"
                  spotlightColor="#ffffff"
                  intensity={0.14}
                  spotlightSize={300}
                  className="!p-6 sm:!p-7 font-mono text-xs sm:text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-zinc-800 pb-4">
                    <div className="flex items-center gap-2">
                      <span className="rounded bg-white px-2 py-0.5 text-[10px] font-bold uppercase text-black">
                        HIGH
                      </span>
                      <span className="text-zinc-300 font-semibold">
                        ARGUS-SEC-001
                      </span>
                    </div>
                    <span className="text-zinc-500 text-xs">
                      source: semgrep · status: open
                    </span>
                  </div>

                  <div className="mt-4 space-y-2.5 font-sans">
                    <h3 className="text-lg font-semibold text-white">
                      Potential SQL Injection
                    </h3>
                    <p className="text-xs font-mono text-zinc-400">
                      src/database/query.ts : line 42
                    </p>
                    <p className="text-sm text-zinc-300 leading-relaxed">
                      Potentially unsafe SQL query construction detected from
                      unvalidated input.
                    </p>
                    <div className="mt-4 rounded-xl border border-zinc-800 bg-black/70 p-4">
                      <p className="text-[11px] uppercase tracking-wider text-zinc-500 mb-1">
                        Recommendation
                      </p>
                      <p className="text-sm text-zinc-200">
                        Use parameterized queries instead of string
                        concatenation.
                      </p>
                    </div>
                  </div>
                </SpotlightCard>
              </AnimatedContent>
            </div>
          </div>
        </section>

        {/* SECTION: MANIFEST & EKOSISTEM (LOGOLOOP) */}
        <section className="bg-black border-t border-zinc-900 py-16 sm:py-20 overflow-hidden">
          <div className="mx-auto max-w-5xl px-4 sm:px-6 text-center">
            <AnimatedContent distance={30} duration={0.8} threshold={0.15}>
              <p className="text-xs uppercase tracking-widest text-zinc-500">
                Dependency &amp; Manifest Coverage
              </p>
              <h2 className="mt-2 text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                Siap memeriksa berbagai bahasa &amp; lockfile modern
              </h2>
            </AnimatedContent>
          </div>

          <div className="mt-10 mx-auto max-w-6xl px-4 sm:px-6 space-y-4">
            <LogoLoop
              logos={MANIFEST_LOGOS}
              speed={70}
              direction="left"
              logoHeight={42}
              gap={16}
              hoverSpeed={0}
              fadeOut
              fadeOutWidth={0.15}
              scaleOnHover
              ariaLabel="Supported dependency manifests"
            />
            <LogoLoop
              logos={[...MANIFEST_LOGOS].reverse()}
              speed={55}
              direction="right"
              logoHeight={42}
              gap={16}
              hoverSpeed={0}
              fadeOut
              fadeOutWidth={0.15}
              scaleOnHover
              ariaLabel="Supported lockfiles"
            />
          </div>
        </section>

        {/* HOW IT WORKS */}
        <section
          id="cara-kerja"
          className="scroll-mt-16 bg-zinc-950 border-t border-zinc-900 py-20 sm:py-28"
        >
          <div className="mx-auto max-w-5xl px-4 sm:px-6 grid grid-cols-1 md:grid-cols-12 gap-10">
            <AnimatedContent
              distance={40}
              duration={0.8}
              threshold={0.15}
              className="md:col-span-5"
            >
              <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight text-white">
                Cara Kerja
              </h2>
              <p className="mt-3 text-sm text-zinc-400 leading-relaxed">
                Tiga langkah sederhana dari unggah source code hingga
                mendapatkan laporan analisis yang siap ditindaklanjuti.
              </p>
              <div className="mt-6">
                <SpecularButton
                  size="sm"
                  radius={999}
                  tint="#18181b"
                  tintOpacity={1}
                  textColor="#fafafa"
                  lineColor="#ffffff"
                  baseColor="#3f3f46"
                  intensity={1}
                  idleIntensity={0.35}
                  shineSize={10}
                  shineFade={34}
                  thickness={1.2}
                  glow={1}
                  followMouse
                  proximity={250}
                  className="text-sm font-medium"
                  onClick={() => router.push("/register")}
                >
                  Coba Gratis
                </SpecularButton>
              </div>
            </AnimatedContent>

            <AnimatedContent
              distance={50}
              duration={0.9}
              stagger={0.12}
              threshold={0.1}
              className="md:col-span-7 space-y-4"
            >
              {[
                {
                  step: "01",
                  title: "Buat Proyek & Upload ZIP",
                  desc: "Unggah arsip source code proyekmu secara privat. Sistem memvalidasi format dan ukuran file sebelum masuk ke antrean.",
                },
                {
                  step: "02",
                  title: "Analisis di Sandbox Terisolasi",
                  desc: "Python Worker menjalankan Semgrep, Gitleaks, dan OSV-Scanner lalu menormalisasi seluruh temuan ke skema internal Argus.",
                },
                {
                  step: "03",
                  title: "Tinjau Findings & Export Laporan",
                  desc: "Filter temuan berdasarkan severity, kategori, atau file. Ubah status temuan dan unduh laporan JSON atau PDF.",
                },
              ].map((item) => (
                <SpotlightCard
                  key={item.step}
                  theme="dark"
                  spotlightColor="#ffffff"
                  intensity={0.12}
                  spotlightSize={240}
                  softness={0.7}
                  shape="circle"
                  borderGlow={0.5}
                  proximity={80}
                  smoothing={0.3}
                  grain={0}
                  ambient={false}
                  flare
                  className="flex gap-4 !p-5 !rounded-2xl"
                >
                  <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-white to-zinc-400 text-xs font-semibold text-black tabular-nums">
                    {item.step}
                  </span>
                  <div>
                    <h3 className="text-base font-medium text-white">
                      {item.title}
                    </h3>
                    <p className="mt-1 text-sm text-zinc-400 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </SpotlightCard>
              ))}
            </AnimatedContent>
          </div>
        </section>

        {/* FAQ */}
        <section
          id="faq"
          className="scroll-mt-16 bg-black border-t border-zinc-900 py-20 sm:py-28"
        >
          <div className="mx-auto max-w-3xl px-4 sm:px-6">
            <AnimatedContent
              distance={40}
              duration={0.8}
              threshold={0.15}
              className="text-center mb-10"
            >
              <p className="text-xs uppercase tracking-widest">
                <ShinyText
                  text="FAQ"
                  color="#71717a"
                  shineColor="#ffffff"
                  speed={2.5}
                  shineWidth={40}
                  softness={0.8}
                  trigger="loop"
                />
              </p>
              <h2 className="mt-2 text-3xl sm:text-4xl font-semibold tracking-tight text-white">
                Pertanyaan yang Sering Diajukan
              </h2>
            </AnimatedContent>

            <AnimatedContent
              distance={40}
              duration={0.8}
              stagger={0.08}
              threshold={0.1}
              className="space-y-3"
            >
              {FAQS.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    className="rounded-2xl border border-zinc-800 bg-zinc-950 overflow-hidden"
                  >
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? null : idx)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-sm font-medium text-zinc-100 hover:bg-zinc-900/60 transition"
                    >
                      <span>{item.q}</span>
                      <span className="text-zinc-400 text-lg leading-none">
                        {isOpen ? "−" : "+"}
                      </span>
                    </button>
                    {isOpen && (
                      <div className="px-5 pb-4 text-sm text-zinc-400 leading-relaxed">
                        {item.a}
                      </div>
                    )}
                  </div>
                );
              })}
            </AnimatedContent>
          </div>
        </section>

        {/* CTA + FOOTER (MONOCHROME GRADIENT) */}
        <section className="bg-gradient-to-b from-white via-zinc-200 to-zinc-400 text-zinc-950 pt-20 pb-10">
          <AnimatedContent
            distance={50}
            duration={0.9}
            blur={4}
            threshold={0.15}
            className="mx-auto max-w-4xl px-4 sm:px-6 text-center"
          >
            <h2 className="text-3xl sm:text-5xl font-semibold tracking-tight">
              Mulai analisis proyekmu hari ini
            </h2>
            <p className="mx-auto mt-4 max-w-lg text-sm">
              <ShinyText
                text="Understand. Analyze. Improve. Protect."
                color="#3f3f46"
                shineColor="#ffffff"
                speed={3}
                shineWidth={35}
                softness={0.8}
                trigger="loop"
              />
            </p>
            <div className="mt-7 flex items-center justify-center gap-3">
              <SpecularButton
                size="md"
                radius={999}
                tint="#18181b"
                tintOpacity={1}
                textColor="#fafafa"
                lineColor="#ffffff"
                baseColor="#3f3f46"
                intensity={1}
                idleIntensity={0.35}
                shineSize={10}
                shineFade={34}
                thickness={1.2}
                glow={1}
                followMouse
                proximity={250}
                className="text-sm font-medium"
                onClick={() => router.push("/register")}
              >
                Daftar Gratis
              </SpecularButton>
              <Link
                href="/login"
                className="rounded-full border border-zinc-500 bg-white/70 px-6 py-3.5 text-sm font-medium text-zinc-950 hover:bg-white transition"
              >
                Masuk
              </Link>
            </div>
          </AnimatedContent>

          <footer className="mx-auto mt-20 max-w-5xl border-t border-zinc-400/70 px-4 sm:px-6 pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-zinc-700">
            <div className="flex items-center gap-2 font-semibold text-zinc-950">
              <img
                src="/logo.svg"
                alt="Argus Logo"
                className="h-6 w-6 object-contain"
              />
              Argus Free Edition
            </div>
            <div className="flex items-center gap-5">
              <a
                href="#fitur"
                onClick={(e) => handleSmoothScroll(e, "fitur")}
                className="hover:text-zinc-950 transition"
              >
                Fitur
              </a>
              <a
                href="#cara-kerja"
                onClick={(e) => handleSmoothScroll(e, "cara-kerja")}
                className="hover:text-zinc-950 transition"
              >
                Cara Kerja
              </a>
              <Link href="/login" className="hover:text-zinc-950 transition">
                Masuk
              </Link>
              <Link href="/register" className="hover:text-zinc-950 transition">
                Daftar
              </Link>
            </div>
            <p>© 2026 Argus. All rights reserved.</p>
          </footer>
        </section>
      </div>
    </>
  );
}
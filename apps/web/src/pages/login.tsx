import { FormEvent, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/router";
import { apiRequest, ApiError } from "@/lib/api";
import { setToken } from "@/lib/auth";
import AnimatedContent from "@/components/ui/AnimatedContent";
import Dither from "@/components/ui/Dither";
import SpotlightCard from "@/components/ui/SpotlightCard";
import SpecularButton from "@/components/ui/SpecularButton";
import ShinyText from "@/components/ui/ShinyText";

interface AuthResponse {
  token?: string;
  user?: { id: string; name: string; email: string };
  requires_2fa?: boolean;
  challenge_token?: string;
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  // 2FA challenge state
  const [challengeToken, setChallengeToken] = useState<string | null>(null);
  const [totpCode, setTotpCode] = useState("");

  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const data = await apiRequest<AuthResponse>("/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });

      if (data.requires_2fa && data.challenge_token) {
        setChallengeToken(data.challenge_token);
        setTotpCode("");
        return;
      }

      if (data.token) {
        setToken(data.token);
        await router.push("/dashboard");
      }
    } catch (err) {
      setError(
        err instanceof ApiError ? err.message : "Gagal masuk. Coba lagi."
      );
    } finally {
      setLoading(false);
    }
  }

  async function handleVerify2FA(e: FormEvent) {
    e.preventDefault();
    if (!challengeToken) return;
    setError(null);
    setNotice(null);
    setLoading(true);
    try {
      const data = await apiRequest<AuthResponse>("/auth/2fa/verify", {
        method: "POST",
        body: JSON.stringify({
          challenge_token: challengeToken,
          code: totpCode.trim(),
        }),
      });
      if (data.token) {
        setToken(data.token);
        await router.push("/dashboard");
      }
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : "Kode verifikasi tidak valid."
      );
    } finally {
      setLoading(false);
    }
  }

  function handleOAuthNotice(provider: string) {
    setError(null);
    setNotice(`Login dengan ${provider} belum tersedia pada versi ini.`);
  }

  const formContent = challengeToken ? (
    <>
      <Link
        href="/"
        className="lg:hidden flex items-center gap-2.5 w-fit mb-6"
      >
        <img
          src="/logo.svg"
          alt="Argus Logo"
          className="w-8 h-8 object-contain"
        />
        <span className="text-base font-semibold tracking-tight text-neutral-900">
          Argus
        </span>
      </Link>

      <h1 className="text-[26px] font-semibold tracking-tight text-neutral-900 mb-2">
        Two-Factor Verification
      </h1>
      <p className="text-sm text-neutral-500 mb-6">
        Masukkan 6 digit kode dari aplikasi authenticator atau salah satu
        recovery code akun kamu.
      </p>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      <form onSubmit={handleVerify2FA} className="space-y-3">
        <div>
          <label htmlFor="totp-code" className="sr-only">
            Verification code
          </label>
          <input
            id="totp-code"
            type="text"
            required
            autoFocus
            autoComplete="one-time-code"
            placeholder="123456 atau XXXX-XXXX"
            value={totpCode}
            onChange={(e) => setTotpCode(e.target.value)}
            className="w-full h-11 rounded-xl border border-neutral-200 bg-neutral-50 px-4 text-center text-base font-mono tracking-widest text-neutral-900 placeholder:text-neutral-400 placeholder:text-sm placeholder:tracking-normal focus:border-neutral-900 focus:bg-white focus:outline-none transition"
          />
        </div>

        <div className="pt-1">
          <SpecularButton
            type="submit"
            disabled={loading || !totpCode.trim()}
            size="md"
            radius={999}
            tint="#0a0a0a"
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
            proximity={220}
            className="w-full h-11 text-sm font-medium disabled:opacity-50"
          >
            {loading ? "Verifying..." : "Verify & Sign in"}
          </SpecularButton>
        </div>
      </form>

      <div className="mt-5 text-center">
        <button
          type="button"
          onClick={() => {
            setChallengeToken(null);
            setTotpCode("");
            setError(null);
          }}
          className="text-[13px] font-medium text-neutral-600 underline underline-offset-4 hover:text-neutral-900 transition"
        >
          Back to sign in
        </button>
      </div>
    </>
  ) : (
    <>
      <Link
        href="/"
        className="lg:hidden flex items-center gap-2.5 w-fit mb-6"
      >
        <img
          src="/logo.svg"
          alt="Argus Logo"
          className="w-8 h-8 object-contain"
        />
        <span className="text-base font-semibold tracking-tight text-neutral-900">
          Argus
        </span>
      </Link>

      <h1 className="text-[28px] font-semibold tracking-tight text-neutral-900 mb-6">
        Sign in
      </h1>

      <div className="space-y-2.5">
        <button
          type="button"
          onClick={() => handleOAuthNotice("GitHub")}
          className="w-full h-11 rounded-full border border-neutral-200 bg-white px-4 text-sm font-medium text-neutral-800 hover:bg-neutral-50 transition flex items-center justify-center gap-2.5"
        >
          <svg
            viewBox="0 0 24 24"
            fill="currentColor"
            className="w-4 h-4"
            aria-hidden="true"
          >
            <path d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0 1 12 6.844a9.59 9.59 0 0 1 2.504.337c1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.02 10.02 0 0 0 22 12.017C22 6.484 17.522 2 12 2z" />
          </svg>
          Sign in with GitHub
        </button>

        <button
          type="button"
          onClick={() => handleOAuthNotice("Google")}
          className="w-full h-11 rounded-full border border-neutral-200 bg-white px-4 text-sm font-medium text-neutral-800 hover:bg-neutral-50 transition flex items-center justify-center gap-2.5"
        >
          <svg viewBox="0 0 24 24" className="w-4 h-4" aria-hidden="true">
            <path
              fill="#EA4335"
              d="M12 10.2v3.92h5.46c-.24 1.26-.96 2.33-2.04 3.04l3.3 2.56c1.92-1.77 3.03-4.38 3.03-7.47 0-.72-.06-1.41-.19-2.05H12z"
            />
            <path
              fill="#34A853"
              d="M12 22c2.75 0 5.05-.91 6.73-2.46l-3.3-2.56c-.91.61-2.08.97-3.43.97-2.64 0-4.88-1.78-5.68-4.18H2.91v2.63A10 10 0 0 0 12 22z"
            />
            <path
              fill="#4A90E2"
              d="M6.32 13.77A6.01 6.01 0 0 1 6 12c0-.61.11-1.2.32-1.77V7.6H2.91A10 10 0 0 0 2 12c0 1.61.39 3.14 1.07 4.4l3.25-2.63z"
            />
            <path
              fill="#FBBC05"
              d="M12 6.05c1.5 0 2.84.52 3.9 1.53l2.92-2.92C17.05 2.99 14.75 2 12 2a10 10 0 0 0-9.09 5.6l3.41 2.63c.8-2.4 3.04-4.18 5.68-4.18z"
            />
          </svg>
          Sign in with Google
        </button>
      </div>

      <div className="my-5 text-center text-xs text-neutral-400">or</div>

      {error && (
        <div className="mb-4 rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
          {error}
        </div>
      )}

      {notice && (
        <div className="mb-4 rounded-xl border border-neutral-200 bg-neutral-50 px-3.5 py-2.5 text-sm text-neutral-700">
          {notice}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-3">
        <div>
          <label htmlFor="email" className="sr-only">
            Email
          </label>
          <input
            id="email"
            type="email"
            required
            placeholder="Email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="w-full h-11 rounded-xl border border-neutral-200 bg-neutral-50 px-4 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:bg-white focus:outline-none transition"
          />
        </div>

        <div className="relative">
          <label htmlFor="password" className="sr-only">
            Password
          </label>
          <input
            id="password"
            type={showPassword ? "text" : "password"}
            required
            placeholder="Password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className="w-full h-11 rounded-xl border border-neutral-200 bg-neutral-50 pl-4 pr-11 text-sm text-neutral-900 placeholder:text-neutral-400 focus:border-neutral-900 focus:bg-white focus:outline-none transition"
          />
          <button
            type="button"
            onClick={() => setShowPassword((prev) => !prev)}
            aria-label={showPassword ? "Sembunyikan password" : "Lihat password"}
            className="absolute right-3 top-1/2 -translate-y-1/2 text-neutral-400 hover:text-neutral-700 transition"
          >
            {showPassword ? (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                className="w-4 h-4"
                aria-hidden="true"
              >
                <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-5.94" />
                <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-2.16 3.19" />
                <path d="M1 1l22 22" />
              </svg>
            ) : (
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                className="w-4 h-4"
                aria-hidden="true"
              >
                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                <circle cx="12" cy="12" r="3" />
              </svg>
            )}
          </button>
        </div>

        <div className="pt-1">
          <SpecularButton
            type="submit"
            disabled={loading}
            size="md"
            radius={999}
            tint="#0a0a0a"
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
            proximity={220}
            className="w-full h-11 text-sm font-medium disabled:opacity-50"
          >
            {loading ? "Signing in..." : "Sign in"}
          </SpecularButton>
        </div>
      </form>

      <div className="mt-5 text-center space-y-2 text-[13px]">
        <p>
          <button
            type="button"
            onClick={() =>
              setNotice("Fitur reset password akan segera ditambahkan.")
            }
            className="font-medium text-neutral-900 underline underline-offset-4 hover:text-neutral-600 transition"
          >
            Forgot password?
          </button>
        </p>
        <p className="text-neutral-500">
          No account?{" "}
          <Link
            href="/register"
            className="font-medium text-neutral-900 underline underline-offset-4 hover:text-neutral-600 transition"
          >
            Sign up
          </Link>
        </p>
      </div>
    </>
  );

  return (
    <main className="relative min-h-screen overflow-hidden bg-[#dedede] lg:bg-white text-neutral-900 p-4 sm:p-6 flex items-center justify-center">
      <div className="lg:hidden absolute inset-0 z-0 pointer-events-none">
        <Dither
          waveColor="#474747"
          backgroundColor="#dedede"
          ditherMode="bayer"
          colorNum={4}
          pixelSize={1}
          waveSpeed={0.08}
          waveFrequency={3}
          waveAmplitude={0.35}
          mouseEffect="erase"
          mouseRadius={0.4}
          scale={0.7}
          contrast={1.5}
          brightness={0.13}
          mouseStrength={0.6}
        />
      </div>

      <div className="relative z-10 w-full max-w-6xl min-h-[640px] lg:min-h-[720px] grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        <section className="hidden lg:flex relative rounded-[24px] overflow-hidden bg-[#dedede] p-10 flex-col justify-between">
          <div className="absolute inset-0 z-0 pointer-events-none">
            <Dither
              waveColor="#474747"
              backgroundColor="#dedede"
              ditherMode="bayer"
              colorNum={4}
              pixelSize={1}
              waveSpeed={0.09}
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
            className="absolute inset-0 z-0 bg-gradient-to-b from-white/45 via-transparent to-neutral-900/25 pointer-events-none"
          />

          <Link
            href="/"
            className="relative z-10 flex items-center gap-3 w-fit"
          >
            <img
              src="/logo.svg"
              alt="Argus Logo"
              className="w-9 h-9 object-contain"
            />
            <span className="text-lg font-semibold tracking-tight text-neutral-900">
              Argus
            </span>
          </Link>

          <AnimatedContent
            trigger="mount"
            distance={30}
            duration={0.8}
            className="relative z-10 max-w-sm"
          >
            <h2 className="text-3xl font-medium tracking-tight leading-snug">
              <ShinyText
                text="Software Intelligence & Security"
                color="#171717"
                shineColor="#ffffff"
                speed={3.2}
                delay={0.8}
                shineWidth={40}
                softness={0.8}
                trigger="loop"
              />
            </h2>
            <p className="mt-2 text-sm text-neutral-800">
              Understand. Analyze. Improve. Protect.
            </p>
          </AnimatedContent>
        </section>

        <section className="flex items-center justify-center px-0 sm:px-6 lg:px-8 py-4 sm:py-6">
          <AnimatedContent
            trigger="mount"
            distance={32}
            duration={0.75}
            className="w-full max-w-[420px] lg:max-w-[380px]"
          >
            <div className="lg:hidden">
              <SpotlightCard
                theme="light"
                spotlightColor="#18181b"
                intensity={0.12}
                spotlightSize={280}
                softness={0.7}
                shape="circle"
                borderGlow={0.5}
                proximity={80}
                smoothing={0.3}
                grain={0}
                ambient={false}
                flare
                className="w-full !rounded-[24px] !p-6 sm:!p-8 !bg-white/90 !backdrop-blur-md !border !border-neutral-200/80 !shadow-xl"
              >
                {formContent}
              </SpotlightCard>
            </div>

            <div className="hidden lg:block">{formContent}</div>
          </AnimatedContent>
        </section>
      </div>
    </main>
  );
}
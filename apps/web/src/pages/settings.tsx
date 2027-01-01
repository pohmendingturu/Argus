import {
  useEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import { useRouter } from "next/router";
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  Download,
  FolderKanban,
  KeyRound,
  Laptop,
  LogOut,
  Mail,
  Plus,
  RefreshCw,
  ScanLine,
  ShieldCheck,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import { apiRequest, ApiError } from "@/lib/api";
import { clearToken, getToken } from "@/lib/auth";
import AppShell, {
  ACTIVE_PROJECT_KEY,
  applyUiPreferences,
} from "@/components/layout/AppShell";
import Modal from "@/components/ui/Modal";

type ProfileSectionId =
  | "profile"
  | "security"
  | "appearance"
  | "notifications"
  | "privacy"
  | "about";

type ProjectSectionId = "scan";

const PROFILE_SECTIONS: ProfileSectionId[] = [
  "profile",
  "security",
  "appearance",
  "notifications",
  "privacy",
  "about",
];

interface UserProfile {
  id?: string;
  email?: string;
  name?: string;
  username?: string | null;
  avatar_path?: string | null;
  created_at?: string;
}

interface SessionItem {
  id: string;
  device_name: string;
  user_agent: string | null;
  ip_address: string | null;
  last_active_at: string;
  created_at: string;
  is_current: boolean;
}

interface SecurityActivityItem {
  id: string;
  action: string;
  metadata: Record<string, unknown>;
  created_at: string;
}

interface TotpStatusResponse {
  enabled: boolean;
  remaining_recovery_codes: number;
}

interface TotpSetupResponse {
  secret: string;
  otpauth_uri: string;
  qr_code_data_url: string;
}

interface UserPreferences {
  theme: "dark" | "light" | "system";
  language: "id" | "en";
  timezone: string;
  date_format: "DD/MM/YYYY" | "MM/DD/YYYY" | "YYYY-MM-DD";
  default_landing_page: "/dashboard" | "/projects";
  compact_mode: boolean;
}

interface ScanConfig {
  enable_security_analysis: boolean;
  enable_code_quality: boolean;
  enable_secret_detection: boolean;
  enable_dependency_analysis: boolean;
  default_severity_filter: "all" | "critical" | "high" | "medium" | "low";
  excluded_paths: string[];
  scan_timeout_seconds: number;
}

interface NotificationPreferences {
  scan_completed: boolean;
  scan_failed: boolean;
  critical_findings: boolean;
  high_findings: boolean;
  project_activity: boolean;
  account_security_alerts: boolean;
  in_app_enabled: boolean;
  email_enabled: boolean;
}

interface AboutInfo {
  name: string;
  edition: string;
  version: string;
  scanners: {
    tool_name: string;
    tool_version: string | null;
    ruleset_version: string | null;
  }[];
}

const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL?.replace(/\/$/, "") ||
  "http://localhost:8000/api/v1";

const TIMEZONE_OPTIONS = [
  { value: "auto", label: "Automatic (Browser)" },
  { value: "Asia/Jakarta", label: "Asia/Jakarta (WIB, UTC+7)" },
  { value: "Asia/Makassar", label: "Asia/Makassar (WITA, UTC+8)" },
  { value: "Asia/Jayapura", label: "Asia/Jayapura (WIT, UTC+9)" },
  { value: "UTC", label: "UTC" },
  { value: "Asia/Singapore", label: "Asia/Singapore (UTC+8)" },
];

function StatusBadge({ label }: { label: string }) {
  return (
    <span className="inline-flex items-center rounded-full border border-zinc-800 bg-zinc-900 px-2.5 py-0.5 text-[10px] font-medium text-zinc-400 whitespace-nowrap">
      {label}
    </span>
  );
}

function SettingRow({
  title,
  description,
  control,
  badge,
}: {
  title: string;
  description: string;
  control?: ReactNode;
  badge?: string;
}) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-4 border-b border-zinc-800/80 last:border-b-0">
      <div className="space-y-0.5 min-w-0">
        <div className="flex items-center gap-2 flex-wrap">
          <p className="text-xs font-medium text-zinc-100">{title}</p>
          {badge && <StatusBadge label={badge} />}
        </div>
        <p className="text-[11px] text-zinc-500 leading-relaxed">
          {description}
        </p>
      </div>
      {control && <div className="shrink-0">{control}</div>}
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  disabled = false,
  label,
}: {
  checked: boolean;
  onChange?: (next: boolean) => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      aria-label={label}
      aria-pressed={checked}
      onClick={() => !disabled && onChange?.(!checked)}
      className={`relative h-5 w-9 rounded-full border transition ${
        disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer"
      } ${
        checked ? "bg-white border-white" : "bg-zinc-900 border-zinc-700"
      }`}
    >
      <span
        className={`absolute top-0.5 h-3.5 w-3.5 rounded-full transition ${
          checked ? "left-4 bg-black" : "left-0.5 bg-zinc-500"
        }`}
      />
    </button>
  );
}

function SectionCard({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-zinc-800 bg-zinc-950 p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-zinc-800/80">
        <div>
          <h3 className="text-sm font-semibold text-white">{title}</h3>
          <p className="text-xs text-zinc-400 mt-1">{description}</p>
        </div>
        {action && <div className="shrink-0">{action}</div>}
      </div>
      <div className="pt-2">{children}</div>
    </section>
  );
}

function FeedbackBanner({
  type,
  message,
  onClose,
}: {
  type: "success" | "error";
  message: string;
  onClose: () => void;
}) {
  const isSuccess = type === "success";
  return (
    <div
      className={`flex items-start justify-between gap-3 rounded-xl border px-4 py-3 text-xs ${
        isSuccess
          ? "border-zinc-700 bg-zinc-900 text-zinc-100"
          : "border-red-900/80 bg-red-950/40 text-red-200"
      }`}
    >
      <div className="flex items-start gap-2.5">
        {isSuccess ? (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-white mt-0.5" />
        ) : (
          <AlertCircle className="h-4 w-4 shrink-0 text-red-400 mt-0.5" />
        )}
        <span>{message}</span>
      </div>
      <button
        type="button"
        onClick={onClose}
        className="text-[11px] text-zinc-400 hover:text-white transition"
      >
        Tutup
      </button>
    </div>
  );
}

function formatActionLabel(action: string): string {
  switch (action) {
    case "auth.registered":
      return "Akun terdaftar";
    case "auth.login":
      return "Login berhasil";
    case "profile.updated":
      return "Profil diperbarui";
    case "profile.avatar_updated":
      return "Foto profil diperbarui";
    case "profile.avatar_removed":
      return "Foto profil dihapus";
    case "security.password_changed":
      return "Password diubah";
    case "security.2fa_enabled":
      return "2FA (TOTP) diaktifkan";
    case "security.2fa_disabled":
      return "2FA (TOTP) dinonaktifkan";
    case "security.2fa_recovery_regenerated":
      return "Recovery codes 2FA diperbarui";
    case "security.email_change_requested":
      return "Permintaan ganti email dikirim";
    case "security.email_changed":
      return "Alamat email berhasil diubah";
    case "security.session_revoked":
      return "Sesi perangkat dicabut";
    case "security.other_sessions_revoked":
      return "Semua sesi lain dicabut";
    case "preferences.updated":
      return "Preferensi tampilan diperbarui";
    case "scan_config.updated":
      return "Konfigurasi scan diperbarui";
    case "notifications.preferences_updated":
      return "Preferensi notifikasi diperbarui";
    case "notifications.test_email_sent":
      return "Email pengujian SMTP terkirim";
    case "privacy.scan_history_deleted":
      return "Riwayat scan dihapus";
    case "privacy.data_exported":
      return "Data akun diekspor";
    default:
      return action;
  }
}

export default function SettingsPage() {
  const router = useRouter();
  const avatarInputRef = useRef<HTMLInputElement>(null);

  const rawTab = typeof router.query.tab === "string" ? router.query.tab : "";
  const isProfileMode = PROFILE_SECTIONS.includes(rawTab as ProfileSectionId);
  const activeProfileSection: ProfileSectionId = isProfileMode
    ? (rawTab as ProfileSectionId)
    : "profile";
  const [activeProjectSection, setActiveProjectSection] =
    useState<ProjectSectionId>("scan");

  // Active project id synced with topbar switcher
  const [activeProjectId, setActiveProjectId] = useState<string>("");

  const [user, setUser] = useState<UserProfile | null>(null);
  const [loadingUser, setLoadingUser] = useState(true);

  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  // Profile state
  const [nameInput, setNameInput] = useState("");
  const [usernameInput, setUsernameInput] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);

  // Avatar state
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [removingAvatar, setRemovingAvatar] = useState(false);

  // Email change state
  const [newEmailInput, setNewEmailInput] = useState("");
  const [emailChangePassword, setEmailChangePassword] = useState("");
  const [requestingEmailChange, setRequestingEmailChange] = useState(false);
  const [emailVerifyToken, setEmailVerifyToken] = useState("");
  const [confirmingEmailChange, setConfirmingEmailChange] = useState(false);

  // Security state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [sessions, setSessions] = useState<SessionItem[]>([]);
  const [activities, setActivities] = useState<SecurityActivityItem[]>([]);
  const [loadingSecurity, setLoadingSecurity] = useState(false);
  const [revokingId, setRevokingId] = useState<string | null>(null);
  const [revokeOthersModalOpen, setRevokeOthersModalOpen] = useState(false);
  const [revokingOthers, setRevokingOthers] = useState(false);

  // Two-Factor Authentication state
  const [totpEnabled, setTotpEnabled] = useState(false);
  const [remainingRecoveryCodes, setRemainingRecoveryCodes] = useState(0);
  const [totpSetupData, setTotpSetupData] = useState<TotpSetupResponse | null>(
    null
  );
  const [settingUpTotp, setSettingUpTotp] = useState(false);
  const [totpCodeInput, setTotpCodeInput] = useState("");
  const [enablingTotp, setEnablingTotp] = useState(false);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);
  const [disableTotpModalOpen, setDisableTotpModalOpen] = useState(false);
  const [disableTotpPassword, setDisableTotpPassword] = useState("");
  const [disablingTotp, setDisablingTotp] = useState(false);
  const [regenCodesModalOpen, setRegenCodesModalOpen] = useState(false);
  const [regenCodesPassword, setRegenCodesPassword] = useState("");
  const [regeneratingCodes, setRegeneratingCodes] = useState(false);

  // Preferences state
  const [prefs, setPrefs] = useState<UserPreferences>({
    theme: "dark",
    language: "id",
    timezone: "auto",
    date_format: "DD/MM/YYYY",
    default_landing_page: "/dashboard",
    compact_mode: false,
  });
  const [loadingPrefs, setLoadingPrefs] = useState(false);
  const [savingPrefs, setSavingPrefs] = useState(false);

  // Project Scan Config state (scoped to activeProjectId)
  const [scanConfig, setScanConfig] = useState<ScanConfig>({
    enable_security_analysis: true,
    enable_code_quality: true,
    enable_secret_detection: true,
    enable_dependency_analysis: true,
    default_severity_filter: "all",
    excluded_paths: [
      "node_modules/",
      "vendor/",
      "dist/",
      "build/",
      "coverage/",
      ".git/",
    ],
    scan_timeout_seconds: 300,
  });
  const [newPathInput, setNewPathInput] = useState("");
  const [loadingScanConfig, setLoadingScanConfig] = useState(false);
  const [savingScanConfig, setSavingScanConfig] = useState(false);

  // Notifications state
  const [notifPrefs, setNotifPrefs] = useState<NotificationPreferences>({
    scan_completed: true,
    scan_failed: true,
    critical_findings: true,
    high_findings: false,
    project_activity: false,
    account_security_alerts: true,
    in_app_enabled: true,
    email_enabled: false,
  });
  const [loadingNotifPrefs, setLoadingNotifPrefs] = useState(false);
  const [savingNotifPrefs, setSavingNotifPrefs] = useState(false);
  const [sendingTestEmail, setSendingTestEmail] = useState(false);

  // Privacy state
  const [exportingData, setExportingData] = useState(false);
  const [deleteHistoryModalOpen, setDeleteHistoryModalOpen] = useState(false);
  const [deletingHistory, setDeletingHistory] = useState(false);
  const [deleteAccountModalOpen, setDeleteAccountModalOpen] = useState(false);
  const [confirmEmail, setConfirmEmail] = useState("");
  const [confirmDeletePassword, setConfirmDeletePassword] = useState("");
  const [deletingAccount, setDeletingAccount] = useState(false);

  // About state
  const [aboutInfo, setAboutInfo] = useState<AboutInfo | null>(null);

  const isEn = prefs.language === "en";

  // Sync active project ID with localStorage and AppShell topbar switcher events
  useEffect(() => {
    if (typeof window === "undefined") return;
    setActiveProjectId(window.localStorage.getItem(ACTIVE_PROJECT_KEY) ?? "");

    function onProjectChanged(e: Event) {
      const custom = e as CustomEvent<{ projectId?: string }>;
      const nextId =
        typeof custom.detail?.projectId === "string"
          ? custom.detail.projectId
          : window.localStorage.getItem(ACTIVE_PROJECT_KEY) ?? "";
      setActiveProjectId(nextId);
      setFeedback(null);
    }

    window.addEventListener("argus:active-project-changed", onProjectChanged);
    return () => {
      window.removeEventListener(
        "argus:active-project-changed",
        onProjectChanged
      );
    };
  }, []);

  async function loadUser() {
    setLoadingUser(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>("/auth/me");
      const profile = res.user ?? null;
      setUser(profile);
      setNameInput(profile?.name ?? "");
      setUsernameInput(profile?.username ?? "");
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError
            ? err.message
            : "Gagal memuat profil pengguna.",
      });
    } finally {
      setLoadingUser(false);
    }
  }

  async function loadSecurityData() {
    setLoadingSecurity(true);
    try {
      const [sessRes, actRes, totpRes] = await Promise.all([
        apiRequest<{ sessions: SessionItem[] }>("/settings/sessions"),
        apiRequest<{ activities: SecurityActivityItem[] }>(
          "/settings/security-activity"
        ),
        apiRequest<TotpStatusResponse>("/settings/2fa"),
      ]);
      setSessions(sessRes.sessions ?? []);
      setActivities(actRes.activities ?? []);
      setTotpEnabled(Boolean(totpRes.enabled));
      setRemainingRecoveryCodes(totpRes.remaining_recovery_codes ?? 0);
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError
            ? err.message
            : "Gagal memuat data keamanan akun.",
      });
    } finally {
      setLoadingSecurity(false);
    }
  }

  async function loadPreferences() {
    setLoadingPrefs(true);
    try {
      const res = await apiRequest<{ preferences: UserPreferences }>(
        "/settings/preferences"
      );
      if (res.preferences) {
        setPrefs(res.preferences);
        applyUiPreferences(res.preferences);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError
            ? err.message
            : "Gagal memuat preferensi tampilan.",
      });
    } finally {
      setLoadingPrefs(false);
    }
  }

  async function loadProjectScanConfig(projectId: string) {
    if (!projectId) return;
    setLoadingScanConfig(true);
    try {
      const res = await apiRequest<{ scan_config: ScanConfig }>(
        `/projects/${projectId}/scan-config`
      );
      if (res.scan_config) {
        setScanConfig(res.scan_config);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError
            ? err.message
            : "Gagal memuat konfigurasi scan proyek.",
      });
    } finally {
      setLoadingScanConfig(false);
    }
  }

  async function loadNotificationPrefs() {
    setLoadingNotifPrefs(true);
    try {
      const res = await apiRequest<{
        notification_preferences: NotificationPreferences;
      }>("/settings/notification-preferences");
      if (res.notification_preferences) {
        setNotifPrefs(res.notification_preferences);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 401) {
        router.replace("/login");
        return;
      }
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError
            ? err.message
            : "Gagal memuat preferensi notifikasi.",
      });
    } finally {
      setLoadingNotifPrefs(false);
    }
  }

  async function loadAboutInfo() {
    try {
      const res = await apiRequest<AboutInfo>("/settings/about");
      setAboutInfo(res);
    } catch {
      // keep fallback UI
    }
  }

  useEffect(() => {
    if (!router.isReady) return;
    if (!getToken()) {
      router.replace("/login");
      return;
    }
    loadUser();
    loadPreferences();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router.isReady]);

  useEffect(() => {
    if (!router.isReady || !getToken()) return;
    const tokenFromUrl =
      typeof router.query.verify_email_token === "string"
        ? router.query.verify_email_token.trim()
        : "";
    if (tokenFromUrl) {
      setEmailVerifyToken(tokenFromUrl);
      if (rawTab !== "profile") {
        router.replace(
          {
            pathname: "/settings",
            query: { tab: "profile", verify_email_token: tokenFromUrl },
          },
          undefined,
          { shallow: true }
        );
      }
    }
  }, [router.isReady, router.query.verify_email_token, rawTab, router]);

  useEffect(() => {
    if (!getToken()) return;
    setFeedback(null);
    if (isProfileMode) {
      if (activeProfileSection === "security") loadSecurityData();
      if (activeProfileSection === "appearance") loadPreferences();
      if (activeProfileSection === "notifications") loadNotificationPrefs();
      if (activeProfileSection === "about") loadAboutInfo();
    } else if (activeProjectId) {
      loadProjectScanConfig(activeProjectId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isProfileMode, activeProfileSection, activeProjectId]);

  async function handleAvatarChange(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setFeedback(null);

    if (!["image/png", "image/jpeg", "image/webp"].includes(file.type)) {
      setFeedback({
        type: "error",
        message: "Format avatar harus PNG, JPG, atau WebP.",
      });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setFeedback({
        type: "error",
        message: "Ukuran file avatar maksimal 2 MB.",
      });
      return;
    }

    const token = getToken();
    if (!token) {
      router.replace("/login");
      return;
    }

    setUploadingAvatar(true);
    try {
      const formData = new FormData();
      formData.append("avatar", file);

      const response = await fetch(`${API_BASE_URL}/settings/avatar`, {
        method: "POST",
        headers: {
          Authorization: `Bearer ${token}`,
        },
        body: formData,
      });

      const payload = (await response.json().catch(() => ({}))) as {
        user?: UserProfile;
        message?: string;
      };

      if (!response.ok) {
        throw new Error(payload.message || "Gagal mengunggah foto profil.");
      }

      if (payload.user) {
        setUser(payload.user);
      }
      setFeedback({
        type: "success",
        message: isEn ? "Profile photo updated." : "Foto profil berhasil diperbarui.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof Error ? err.message : "Gagal mengunggah foto profil.",
      });
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function handleRemoveAvatar() {
    setFeedback(null);
    setRemovingAvatar(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>("/settings/avatar", {
        method: "DELETE",
      });
      if (res.user) {
        setUser(res.user);
      }
      setFeedback({
        type: "success",
        message: isEn ? "Profile photo removed." : "Foto profil berhasil dihapus.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError
            ? err.message
            : "Gagal menghapus foto profil.",
      });
    } finally {
      setRemovingAvatar(false);
    }
  }

  async function handleSaveProfile(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const trimmedName = nameInput.trim();
    const trimmedUsername = usernameInput.trim().toLowerCase();

    if (!trimmedName) {
      setFeedback({ type: "error", message: "Nama lengkap wajib diisi." });
      return;
    }
    if (trimmedUsername && !/^[a-z0-9_-]{3,30}$/.test(trimmedUsername)) {
      setFeedback({
        type: "error",
        message:
          "Username harus 3–30 karakter dan hanya boleh huruf kecil, angka, '_' atau '-'.",
      });
      return;
    }

    setSavingProfile(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>(
        "/settings/profile",
        {
          method: "PATCH",
          body: JSON.stringify({
            name: trimmedName,
            username: trimmedUsername || null,
          }),
        }
      );
      setUser(res.user);
      setNameInput(res.user.name ?? "");
      setUsernameInput(res.user.username ?? "");
      setFeedback({
        type: "success",
        message: isEn ? "Profile updated." : "Profil berhasil diperbarui.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError ? err.message : "Gagal memperbarui profil.",
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handleRequestEmailChange(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const trimmedEmail = newEmailInput.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes("@")) {
      setFeedback({
        type: "error",
        message: "Masukkan alamat email baru yang valid.",
      });
      return;
    }
    if (!emailChangePassword) {
      setFeedback({
        type: "error",
        message: "Masukkan password saat ini untuk konfirmasi.",
      });
      return;
    }

    setRequestingEmailChange(true);
    try {
      await apiRequest("/settings/email/request", {
        method: "POST",
        body: JSON.stringify({
          new_email: trimmedEmail,
          password: emailChangePassword,
        }),
      });
      setNewEmailInput("");
      setEmailChangePassword("");
      setFeedback({
        type: "success",
        message: isEn
          ? "Verification email sent. Check your new inbox for the link or token."
          : "Email verifikasi terkirim. Periksa inbox email baru kamu untuk tautan atau token verifikasi.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError
            ? err.message
            : "Gagal mengirim email verifikasi.",
      });
    } finally {
      setRequestingEmailChange(false);
    }
  }

  async function handleConfirmEmailChange(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);

    const token = emailVerifyToken.trim();
    if (!token) {
      setFeedback({
        type: "error",
        message: "Token verifikasi wajib diisi.",
      });
      return;
    }

    setConfirmingEmailChange(true);
    try {
      const res = await apiRequest<{ user: UserProfile }>(
        "/settings/email/confirm",
        {
          method: "POST",
          body: JSON.stringify({ token }),
        }
      );
      if (res.user) {
        setUser(res.user);
      }
      setEmailVerifyToken("");
      if (router.query.verify_email_token) {
        router.replace(
          { pathname: "/settings", query: { tab: "profile" } },
          undefined,
          { shallow: true }
        );
      }
      setFeedback({
        type: "success",
        message: isEn
          ? "Email address verified and updated."
          : "Alamat email berhasil diverifikasi dan diperbarui.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError
            ? err.message
            : "Token verifikasi tidak valid atau sudah kedaluwarsa.",
      });
    } finally {
      setConfirmingEmailChange(false);
    }
  }

  async function handleChangePassword(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (newPassword.length < 8) {
      setFeedback({
        type: "error",
        message: "Password baru minimal 8 karakter.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({
        type: "error",
        message: "Konfirmasi password baru tidak cocok.",
      });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await apiRequest<{
        message: string;
        revoked_other_sessions?: number;
      }>("/settings/password", {
        method: "POST",
        body: JSON.stringify({
          current_password: currentPassword,
          new_password: newPassword,
          confirm_password: confirmPassword,
        }),
      });
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      const revoked = res.revoked_other_sessions ?? 0;
      setFeedback({
        type: "success",
        message: `Password berhasil diubah. ${
          revoked > 0
            ? `${revoked} sesi perangkat lain telah dicabut.`
            : "Sesi ini tetap aktif."
        }`,
      });
      loadSecurityData();
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError ? err.message : "Gagal mengubah password.",
      });
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleStartTotpSetup() {
    setFeedback(null);
    setRecoveryCodes([]);
    setTotpCodeInput("");
    setSettingUpTotp(true);
    try {
      const res = await apiRequest<TotpSetupResponse>("/settings/2fa/setup", {
        method: "POST",
      });
      setTotpSetupData(res);
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError
            ? err.message
            : "Gagal memulai setup 2FA.",
      });
    } finally {
      setSettingUpTotp(false);
    }
  }

  async function handleEnableTotp(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    const cleaned = totpCodeInput.replace(/\s+/g, "");
    if (!/^\d{6}$/.test(cleaned)) {
      setFeedback({
        type: "error",
        message: "Masukkan kode verifikasi 6 digit dari aplikasi authenticator.",
      });
      return;
    }

    setEnablingTotp(true);
    try {
      const res = await apiRequest<{
        enabled: boolean;
        recovery_codes: string[];
      }>("/settings/2fa/enable", {
        method: "POST",
        body: JSON.stringify({ code: cleaned }),
      });
      setTotpEnabled(Boolean(res.enabled));
      setRecoveryCodes(res.recovery_codes ?? []);
      setRemainingRecoveryCodes(res.recovery_codes?.length ?? 0);
      setTotpSetupData(null);
      setTotpCodeInput("");
      setFeedback({
        type: "success",
        message: isEn
          ? "Two-factor authentication is now enabled. Save your recovery codes!"
          : "Two-factor authentication aktif! Simpan recovery codes kamu di tempat aman.",
      });
      loadSecurityData();
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError
            ? err.message
            : "Kode 6 digit tidak valid. Pastikan waktu perangkat akurat.",
      });
    } finally {
      setEnablingTotp(false);
    }
  }

  async function handleDisableTotp(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!disableTotpPassword) {
      setFeedback({
        type: "error",
        message: "Masukkan password akun untuk menonaktifkan 2FA.",
      });
      return;
    }

    setDisablingTotp(true);
    try {
      await apiRequest("/settings/2fa/disable", {
        method: "POST",
        body: JSON.stringify({ password: disableTotpPassword }),
      });
      setDisableTotpModalOpen(false);
      setDisableTotpPassword("");
      setTotpEnabled(false);
      setRemainingRecoveryCodes(0);
      setRecoveryCodes([]);
      setFeedback({
        type: "success",
        message: isEn
          ? "Two-factor authentication has been disabled."
          : "Two-factor authentication berhasil dinonaktifkan.",
      });
      loadSecurityData();
    } catch (err) {
      setDisableTotpModalOpen(false);
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError
            ? err.message
            : "Gagal menonaktifkan 2FA.",
      });
    } finally {
      setDisablingTotp(false);
    }
  }

  async function handleRegenerateRecoveryCodes(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!regenCodesPassword) {
      setFeedback({
        type: "error",
        message: "Masukkan password akun untuk memperbarui recovery codes.",
      });
      return;
    }

    setRegeneratingCodes(true);
    try {
      const res = await apiRequest<{ recovery_codes: string[] }>(
        "/settings/2fa/recovery-codes",
        {
          method: "POST",
          body: JSON.stringify({ password: regenCodesPassword }),
        }
      );
      setRegenCodesModalOpen(false);
      setRegenCodesPassword("");
      setRecoveryCodes(res.recovery_codes ?? []);
      setRemainingRecoveryCodes(res.recovery_codes?.length ?? 0);
      setFeedback({
        type: "success",
        message: isEn
          ? "New recovery codes generated. Previous codes are no longer valid."
          : "Recovery codes baru berhasil dibuat. Kode lama sudah tidak berlaku.",
      });
      loadSecurityData();
    } catch (err) {
      setRegenCodesModalOpen(false);
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError
            ? err.message
            : "Gagal membuat ulang recovery codes.",
      });
    } finally {
      setRegeneratingCodes(false);
    }
  }

  async function handleCopyText(text: string, successLabel: string) {
    try {
      await navigator.clipboard.writeText(text);
      setFeedback({ type: "success", message: successLabel });
    } catch {
      setFeedback({
        type: "error",
        message: "Gagal menyalin ke clipboard. Salin secara manual.",
      });
    }
  }

  async function handleRevokeSession(sessionId: string) {
    setFeedback(null);
    setRevokingId(sessionId);
    try {
      await apiRequest(`/settings/sessions/${sessionId}`, {
        method: "DELETE",
      });
      setFeedback({ type: "success", message: "Sesi berhasil dicabut." });
      loadSecurityData();
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError ? err.message : "Gagal mencabut sesi.",
      });
    } finally {
      setRevokingId(null);
    }
  }

  async function handleRevokeOtherSessions() {
    setFeedback(null);
    setRevokingOthers(true);
    try {
      const res = await apiRequest<{ revoked_count: number }>(
        "/settings/sessions/revoke-others",
        { method: "POST" }
      );
      setRevokeOthersModalOpen(false);
      setFeedback({
        type: "success",
        message: `${res.revoked_count ?? 0} sesi lain berhasil dicabut.`,
      });
      loadSecurityData();
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError
            ? err.message
            : "Gagal mencabut sesi perangkat lain.",
      });
    } finally {
      setRevokingOthers(false);
    }
  }

  async function handleSavePreferences(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSavingPrefs(true);
    try {
      const res = await apiRequest<{ preferences: UserPreferences }>(
        "/settings/preferences",
        {
          method: "PATCH",
          body: JSON.stringify(prefs),
        }
      );
      setPrefs(res.preferences);
      applyUiPreferences(res.preferences);
      setFeedback({
        type: "success",
        message:
          res.preferences.language === "en"
            ? "Preferences saved and applied."
            : "Preferensi tampilan berhasil disimpan dan diterapkan.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError
            ? err.message
            : "Gagal menyimpan preferensi tampilan.",
      });
    } finally {
      setSavingPrefs(false);
    }
  }

  function handleAddExcludedPath() {
    const cleaned = newPathInput.trim();
    if (!cleaned) return;
    if (cleaned.includes("..") || cleaned.startsWith("/")) {
      setFeedback({
        type: "error",
        message: "Path harus relatif dan tidak boleh mengandung '..'.",
      });
      return;
    }
    if (scanConfig.excluded_paths.includes(cleaned)) {
      setNewPathInput("");
      return;
    }
    setScanConfig((prev) => ({
      ...prev,
      excluded_paths: [...prev.excluded_paths, cleaned],
    }));
    setNewPathInput("");
  }

  function handleRemoveExcludedPath(target: string) {
    setScanConfig((prev) => ({
      ...prev,
      excluded_paths: prev.excluded_paths.filter((p) => p !== target),
    }));
  }

  async function handleSaveProjectScanConfig(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);

    if (!activeProjectId) {
      setFeedback({
        type: "error",
        message: isEn
          ? "Please select a project from the topbar first."
          : "Pilih proyek aktif di topbar terlebih dahulu.",
      });
      return;
    }

    if (
      !scanConfig.enable_security_analysis &&
      !scanConfig.enable_code_quality &&
      !scanConfig.enable_secret_detection &&
      !scanConfig.enable_dependency_analysis
    ) {
      setFeedback({
        type: "error",
        message: "Minimal satu modul analisis harus diaktifkan.",
      });
      return;
    }

    if (
      scanConfig.scan_timeout_seconds < 60 ||
      scanConfig.scan_timeout_seconds > 600
    ) {
      setFeedback({
        type: "error",
        message: "Scan timeout harus berada antara 60 hingga 600 detik.",
      });
      return;
    }

    setSavingScanConfig(true);
    try {
      const res = await apiRequest<{ scan_config: ScanConfig }>(
        `/projects/${activeProjectId}/scan-config`,
        {
          method: "PATCH",
          body: JSON.stringify(scanConfig),
        }
      );
      setScanConfig(res.scan_config);
      setFeedback({
        type: "success",
        message: isEn
          ? "Project scan configuration saved."
          : "Konfigurasi scan proyek berhasil disimpan.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError
            ? err.message
            : "Gagal menyimpan konfigurasi scan proyek.",
      });
    } finally {
      setSavingScanConfig(false);
    }
  }

  async function handleSaveNotificationPrefs(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    setSavingNotifPrefs(true);
    try {
      const res = await apiRequest<{
        notification_preferences: NotificationPreferences;
      }>("/settings/notification-preferences", {
        method: "PATCH",
        body: JSON.stringify({
          ...notifPrefs,
          account_security_alerts: true,
        }),
      });
      setNotifPrefs(res.notification_preferences);
      setFeedback({
        type: "success",
        message: isEn
          ? "Notification preferences saved."
          : "Preferensi notifikasi berhasil disimpan.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError
            ? err.message
            : "Gagal menyimpan preferensi notifikasi.",
      });
    } finally {
      setSavingNotifPrefs(false);
    }
  }

  async function handleSendTestEmail() {
    setFeedback(null);
    setSendingTestEmail(true);
    try {
      await apiRequest("/settings/notifications/test-email", {
        method: "POST",
      });
      setFeedback({
        type: "success",
        message: isEn
          ? `Test email sent to ${user?.email || "your inbox"}.`
          : `Email pengujian berhasil dikirim ke ${user?.email || "inbox kamu"}.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError
            ? err.message
            : "Gagal mengirim email pengujian SMTP.",
      });
    } finally {
      setSendingTestEmail(false);
    }
  }

  async function handleExportData() {
    setFeedback(null);
    setExportingData(true);
    try {
      const data = await apiRequest<Record<string, unknown>>(
        "/settings/export-data"
      );
      const blob = new Blob([JSON.stringify(data, null, 2)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `argus-account-export-${new Date()
        .toISOString()
        .slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setFeedback({
        type: "success",
        message: isEn
          ? "Account data exported as JSON."
          : "Data akun berhasil diunduh dalam format JSON.",
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError
            ? err.message
            : "Gagal mengekspor data akun.",
      });
    } finally {
      setExportingData(false);
    }
  }

  async function handleDeleteScanHistory() {
    setFeedback(null);
    setDeletingHistory(true);
    try {
      const res = await apiRequest<{ deleted_scans: number }>(
        "/settings/scan-history",
        { method: "DELETE" }
      );
      setDeleteHistoryModalOpen(false);
      setFeedback({
        type: "success",
        message: isEn
          ? `Deleted ${res.deleted_scans ?? 0} scan records.`
          : `${res.deleted_scans ?? 0} riwayat scan berhasil dihapus.`,
      });
    } catch (err) {
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError
            ? err.message
            : "Gagal menghapus riwayat scan.",
      });
    } finally {
      setDeletingHistory(false);
    }
  }

  async function handleDeleteAccount(e: FormEvent) {
    e.preventDefault();
    setFeedback(null);
    if (!confirmEmail.trim() || !confirmDeletePassword) {
      setFeedback({
        type: "error",
        message: "Email konfirmasi dan password wajib diisi.",
      });
      return;
    }

    setDeletingAccount(true);
    try {
      await apiRequest("/settings/delete-account", {
        method: "POST",
        body: JSON.stringify({
          email: confirmEmail.trim(),
          password: confirmDeletePassword,
        }),
      });
      clearToken();
      router.replace("/login");
    } catch (err) {
      setDeleteAccountModalOpen(false);
      setFeedback({
        type: "error",
        message:
          err instanceof ApiError ? err.message : "Gagal menghapus akun.",
      });
    } finally {
      setDeletingAccount(false);
    }
  }

  const initial = (user?.name || user?.email || "A")[0]?.toUpperCase() ?? "A";
  const otherSessionsCount = sessions.filter((s) => !s.is_current).length;

  const profileTitleMap: Record<ProfileSectionId, { id: string; en: string }> = {
    profile: { id: "Profil", en: "Profile" },
    security: { id: "Keamanan", en: "Security" },
    appearance: {
      id: "Tampilan & Preferensi",
      en: "Appearance & Preferences",
    },
    notifications: { id: "Notifikasi", en: "Notifications" },
    privacy: { id: "Data & Privasi", en: "Data & Privacy" },
    about: { id: "Tentang Argus", en: "About Argus" },
  };

  const pageTitle = isProfileMode
    ? isEn
      ? profileTitleMap[activeProfileSection].en
      : profileTitleMap[activeProfileSection].id
    : "Settings";

  // Sidebar Kedua khusus Settings Project (sejajar penuh di kanan sidebar utama)
  const projectSettingsSidebar = !isProfileMode ? (
    <div className="p-3.5 space-y-4">
      <div className="px-2 pt-1.5 pb-2 border-b border-zinc-800/80">
        <p className="text-xs font-semibold text-white">
          {isEn ? "Project Settings" : "Pengaturan Proyek"}
        </p>
        <p className="text-[11px] text-zinc-500 mt-0.5">
          {isEn
            ? "Applies to the active project"
            : "Berlaku untuk proyek aktif"}
        </p>
      </div>

      <div className="space-y-1">
        <p className="px-2 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
          {isEn ? "Analysis" : "Analisis"}
        </p>
        <button
          type="button"
          onClick={() => {
            setFeedback(null);
            setActiveProjectSection("scan");
          }}
          className={`w-full flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-left transition ${
            activeProjectSection === "scan"
              ? "bg-zinc-900 text-white font-medium border border-zinc-800"
              : "border border-transparent text-zinc-400 hover:bg-zinc-900/50 hover:text-white"
          }`}
        >
          <ScanLine
            className={`h-3.5 w-3.5 shrink-0 ${
              activeProjectSection === "scan" ? "text-white" : "text-zinc-500"
            }`}
            strokeWidth={1.5}
          />
          <span className="truncate">
            {isEn ? "Scan Configuration" : "Konfigurasi Scan"}
          </span>
        </button>
      </div>
    </div>
  ) : undefined;

  return (
    <AppShell
      title={pageTitle}
      userEmail={user?.email}
      secondarySidebar={projectSettingsSidebar}
    >
      <div className="space-y-6">
        {feedback && (
          <FeedbackBanner
            type={feedback.type}
            message={feedback.message}
            onClose={() => setFeedback(null)}
          />
        )}

        {/* ========================= */}
        {/* MODE 1: SETTINGS PROJECT  */}
        {/* ========================= */}
        {!isProfileMode && (
          <div className="space-y-5">
            {!activeProjectId ? (
              <div className="rounded-2xl border border-dashed border-zinc-800 bg-zinc-950 px-6 py-14 text-center space-y-4">
                <div className="mx-auto h-11 w-11 rounded-xl border border-zinc-800 bg-black flex items-center justify-center">
                  <FolderKanban
                    className="h-5 w-5 text-zinc-400"
                    strokeWidth={1.5}
                  />
                </div>
                <div className="space-y-1 max-w-md mx-auto">
                  <h3 className="text-sm font-semibold text-white">
                    {isEn
                      ? "No active project selected"
                      : "Belum ada proyek yang dipilih"}
                  </h3>
                  <p className="text-xs text-zinc-400 leading-relaxed">
                    {isEn
                      ? "Project settings apply to the project selected in the topbar switcher. Choose an existing project or create a new one to continue."
                      : "Pengaturan proyek berlaku untuk proyek yang dipilih di topbar atas. Pilih proyek yang ada atau buat proyek baru untuk mulai mengatur konfigurasi scan."}
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() =>
                      window.dispatchEvent(
                        new CustomEvent("argus:open-project-picker")
                      )
                    }
                    className="h-9 rounded-lg border border-zinc-700 bg-zinc-900 px-4 text-xs font-medium text-zinc-100 hover:border-zinc-500 transition"
                  >
                    {isEn ? "Select project" : "Pilih proyek"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      window.dispatchEvent(
                        new CustomEvent("argus:open-new-project")
                      )
                    }
                    className="h-9 inline-flex items-center gap-1.5 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-zinc-200 transition"
                  >
                    <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                    <span>
                      {isEn ? "Create new project" : "Buat proyek baru"}
                    </span>
                  </button>
                </div>
              </div>
            ) : (
              activeProjectSection === "scan" && (
                <SectionCard
                  title={isEn ? "Scan Configuration" : "Konfigurasi Scan"}
                  description={
                    isEn
                      ? "Configure analysis scanners, default severity filter, excluded paths, and timeout for the active project selected in the topbar."
                      : "Atur modul scanner, filter severity default, excluded paths, dan timeout khusus untuk proyek yang sedang dipilih di topbar."
                  }
                >
                  <form onSubmit={handleSaveProjectScanConfig}>
                    <SettingRow
                      title="Security Analysis"
                      description="Deteksi pola kerentanan keamanan menggunakan Semgrep."
                      control={
                        <Toggle
                          label="Security Analysis"
                          disabled={loadingScanConfig || savingScanConfig}
                          checked={scanConfig.enable_security_analysis}
                          onChange={(next) =>
                            setScanConfig((prev) => ({
                              ...prev,
                              enable_security_analysis: next,
                            }))
                          }
                        />
                      }
                    />
                    <SettingRow
                      title="Code Quality Analysis"
                      description="Deteksi code smell, potensi bug, dan pola mencurigakan."
                      control={
                        <Toggle
                          label="Code Quality Analysis"
                          disabled={loadingScanConfig || savingScanConfig}
                          checked={scanConfig.enable_code_quality}
                          onChange={(next) =>
                            setScanConfig((prev) => ({
                              ...prev,
                              enable_code_quality: next,
                            }))
                          }
                        />
                      }
                    />
                    <SettingRow
                      title="Secret Detection"
                      description="Deteksi API key, token, dan kredensial sensitif menggunakan Gitleaks."
                      control={
                        <Toggle
                          label="Secret Detection"
                          disabled={loadingScanConfig || savingScanConfig}
                          checked={scanConfig.enable_secret_detection}
                          onChange={(next) =>
                            setScanConfig((prev) => ({
                              ...prev,
                              enable_secret_detection: next,
                            }))
                          }
                        />
                      }
                    />
                    <SettingRow
                      title="Dependency Analysis"
                      description="Pemeriksaan kerentanan library menggunakan OSV-Scanner."
                      control={
                        <Toggle
                          label="Dependency Analysis"
                          disabled={loadingScanConfig || savingScanConfig}
                          checked={scanConfig.enable_dependency_analysis}
                          onChange={(next) =>
                            setScanConfig((prev) => ({
                              ...prev,
                              enable_dependency_analysis: next,
                            }))
                          }
                        />
                      }
                    />
                    <SettingRow
                      title="Default severity filter"
                      description="Filter tampilan default di Finding Explorer (tidak menonaktifkan deteksi di database)."
                      control={
                        <select
                          disabled={loadingScanConfig || savingScanConfig}
                          value={scanConfig.default_severity_filter}
                          onChange={(e) =>
                            setScanConfig((prev) => ({
                              ...prev,
                              default_severity_filter: e.target
                                .value as ScanConfig["default_severity_filter"],
                            }))
                          }
                          className="h-8 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
                        >
                          <option value="all">All Severities</option>
                          <option value="critical">Critical</option>
                          <option value="high">High & above</option>
                          <option value="medium">Medium & above</option>
                          <option value="low">Low & above</option>
                        </select>
                      }
                    />

                    <div className="py-4 border-b border-zinc-800/80 space-y-3">
                      <div>
                        <p className="text-xs font-medium text-zinc-100">
                          Excluded paths
                        </p>
                        <p className="text-[11px] text-zinc-500 mt-0.5">
                          Folder atau file relatif yang dilewati saat analisis.
                        </p>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          value={newPathInput}
                          onChange={(e) => setNewPathInput(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              handleAddExcludedPath();
                            }
                          }}
                          placeholder="contoh: .cache/ atau generated/"
                          className="flex-1 h-8 rounded-lg border border-zinc-800 bg-black px-3 text-xs font-mono text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
                        />
                        <button
                          type="button"
                          onClick={handleAddExcludedPath}
                          className="h-8 inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-zinc-100 hover:border-zinc-500 transition"
                        >
                          <Plus className="h-3.5 w-3.5" strokeWidth={2} />
                          <span>Tambah</span>
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {scanConfig.excluded_paths.length === 0 ? (
                          <p className="text-[11px] text-zinc-500">
                            Tidak ada path yang dikecualikan.
                          </p>
                        ) : (
                          scanConfig.excluded_paths.map((path) => (
                            <span
                              key={path}
                              className="inline-flex items-center gap-1.5 rounded-full border border-zinc-800 bg-black px-2.5 py-1 text-[11px] font-mono text-zinc-200"
                            >
                              <span>{path}</span>
                              <button
                                type="button"
                                onClick={() => handleRemoveExcludedPath(path)}
                                className="text-zinc-500 hover:text-white transition"
                                aria-label={`Hapus ${path}`}
                              >
                                <X className="h-3 w-3" strokeWidth={2} />
                              </button>
                            </span>
                          ))
                        )}
                      </div>
                    </div>

                    <SettingRow
                      title="Scan timeout (seconds)"
                      description="Rentang aman: minimum 60 detik, maksimum 600 detik."
                      control={
                        <input
                          type="number"
                          min={60}
                          max={600}
                          step={10}
                          disabled={loadingScanConfig || savingScanConfig}
                          value={scanConfig.scan_timeout_seconds}
                          onChange={(e) =>
                            setScanConfig((prev) => ({
                              ...prev,
                              scan_timeout_seconds:
                                Number(e.target.value) || 300,
                            }))
                          }
                          className="h-8 w-24 rounded-lg border border-zinc-800 bg-black px-3 text-xs font-mono text-zinc-100 focus:border-zinc-500 focus:outline-none"
                        />
                      }
                    />

                    <div className="pt-4 flex justify-end">
                      <button
                        type="submit"
                        disabled={loadingScanConfig || savingScanConfig}
                        className="h-9 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-50 transition"
                      >
                        {savingScanConfig
                          ? "Menyimpan..."
                          : isEn
                            ? "Save scan config"
                            : "Simpan konfigurasi"}
                      </button>
                    </div>
                  </form>
                </SectionCard>
              )
            )}
          </div>
        )}

        {/* ========================= */}
        {/* MODE 2: SETTINGS PROFIL   */}
        {/* ========================= */}
        {isProfileMode && (
          <div className="space-y-5">
            {activeProfileSection === "profile" && (
              <>
                <SectionCard
                  title={isEn ? "Profile" : "Profil"}
                  description={
                    isEn
                      ? "Your identity and account profile information."
                      : "Informasi identitas dan profil pengguna akun Argus."
                  }
                >
                  <SettingRow
                    title={isEn ? "Profile picture" : "Foto profil"}
                    description={
                      isEn
                        ? "Upload PNG, JPG, or WebP (max 2 MB) to Supabase Storage."
                        : "Unggah gambar PNG, JPG, atau WebP (maks. 2 MB) ke Supabase Storage."
                    }
                    control={
                      <div className="flex items-center gap-2.5">
                        <div className="h-10 w-10 rounded-full border border-zinc-700 bg-zinc-900 overflow-hidden flex items-center justify-center text-sm font-semibold text-white shrink-0">
                          {user?.avatar_path ? (
                            <img
                              src={user.avatar_path}
                              alt="Avatar"
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            initial
                          )}
                        </div>
                        <input
                          ref={avatarInputRef}
                          type="file"
                          accept="image/png,image/jpeg,image/webp"
                          onChange={handleAvatarChange}
                          className="hidden"
                        />
                        <button
                          type="button"
                          disabled={uploadingAvatar || removingAvatar}
                          onClick={() => avatarInputRef.current?.click()}
                          className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-zinc-100 hover:border-zinc-500 disabled:opacity-50 transition"
                        >
                          <Upload className="h-3.5 w-3.5" strokeWidth={1.5} />
                          <span>
                            {uploadingAvatar ? "Mengunggah..." : "Upload"}
                          </span>
                        </button>
                        {user?.avatar_path && (
                          <button
                            type="button"
                            disabled={uploadingAvatar || removingAvatar}
                            onClick={handleRemoveAvatar}
                            className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-black px-2.5 text-xs text-zinc-400 hover:border-red-800 hover:text-red-300 disabled:opacity-50 transition"
                            aria-label="Hapus foto profil"
                          >
                            <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                          </button>
                        )}
                      </div>
                    }
                  />

                  <form
                    onSubmit={handleSaveProfile}
                    className="py-4 space-y-4 border-b border-zinc-800/80"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="settings-full-name"
                          className="block text-xs font-medium text-zinc-200 mb-1.5"
                        >
                          {isEn ? "Full name" : "Nama lengkap"}
                        </label>
                        <input
                          id="settings-full-name"
                          type="text"
                          required
                          maxLength={120}
                          disabled={loadingUser || savingProfile}
                          value={nameInput}
                          onChange={(e) => setNameInput(e.target.value)}
                          placeholder="Nama lengkap kamu"
                          className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none disabled:opacity-50 transition"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="settings-username"
                          className="block text-xs font-medium text-zinc-200 mb-1.5"
                        >
                          Username
                        </label>
                        <input
                          id="settings-username"
                          type="text"
                          maxLength={30}
                          disabled={loadingUser || savingProfile}
                          value={usernameInput}
                          onChange={(e) =>
                            setUsernameInput(e.target.value.toLowerCase())
                          }
                          placeholder="contoh: ardi_dev"
                          className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs font-mono text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none disabled:opacity-50 transition"
                        />
                        <p className="mt-1 text-[10px] text-zinc-500">
                          3–30 karakter: huruf kecil, angka, _ dan - (unik).
                        </p>
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={loadingUser || savingProfile}
                        className="h-9 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-50 transition"
                      >
                        {savingProfile
                          ? "Menyimpan..."
                          : isEn
                            ? "Save profile"
                            : "Simpan profil"}
                      </button>
                    </div>
                  </form>

                  <SettingRow
                    title={isEn ? "Account created" : "Tanggal pembuatan akun"}
                    description={
                      user?.created_at
                        ? new Date(user.created_at).toLocaleDateString(
                            isEn ? "en-US" : "id-ID",
                            {
                              day: "numeric",
                              month: "long",
                              year: "numeric",
                            }
                          )
                        : "Tidak tersedia"
                    }
                  />
                </SectionCard>

                <SectionCard
                  title={isEn ? "Email Address" : "Alamat Email"}
                  description={
                    isEn
                      ? `Current email: ${user?.email || "..."}. Changes require SMTP verification.`
                      : `Email saat ini: ${user?.email || "..."}. Perubahan memerlukan verifikasi via SMTP.`
                  }
                >
                  <form
                    onSubmit={handleRequestEmailChange}
                    className="py-4 space-y-4 border-b border-zinc-800/80"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label
                          htmlFor="new-email-input"
                          className="block text-xs font-medium text-zinc-200 mb-1.5"
                        >
                          {isEn ? "New email address" : "Email baru"}
                        </label>
                        <input
                          id="new-email-input"
                          type="email"
                          required
                          disabled={requestingEmailChange}
                          value={newEmailInput}
                          onChange={(e) => setNewEmailInput(e.target.value)}
                          placeholder="new-email@example.com"
                          className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none disabled:opacity-50 transition"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="email-change-password"
                          className="block text-xs font-medium text-zinc-200 mb-1.5"
                        >
                          {isEn ? "Current password" : "Password saat ini"}
                        </label>
                        <input
                          id="email-change-password"
                          type="password"
                          required
                          disabled={requestingEmailChange}
                          value={emailChangePassword}
                          onChange={(e) =>
                            setEmailChangePassword(e.target.value)
                          }
                          placeholder="Konfirmasi password"
                          className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none disabled:opacity-50 transition"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={requestingEmailChange}
                        className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-4 text-xs font-medium text-zinc-100 hover:border-zinc-500 disabled:opacity-50 transition"
                      >
                        <Mail className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>
                          {requestingEmailChange
                            ? "Mengirim..."
                            : isEn
                              ? "Send verification email"
                              : "Kirim email verifikasi"}
                        </span>
                      </button>
                    </div>
                  </form>

                  <form
                    onSubmit={handleConfirmEmailChange}
                    className="pt-4 space-y-3"
                  >
                    <div>
                      <label
                        htmlFor="email-verify-token"
                        className="block text-xs font-medium text-zinc-200 mb-1.5"
                      >
                        {isEn
                          ? "Verify with token from email"
                          : "Verifikasi token dari email"}
                      </label>
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          id="email-verify-token"
                          type="text"
                          disabled={confirmingEmailChange}
                          value={emailVerifyToken}
                          onChange={(e) => setEmailVerifyToken(e.target.value)}
                          placeholder="Tempel token verifikasi (berlaku 30 menit)"
                          className="flex-1 h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs font-mono text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none disabled:opacity-50 transition"
                        />
                        <button
                          type="submit"
                          disabled={
                            confirmingEmailChange || !emailVerifyToken.trim()
                          }
                          className="h-9 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-40 transition"
                        >
                          {confirmingEmailChange
                            ? "Memverifikasi..."
                            : isEn
                              ? "Confirm email"
                              : "Konfirmasi email"}
                        </button>
                      </div>
                    </div>
                  </form>
                </SectionCard>
              </>
            )}

            {activeProfileSection === "security" && (
              <>
                <SectionCard
                  title={isEn ? "Change Password" : "Ubah Password"}
                  description={
                    isEn
                      ? "Other device sessions will be revoked automatically after changing your password."
                      : "Setelah password berubah, sesi perangkat lain akan otomatis dicabut sementara sesi ini tetap aktif."
                  }
                >
                  <form
                    onSubmit={handleChangePassword}
                    className="py-4 space-y-4"
                  >
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                      <div>
                        <label
                          htmlFor="current-password"
                          className="block text-xs font-medium text-zinc-200 mb-1.5"
                        >
                          Current password
                        </label>
                        <input
                          id="current-password"
                          type="password"
                          required
                          autoComplete="current-password"
                          value={currentPassword}
                          onChange={(e) => setCurrentPassword(e.target.value)}
                          placeholder="Password saat ini"
                          className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none transition"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="new-password"
                          className="block text-xs font-medium text-zinc-200 mb-1.5"
                        >
                          New password
                        </label>
                        <input
                          id="new-password"
                          type="password"
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={newPassword}
                          onChange={(e) => setNewPassword(e.target.value)}
                          placeholder="Minimal 8 karakter"
                          className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none transition"
                        />
                      </div>
                      <div>
                        <label
                          htmlFor="confirm-password"
                          className="block text-xs font-medium text-zinc-200 mb-1.5"
                        >
                          Confirm new password
                        </label>
                        <input
                          id="confirm-password"
                          type="password"
                          required
                          minLength={8}
                          autoComplete="new-password"
                          value={confirmPassword}
                          onChange={(e) => setConfirmPassword(e.target.value)}
                          placeholder="Ulangi password baru"
                          className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none transition"
                        />
                      </div>
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={savingPassword}
                        className="h-9 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-50 transition"
                      >
                        {savingPassword ? "Memperbarui..." : "Update password"}
                      </button>
                    </div>
                  </form>
                </SectionCard>

                <SectionCard
                  title="Two-Factor Authentication (TOTP)"
                  description={
                    isEn
                      ? "Protect your account with a 6-digit authenticator app code and recovery codes."
                      : "Lindungi akun kamu dengan kode 6 digit dari aplikasi authenticator dan recovery codes."
                  }
                  action={
                    totpEnabled ? (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold text-black">
                        <ShieldCheck className="h-3.5 w-3.5" strokeWidth={2} />
                        <span>{isEn ? "Enabled" : "Aktif"}</span>
                      </span>
                    ) : (
                      <StatusBadge label={isEn ? "Disabled" : "Nonaktif"} />
                    )
                  }
                >
                  {!totpEnabled ? (
                    <>
                      <SettingRow
                        title={
                          isEn
                            ? "Authenticator app"
                            : "Aplikasi Authenticator"
                        }
                        description={
                          isEn
                            ? "Use Google Authenticator, Authy, 1Password, or any TOTP app."
                            : "Gunakan Google Authenticator, Authy, 1Password, atau aplikasi TOTP lainnya."
                        }
                        control={
                          !totpSetupData ? (
                            <button
                              type="button"
                              disabled={settingUpTotp || loadingSecurity}
                              onClick={handleStartTotpSetup}
                              className="h-8 inline-flex items-center gap-1.5 rounded-lg bg-white px-3.5 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-50 transition"
                            >
                              <KeyRound
                                className="h-3.5 w-3.5"
                                strokeWidth={1.75}
                              />
                              <span>
                                {settingUpTotp
                                  ? "Menyiapkan..."
                                  : isEn
                                    ? "Setup 2FA"
                                    : "Aktifkan 2FA"}
                              </span>
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => {
                                setTotpSetupData(null);
                                setTotpCodeInput("");
                              }}
                              className="h-8 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-300 hover:border-zinc-600 hover:text-white transition"
                            >
                              {isEn ? "Cancel setup" : "Batal"}
                            </button>
                          )
                        }
                      />

                      {totpSetupData && (
                        <div className="mt-4 rounded-xl border border-zinc-800 bg-black p-4 sm:p-5 space-y-4">
                          <div className="flex flex-col sm:flex-row gap-5 items-start">
                            <div className="rounded-xl bg-white p-2.5 shrink-0">
                              <img
                                src={totpSetupData.qr_code_data_url}
                                alt="2FA QR Code"
                                className="h-36 w-36"
                              />
                            </div>
                            <div className="space-y-3 min-w-0 flex-1">
                              <div>
                                <p className="text-xs font-semibold text-white">
                                  {isEn
                                    ? "1. Scan QR code with your authenticator app"
                                    : "1. Pindai QR code dengan aplikasi authenticator"}
                                </p>
                                <p className="text-[11px] text-zinc-400 mt-1">
                                  {isEn
                                    ? "Or enter the secret key below manually:"
                                    : "Atau masukkan kunci rahasia di bawah ini secara manual:"}
                                </p>
                              </div>
                              <div className="flex items-center gap-2">
                                <code className="flex-1 truncate rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-[11px] font-mono text-zinc-200">
                                  {totpSetupData.secret}
                                </code>
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopyText(
                                      totpSetupData.secret,
                                      "Secret key disalin ke clipboard."
                                    )
                                  }
                                  className="h-8 inline-flex items-center gap-1 rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 text-xs text-zinc-200 hover:border-zinc-500 transition shrink-0"
                                >
                                  <Copy
                                    className="h-3.5 w-3.5"
                                    strokeWidth={1.5}
                                  />
                                  <span>Copy</span>
                                </button>
                              </div>

                              <form
                                onSubmit={handleEnableTotp}
                                className="pt-2 space-y-2"
                              >
                                <label
                                  htmlFor="totp-verify-code"
                                  className="block text-xs font-semibold text-white"
                                >
                                  {isEn
                                    ? "2. Enter the 6-digit verification code"
                                    : "2. Masukkan kode verifikasi 6 digit"}
                                </label>
                                <div className="flex flex-col sm:flex-row gap-2">
                                  <input
                                    id="totp-verify-code"
                                    type="text"
                                    inputMode="numeric"
                                    maxLength={6}
                                    required
                                    value={totpCodeInput}
                                    onChange={(e) =>
                                      setTotpCodeInput(
                                        e.target.value.replace(/\D/g, "")
                                      )
                                    }
                                    placeholder="123456"
                                    className="w-full sm:w-40 h-9 rounded-lg border border-zinc-800 bg-zinc-950 px-3 text-xs font-mono tracking-widest text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
                                  />
                                  <button
                                    type="submit"
                                    disabled={
                                      enablingTotp ||
                                      totpCodeInput.length !== 6
                                    }
                                    className="h-9 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-40 transition"
                                  >
                                    {enablingTotp
                                      ? "Memverifikasi..."
                                      : isEn
                                        ? "Verify & Enable"
                                        : "Verifikasi & Aktifkan"}
                                  </button>
                                </div>
                              </form>
                            </div>
                          </div>
                        </div>
                      )}
                    </>
                  ) : (
                    <>
                      <SettingRow
                        title={
                          isEn
                            ? "Recovery codes"
                            : "Kode Pemulihan (Recovery Codes)"
                        }
                        description={
                          isEn
                            ? `${remainingRecoveryCodes} unused recovery codes remaining.`
                            : `Tersisa ${remainingRecoveryCodes} kode pemulihan yang belum terpakai.`
                        }
                        control={
                          <button
                            type="button"
                            onClick={() => {
                              setRegenCodesPassword("");
                              setRegenCodesModalOpen(true);
                            }}
                            className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-zinc-100 hover:border-zinc-500 transition"
                          >
                            <RefreshCw
                              className="h-3.5 w-3.5"
                              strokeWidth={1.5}
                            />
                            <span>
                              {isEn ? "Regenerate codes" : "Buat ulang kode"}
                            </span>
                          </button>
                        }
                      />
                      <SettingRow
                        title={isEn ? "Disable 2FA" : "Nonaktifkan 2FA"}
                        description={
                          isEn
                            ? "Requires your current password confirmation."
                            : "Memerlukan konfirmasi password akun kamu saat ini."
                        }
                        control={
                          <button
                            type="button"
                            onClick={() => {
                              setDisableTotpPassword("");
                              setDisableTotpModalOpen(true);
                            }}
                            className="h-8 rounded-lg border border-red-900/80 bg-red-950/30 px-3.5 text-xs text-red-200 hover:bg-red-900/50 transition"
                          >
                            {isEn ? "Disable 2FA" : "Nonaktifkan 2FA"}
                          </button>
                        }
                      />
                    </>
                  )}

                  {recoveryCodes.length > 0 && (
                    <div className="mt-4 rounded-xl border border-zinc-700 bg-black p-4 space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-semibold text-white">
                            {isEn
                              ? "Save your recovery codes"
                              : "Simpan recovery codes kamu sekarang"}
                          </p>
                          <p className="text-[11px] text-zinc-400 mt-0.5">
                            {isEn
                              ? "These codes are shown only once. Each code can be used once if you lose access to your authenticator."
                              : "Kode ini hanya ditampilkan sekali. Setiap kode hanya dapat dipakai satu kali jika kamu kehilangan akses ke authenticator."}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(
                              recoveryCodes.join("\n"),
                              "Semua recovery codes disalin."
                            )
                          }
                          className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3 text-xs text-zinc-100 hover:border-zinc-500 transition self-start sm:self-center shrink-0"
                        >
                          <Copy className="h-3.5 w-3.5" strokeWidth={1.5} />
                          <span>{isEn ? "Copy all" : "Salin semua"}</span>
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {recoveryCodes.map((code) => (
                          <div
                            key={code}
                            className="rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-center text-xs font-mono text-zinc-100"
                          >
                            {code}
                          </div>
                        ))}
                      </div>
                      <div className="flex justify-end">
                        <button
                          type="button"
                          onClick={() => setRecoveryCodes([])}
                          className="text-[11px] text-zinc-400 hover:text-white transition"
                        >
                          {isEn
                            ? "I have saved these codes"
                            : "Saya sudah menyimpannya"}
                        </button>
                      </div>
                    </div>
                  )}
                </SectionCard>

                <SectionCard
                  title={isEn ? "Active Sessions" : "Sesi Aktif"}
                  description="Daftar perangkat yang sedang login ke akun Argus kamu."
                  action={
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={loadSecurityData}
                        disabled={loadingSecurity}
                        className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
                      >
                        <RefreshCw className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>Refresh</span>
                      </button>
                      <button
                        type="button"
                        disabled={otherSessionsCount === 0}
                        onClick={() => setRevokeOthersModalOpen(true)}
                        className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white disabled:opacity-40 disabled:cursor-not-allowed transition"
                      >
                        <LogOut className="h-3.5 w-3.5" strokeWidth={1.5} />
                        <span>Sign out others</span>
                      </button>
                    </div>
                  }
                >
                  {loadingSecurity ? (
                    <div className="py-6 text-xs text-zinc-500">
                      Memuat daftar sesi aktif...
                    </div>
                  ) : sessions.length === 0 ? (
                    <div className="py-6 text-xs text-zinc-500">
                      Belum ada sesi yang tercatat. Coba logout dan login ulang
                      setelah migrasi Fase 1 diterapkan.
                    </div>
                  ) : (
                    <div className="divide-y divide-zinc-800/80">
                      {sessions.map((session) => (
                        <div
                          key={session.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 py-3.5"
                        >
                          <div className="flex items-start gap-3 min-w-0">
                            <div className="h-8 w-8 rounded-lg border border-zinc-800 bg-black flex items-center justify-center shrink-0">
                              <Laptop
                                className="h-4 w-4 text-zinc-400"
                                strokeWidth={1.5}
                              />
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <p className="text-xs font-medium text-zinc-100">
                                  {session.device_name}
                                </p>
                                {session.is_current && (
                                  <span className="inline-flex rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-black">
                                    Sesi ini
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-zinc-500 mt-0.5">
                                IP: {session.ip_address || "Tidak diketahui"} ·
                                Aktif:{" "}
                                {new Date(
                                  session.last_active_at
                                ).toLocaleString(isEn ? "en-US" : "id-ID")}
                              </p>
                            </div>
                          </div>

                          {!session.is_current && (
                            <button
                              type="button"
                              disabled={revokingId === session.id}
                              onClick={() => handleRevokeSession(session.id)}
                              className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-300 hover:border-red-800 hover:text-red-300 disabled:opacity-50 transition self-start sm:self-center"
                            >
                              <Trash2
                                className="h-3.5 w-3.5"
                                strokeWidth={1.5}
                              />
                              <span>
                                {revokingId === session.id
                                  ? "Mencabut..."
                                  : "Cabut"}
                              </span>
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </SectionCard>

                <SectionCard
                  title={
                    isEn ? "Recent Security Activity" : "Aktivitas Keamanan"
                  }
                  description="Riwayat aktivitas akun dan perubahan keamanan terbaru (tanpa password atau token)."
                >
                  {loadingSecurity ? (
                    <div className="py-6 text-xs text-zinc-500">
                      Memuat aktivitas keamanan...
                    </div>
                  ) : activities.length === 0 ? (
                    <div className="py-6 text-xs text-zinc-500">
                      Belum ada aktivitas keamanan yang tercatat.
                    </div>
                  ) : (
                    <div className="divide-y divide-zinc-800/80">
                      {activities.map((item) => (
                        <div
                          key={item.id}
                          className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 py-3"
                        >
                          <div>
                            <p className="text-xs font-medium text-zinc-200">
                              {formatActionLabel(item.action)}
                            </p>
                            <p className="text-[11px] font-mono text-zinc-500 mt-0.5">
                              {item.action}
                            </p>
                          </div>
                          <span className="text-[11px] text-zinc-500 tabular-nums whitespace-nowrap">
                            {new Date(item.created_at).toLocaleString(
                              isEn ? "en-US" : "id-ID"
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </SectionCard>
              </>
            )}

            {activeProfileSection === "appearance" && (
              <SectionCard
                title={
                  isEn ? "Appearance & Preferences" : "Tampilan & Preferensi"
                }
                description={
                  isEn
                    ? "Customize theme, language, timezone, and layout preferences. Saved to your account."
                    : "Sesuaikan tema, bahasa, zona waktu, dan tata letak. Disimpan ke akun kamu."
                }
              >
                <form onSubmit={handleSavePreferences}>
                  <SettingRow
                    title={isEn ? "Theme" : "Tema"}
                    description={
                      isEn
                        ? "Choose your interface appearance (Dark, Light, System)."
                        : "Pilih tampilan antarmuka aplikasi (Dark, Light, System)."
                    }
                    control={
                      <select
                        disabled={loadingPrefs || savingPrefs}
                        value={prefs.theme}
                        onChange={(e) =>
                          setPrefs((prev) => ({
                            ...prev,
                            theme: e.target.value as UserPreferences["theme"],
                          }))
                        }
                        className="h-8 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
                      >
                        <option value="dark">Dark</option>
                        <option value="light">Light</option>
                        <option value="system">System</option>
                      </select>
                    }
                  />
                  <SettingRow
                    title={isEn ? "Language" : "Bahasa"}
                    description={
                      isEn
                        ? "Applied to the AppShell sidebar and Settings page."
                        : "Diterapkan pada sidebar AppShell dan halaman Settings."
                    }
                    control={
                      <select
                        disabled={loadingPrefs || savingPrefs}
                        value={prefs.language}
                        onChange={(e) =>
                          setPrefs((prev) => ({
                            ...prev,
                            language: e.target.value as "id" | "en",
                          }))
                        }
                        className="h-8 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
                      >
                        <option value="id">Indonesian</option>
                        <option value="en">English</option>
                      </select>
                    }
                  />
                  <SettingRow
                    title={isEn ? "Timezone" : "Zona waktu"}
                    description={
                      isEn
                        ? "Used for scan history and report timestamps."
                        : "Digunakan untuk tampilan waktu riwayat scan dan laporan."
                    }
                    control={
                      <select
                        disabled={loadingPrefs || savingPrefs}
                        value={prefs.timezone}
                        onChange={(e) =>
                          setPrefs((prev) => ({
                            ...prev,
                            timezone: e.target.value,
                          }))
                        }
                        className="h-8 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
                      >
                        {TIMEZONE_OPTIONS.map((tz) => (
                          <option key={tz.value} value={tz.value}>
                            {tz.label}
                          </option>
                        ))}
                      </select>
                    }
                  />
                  <SettingRow
                    title={isEn ? "Date format" : "Format tanggal"}
                    description={
                      isEn
                        ? "Date format for tables and reports."
                        : "Format tanggal pada tabel dan laporan."
                    }
                    control={
                      <select
                        disabled={loadingPrefs || savingPrefs}
                        value={prefs.date_format}
                        onChange={(e) =>
                          setPrefs((prev) => ({
                            ...prev,
                            date_format: e.target
                              .value as UserPreferences["date_format"],
                          }))
                        }
                        className="h-8 rounded-lg border border-zinc-800 bg-black px-3 text-xs font-mono text-zinc-100 focus:border-zinc-500 focus:outline-none"
                      >
                        <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                        <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                        <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                      </select>
                    }
                  />
                  <SettingRow
                    title={
                      isEn ? "Default landing page" : "Halaman awal default"
                    }
                    description={
                      isEn
                        ? "First page opened after signing in."
                        : "Halaman pertama yang dibuka setelah login."
                    }
                    control={
                      <select
                        disabled={loadingPrefs || savingPrefs}
                        value={prefs.default_landing_page}
                        onChange={(e) =>
                          setPrefs((prev) => ({
                            ...prev,
                            default_landing_page: e.target
                              .value as UserPreferences["default_landing_page"],
                          }))
                        }
                        className="h-8 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 focus:border-zinc-500 focus:outline-none"
                      >
                        <option value="/dashboard">Dashboard</option>
                        <option value="/projects">Projects</option>
                      </select>
                    }
                  />
                  <SettingRow
                    title={
                      isEn ? "Compact interface mode" : "Mode tampilan kompak"
                    }
                    description={
                      isEn
                        ? "Reduce spacing across the dashboard layout."
                        : "Kurangi jarak antar elemen untuk menampilkan lebih banyak data."
                    }
                    control={
                      <Toggle
                        label="Compact mode"
                        disabled={loadingPrefs || savingPrefs}
                        checked={prefs.compact_mode}
                        onChange={(next) =>
                          setPrefs((prev) => ({ ...prev, compact_mode: next }))
                        }
                      />
                    }
                  />

                  <div className="pt-4 flex justify-end">
                    <button
                      type="submit"
                      disabled={loadingPrefs || savingPrefs}
                      className="h-9 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-50 transition"
                    >
                      {savingPrefs
                        ? "Menyimpan..."
                        : isEn
                          ? "Save preferences"
                          : "Simpan preferensi"}
                    </button>
                  </div>
                </form>
              </SectionCard>
            )}

            {activeProfileSection === "notifications" && (
              <SectionCard
                title={isEn ? "Notifications" : "Notifikasi"}
                description={
                  isEn
                    ? "Manage in-app and SMTP email notification preferences."
                    : "Preferensi pemberitahuan in-app dan email SMTP untuk aktivitas proyek dan hasil scan."
                }
              >
                <form onSubmit={handleSaveNotificationPrefs}>
                  <SettingRow
                    title="Scan completed"
                    description="Beri tahu saat proses analisis proyek selesai."
                    control={
                      <Toggle
                        label="Scan completed"
                        disabled={loadingNotifPrefs || savingNotifPrefs}
                        checked={notifPrefs.scan_completed}
                        onChange={(next) =>
                          setNotifPrefs((prev) => ({
                            ...prev,
                            scan_completed: next,
                          }))
                        }
                      />
                    }
                  />
                  <SettingRow
                    title="Scan failed"
                    description="Beri tahu saat proses analisis mengalami kegagalan."
                    control={
                      <Toggle
                        label="Scan failed"
                        disabled={loadingNotifPrefs || savingNotifPrefs}
                        checked={notifPrefs.scan_failed}
                        onChange={(next) =>
                          setNotifPrefs((prev) => ({
                            ...prev,
                            scan_failed: next,
                          }))
                        }
                      />
                    }
                  />
                  <SettingRow
                    title="Critical findings detected"
                    description="Peringatan ketika ditemukan masalah berisiko Critical."
                    control={
                      <Toggle
                        label="Critical findings detected"
                        disabled={loadingNotifPrefs || savingNotifPrefs}
                        checked={notifPrefs.critical_findings}
                        onChange={(next) =>
                          setNotifPrefs((prev) => ({
                            ...prev,
                            critical_findings: next,
                          }))
                        }
                      />
                    }
                  />
                  <SettingRow
                    title="High severity findings detected"
                    description="Peringatan ketika ditemukan masalah berisiko High."
                    control={
                      <Toggle
                        label="High severity findings detected"
                        disabled={loadingNotifPrefs || savingNotifPrefs}
                        checked={notifPrefs.high_findings}
                        onChange={(next) =>
                          setNotifPrefs((prev) => ({
                            ...prev,
                            high_findings: next,
                          }))
                        }
                      />
                    }
                  />
                  <SettingRow
                    title="Project activity"
                    description="Ringkasan aktivitas upload dan perubahan proyek."
                    control={
                      <Toggle
                        label="Project activity"
                        disabled={loadingNotifPrefs || savingNotifPrefs}
                        checked={notifPrefs.project_activity}
                        onChange={(next) =>
                          setNotifPrefs((prev) => ({
                            ...prev,
                            project_activity: next,
                          }))
                        }
                      />
                    }
                  />
                  <SettingRow
                    title="Account security alerts"
                    description="Peringatan keamanan penting selalu aktif untuk notifikasi in-app."
                    control={<Toggle checked={true} disabled />}
                    badge="Selalu ON"
                  />
                  <SettingRow
                    title="In-app notification bell"
                    description="Tampilkan notifikasi pada dropdown lonceng di header AppShell."
                    control={
                      <Toggle
                        label="In-app notification bell"
                        disabled={loadingNotifPrefs || savingNotifPrefs}
                        checked={notifPrefs.in_app_enabled}
                        onChange={(next) =>
                          setNotifPrefs((prev) => ({
                            ...prev,
                            in_app_enabled: next,
                          }))
                        }
                      />
                    }
                  />
                  <SettingRow
                    title="Email notifications (SMTP)"
                    description="Kirim ringkasan dan peringatan penting ke alamat email akun melalui SMTP."
                    control={
                      <Toggle
                        label="Email notifications"
                        disabled={loadingNotifPrefs || savingNotifPrefs}
                        checked={notifPrefs.email_enabled}
                        onChange={(next) =>
                          setNotifPrefs((prev) => ({
                            ...prev,
                            email_enabled: next,
                          }))
                        }
                      />
                    }
                  />

                  <div className="pt-4 flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      disabled={sendingTestEmail}
                      onClick={handleSendTestEmail}
                      className="h-9 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-4 text-xs font-medium text-zinc-100 hover:border-zinc-500 disabled:opacity-50 transition"
                    >
                      <Mail className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>
                        {sendingTestEmail
                          ? "Mengirim..."
                          : isEn
                            ? "Send test email"
                            : "Kirim test email"}
                      </span>
                    </button>
                    <button
                      type="submit"
                      disabled={loadingNotifPrefs || savingNotifPrefs}
                      className="h-9 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-50 transition"
                    >
                      {savingNotifPrefs
                        ? "Menyimpan..."
                        : isEn
                          ? "Save notifications"
                          : "Simpan notifikasi"}
                    </button>
                  </div>
                </form>
              </SectionCard>
            )}

            {activeProfileSection === "privacy" && (
              <SectionCard
                title={isEn ? "Data & Privacy" : "Data & Privasi"}
                description={
                  isEn
                    ? "Manage your project data, scan history, export, and account deletion."
                    : "Pengelolaan data proyek, riwayat scan, export data, dan penghapusan akun."
                }
              >
                <SettingRow
                  title="Project data management"
                  description="Kelola, arsipkan, atau hapus proyek yang dimiliki."
                  control={
                    <button
                      type="button"
                      onClick={() => router.push("/projects")}
                      className="h-8 rounded-lg border border-zinc-800 bg-black px-3.5 text-xs text-zinc-200 hover:border-zinc-500 hover:text-white transition"
                    >
                      Buka Projects
                    </button>
                  }
                />
                <SettingRow
                  title="Source code retention"
                  description="Arsip ZIP yang diunggah disimpan sementara untuk kebutuhan proses scan dan dibersihkan sesuai kebijakan retensi."
                  badge="Aktif"
                />
                <SettingRow
                  title="Delete scan history"
                  description="Hapus seluruh riwayat scan dan temuan dari akun kamu tanpa menghapus proyek."
                  control={
                    <button
                      type="button"
                      onClick={() => setDeleteHistoryModalOpen(true)}
                      className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-zinc-800 bg-black px-3.5 text-xs text-zinc-200 hover:border-red-800 hover:text-red-300 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>{isEn ? "Delete history" : "Hapus riwayat"}</span>
                    </button>
                  }
                />
                <SettingRow
                  title="Export account data"
                  description="Unduh salinan data akun (profil, preferensi, proyek, scan, ringkasan temuan) dalam format JSON."
                  control={
                    <button
                      type="button"
                      disabled={exportingData}
                      onClick={handleExportData}
                      className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-zinc-700 bg-zinc-900 px-3.5 text-xs text-zinc-100 hover:border-zinc-500 disabled:opacity-50 transition"
                    >
                      <Download className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>
                        {exportingData
                          ? "Menyiapkan..."
                          : isEn
                            ? "Export JSON"
                            : "Export JSON"}
                      </span>
                    </button>
                  }
                />
                <SettingRow
                  title="Delete account"
                  description="Hapus akun permanen beserta seluruh proyek dan scan. Log audit akan dianonimkan."
                  control={
                    <button
                      type="button"
                      onClick={() => {
                        setConfirmEmail("");
                        setConfirmDeletePassword("");
                        setDeleteAccountModalOpen(true);
                      }}
                      className="h-8 inline-flex items-center gap-1.5 rounded-lg border border-red-900/80 bg-red-950/30 px-3.5 text-xs text-red-200 hover:bg-red-900/50 transition"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={1.5} />
                      <span>{isEn ? "Delete account" : "Hapus akun"}</span>
                    </button>
                  }
                />
              </SectionCard>
            )}

            {activeProfileSection === "about" && (
              <SectionCard
                title={isEn ? "About Argus" : "Tentang Argus"}
                description="Informasi produk, versi scanner, dokumentasi, dan lisensi."
              >
                <div className="flex items-center gap-3 py-4 border-b border-zinc-800/80">
                  <div className="h-10 w-10 rounded-xl border border-zinc-800 bg-black flex items-center justify-center">
                    <img
                      src="/logo.svg"
                      alt="Argus Logo"
                      className="h-6 w-6 object-contain"
                    />
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-white">
                      {aboutInfo?.name || "Argus"} {aboutInfo?.edition || "Free"}{" "}
                      Edition
                    </p>
                    <p className="text-[11px] text-zinc-500">
                      Software Intelligence & Security Platform — Understand.
                      Analyze. Improve. Protect.
                    </p>
                  </div>
                </div>

                <SettingRow
                  title="Argus version"
                  description="Versi aplikasi saat ini."
                  control={
                    <span className="text-xs font-mono text-zinc-300">
                      v{aboutInfo?.version || "0.1.0"} (MVP)
                    </span>
                  }
                />
                <SettingRow
                  title="Edition"
                  description="Lisensi penggunaan platform."
                  control={
                    <span className="inline-flex rounded-full bg-white px-2.5 py-0.5 text-[10px] font-semibold text-black">
                      {aboutInfo?.edition || "Free"}
                    </span>
                  }
                />
                <SettingRow
                  title="Scanner engines & ruleset"
                  description="Versi aktual dilaporkan langsung dari worker melalui tabel scan_tools."
                  control={
                    <div className="flex flex-wrap gap-1.5 justify-end">
                      {(aboutInfo?.scanners?.length ?? 0) > 0 ? (
                        aboutInfo!.scanners.map((tool) => (
                          <span
                            key={tool.tool_name}
                            className="inline-flex rounded-full border border-zinc-800 bg-black px-2.5 py-0.5 text-[10px] font-mono text-zinc-300"
                          >
                            {tool.tool_name}
                            {tool.tool_version ? ` ${tool.tool_version}` : ""}
                          </span>
                        ))
                      ) : (
                        <span className="text-xs font-mono text-zinc-400">
                          Semgrep · Gitleaks · OSV-Scanner
                        </span>
                      )}
                    </div>
                  }
                />
                <SettingRow
                  title="Architecture"
                  description="Next.js + TypeScript · Rust (Axum + Tokio) · Python Worker · Supabase PostgreSQL."
                />
              </SectionCard>
            )}
          </div>
        )}
      </div>

      {/* Modal Nonaktifkan 2FA */}
      <Modal
        open={disableTotpModalOpen}
        onClose={() => !disablingTotp && setDisableTotpModalOpen(false)}
        title="Disable two-factor authentication?"
        description="Masukkan password akun kamu untuk menonaktifkan 2FA dan menghapus seluruh recovery codes."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={disablingTotp}
              onClick={() => setDisableTotpModalOpen(false)}
              className="h-9 rounded-lg border border-zinc-800 bg-black px-4 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={disablingTotp || !disableTotpPassword}
              onClick={handleDisableTotp}
              className="h-9 rounded-lg bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-40 transition"
            >
              {disablingTotp ? "Memproses..." : "Disable 2FA"}
            </button>
          </>
        }
      >
        <form onSubmit={handleDisableTotp} className="space-y-2">
          <label
            htmlFor="disable-totp-password"
            className="block text-xs font-medium text-zinc-200"
          >
            Password saat ini
          </label>
          <input
            id="disable-totp-password"
            type="password"
            required
            value={disableTotpPassword}
            onChange={(e) => setDisableTotpPassword(e.target.value)}
            placeholder="Konfirmasi password"
            className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-red-500 focus:outline-none"
          />
        </form>
      </Modal>

      {/* Modal Regenerasi Recovery Codes */}
      <Modal
        open={regenCodesModalOpen}
        onClose={() => !regeneratingCodes && setRegenCodesModalOpen(false)}
        title="Regenerate recovery codes?"
        description="Recovery codes lama tidak akan berlaku lagi setelah kode baru dibuat."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={regeneratingCodes}
              onClick={() => setRegenCodesModalOpen(false)}
              className="h-9 rounded-lg border border-zinc-800 bg-black px-4 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={regeneratingCodes || !regenCodesPassword}
              onClick={handleRegenerateRecoveryCodes}
              className="h-9 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-40 transition"
            >
              {regeneratingCodes ? "Memproses..." : "Regenerate"}
            </button>
          </>
        }
      >
        <form onSubmit={handleRegenerateRecoveryCodes} className="space-y-2">
          <label
            htmlFor="regen-codes-password"
            className="block text-xs font-medium text-zinc-200"
          >
            Password saat ini
          </label>
          <input
            id="regen-codes-password"
            type="password"
            required
            value={regenCodesPassword}
            onChange={(e) => setRegenCodesPassword(e.target.value)}
            placeholder="Konfirmasi password"
            className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-zinc-500 focus:outline-none"
          />
        </form>
      </Modal>

      {/* Modal Konfirmasi Cabut Semua Sesi Lain */}
      <Modal
        open={revokeOthersModalOpen}
        onClose={() => !revokingOthers && setRevokeOthersModalOpen(false)}
        title="Sign out from other devices?"
        description={`Tindakan ini akan mencabut ${otherSessionsCount} sesi aktif lainnya. Sesi pada perangkat yang sedang kamu gunakan saat ini akan tetap login.`}
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={revokingOthers}
              onClick={() => setRevokeOthersModalOpen(false)}
              className="h-9 rounded-lg border border-zinc-800 bg-black px-4 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={revokingOthers}
              onClick={handleRevokeOtherSessions}
              className="h-9 rounded-lg bg-white px-4 text-xs font-semibold text-black hover:bg-zinc-200 disabled:opacity-50 transition"
            >
              {revokingOthers ? "Memproses..." : "Sign out others"}
            </button>
          </>
        }
      >
        <p className="text-xs text-zinc-400 leading-relaxed">
          Gunakan fitur ini jika kamu merasa akun login di perangkat lain yang
          tidak dikenal atau setelah menggunakan komputer bersama.
        </p>
      </Modal>

      {/* Modal Konfirmasi Hapus Riwayat Scan */}
      <Modal
        open={deleteHistoryModalOpen}
        onClose={() => !deletingHistory && setDeleteHistoryModalOpen(false)}
        title="Delete all scan history?"
        description="Seluruh riwayat scan dan findings milik akun kamu akan dihapus permanen. Proyek kamu tetap tersimpan."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={deletingHistory}
              onClick={() => setDeleteHistoryModalOpen(false)}
              className="h-9 rounded-lg border border-zinc-800 bg-black px-4 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={deletingHistory}
              onClick={handleDeleteScanHistory}
              className="h-9 rounded-lg bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50 transition"
            >
              {deletingHistory ? "Menghapus..." : "Delete scan history"}
            </button>
          </>
        }
      >
        <p className="text-xs text-zinc-400 leading-relaxed">
          Tindakan ini tidak dapat dibatalkan. Export data akun terlebih dahulu
          jika kamu membutuhkan arsip.
        </p>
      </Modal>

      {/* Modal Konfirmasi Hapus Akun */}
      <Modal
        open={deleteAccountModalOpen}
        onClose={() => !deletingAccount && setDeleteAccountModalOpen(false)}
        title="Delete account permanently?"
        description="Tindakan ini menghapus akun, seluruh proyek, scan, dan preferensi secara permanen."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              disabled={deletingAccount}
              onClick={() => setDeleteAccountModalOpen(false)}
              className="h-9 rounded-lg border border-zinc-800 bg-black px-4 text-xs font-medium text-zinc-300 hover:border-zinc-600 hover:text-white disabled:opacity-50 transition"
            >
              Cancel
            </button>
            <button
              type="button"
              disabled={
                deletingAccount ||
                !confirmEmail.trim() ||
                !confirmDeletePassword
              }
              onClick={handleDeleteAccount}
              className="h-9 rounded-lg bg-red-600 px-4 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-40 transition"
            >
              {deletingAccount ? "Menghapus..." : "Permanently delete"}
            </button>
          </>
        }
      >
        <form onSubmit={handleDeleteAccount} className="space-y-3">
          <div>
            <label
              htmlFor="delete-confirm-email"
              className="block text-xs font-medium text-zinc-200 mb-1"
            >
              Ketik email akun kamu ({user?.email || "email"})
            </label>
            <input
              id="delete-confirm-email"
              type="email"
              required
              value={confirmEmail}
              onChange={(e) => setConfirmEmail(e.target.value)}
              placeholder={user?.email || "you@example.com"}
              className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-red-500 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="delete-confirm-password"
              className="block text-xs font-medium text-zinc-200 mb-1"
            >
              Konfirmasi password
            </label>
            <input
              id="delete-confirm-password"
              type="password"
              required
              value={confirmDeletePassword}
              onChange={(e) => setConfirmDeletePassword(e.target.value)}
              placeholder="Password saat ini"
              className="w-full h-9 rounded-lg border border-zinc-800 bg-black px-3 text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-red-500 focus:outline-none"
            />
          </div>
        </form>
      </Modal>
    </AppShell>
  );
}
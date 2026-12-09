import { useState, type CSSProperties, type ReactNode } from "react";
import { toast } from "sonner";
import {
  User,
  Lock,
  AlertTriangle,
  Check,
  type LucideIcon,
} from "lucide-react";
import { Card } from "../components/ui/Card";
import { Input, Field, Label } from "../components/ui/Input";
import { Button } from "../components/ui/Button";
import { ConfirmModal } from "../components/ui/Modal";
import Avatar from "../components/ui/Avatar";
import { useAuth } from "../context/auth";
import { userApi } from "../services/userApi";
import { getErrorMessage } from "../lib/errors";
import { cn } from "../lib/utils";
import type { ChangePasswordInput } from "../types/auth";

const AVATAR_COLORS = [
  "#7fd1c7", // teal
  "#9cbcf8", // blue
  "#bca7f5", // violet
  "#f4a8c8", // pink
  "#f9b78f", // orange
  "#f7d58d", // amber
  "#96dcb0", // green
  "#aebccc", // slate
] as const;

const DEFAULT_AVATAR_COLOR = AVATAR_COLORS[0];

/** Matches the server's `password` schema (`z.string().min(8).max(72)`). */
const MIN_PASSWORD_LENGTH = 8;

const EMPTY_PASSWORDS: ChangePasswordInput = {
  currentPassword: "",
  newPassword: "",
};

const Settings = () => {
  const { user, changePassword, refetchUser, logout } = useAuth();

  const [name, setName] = useState(user?.name ?? "");
  const [color, setColor] = useState(user?.avatarColor ?? DEFAULT_AVATAR_COLOR);
  const [savingProfile, setSavingProfile] = useState(false);

  const [passwords, setPasswords] =
    useState<ChangePasswordInput>(EMPTY_PASSWORDS);
  const [savingPassword, setSavingPassword] = useState(false);

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const trimmedName = name.trim();
  // Compared trimmed, since that's what gets sent and what the server stores.
  const profileDirty =
    trimmedName !== user?.name || color !== user?.avatarColor;
  const passwordFilled = !!passwords.currentPassword && !!passwords.newPassword;

  const saveProfile = async () => {
    if (!user) return;
    if (!trimmedName) {
      toast.error("Name can't be empty");
      return;
    }

    setSavingProfile(true);
    try {
      await userApi.updateProfile(user.id, {
        name: trimmedName,
        avatarColor: color,
      });
      // The response holds the updated user, but AuthContext has no setter for
      // it by design — refetchUser() re-reads /auth/me so the sidebar and
      // profile menu pick the change up too.
      await refetchUser();
      setName(trimmedName);
      toast.success("Profile updated");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingProfile(false);
    }
  };

  const savePassword = async () => {
    // No empty check for the new password: the length rule below covers it.
    if (passwords.newPassword.length < MIN_PASSWORD_LENGTH) {
      toast.error(
        `New password must be at least ${MIN_PASSWORD_LENGTH} characters`,
      );
      return;
    }
    if (passwords.newPassword === passwords.currentPassword) {
      toast.error("New password must be different");
      return;
    }

    setSavingPassword(true);
    try {
      // Revokes every other session and applies the replacement, so this
      // device stays signed in. See `changePassword` in AuthProvider.
      await changePassword(passwords);
      setPasswords(EMPTY_PASSWORDS);
      toast.success("Password changed — other devices have been signed out");
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSavingPassword(false);
    }
  };

  const deleteAccount = async () => {
    if (!user) return;

    setConfirmDelete(false);
    setDeleting(true);
    try {
      await userApi.deleteAccount(user.id);
      toast.success("Your account has been deleted");
      // Drops the session in this tab and every other one. Safe even though the
      // account is gone: AuthProvider's logout clears locally in a `finally`,
      // so a 401 from /auth/logout can't leave us stranded on a dead session.
      await logout();
    } catch (err) {
      toast.error(getErrorMessage(err));
      // Only reset on failure — a success unmounts this page via the redirect.
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-3xl px-4 py-8 lg:px-8">
      {/* Header */}
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-fg">Settings</h1>
        <p className="mt-1.5 text-sm text-muted">
          Manage your account and preferences.
        </p>
      </div>

      <div className="mt-6 space-y-5">
        {/* Profile */}
        <Section icon={User} title="Profile" desc="Your name and avatar.">
          <div className="flex items-center gap-4">
            <Avatar name={name} color={color} size="lg" />
            <div className="flex-1">
              <Field label="Full name">
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                />
              </Field>
            </div>
          </div>

          <div className="mt-4">
            <Label>Avatar color</Label>
            <div className="flex flex-wrap gap-2">
              {AVATAR_COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setColor(c)}
                  aria-label={`Avatar color ${c}`}
                  aria-pressed={color === c}
                  className={cn(
                    // Dark check mark: a white one is invisible on pastels.
                    "grid h-8 w-8 place-items-center rounded-full text-slate-700 transition-transform hover:scale-110",
                    color === c && "ring-2 ring-offset-2 ring-offset-surface",
                  )}
                  style={
                    { background: c, "--tw-ring-color": c } as CSSProperties
                  }
                >
                  {color === c && <Check className="h-4 w-4" strokeWidth={3} />}
                </button>
              ))}
            </div>
          </div>

          <div className="mt-5 flex justify-end">
            <Button
              onClick={() => void saveProfile()}
              loading={savingProfile}
              disabled={!profileDirty}
            >
              Save changes
            </Button>
          </div>
        </Section>

        {/* Password */}
        <Section
          icon={Lock}
          title="Password"
          desc="Change your account password."
        >
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Current password">
              <Input
                type="password"
                value={passwords.currentPassword}
                onChange={(e) =>
                  setPasswords((p) => ({
                    ...p,
                    currentPassword: e.target.value,
                  }))
                }
                placeholder="••••••••"
                autoComplete="current-password"
              />
            </Field>
            <Field
              label="New password"
              hint={`At least ${MIN_PASSWORD_LENGTH} characters`}
            >
              <Input
                type="password"
                value={passwords.newPassword}
                onChange={(e) =>
                  setPasswords((p) => ({ ...p, newPassword: e.target.value }))
                }
                placeholder="••••••••"
                autoComplete="new-password"
              />
            </Field>
          </div>
          <div className="mt-5 flex justify-end">
            <Button
              onClick={() => void savePassword()}
              loading={savingPassword}
              disabled={!passwordFilled}
            >
              Update password
            </Button>
          </div>
        </Section>

        {/* Danger zone */}
        <Card className="border-red-200 p-5 dark:border-red-900/50">
          <div className="flex items-start gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-red-50 text-red-500 dark:bg-red-900/20">
              <AlertTriangle className="h-4.5 w-4.5" />
            </span>
            <div className="flex-1">
              <h3 className="text-sm font-semibold text-fg">Delete account</h3>
              <p className="mt-0.5 text-sm text-muted">
                Permanently delete your account, all forms and responses. This
                cannot be undone.
              </p>
            </div>
          </div>
          <div className="mt-4 flex justify-end">
            <Button
              variant="danger"
              onClick={() => setConfirmDelete(true)}
              loading={deleting}
            >
              Delete my account
            </Button>
          </div>
        </Card>
      </div>

      <ConfirmModal
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        onConfirm={() => void deleteAccount()}
        title="Delete your account?"
        description="All your forms and responses will be permanently removed. This action cannot be undone."
        confirmText="Delete account"
        danger
      />
    </div>
  );
};

export default Settings;

type SectionProps = {
  icon: LucideIcon;
  title: string;
  desc?: string;
  children: ReactNode;
};

function Section({
  icon: Icon,
  title,
  desc,
  children,
}: Readonly<SectionProps>) {
  return (
    <Card className="p-5">
      <div className="mb-4 flex items-center gap-2.5">
        <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-600 dark:bg-brand-900/30 dark:text-brand-300">
          <Icon className="h-4.5 w-4.5" />
        </span>
        <div>
          <h3 className="text-sm font-semibold text-fg">{title}</h3>
          {desc && <p className="text-xs text-muted">{desc}</p>}
        </div>
      </div>
      {children}
    </Card>
  );
}

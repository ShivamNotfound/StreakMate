import { useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import { Camera, Check, Loader2, Trash2 } from 'lucide-react';
import { useAuth } from '../../context/auth-context';
import { useToast } from '../../context/toast-context';
import { supabase } from '../../lib/supabase';
import { COMMON_TIMEZONES, getBrowserTimeZone, isValidTimeZone } from '../../lib/time';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { UserAvatar } from '../ui/UserAvatar';

function extractAvatarStoragePath(
  avatarUrl: string | null | undefined,
  userId: string,
): string | null {
  if (!avatarUrl) return null;
  const marker = '/storage/v1/object/public/avatars/';
  const idx = avatarUrl.indexOf(marker);
  if (idx === -1) return null;
  const rawPath = avatarUrl.slice(idx + marker.length).split('?')[0];
  try {
    const decoded = decodeURIComponent(rawPath);
    return decoded.startsWith(`${userId}/`) ? decoded : null;
  } catch {
    return null;
  }
}

type ProfileInvalidField = 'username' | 'timezone' | 'dailyGoal' | 'minStreak' | null;

export function ProfileSettingsCard() {
  const { profile, updateProfile, user } = useAuth();
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const timezoneRef = useRef<HTMLSelectElement>(null);
  const dailyGoalRef = useRef<HTMLInputElement>(null);
  const minStreakRef = useRef<HTMLInputElement>(null);

  const [username, setUsername] = useState(profile?.username ?? '');
  const [fullName, setFullName] = useState(profile?.full_name ?? '');
  const [timezone, setTimezone] = useState(profile?.timezone ?? getBrowserTimeZone());
  const [dailyGoalMinutes, setDailyGoalMinutes] = useState(
    String(profile?.daily_goal_minutes ?? 120),
  );
  const [minStreakMinutes, setMinStreakMinutes] = useState(
    String(profile?.minimum_study_session_minutes ?? 15),
  );
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [confirmRemoveAvatar, setConfirmRemoveAvatar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<ProfileInvalidField>(null);
  const [success, setSuccess] = useState<string | null>(null);

  if (!profile) return null;

  const timezoneOptions = Array.from(
    new Set([timezone, getBrowserTimeZone(), ...COMMON_TIMEZONES].filter(Boolean)),
  );

  const handleSave = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setInvalidField(null);
    setSuccess(null);

    const trimmedUsername = username.trim();
    if (trimmedUsername.length < 2 || trimmedUsername.length > 32) {
      setError('Username must be 2–32 characters.');
      setInvalidField('username');
      usernameRef.current?.focus();
      return;
    }
    if (!/^[a-zA-Z0-9._-]+$/.test(trimmedUsername)) {
      setError('Username can only use letters, numbers, dots, underscores, and hyphens.');
      setInvalidField('username');
      usernameRef.current?.focus();
      return;
    }
    if (!isValidTimeZone(timezone)) {
      setError('Please choose a valid IANA timezone.');
      setInvalidField('timezone');
      timezoneRef.current?.focus();
      return;
    }
    const goalNum = Number(dailyGoalMinutes);
    if (!Number.isFinite(goalNum) || goalNum < 15 || goalNum > 1440) {
      setError('Daily goal must be between 15 and 1440 minutes.');
      setInvalidField('dailyGoal');
      dailyGoalRef.current?.focus();
      return;
    }
    const minStreakNum = Number(minStreakMinutes);
    if (!Number.isFinite(minStreakNum) || minStreakNum < 1 || minStreakNum > 240) {
      setError('Minimum qualifying session must be between 1 and 240 minutes.');
      setInvalidField('minStreak');
      minStreakRef.current?.focus();
      return;
    }

    setSaving(true);
    try {
      const result = await updateProfile({
        username: trimmedUsername,
        full_name: fullName.trim() || null,
        timezone,
        daily_goal_minutes: Math.round(goalNum),
        minimum_study_session_minutes: Math.round(minStreakNum),
      });
      if (result.error) {
        setError(result.error);
        toast.error(result.error);
      } else {
        setSuccess('Profile preferences saved.');
        toast.success('Profile preferences saved.');
      }
    } finally {
      setSaving(false);
    }
  };

  const handleAvatarChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !supabase || !user) return;
    setError(null);
    setSuccess(null);

    if (!file.type.startsWith('image/')) {
      setError('Please select a PNG, JPG, GIF, or WebP image.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Profile picture must be smaller than 2 MB.');
      return;
    }

    const ext = file.name.split('.').pop()?.toLowerCase() || 'png';
    const path = `${user.id}/avatar-${Date.now()}.${ext}`;
    const previousPath = extractAvatarStoragePath(profile.avatar_url, user.id);

    setUploadingAvatar(true);
    try {
      const { error: uploadError } = await supabase.storage
        .from('avatars')
        .upload(path, file, { upsert: true, contentType: file.type });

      if (uploadError) {
        setError(uploadError.message);
        toast.error(uploadError.message);
        return;
      }

      const {
        data: { publicUrl },
      } = supabase.storage.from('avatars').getPublicUrl(path);

      const updateRes = await updateProfile({ avatar_url: publicUrl });
      if (updateRes.error) {
        setError(updateRes.error);
        toast.error(updateRes.error);
      } else {
        if (previousPath && previousPath !== path) {
          void supabase.storage.from('avatars').remove([previousPath]);
        }
        setSuccess('Profile picture updated.');
        toast.success('Profile picture updated.');
      }
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const handleConfirmRemoveAvatar = async () => {
    setError(null);
    setSuccess(null);
    setUploadingAvatar(true);
    const previousPath = user ? extractAvatarStoragePath(profile.avatar_url, user.id) : null;
    try {
      const res = await updateProfile({ avatar_url: null });
      if (res.error) {
        setError(res.error);
        toast.error(res.error);
      } else {
        if (supabase && previousPath) {
          void supabase.storage.from('avatars').remove([previousPath]);
        }
        setConfirmRemoveAvatar(false);
        setSuccess('Profile picture removed.');
        toast.info('Profile picture removed.');
      }
    } finally {
      setUploadingAvatar(false);
    }
  };

  return (
    <section className="ui-card p-4 sm:p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-base font-semibold text-ink">Profile &amp; Study Preferences</h2>
          <p className="mt-0.5 text-sm text-ink-secondary">
            Configure your account identity, daily goal, and timezone for accurate streaks.
          </p>
        </div>
        <span className="ui-card-subtle inline-flex w-fit items-center px-3 py-1 text-xs font-medium capitalize text-ink-secondary">
          {profile.role}
        </span>
      </div>

      {/* Avatar & Account Info */}
      <div className="mt-5 flex flex-wrap items-center gap-4 border-b border-border-subtle pb-5">
        <UserAvatar username={profile.username} avatarUrl={profile.avatar_url} size="lg" />
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={fileInputRef}
              id="avatar-upload"
              type="file"
              accept="image/png,image/jpeg,image/webp,image/gif"
              onChange={handleAvatarChange}
              className="peer visually-hidden"
            />
            <label
              htmlFor="avatar-upload"
              className="ui-btn-secondary cursor-pointer text-xs peer-focus-visible:outline-2 peer-focus-visible:outline-accent peer-focus-visible:outline-offset-2"
            >
              {uploadingAvatar ? (
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              ) : (
                <Camera className="h-4 w-4" aria-hidden="true" />
              )}
              {uploadingAvatar ? 'Uploading...' : 'Upload Photo'}
            </label>
            {profile.avatar_url ? (
              <button
                type="button"
                disabled={uploadingAvatar}
                onClick={() => setConfirmRemoveAvatar(true)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-danger-border bg-danger-soft px-3.5 text-xs font-medium text-danger-ink transition hover:opacity-90 disabled:opacity-50"
              >
                <Trash2 className="h-4 w-4" aria-hidden="true" />
                Remove
              </button>
            ) : null}
          </div>
          <p className="text-xs text-ink-muted">PNG, JPG, WebP, or GIF up to 2 MB.</p>
        </div>
      </div>

      {error ? (
        <div
          role="alert"
          className="mt-4 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger-ink"
        >
          {error}
        </div>
      ) : null}

      {success ? (
        <div
          role="status"
          className="mt-4 flex items-center gap-2 rounded-xl border border-success-border bg-success-soft px-3.5 py-2.5 text-sm text-success-ink"
        >
          <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
          {success}
        </div>
      ) : null}

      <form onSubmit={handleSave} noValidate className="mt-5 space-y-6">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="profile-username" className="block text-sm font-medium text-ink">
              Username
            </label>
            <input
              ref={usernameRef}
              id="profile-username"
              name="username"
              type="text"
              required
              minLength={2}
              maxLength={32}
              autoCorrect="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={invalidField === 'username' ? 'true' : undefined}
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (invalidField === 'username') setInvalidField(null);
              }}
              className="ui-input"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-fullname" className="block text-sm font-medium text-ink">
              Display Name
            </label>
            <input
              id="profile-fullname"
              name="full_name"
              type="text"
              maxLength={80}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Optional"
              className="ui-input"
            />
          </div>
        </div>

        <div className="grid gap-4 border-t border-border-subtle pt-5 sm:grid-cols-2">
          <div className="space-y-1.5">
            <label htmlFor="profile-timezone" className="block text-sm font-medium text-ink">
              Study Timezone
            </label>
            <select
              ref={timezoneRef}
              id="profile-timezone"
              name="timezone"
              aria-describedby="profile-timezone-hint"
              aria-invalid={invalidField === 'timezone' ? 'true' : undefined}
              value={timezone}
              onChange={(e) => {
                setTimezone(e.target.value);
                if (invalidField === 'timezone') setInvalidField(null);
              }}
              className="ui-input"
            >
              {timezoneOptions.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
            <p id="profile-timezone-hint" className="text-xs text-ink-muted">
              Used for day boundaries in streaks, tasks, revisions, and daily totals.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="profile-daily-goal" className="block text-sm font-medium text-ink">
              Daily Focus Goal (minutes)
            </label>
            <input
              ref={dailyGoalRef}
              id="profile-daily-goal"
              name="daily_goal_minutes"
              type="number"
              inputMode="numeric"
              min={15}
              max={1440}
              step={15}
              required
              aria-invalid={invalidField === 'dailyGoal' ? 'true' : undefined}
              value={dailyGoalMinutes}
              onChange={(e) => {
                setDailyGoalMinutes(e.target.value);
                if (invalidField === 'dailyGoal') setInvalidField(null);
              }}
              className="ui-input tabular-nums"
            />
          </div>

          <div className="space-y-1.5 sm:col-span-2">
            <label htmlFor="profile-min-streak" className="block text-sm font-medium text-ink">
              Minimum Qualifying Session for Streak (minutes)
            </label>
            <input
              ref={minStreakRef}
              id="profile-min-streak"
              name="minimum_study_session_minutes"
              type="number"
              inputMode="numeric"
              min={1}
              max={240}
              step={1}
              required
              aria-describedby="profile-min-streak-hint"
              aria-invalid={invalidField === 'minStreak' ? 'true' : undefined}
              value={minStreakMinutes}
              onChange={(e) => {
                setMinStreakMinutes(e.target.value);
                if (invalidField === 'minStreak') setInvalidField(null);
              }}
              className="ui-input tabular-nums sm:max-w-xs"
            />
            <p id="profile-min-streak-hint" className="text-xs text-ink-muted">
              A day counts toward your streak once you complete at least one focus session of this
              duration (default: 15 minutes).
            </p>
          </div>
        </div>

        <div className="flex flex-col gap-3 border-t border-border-subtle pt-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-xs text-ink-muted">Signed in as {profile.email}</p>
          <button
            type="submit"
            disabled={saving}
            className="ui-btn-primary w-full text-sm sm:w-auto"
          >
            {saving ? 'Saving...' : 'Save Changes'}
          </button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmRemoveAvatar}
        title="Remove profile picture?"
        description="Your profile will revert to displaying your username initials."
        confirmLabel="Remove Photo"
        destructive
        busy={uploadingAvatar}
        onConfirm={() => void handleConfirmRemoveAvatar()}
        onCancel={() => setConfirmRemoveAvatar(false)}
      />
    </section>
  );
}

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import { Eye, EyeOff, Flame, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import { useAuth } from '../../context/auth-context';
import { useTheme } from '../../context/theme-context';
import { setPageBaseTitle } from '../../lib/documentTitle';

type AuthMode = 'signin' | 'signup';
type InvalidField = 'username' | 'email' | 'password' | null;

export function AuthScreen() {
  const { signIn, signUp, resendConfirmation } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mode, setMode] = useState<AuthMode>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [invalidField, setInvalidField] = useState<InvalidField>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);

  const signInTabRef = useRef<HTMLButtonElement>(null);
  const signUpTabRef = useRef<HTMLButtonElement>(null);
  const usernameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);
  const passwordRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPageBaseTitle(mode === 'signin' ? 'Sign In' : 'Create Account');
  }, [mode]);

  const isEmailNotConfirmed =
    Boolean(error?.toLowerCase().includes('not confirmed')) ||
    Boolean(infoMessage?.toLowerCase().includes('confirm your email'));

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setInvalidField(null);
    setInfoMessage(null);
  };

  const handleTabKeyDown = (e: KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const nextMode: AuthMode =
        e.key === 'Home'
          ? 'signin'
          : e.key === 'End'
            ? 'signup'
            : mode === 'signin'
              ? 'signup'
              : 'signin';
      switchMode(nextMode);
      (nextMode === 'signin' ? signInTabRef : signUpTabRef).current?.focus();
    }
  };

  const handleResend = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Enter your email address above first.');
      setInvalidField('email');
      emailRef.current?.focus();
      return;
    }
    setResending(true);
    setError(null);
    setInvalidField(null);
    try {
      const res = await resendConfirmation(trimmedEmail);
      if (res.error) {
        setError(res.error);
      } else {
        setInfoMessage(
          `Confirmation link resent to ${trimmedEmail}. Check your inbox and spam folder.`,
        );
      }
    } finally {
      setResending(false);
    }
  };

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setError(null);
    setInvalidField(null);
    setInfoMessage(null);

    if (mode === 'signup') {
      const trimmedUsername = username.trim();
      if (trimmedUsername.length < 2 || trimmedUsername.length > 32) {
        setError('Username must be between 2 and 32 characters.');
        setInvalidField('username');
        usernameRef.current?.focus();
        return;
      }
      if (!/^[a-zA-Z0-9._-]+$/.test(trimmedUsername)) {
        setError('Username may only use letters, numbers, dots, underscores, and hyphens.');
        setInvalidField('username');
        usernameRef.current?.focus();
        return;
      }
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      setError('Enter a valid email address.');
      setInvalidField('email');
      emailRef.current?.focus();
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      setInvalidField('password');
      passwordRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      if (mode === 'signin') {
        const result = await signIn(trimmedEmail, password);
        if (result.error) {
          setError(result.error);
        }
      } else {
        const result = await signUp({
          email: trimmedEmail,
          password,
          username: username.trim(),
          fullName: fullName.trim() || undefined,
        });
        if (result.error) {
          setError(result.error);
        } else if (result.needsEmailConfirmation) {
          setInfoMessage(
            'Account created. Check your inbox to confirm your email address, then sign in.',
          );
          setMode('signin');
          setPassword('');
        }
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <main className="relative flex min-h-dvh items-center justify-center bg-canvas px-4 py-10">
      <button
        type="button"
        onClick={toggleTheme}
        aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
        className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-xl border border-border-subtle bg-surface text-ink-secondary transition hover:bg-hover hover:text-ink"
      >
        {theme === 'dark' ? (
          <Sun className="h-4 w-4 text-warning-ink" aria-hidden="true" />
        ) : (
          <Moon className="h-4 w-4 text-accent-ink" aria-hidden="true" />
        )}
      </button>

      <div className="w-full max-w-md space-y-6">
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border-strong bg-accent-soft text-accent-ink">
            <Flame className="h-6 w-6" aria-hidden="true" />
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-tight text-ink">
            StreakMate
          </h1>
          <p className="mt-1 max-w-sm text-sm leading-relaxed text-ink-secondary">
            Personal study timer, CA Intermediate syllabus tracker, and streak companion.
          </p>
        </div>

        <div className="ui-card p-5 sm:p-6">
          <div
            role="tablist"
            aria-label="Authentication mode"
            className="grid grid-cols-2 gap-1.5 rounded-xl border border-border-subtle bg-surface-subtle p-1"
          >
            <button
              ref={signInTabRef}
              id="auth-tab-signin"
              type="button"
              role="tab"
              aria-selected={mode === 'signin'}
              aria-controls="auth-form-panel"
              tabIndex={mode === 'signin' ? 0 : -1}
              onClick={() => switchMode('signin')}
              onKeyDown={handleTabKeyDown}
              className={`min-h-10 rounded-lg text-sm font-medium transition ${
                mode === 'signin'
                  ? 'bg-surface text-ink ring-1 ring-border-subtle'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Sign In
            </button>
            <button
              ref={signUpTabRef}
              id="auth-tab-signup"
              type="button"
              role="tab"
              aria-selected={mode === 'signup'}
              aria-controls="auth-form-panel"
              tabIndex={mode === 'signup' ? 0 : -1}
              onClick={() => switchMode('signup')}
              onKeyDown={handleTabKeyDown}
              className={`min-h-10 rounded-lg text-sm font-medium transition ${
                mode === 'signup'
                  ? 'bg-surface text-ink ring-1 ring-border-subtle'
                  : 'text-ink-secondary hover:text-ink'
              }`}
            >
              Create Account
            </button>
          </div>

          <div
            id="auth-form-panel"
            role="tabpanel"
            aria-labelledby={mode === 'signin' ? 'auth-tab-signin' : 'auth-tab-signup'}
          >
            {error ? (
              <div
                id="auth-form-error"
                role="alert"
                className="mt-4 rounded-xl border border-danger-border bg-danger-soft px-3.5 py-2.5 text-sm text-danger-ink"
              >
                {error}
              </div>
            ) : null}

            {infoMessage ? (
              <div
                role="status"
                className="mt-4 rounded-xl border border-success-border bg-success-soft px-3.5 py-2.5 text-sm text-success-ink"
              >
                {infoMessage}
              </div>
            ) : null}

            {isEmailNotConfirmed ? (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-warning-border bg-warning-soft px-3.5 py-2.5 text-xs text-warning-ink">
                <span>Waiting on email verification?</span>
                <button
                  type="button"
                  disabled={resending}
                  onClick={() => void handleResend()}
                  className="font-semibold underline underline-offset-2 hover:opacity-90 disabled:opacity-50"
                >
                  {resending ? 'Sending...' : 'Resend confirmation email'}
                </button>
              </div>
            ) : null}

            <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
              {mode === 'signup' ? (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="auth-username" className="block text-sm font-medium text-ink">
                      Username <span aria-hidden="true" className="text-accent-ink">*</span>
                    </label>
                    <input
                      ref={usernameRef}
                      id="auth-username"
                      name="username"
                      type="text"
                      required
                      minLength={2}
                      maxLength={32}
                      autoComplete="nickname"
                      autoCorrect="off"
                      autoCapitalize="none"
                      spellCheck={false}
                      enterKeyHint="next"
                      aria-invalid={invalidField === 'username' ? 'true' : undefined}
                      aria-describedby={
                        invalidField === 'username' && error
                          ? 'auth-username-hint auth-form-error'
                          : 'auth-username-hint'
                      }
                      value={username}
                      onChange={(e) => {
                        setUsername(e.target.value);
                        if (error) setError(null);
                        if (invalidField === 'username') setInvalidField(null);
                      }}
                      placeholder="e.g. aarav_ca"
                      className="ui-input"
                    />
                    <p id="auth-username-hint" className="text-xs text-ink-muted">
                      2–32 characters. Shown in your profile header.
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="auth-fullname" className="block text-sm font-medium text-ink">
                      Display name{' '}
                      <span className="text-xs font-normal text-ink-muted">(optional)</span>
                    </label>
                    <input
                      id="auth-fullname"
                      name="full_name"
                      type="text"
                      maxLength={80}
                      autoComplete="name"
                      enterKeyHint="next"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Aarav Sharma"
                      className="ui-input"
                    />
                  </div>
                </>
              ) : null}

              <div className="space-y-1.5">
                <label htmlFor="auth-email" className="block text-sm font-medium text-ink">
                  Email <span aria-hidden="true" className="text-accent-ink">*</span>
                </label>
                <input
                  ref={emailRef}
                  id="auth-email"
                  name="email"
                  type="email"
                  inputMode="email"
                  required
                  autoComplete={mode === 'signin' ? 'username' : 'email'}
                  autoCorrect="off"
                  autoCapitalize="none"
                  spellCheck={false}
                  enterKeyHint="next"
                  aria-invalid={invalidField === 'email' ? 'true' : undefined}
                  aria-describedby={invalidField === 'email' && error ? 'auth-form-error' : undefined}
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (error) setError(null);
                    if (invalidField === 'email') setInvalidField(null);
                  }}
                  placeholder="you@example.com"
                  className="ui-input"
                />
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="auth-password" className="block text-sm font-medium text-ink">
                    Password <span aria-hidden="true" className="text-accent-ink">*</span>
                  </label>
                  {mode === 'signup' ? (
                    <span id="auth-password-hint" className="text-xs text-ink-muted">
                      Min 6 characters
                    </span>
                  ) : null}
                </div>
                <div className="relative">
                  <input
                    ref={passwordRef}
                    id="auth-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    minLength={6}
                    autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
                    enterKeyHint="done"
                    aria-invalid={invalidField === 'password' ? 'true' : undefined}
                    aria-describedby={
                      [
                        mode === 'signup' ? 'auth-password-hint' : '',
                        invalidField === 'password' && error ? 'auth-form-error' : '',
                      ]
                        .filter(Boolean)
                        .join(' ') || undefined
                    }
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                      if (invalidField === 'password') setInvalidField(null);
                    }}
                    placeholder="••••••••"
                    className="ui-input pr-11"
                  />
                  <button
                    type="button"
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    onClick={() => setShowPassword((prev) => !prev)}
                    className="absolute inset-y-0 right-0 flex w-11 items-center justify-center rounded-r-xl text-ink-muted transition hover:text-ink"
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" aria-hidden="true" />
                    ) : (
                      <Eye className="h-4 w-4" aria-hidden="true" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="ui-btn-primary mt-2 w-full text-sm"
              >
                <Lock className="h-4 w-4" aria-hidden="true" />
                {submitting
                  ? mode === 'signin'
                    ? 'Signing in...'
                    : 'Creating account...'
                  : mode === 'signin'
                    ? 'Sign In'
                    : 'Create Account'}
              </button>
            </form>
          </div>
        </div>

        <p className="flex items-center justify-center gap-2 text-center text-xs text-ink-muted">
          <ShieldCheck className="h-4 w-4 shrink-0 text-success-ink" aria-hidden="true" />
          Open registration — each account keeps its own private study data.
        </p>
      </div>
    </main>
  );
}

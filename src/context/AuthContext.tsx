import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { clearSyllabusTemplateCache } from '../lib/syllabusCache';
import { getBrowserTimeZone } from '../lib/time';
import type { Profile } from '../types/database';
import {
  AuthContext,
  type AuthContextValue,
  type AuthResult,
  type SignUpParams,
  type UpdateProfileInput,
} from './auth-context';

const PROFILE_COLUMNS =
  'id, email, username, full_name, avatar_url, timezone, role, access_status, daily_goal_minutes, minimum_study_session_minutes, include_custom_in_progress, created_at, updated_at';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [profileError, setProfileError] = useState<string | null>(null);

  const inflightProfileRef = useRef<{ userId: string; promise: Promise<void> } | null>(null);
  const loadedUserIdRef = useRef<string | null>(null);

  const loadProfile = useCallback(async (userId: string, options?: { force?: boolean }) => {
    const client = supabase;
    if (!client) return;

    if (!options?.force && inflightProfileRef.current?.userId === userId) {
      return inflightProfileRef.current.promise;
    }

    const run = (async () => {
      setProfileError(null);

      for (let attempt = 0; attempt < 2; attempt++) {
        const { data, error } = await client
          .from('profiles')
          .select(PROFILE_COLUMNS)
          .eq('id', userId)
          .maybeSingle();

        if (error) {
          setProfileError(error.message);
          setProfile(null);
          return;
        }

        if (data) {
          loadedUserIdRef.current = userId;
          setProfile(data as Profile);
          return;
        }

        if (attempt === 0) {
          await new Promise((resolve) => window.setTimeout(resolve, 450));
        }
      }

      // Fallback: create profile if user registered before SQL trigger was installed
      const { data: userData } = await client.auth.getUser();
      const authUser = userData.user;
      if (authUser && authUser.id === userId) {
        const meta = authUser.user_metadata as Record<string, unknown> | undefined;
        const rawUsername =
          typeof meta?.username === 'string' && meta.username.trim().length >= 2
            ? meta.username.trim()
            : (authUser.email?.split('@')[0] ?? 'scholar').replace(/[^a-zA-Z0-9._-]/g, '');
        const fallbackUsername = `${rawUsername.slice(0, 19) || 'scholar'}_${userId.slice(0, 4)}`;

        const { data: created, error: insertError } = await client
          .from('profiles')
          .insert({
            id: userId,
            email: authUser.email ?? '',
            username: fallbackUsername,
            full_name: typeof meta?.full_name === 'string' ? meta.full_name : null,
            timezone:
              typeof meta?.timezone === 'string' && meta.timezone
                ? meta.timezone
                : getBrowserTimeZone(),
          })
          .select(PROFILE_COLUMNS)
          .maybeSingle();

        if (!insertError && created) {
          loadedUserIdRef.current = userId;
          setProfile(created as Profile);
          return;
        }

        if (insertError) {
          setProfileError(insertError.message);
          setProfile(null);
          return;
        }
      }

      setProfile(null);
      setProfileError(
        'Your user profile could not be loaded. Run the SQL migrations in supabase/migrations/ and try again.',
      );
    })();

    inflightProfileRef.current = { userId, promise: run };
    try {
      await run;
    } finally {
      if (inflightProfileRef.current?.promise === run) {
        inflightProfileRef.current = null;
      }
    }
  }, []);

  useEffect(() => {
    const client = supabase;
    if (!client) return;

    let mounted = true;

    const init = async () => {
      const { data, error } = await client.auth.getSession();
      if (!mounted) return;

      if (error) {
        setProfileError(error.message);
        setLoading(false);
        return;
      }

      setSession(data.session);
      if (data.session?.user) {
        await loadProfile(data.session.user.id);
      }
      if (mounted) setLoading(false);
    };

    void init();

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);

      if (!nextSession?.user) {
        loadedUserIdRef.current = null;
        clearSyllabusTemplateCache();
        setProfile(null);
        setProfileError(null);
        setLoading(false);
        return;
      }

      const nextUserId = nextSession.user.id;
      const shouldSkipDuplicate =
        event === 'INITIAL_SESSION' ||
        (event === 'TOKEN_REFRESHED' && loadedUserIdRef.current === nextUserId);

      if (!shouldSkipDuplicate || loadedUserIdRef.current !== nextUserId) {
        void loadProfile(nextUserId);
      }
      setLoading(false);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadProfile]);

  const signIn = useCallback(
    async (email: string, password: string): Promise<AuthResult> => {
      if (!supabase) return { error: 'Supabase is not configured.' };
      const { error } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });
      if (error) return { error: error.message };
      return { error: null };
    },
    [],
  );

  const signUp = useCallback(
    async ({ email, password, username, fullName }: SignUpParams): Promise<AuthResult> => {
      if (!supabase) return { error: 'Supabase is not configured.' };
      const timezone = getBrowserTimeZone();
      const { data, error } = await supabase.auth.signUp({
        email: email.trim(),
        password,
        options: {
          emailRedirectTo: window.location.origin,
          data: {
            username: username.trim(),
            full_name: fullName?.trim() || null,
            timezone,
          },
        },
      });

      if (error) return { error: error.message };
      return {
        error: null,
        needsEmailConfirmation: !data.session,
      };
    },
    [],
  );

  const resendConfirmation = useCallback(
    async (email: string): Promise<{ error: string | null }> => {
      if (!supabase) return { error: 'Supabase is not configured.' };
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim(),
        options: {
          emailRedirectTo: window.location.origin,
        },
      });
      if (error) return { error: error.message };
      return { error: null };
    },
    [],
  );

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    loadedUserIdRef.current = null;
    clearSyllabusTemplateCache();
    setProfile(null);
    setSession(null);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!session?.user) return;
    await loadProfile(session.user.id, { force: true });
  }, [loadProfile, session]);

  const updateProfile = useCallback(
    async (updates: UpdateProfileInput): Promise<{ error: string | null }> => {
      if (!supabase || !session?.user) {
        return { error: 'You must be signed in to update your profile.' };
      }

      const { data, error } = await supabase
        .from('profiles')
        .update(updates)
        .eq('id', session.user.id)
        .select(PROFILE_COLUMNS)
        .single();

      if (error) {
        return { error: error.message };
      }

      setProfile(data as Profile);
      return { error: null };
    },
    [session],
  );

  const value = useMemo<AuthContextValue>(
    () => ({
      session,
      user: session?.user ?? null,
      profile,
      loading,
      profileError,
      signIn,
      signUp,
      resendConfirmation,
      signOut,
      refreshProfile,
      updateProfile,
    }),
    [
      session,
      profile,
      loading,
      profileError,
      signIn,
      signUp,
      resendConfirmation,
      signOut,
      refreshProfile,
      updateProfile,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

import { createContext, useContext } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import type { Profile } from '../types/database';

export interface SignUpParams {
  email: string;
  password: string;
  username: string;
  fullName?: string;
}

export interface AuthResult {
  error: string | null;
  needsEmailConfirmation?: boolean;
}

export interface UpdateProfileInput {
  username?: string;
  full_name?: string | null;
  avatar_url?: string | null;
  timezone?: string;
  daily_goal_minutes?: number;
  minimum_study_session_minutes?: number;
  include_custom_in_progress?: boolean;
}

export interface AuthContextValue {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  profileError: string | null;
  signIn: (email: string, password: string) => Promise<AuthResult>;
  signUp: (params: SignUpParams) => Promise<AuthResult>;
  resendConfirmation: (email: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateProfile: (updates: UpdateProfileInput) => Promise<{ error: string | null }>;
}

export const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return ctx;
}

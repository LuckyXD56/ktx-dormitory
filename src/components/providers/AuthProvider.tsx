"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { User } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/client";
import type { Profile, UserRole } from "@/types/database";
import { useI18n } from "@/lib/i18n";

const PROFILE_CACHE_KEY = "dorm_cached_profile";

interface AuthContextValue {
  user: User | null;
  profile: Profile | null;
  profileError: string | null;
  role: UserRole;
  loading: boolean;
  isAdminOrAbove: boolean;
  isSuperAdmin: boolean;
  isStudent: boolean;
  refreshProfile: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  profile: null,
  profileError: null,
  role: "staff",
  loading: true,
  isAdminOrAbove: false,
  isSuperAdmin: false,
  isStudent: false,
  refreshProfile: async () => {},
  signOut: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileError, setProfileError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const { setLang } = useI18n();

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(PROFILE_CACHE_KEY);
      if (raw) {
        setProfile((prev) => prev ?? (JSON.parse(raw) as Profile));
      }
    } catch {
      // Ignore
    }
  }, []);

  const fetchProfile = useCallback(
    async (userId: string) => {
      const supabase = createClient();
      if (!supabase) return;
      const { data, error } = await supabase
        .from("profiles")
        .select("*")
        .eq("id", userId)
        .maybeSingle();

      if (error) {
        setProfileError(error.message);
        return;
      }

      if (data) {
        const prof = data as Profile;
        if (prof.is_active === false) {
          await supabase.auth.signOut();
          setUser(null);
          setProfile(null);
          setProfileError("ACCOUNT_INACTIVE");
          try {
            window.localStorage.removeItem(PROFILE_CACHE_KEY);
            window.sessionStorage.clear();
          } catch {
            // Ignore
          }
          if (
            typeof window !== "undefined" &&
            !window.location.pathname.startsWith("/login")
          ) {
            window.location.href = "/login?inactive=1";
          }
          return;
        }
        setProfileError(null);
        setProfile(prof);
        try {
          window.localStorage.setItem(PROFILE_CACHE_KEY, JSON.stringify(prof));
        } catch {
          // Ignore
        }
        if (
          prof.preferred_language === "th" ||
          prof.preferred_language === "vi" ||
          prof.preferred_language === "en" ||
          prof.preferred_language === "zh" ||
          prof.preferred_language === "lo"
        ) {
          const saved = window.localStorage.getItem("dorm_app_lang");
          if (!saved) {
            setLang(prof.preferred_language);
          }
        }
      } else {
        setProfileError("PROFILE_NOT_FOUND");
      }
    },
    [setLang]
  );

  const refreshProfile = useCallback(async () => {
    if (user?.id) {
      await fetchProfile(user.id);
    }
  }, [user, fetchProfile]);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    supabase.auth
      .getSession()
      .then(
        ({
          data,
        }: {
          data: { session: { user: User } | null };
        }) => {
          if (!mounted) return;
          const sessionUser = data.session?.user ?? null;
          setUser(sessionUser);
          if (sessionUser) {
            fetchProfile(sessionUser.id).finally(() => {
              if (mounted) setLoading(false);
            });
          } else {
            setProfile(null);
            try {
              window.localStorage.removeItem(PROFILE_CACHE_KEY);
            } catch {
              // Ignore
            }
            setLoading(false);
          }
        }
      );

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (event: string, session: { user: User } | null) => {
        // INITIAL_SESSION duplicates the explicit getSession() call above
        if (event === "INITIAL_SESSION") return;
        const nextUser = session?.user ?? null;
        setUser(nextUser);
        if (nextUser) {
          fetchProfile(nextUser.id);
        } else {
          setProfile(null);
          setProfileError(null);
          try {
            window.localStorage.removeItem(PROFILE_CACHE_KEY);
          } catch {
            // Ignore
          }
        }
      }
    );

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [fetchProfile]);

  const signOut = useCallback(async () => {
    const supabase = createClient();
    if (supabase) {
      await supabase.auth.signOut();
    }
    setUser(null);
    setProfile(null);
    setProfileError(null);
    try {
      window.localStorage.removeItem(PROFILE_CACHE_KEY);
      window.sessionStorage.clear();
    } catch {
      // Ignore
    }
    window.location.href = "/login";
  }, []);

  const role: UserRole = profile?.role ?? "staff";
  const isSuperAdmin = role === "super_admin";
  const isAdminOrAbove = role === "super_admin" || role === "admin";
  const isStudent = role === "student";

  const value = useMemo<AuthContextValue>(
    () => ({
      user,
      profile,
      profileError,
      role,
      loading,
      isAdminOrAbove,
      isSuperAdmin,
      isStudent,
      refreshProfile,
      signOut,
    }),
    [user, profile, profileError, role, loading, isAdminOrAbove, isSuperAdmin, isStudent, refreshProfile, signOut]
  );

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}

"use client";

import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
import { authError } from "@/lib/auth-path";
import { homeThemeFromMetadata, sanitizeHomeTheme, type HomeTheme } from "@/lib/homeTheme";
import { enabledModulesFromMetadata, sanitizeModules, type ModuleCode } from "@/lib/modules";
import { syncProfile } from "@/lib/productivity";
import { getSupabase } from "@/lib/supabase/browser";

export type Profile = {
  id: string | null;
  email: string;
  displayName: string;
  phone: string;
};

const emptyProfile: Profile = { id: null, email: "", displayName: "", phone: "" };

function profileFromUser(user: User | null): Profile {
  if (!user) return emptyProfile;
  const meta = user.user_metadata ?? {};
  const displayName = typeof meta.display_name === "string" ? meta.display_name : "";
  const phone = typeof meta.phone === "string" ? meta.phone : "";
  return {
    id: user.id,
    email: user.email ?? "",
    displayName,
    phone,
  };
}

type AuthValue = {
  user: User | null;
  profile: Profile;
  loading: boolean;
  enabledModules: ModuleCode[];
  homeTheme: HomeTheme;
  setModuleEnabled: (code: ModuleCode, enabled: boolean) => Promise<void>;
  setHomeTheme: (theme: HomeTheme) => Promise<void>;
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthValue>({
  user: null,
  profile: emptyProfile,
  loading: true,
  enabledModules: ["HLT"],
  homeTheme: "default",
  setModuleEnabled: async () => {},
  setHomeTheme: async () => {},
  refresh: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [enabledModules, setEnabledModules] = useState<ModuleCode[]>(["HLT"]);
  const [homeTheme, setHomeThemeState] = useState<HomeTheme>("default");
  const enabledRef = useRef<ModuleCode[]>(["HLT"]);
  const themeRef = useRef<HomeTheme>("default");
  const userIdRef = useRef<string | null | undefined>(undefined);
  const writeChain = useRef(Promise.resolve());

  function syncUser(nextUser: User | null) {
    setUser(nextUser);
    if (nextUser) void syncProfile(nextUser);
    const nextId = nextUser?.id ?? null;
    if (nextId === userIdRef.current) return;
    userIdRef.current = nextId;
    const next = enabledModulesFromMetadata(nextUser?.user_metadata);
    enabledRef.current = next;
    setEnabledModules(next);
    const nextTheme = homeThemeFromMetadata(nextUser?.user_metadata);
    themeRef.current = nextTheme;
    setHomeThemeState(nextTheme);
  }

  async function refresh() {
    const supabase = getSupabase();
    if (!supabase) {
      syncUser(null);
      setLoading(false);
      return;
    }
    const { data } = await supabase.auth.getUser();
    syncUser(data.user ?? null);
    setLoading(false);
  }

  function setModuleEnabled(code: ModuleCode, enabled: boolean) {
    const previous = enabledRef.current;
    const next = sanitizeModules(enabled ? [...previous, code] : previous.filter((item) => item !== code));
    enabledRef.current = next;
    setEnabledModules(next);
    const task = writeChain.current.then(async () => {
      const supabase = getSupabase();
      if (!supabase) {
        if (enabledRef.current === next) {
          enabledRef.current = previous;
          setEnabledModules(previous);
        }
        throw new Error("Your account is not connected.");
      }
      const { error } = await supabase.auth.updateUser({ data: { modules: next } });
      if (error) {
        if (enabledRef.current === next) {
          enabledRef.current = previous;
          setEnabledModules(previous);
        }
        throw new Error(authError(error.message));
      }
    });
    writeChain.current = task.then(
      () => undefined,
      () => undefined,
    );
    return task;
  }

  function setHomeTheme(theme: HomeTheme) {
    const previous = themeRef.current;
    const next = sanitizeHomeTheme(theme);
    themeRef.current = next;
    setHomeThemeState(next);
    const task = writeChain.current.then(async () => {
      const supabase = getSupabase();
      if (!supabase) {
        if (themeRef.current === next) {
          themeRef.current = previous;
          setHomeThemeState(previous);
        }
        throw new Error("Your account is not connected.");
      }
      const { error } = await supabase.auth.updateUser({ data: { home_theme: next } });
      if (error) {
        if (themeRef.current === next) {
          themeRef.current = previous;
          setHomeThemeState(previous);
        }
        throw new Error(authError(error.message));
      }
    });
    writeChain.current = task.then(
      () => undefined,
      () => undefined,
    );
    return task;
  }

  useEffect(() => {
    const supabase = getSupabase();
    if (!supabase) {
      setLoading(false);
      return;
    }
    let active = true;
    supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      syncUser(data.user ?? null);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      syncUser(session?.user ?? null);
      setLoading(false);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthValue>(
    () => ({
      user,
      profile: profileFromUser(user),
      loading,
      enabledModules,
      homeTheme,
      setModuleEnabled,
      setHomeTheme,
      refresh,
    }),
    [user, loading, enabledModules, homeTheme],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

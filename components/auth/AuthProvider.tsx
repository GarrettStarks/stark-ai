"use client";

import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import type { User } from "@supabase/supabase-js";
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
  refresh: () => Promise<void>;
};

const AuthContext = createContext<AuthValue>({
  user: null,
  profile: emptyProfile,
  loading: true,
  refresh: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);

  async function refresh() {
    const supabase = getSupabase();
    if (!supabase) {
      setUser(null);
      setLoading(false);
      return;
    }
    const { data } = await supabase.auth.getUser();
    setUser(data.user ?? null);
    setLoading(false);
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
      setUser(data.user ?? null);
      setLoading(false);
    });
    const { data } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setLoading(false);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);

  const value = useMemo<AuthValue>(
    () => ({ user, profile: profileFromUser(user), loading, refresh }),
    [user, loading],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

import { Session } from "@supabase/supabase-js";
import { createContext, ReactNode, useContext, useEffect, useRef, useState } from "react";
import { Profile, supabase } from "./supabase";

// profileState: "loading" while a profile request is in flight, so the UI never shows "not active" by mistake.
export type ProfileState = "loading" | "ok" | "none" | "error";

interface AuthState {
  session: Session | null;
  profile: Profile | null;
  profileState: ProfileState;
  loading: boolean;
  reloadProfile: () => Promise<void>;
}

const Ctx = createContext<AuthState>({
  session: null, profile: null, profileState: "loading", loading: true, reloadProfile: async () => {},
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [profileState, setProfileState] = useState<ProfileState>("loading");
  const [loading, setLoading] = useState(true);
  const seq = useRef(0);               // only the newest profile request may write state
  const sessionRef = useRef<Session | null>(null);

  async function loadProfile(s: Session | null) {
    const my = ++seq.current;
    if (!s) {
      setProfile(null);
      setProfileState("none");
      return;
    }
    setProfileState("loading");
    const { data, error } = await supabase
      .from("profiles")
      .select("user_id, role, student_id, staff_name, must_choose_password, lang")
      .eq("user_id", s.user.id)
      .maybeSingle();
    if (my !== seq.current) return;    // a newer request started: drop this answer
    if (error) {
      setProfileState("error");
      return;
    }
    setProfile((data as Profile) ?? null);
    setProfileState(data ? "ok" : "none");
  }

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      sessionRef.current = data.session;
      setSession(data.session);
      await loadProfile(data.session);
      setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      sessionRef.current = s;
      setSession(s);
      if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "INITIAL_SESSION") loadProfile(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  return (
    <Ctx.Provider value={{ session, profile, profileState, loading, reloadProfile: () => loadProfile(sessionRef.current) }}>
      {children}
    </Ctx.Provider>
  );
}

export const useAuth = () => useContext(Ctx);

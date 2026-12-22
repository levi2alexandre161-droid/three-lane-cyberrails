import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { getRedirectResult, onAuthStateChanged, signOut } from "firebase/auth";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ensureAccount } from "./api";
import { forgetProfile, useOnline } from "./offline";
import { useOfflineRanking } from "./offlineRanking";
import { auth } from "./firebase";

export interface AuthUser {
  id: string;
  email: string | null;
  emailVerified?: boolean;
}

interface AuthState {
  user: AuthUser | null;
  ready: boolean;
}

const AuthContext = createContext<AuthState>({ user: null, ready: false });

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, ready: false });
  const router = useRouter();
  const queryClient = useQueryClient();
  const online = useOnline();
  useOfflineRanking(state.user?.id);
  const last = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    if (!online || !navigator.onLine) return;
    void getRedirectResult(auth()).catch((e) => {
      console.error(e);
    });

    return onAuthStateChanged(auth(), async (fb) => {
      if (!navigator.onLine) return;
      if (!fb) forgetProfile();
      if (fb) {
        try {
          await ensureAccount(fb);
        } catch (e) {
          if (!navigator.onLine) return;
          console.error(e);
          toast.error("Não foi possível carregar a sua conta. Tente de novo em instantes.");
        }
      }
      const id = fb?.uid ?? null;
      setState({ user: fb ? { id: fb.uid, email: fb.email, emailVerified: fb.emailVerified } : null, ready: true });
      const changed = last.current !== undefined && last.current !== id;
      last.current = id;
      if (!changed) return;
      void router.invalidate();
      if (id) void queryClient.invalidateQueries();
    });
  }, [router, queryClient, online]);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}

export function useSignOut() {
  const queryClient = useQueryClient();
  const router = useRouter();
  return async () => {
    await queryClient.cancelQueries();
    queryClient.clear();
    await signOut(auth());
    forgetProfile();
    await router.navigate({ to: "/", replace: true });
  };
}

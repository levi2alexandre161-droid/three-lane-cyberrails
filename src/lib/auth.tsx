import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { onAuthStateChanged, signOut } from "firebase/auth";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ensureAccount } from "./api";
import { auth } from "./firebase";

export interface AuthUser {
  id: string;
  email: string | null;
}

interface AuthState {
  user: AuthUser | null;
  ready: boolean;
}

const AuthContext = createContext<AuthState>({ user: null, ready: false });

// The single auth listener of the app: keeps the signed-in user and refreshes data on identity changes.
// An account whose e-mail is not confirmed yet counts as signed out.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, ready: false });
  const router = useRouter();
  const queryClient = useQueryClient();
  const last = useRef<string | null | undefined>(undefined);

  useEffect(() => {
    return onAuthStateChanged(auth(), async (fb) => {
      const verified = fb && fb.emailVerified ? fb : null;
      if (verified) {
        try {
          await ensureAccount(verified);
        } catch (e) {
          console.error(e);
          toast.error("Não foi possível carregar a sua conta. Tente de novo em instantes.");
        }
      }
      const id = verified?.uid ?? null;
      setState({ user: verified ? { id: verified.uid, email: verified.email } : null, ready: true });
      const changed = last.current !== undefined && last.current !== id;
      last.current = id;
      if (!changed) return;
      void router.invalidate();
      if (id) void queryClient.invalidateQueries();
    });
  }, [router, queryClient]);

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
    await router.navigate({ to: "/", replace: true });
  };
}

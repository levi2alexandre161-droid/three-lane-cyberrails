import { hybridEnabled } from "./hybrid-backend";

import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { getRedirectResult, onAuthStateChanged, signOut } from "firebase/auth";
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { toast } from "sonner";
import { ensureAccount } from "./api";
import { initializeHybridAccount } from "./hybrid-account";
import { forgetProfile, useOnline } from "./offline";
import { auth } from "./firebase";
import { clearInsigniaCache } from "./insignias";

export interface AuthUser {
  id: string;
  email: string | null;
  emailVerified?: boolean;
}

interface AuthState {
  user: AuthUser | null;
  ready: boolean;
}

const AuthContext = createContext<AuthState>({
  user: null,
  ready: false,
});

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    user: null,
    ready: false,
  });

  const router = useRouter();
  const queryClient = useQueryClient();
  const online = useOnline();

  const last = useRef<string | null | undefined>(undefined);
  const initialized = useRef<string | null>(null);

  const initializing = useRef<{
    key: string;
    promise: Promise<unknown>;
  } | null>(null);

  const redirectChecked = useRef(false);
  const authSequence = useRef(0);

  useEffect(() => {
    if (!online || !navigator.onLine) {
      const fb = auth().currentUser;

      setState(previous => ({
        user: previous.user ?? (
          fb
            ? {
                id: fb.uid,
                email: fb.email,
                emailVerified: fb.emailVerified,
              }
            : null
        ),
        ready: true,
      }));

      return;
    }

    let active = true;

    if (!redirectChecked.current) {
      redirectChecked.current = true;

      void getRedirectResult(auth()).catch(e => {
        redirectChecked.current = false;
        console.error(e);
      });
    }

    const unsubscribe = onAuthStateChanged(auth(), async fb => {
      const sequence = ++authSequence.current;

      if (!active || !navigator.onLine) {
        return;
      }

      const id = fb?.uid ?? null;

      if (!fb) {
        initialized.current = null;
        initializing.current = null;
        forgetProfile();
        clearInsigniaCache();
      }

      if (fb) {
        const key = JSON.stringify([
          fb.uid,
          fb.email,
          fb.emailVerified,
        ]);

        try {
          if (initialized.current !== key) {
            let pending = initializing.current;

            if (!pending || pending.key !== key) {
              const promise = Promise.resolve().then(
                async () => {
                  if (hybridEnabled) {
                    await initializeHybridAccount(fb.uid);
                  } else {
                    await ensureAccount(fb);
                  }
                },
              );

              pending = {
                key,
                promise,
              };

              initializing.current = pending;
            }

            try {
              await pending.promise;

              if (
                active &&
                sequence === authSequence.current &&
                auth().currentUser?.uid === fb.uid
              ) {
                initialized.current = key;
              }
            } finally {
              if (initializing.current === pending) {
                initializing.current = null;
              }
            }
          }
        } catch (e) {
          if (
            !active ||
            sequence !== authSequence.current ||
            !navigator.onLine
          ) {
            return;
          }

          initialized.current = null;

          console.error(e);

          toast.error(
            "Não foi possível carregar a sua conta. Tente de novo em instantes.",
          );
        }
      }

      if (
        !active ||
        sequence !== authSequence.current ||
        !navigator.onLine
      ) {
        return;
      }

      setState({
        user: fb
          ? {
              id: fb.uid,
              email: fb.email,
              emailVerified: fb.emailVerified,
            }
          : null,
        ready: true,
      });

      const changed =
        last.current !== undefined &&
        last.current !== id;

      last.current = id;

      if (!changed) {
        return;
      }

      clearInsigniaCache();

      void router.invalidate();

      if (id) {
        void queryClient.invalidateQueries();
      }
    });

    return () => {
      active = false;
      authSequence.current++;
      unsubscribe();
    };
  }, [router, queryClient, online]);

  return (
    <AuthContext.Provider value={state}>
      {children}
    </AuthContext.Provider>
  );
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
    clearInsigniaCache();

    await router.navigate({
      to: "/",
      replace: true,
    });
  };
}

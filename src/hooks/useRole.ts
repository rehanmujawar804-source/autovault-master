"use client";

import { useState, useCallback } from "react";
import { useRouter } from "next/navigation";

export type Role = "owner" | "staff" | null;

/**
 * Centralized auth/role hook.
 *
 * Reads the role from localStorage synchronously on mount via a useState
 * lazy initializer. This avoids the need for a useEffect + setState pattern
 * (which caused a "flash of wrong content" bug and a lint violation).
 *
 * `loading` is kept for API compatibility but is always false because the
 * role is available before first render.
 */
export function useRole() {
  const [role, setRole] = useState<Role>(() => {
    if (typeof window === "undefined") return null;
    
    // Minimal compatibility change for Phase 5B:
    // We check if a Supabase session exists in localStorage to determine if the user is authenticated.
    // The role defaults to 'staff' if the session is present but lacks role metadata,
    // ensuring we don't break the UI while relying on Supabase Auth as the credential authority.
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (key && key.startsWith('sb-') && key.endsWith('-auth-token')) {
        try {
          const sessionData = localStorage.getItem(key);
          if (sessionData) {
            const parsed = JSON.parse(sessionData);
            // Supabase session JSON is typically an object { provider_token: ..., user: { ... } } 
            // Wait, actually the default createBrowserClient stores an object with { access_token: ..., user: ... } 
            // or sometimes it's just the Session object.
            const user = parsed?.user ?? parsed;
            if (user?.id) {
               return (user?.user_metadata?.role as Role) || "staff";
            }
          }
        } catch {
          return null;
        }
      }
    }
    return null;
  });
  const router = useRouter();

  const logout = useCallback(async () => {
    setRole(null);
    if (typeof window !== "undefined") {
      const { createClient } = await import("@/lib/supabase/client");
      const supabase = createClient();
      await supabase.auth.signOut();
      window.location.href = "/login";
    } else {
      router.push("/login");
    }
  }, [router]);

  /**
   * Call inside a page's top level to block unauthorized access to an
   * owner-only page (e.g. Analytics, Settings, Finance, Suppliers).
   * Unauthenticated users are sent to /login.
   * Logged-in Staff users are sent to /dashboard.
   */
  const requireOwner = useCallback(() => {
    if (typeof window === "undefined") return;
    if (!role) {
      window.location.href = "/login";
    } else if (role !== "owner") {
      router.push("/dashboard");
    }
  }, [role, router]);

  /**
   * Call to block anyone without a role from viewing a protected page.
   * Redirects to /login.
   */
  const requireAuth = useCallback(() => {
    if (typeof window === "undefined") return;
    if (!role) {
      window.location.href = "/login";
    }
  }, [role]);

  return {
    role,
    isOwner: role === "owner",
    isStaff: role === "staff",
    loading: false,
    logout,
    requireOwner,
    requireAuth,
  };
}

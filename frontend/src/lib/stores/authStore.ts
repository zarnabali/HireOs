"use client";
import { create } from "zustand";
import { authApi, clearSession, persistSession } from "@/lib/api/auth";
import { setAccessToken } from "@/lib/api/client";

export type UserRole = "candidate" | "recruiter" | "admin";

export interface AuthUser {
  id: string;
  email: string;
  role: UserRole;
  fullName?: string;
  companyIds: string[];
}

interface AuthState {
  user: AuthUser | null;
  isLoading: boolean;
  isInitialized: boolean;

  login: (email: string, password: string) => Promise<void>;
  register: (payload: {
    email: string;
    password: string;
    fullName: string;
    role: "candidate" | "recruiter";
    companyName?: string;
  }) => Promise<void>;
  logout: () => Promise<void>;
  initialize: () => Promise<void>;
  setUser: (user: AuthUser | null) => void;
}

export const useAuthStore = create<AuthState>((set) => ({
  user: null,
  isLoading: false,
  isInitialized: false,

  setUser: (user) => set({ user }),

  initialize: async () => {
    const refreshToken =
      typeof window !== "undefined"
        ? localStorage.getItem("hireos_refresh_token")
        : null;
    if (!refreshToken) {
      set({ isInitialized: true });
      return;
    }
    try {
      const { accessToken } = await authApi.refresh(refreshToken);
      setAccessToken(accessToken);
      const user = await authApi.me();
      set({ user: user as AuthUser, isInitialized: true });
    } catch {
      clearSession();
      set({ user: null, isInitialized: true });
    }
  },

  login: async (email, password) => {
    set({ isLoading: true });
    try {
      const session = await authApi.login({ email, password });
      persistSession(session);
      set({ user: session.user as AuthUser });
    } finally {
      set({ isLoading: false });
    }
  },

  register: async (payload) => {
    set({ isLoading: true });
    try {
      const session = await authApi.register(payload);
      persistSession(session);
      set({ user: session.user as AuthUser });
    } finally {
      set({ isLoading: false });
    }
  },

  logout: async () => {
    const refreshToken =
      typeof window !== "undefined"
        ? localStorage.getItem("hireos_refresh_token")
        : null;
    if (refreshToken) {
      try { await authApi.logout(refreshToken); } catch { /* ignore */ }
    }
    clearSession();
    set({ user: null });
  },
}));

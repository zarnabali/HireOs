import { apiClient, setAccessToken } from "./client";

export interface RegisterPayload {
  email: string;
  password: string;
  fullName: string;
  role: "candidate" | "recruiter";
  companyName?: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export interface AuthSession {
  accessToken: string;
  refreshToken: string;
  user: {
    id: string;
    email: string;
    role: "candidate" | "recruiter" | "admin";
    fullName?: string;
    companyIds: string[];
  };
}

export const authApi = {
  register: async (payload: RegisterPayload): Promise<AuthSession> => {
    const { data } = await apiClient.post("/auth/register", payload);
    return data.data;
  },

  login: async (payload: LoginPayload): Promise<AuthSession> => {
    const { data } = await apiClient.post("/auth/login", payload);
    return data.data;
  },

  logout: async (refreshToken: string): Promise<void> => {
    await apiClient.post("/auth/logout", { refreshToken });
  },

  me: async (): Promise<AuthSession["user"]> => {
    const { data } = await apiClient.get("/auth/me");
    return data.data;
  },

  refresh: async (refreshToken: string): Promise<{ accessToken: string }> => {
    const { data } = await apiClient.post("/auth/refresh", { refreshToken });
    return data.data;
  },
};

export function persistSession(session: AuthSession) {
  setAccessToken(session.accessToken);
  if (typeof window !== "undefined") {
    localStorage.setItem("hireos_refresh_token", session.refreshToken);
  }
}

export function clearSession() {
  setAccessToken(null);
  if (typeof window !== "undefined") {
    localStorage.removeItem("hireos_refresh_token");
  }
}

import React, { createContext, useCallback, useContext, useEffect, useState } from "react";
import { authService } from "../services/forensicServices";
import type { User } from "../types";

interface AuthContextValue {
  user: User | null;
  loading: boolean;
  sessionSecondsLeft: number | null;
  login: (identifier: string, password: string, rememberMe: boolean, walletAddress?: string) => Promise<User>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  connectMetaMask: () => Promise<string | null>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [sessionSecondsLeft, setSessionSecondsLeft] = useState<number | null>(null);

  const clearSession = useCallback(() => {
    localStorage.removeItem("fl_token");
    localStorage.removeItem("fl_expires_at");
    setUser(null);
    setSessionSecondsLeft(null);
  }, []);

  const refreshUser = useCallback(async () => {
    const token = localStorage.getItem("fl_token");
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const me = await authService.me();
      setUser(me);
    } catch {
      clearSession();
    } finally {
      setLoading(false);
    }
  }, [clearSession]);

  useEffect(() => {
    refreshUser();
    const onExpired = () => clearSession();
    window.addEventListener("fl:session-expired", onExpired);
    return () => window.removeEventListener("fl:session-expired", onExpired);
  }, [refreshUser, clearSession]);

  useEffect(() => {
    if (!user) return;
    const interval = setInterval(() => {
      const expStr = localStorage.getItem("fl_expires_at");
      if (!expStr) return;
      const diff = Math.max(0, Math.floor((Number(expStr) - Date.now()) / 1000));
      setSessionSecondsLeft(diff);
      if (diff === 0) {
        clearSession();
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [user, clearSession]);

  const login = async (identifier: string, password: string, rememberMe: boolean, walletAddress?: string) => {
    const res = await authService.login({
      identifier,
      password,
      remember_me: rememberMe,
      wallet_address: walletAddress,
    });
    localStorage.setItem("fl_token", res.access_token);
    localStorage.setItem("fl_expires_at", String(Date.now() + res.expires_in * 1000));
    setSessionSecondsLeft(res.expires_in);
    setUser(res.user);
    return res.user;
  };

  const logout = async () => {
    try {
      await authService.logout();
    } catch {
      // ignore if token already expired
    }
    clearSession();
  };

  const connectMetaMask = async (): Promise<string | null> => {
    const eth = (window as unknown as { ethereum?: { request: (args: { method: string }) => Promise<string[]> } }).ethereum;
    if (!eth) return null;
    const accounts = await eth.request({ method: "eth_requestAccounts" });
    const addr = accounts?.[0] || null;
    if (addr && user) {
      const updated = await authService.updateWallet(addr);
      setUser(updated);
    }
    return addr;
  };

  return (
    <AuthContext.Provider value={{ user, loading, sessionSecondsLeft, login, logout, refreshUser, connectMetaMask }}>
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}


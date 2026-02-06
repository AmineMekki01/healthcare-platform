import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { apiFetch, apiFetchAuth, setOnAuthInvalid } from '@/lib/apiClient';

import { tokenStorage } from './tokenStorage';

export type UserType = 'doctor' | 'patient' | 'receptionist';

export type AuthUser = {
  userId: string;
  userType: UserType;
  assignedDoctorId?: string | null;
};

type AuthStatus = 'loading' | 'ready';

type LoginResult = {
  accessToken: string;
  refreshToken: string;
  userId: string;
  userType: UserType;
  assignedDoctorId?: string | null;
};

type AuthContextValue = {
  status: AuthStatus;
  user: AuthUser | null;
  login: (params: { email: string; password: string; userType: UserType }) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const mapUserType = (value: string): UserType => {
  if (value === 'doctor' || value === 'patient' || value === 'receptionist') return value;
  return 'patient';
};

const loginEndpoint = (userType: UserType) => {
  if (userType === 'doctor') return '/api/v1/auth/login/doctor';
  if (userType === 'receptionist') return '/api/v1/auth/login/receptionist';
  return '/api/v1/auth/login/patient';
};

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [status, setStatus] = useState<AuthStatus>('loading');
  const [user, setUser] = useState<AuthUser | null>(null);

  useEffect(() => {
    setOnAuthInvalid(async () => {
      setUser(null);
    });

    return () => {
      setOnAuthInvalid(null);
    };
  }, []);

  const refreshMe = useCallback(async () => {
    const me = await apiFetchAuth('/api/v1/auth/me');
    const nextUser: AuthUser = {
      userId: String(me?.userId ?? ''),
      userType: mapUserType(String(me?.userType ?? 'patient')),
      assignedDoctorId: me?.assignedDoctorId ?? null,
    };
    if (!nextUser.userId) {
      throw new Error('Invalid session');
    }
    setUser(nextUser);
  }, []);

  useEffect(() => {
    let mounted = true;

    const bootstrap = async () => {
      try {
        const accessToken = await tokenStorage.getAccessToken();
        const refreshToken = await tokenStorage.getRefreshToken();

        if (!mounted) return;

        if (!accessToken && !refreshToken) {
          setUser(null);
          setStatus('ready');
          return;
        }

        await refreshMe();
        if (!mounted) return;
        setStatus('ready');
      } catch {
        await tokenStorage.clear();
        if (!mounted) return;
        setUser(null);
        setStatus('ready');
      }
    };

    bootstrap();

    return () => {
      mounted = false;
    };
  }, [refreshMe]);

  const login = useCallback(async (params: { email: string; password: string; userType: UserType }) => {
    const data = (await apiFetch(loginEndpoint(params.userType), {
      method: 'POST',
      body: JSON.stringify({ email: params.email, password: params.password }),
    })) as any;

    const userId =
      params.userType === 'receptionist'
        ? String(data?.userId ?? data?.receptionist?.receptionistId ?? '')
        : String(data?.userId ?? '');

    const assignedDoctorId =
      params.userType === 'receptionist' ? (data?.receptionist?.assignedDoctorId ?? null) : (data?.assignedDoctorId ?? null);

    const result: LoginResult = {
      accessToken: String(data?.accessToken ?? ''),
      refreshToken: String(data?.refreshToken ?? ''),
      userId,
      userType: params.userType,
      assignedDoctorId,
    };

    if (!result.accessToken || !result.refreshToken || !result.userId) {
      throw new Error('Login failed');
    }

    await tokenStorage.setAccessToken(result.accessToken);
    await tokenStorage.setRefreshToken(result.refreshToken);

    setUser({ userId: result.userId, userType: result.userType, assignedDoctorId: result.assignedDoctorId });
  }, []);

  const logout = useCallback(async () => {
    const refreshToken = await tokenStorage.getRefreshToken();

    try {
      await apiFetch('/api/v1/auth/logout', {
        method: 'POST',
        headers: refreshToken ? { 'X-Refresh-Token': refreshToken } : undefined,
      });
    } catch {
    } finally {
      await tokenStorage.clear();
      setUser(null);
    }
  }, []);

  const value = useMemo<AuthContextValue>(() => {
    return {
      status,
      user,
      login,
      logout,
      refreshMe,
    };
  }, [status, user, login, logout, refreshMe]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
};

import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';

import { apiFetch, apiFetchAuth, setOnAuthInvalid } from '@/lib/apiClient';

import { tokenStorage } from './tokenStorage';

export type UserType = 'doctor' | 'patient' | 'receptionist';

export type ProfileIdsByRole = {
  doctorId?: string | null;
  patientId?: string | null;
  receptionistId?: string | null;
};

export type AuthUser = {
  accountId: string;
  userId: string;
  userType: UserType;
  roles: UserType[];
  activeRole: UserType;
  profileIdsByRole: ProfileIdsByRole;
  assignedDoctorId?: string | null;
  email?: string | null;
  firstName?: string | null;
  firstNameAr?: string | null;
  lastName?: string | null;
  lastNameAr?: string | null;
  phoneNumber?: string | null;
};

type AuthStatus = 'loading' | 'ready';

export type LoginResult = {
  accessToken: string;
  refreshToken: string;
  accountId: string;
  userId: string;
  userType: UserType;
  roles: UserType[];
  activeRole: UserType;
  profileIdsByRole: ProfileIdsByRole;
  assignedDoctorId?: string | null;
  email?: string;
  firstName?: string | null;
  firstNameAr?: string | null;
  lastName?: string | null;
  lastNameAr?: string | null;
  phoneNumber?: string | null;
};

type AuthContextValue = {
  status: AuthStatus;
  user: AuthUser | null;
  login: (params: { email: string; password: string }) => Promise<void>;
  logout: () => Promise<void>;
  refreshMe: () => Promise<void>;
  switchRole: (role: UserType) => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

const mapUserType = (value: string): UserType => {
  if (value === 'doctor' || value === 'patient' || value === 'receptionist') return value;
  return 'patient';
};

function normalizeProfileIds(raw: any): ProfileIdsByRole {
  return {
    doctorId: raw?.doctorId ?? null,
    patientId: raw?.patientId ?? null,
    receptionistId: raw?.receptionistId ?? null,
  };
}

function normalizeRoles(raw: any): UserType[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((r) => mapUserType(String(r)))
    .filter((r, i, arr) => arr.indexOf(r) === i) as UserType[];
}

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

  const applyLoginResult = useCallback((result: LoginResult) => {
    if (!result.accessToken || !result.refreshToken || !result.accountId || !result.userId) {
      throw new Error('Login failed');
    }
    tokenStorage.setAccessToken(result.accessToken);
    tokenStorage.setRefreshToken(result.refreshToken);
    setUser({
      accountId: result.accountId,
      userId: result.userId,
      userType: result.activeRole,
      roles: result.roles,
      activeRole: result.activeRole,
      profileIdsByRole: result.profileIdsByRole,
      assignedDoctorId: result.assignedDoctorId ?? null,
      email: result.email ?? null,
      firstName: result.firstName ?? null,
      firstNameAr: result.firstNameAr ?? null,
      lastName: result.lastName ?? null,
      lastNameAr: result.lastNameAr ?? null,
      phoneNumber: result.phoneNumber ?? null,
    });
  }, []);

  const refreshMe = useCallback(async () => {
    const me = await apiFetchAuth('/api/v1/auth/me');
    const roles = normalizeRoles(me?.roles);
    const activeRole = mapUserType(String(me?.activeRole ?? me?.userType ?? 'patient'));
    const nextUser: AuthUser = {
      accountId: String(me?.accountId ?? ''),
      userId: String(me?.userId ?? ''),
      userType: activeRole,
      roles: roles.length ? roles : [activeRole],
      activeRole,
      profileIdsByRole: normalizeProfileIds(me?.profileIdsByRole),
      assignedDoctorId: me?.assignedDoctorId ?? null,
      email: me?.email ?? null,
      firstName: me?.firstName ?? null,
      firstNameAr: me?.firstNameAr ?? null,
      lastName: me?.lastName ?? null,
      lastNameAr: me?.lastNameAr ?? null,
      phoneNumber: me?.phoneNumber ?? null,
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

  const login = useCallback(async (params: { email: string; password: string }) => {
    const data = (await apiFetch('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email: params.email, password: params.password }),
    })) as any;

    const activeRole = mapUserType(String(data?.activeRole ?? data?.userType ?? 'patient'));
    const roles = normalizeRoles(data?.roles);

    const result: LoginResult = {
      accessToken: String(data?.accessToken ?? ''),
      refreshToken: String(data?.refreshToken ?? ''),
      accountId: String(data?.accountId ?? ''),
      userId: String(data?.userId ?? ''),
      userType: activeRole,
      roles: roles.length ? roles : [activeRole],
      activeRole,
      profileIdsByRole: normalizeProfileIds(data?.profileIdsByRole),
      assignedDoctorId: data?.assignedDoctorId ?? null,
      email: data?.email ?? null,
      firstName: data?.firstName ?? null,
      firstNameAr: data?.firstNameAr ?? null,
      lastName: data?.lastName ?? null,
      lastNameAr: data?.lastNameAr ?? null,
      phoneNumber: data?.phoneNumber ?? null,
    };

    applyLoginResult(result);
  }, [applyLoginResult]);

  const switchRole = useCallback(async (role: UserType) => {
    const data = (await apiFetchAuth('/api/v1/auth/switch-role', {
      method: 'POST',
      body: JSON.stringify({ role }),
    })) as any;

    const activeRole = mapUserType(String(data?.activeRole ?? role));
    const roles = normalizeRoles(data?.roles);

    const result: LoginResult = {
      accessToken: String(data?.accessToken ?? ''),
      refreshToken: String(data?.refreshToken ?? ''),
      accountId: String(data?.accountId ?? ''),
      userId: String(data?.userId ?? ''),
      userType: activeRole,
      roles: roles.length ? roles : [activeRole],
      activeRole,
      profileIdsByRole: normalizeProfileIds(data?.profileIdsByRole),
      assignedDoctorId: data?.assignedDoctorId ?? null,
      email: data?.email ?? null,
      firstName: data?.firstName ?? null,
      firstNameAr: data?.firstNameAr ?? null,
      lastName: data?.lastName ?? null,
      lastNameAr: data?.lastNameAr ?? null,
      phoneNumber: data?.phoneNumber ?? null,
    };

    applyLoginResult(result);
  }, [applyLoginResult]);

  const logout = useCallback(async () => {
    const refreshToken = await tokenStorage.getRefreshToken();

    try {
      await apiFetch('/api/v1/auth/logout', {
        method: 'POST',
        headers: refreshToken ? { 'X-Refresh-Token': refreshToken } : undefined,
      });
    } catch {
      // ignore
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
      switchRole,
    };
  }, [status, user, login, logout, refreshMe, switchRole]);

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export const useAuth = (): AuthContextValue => {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used within AuthProvider');
  }
  return ctx;
};

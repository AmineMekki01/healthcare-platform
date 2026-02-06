import React from 'react';

import type { AuthUser, UserType } from '@/shared/auth';
import { storage } from '@/lib/storage';

export type AppointmentsMode = 'patient' | 'doctor' | 'receptionist';

const canSwitchModes = (userType: UserType | null | undefined) => userType === 'doctor' || userType === 'receptionist';

const defaultMode = (userType: UserType | null | undefined): AppointmentsMode => {
  if (userType === 'doctor' || userType === 'receptionist') return userType;
  return 'patient';
};

const storageKeyForUser = (userId: string) => `appointments.activeMode_${userId}`;

const sanitizeMode = (raw: string | null | undefined, userType: UserType | null | undefined): AppointmentsMode => {
  const v = String(raw || '').trim();
  if (v === 'patient') return 'patient';
  if ((v === 'doctor' || v === 'receptionist') && v === userType) return v;
  return defaultMode(userType);
};

export const getViewAsParam = (
  userType: UserType | null | undefined,
  activeMode: AppointmentsMode
): 'patient' | 'doctor' | 'receptionist' | undefined => {
  if (userType === 'doctor') {
    return activeMode === 'patient' ? 'patient' : 'doctor';
  }
  if (userType === 'receptionist') {
    return activeMode === 'patient' ? 'patient' : 'receptionist';
  }
  return undefined;
};

export const useAppointmentsMode = (user: AuthUser | null) => {
  const userId = user?.userId || '';
  const userType = user?.userType;

  const [activeMode, setActiveModeState] = React.useState<AppointmentsMode>(() => defaultMode(userType || null));
  const canSwitch = canSwitchModes(userType);

  React.useEffect(() => {
    let mounted = true;

    const load = async () => {
      if (!userId || !userType) {
        if (!mounted) return;
        setActiveModeState('patient');
        return;
      }
      const raw = await storage.getItem(storageKeyForUser(userId));
      if (!mounted) return;
      setActiveModeState(sanitizeMode(raw, userType));
    };

    load();

    return () => {
      mounted = false;
    };
  }, [userId, userType]);

  React.useEffect(() => {
    if (!userId) return;
    storage.setItem(storageKeyForUser(userId), activeMode);
  }, [activeMode, userId]);

  const setActiveMode = React.useCallback(
    (mode: AppointmentsMode) => {
      if (!userType) return;
      if (mode !== 'patient' && mode !== userType) return;
      setActiveModeState(mode);
    },
    [userType]
  );

  const toggleMode = React.useCallback(() => {
    if (!userType || !canSwitchModes(userType)) return;
    setActiveModeState((prev) => (prev === userType ? 'patient' : userType));
  }, [userType]);

  return {
    activeMode,
    setActiveMode,
    toggleMode,
    canSwitch,
    primaryMode: defaultMode(userType || null),
  };
};

import React from 'react';

import { useAuth } from '@/shared/auth';

import { profileService, type StandardUserProfile } from './service';

type ProfileContextValue = {
  profile: StandardUserProfile | null;
  loading: boolean;
  error: string;
  refreshProfile: (opts?: { force?: boolean }) => Promise<StandardUserProfile | null>;
  setProfile: (profile: StandardUserProfile | null) => void;
};

const ProfileContext = React.createContext<ProfileContextValue | null>(null);

export function ProfileProvider(props: { children: React.ReactNode }) {
  const { user } = useAuth();

  const [profile, setProfileState] = React.useState<StandardUserProfile | null>(null);
  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');

  const profileRef = React.useRef<StandardUserProfile | null>(null);
  const inFlightRef = React.useRef<Promise<StandardUserProfile | null> | null>(null);
  const activeKeyRef = React.useRef<string>('');

  React.useEffect(() => {
    profileRef.current = profile;
  }, [profile]);

  const setProfile = React.useCallback(
    (next: StandardUserProfile | null) => {
      setProfileState(next);
      if (!user?.userId || !user?.userType || !next) {
        activeKeyRef.current = '';
        return;
      }
      activeKeyRef.current = `${String(user.userType)}:${String(user.userId)}`;
    },
    [user?.userId, user?.userType]
  );

  const refreshProfile = React.useCallback(
    async (opts?: { force?: boolean }) => {
      if (!user?.userId || !user?.userType) {
        setProfile(null);
        setError('');
        setLoading(false);
        inFlightRef.current = null;
        return null;
      }

      const key = `${String(user.userType)}:${String(user.userId)}`;

      if (!opts?.force && profileRef.current && activeKeyRef.current === key) {
        return profileRef.current;
      }

      if (inFlightRef.current) {
        return inFlightRef.current;
      }

      setLoading(true);
      setError('');

      const p = (async () => {
        try {
          const data = await profileService.getMyProfile({ userId: user.userId, userType: user.userType });
          setProfile(data);
          return data;
        } catch (e: any) {
          const msg = String(e?.message || 'Failed to load profile');
          setError(msg);
          setProfile(null);
          return null;
        } finally {
          setLoading(false);
        }
      })();

      inFlightRef.current = p.finally(() => {
        inFlightRef.current = null;
      });

      return inFlightRef.current;
    },
    [setProfile, user?.userId, user?.userType]
  );

  React.useEffect(() => {
    if (!user?.userId || !user?.userType) {
      setProfile(null);
      setError('');
      setLoading(false);
      inFlightRef.current = null;
      return;
    }

    const key = `${String(user.userType)}:${String(user.userId)}`;
    if (activeKeyRef.current && activeKeyRef.current !== key) {
      setProfileState(null);
      profileRef.current = null;
      setError('');
      setLoading(false);
      inFlightRef.current = null;
    }

    refreshProfile({ force: true });
  }, [refreshProfile, user?.userId, user?.userType]);

  const value = React.useMemo<ProfileContextValue>(
    () => ({
      profile,
      loading,
      error,
      refreshProfile,
      setProfile,
    }),
    [error, loading, profile, refreshProfile, setProfile]
  );

  return <ProfileContext.Provider value={value}>{props.children}</ProfileContext.Provider>;
}

export const useMyProfile = () => {
  const ctx = React.useContext(ProfileContext);
  if (!ctx) {
    throw new Error('useMyProfile must be used within ProfileProvider');
  }
  return ctx;
};

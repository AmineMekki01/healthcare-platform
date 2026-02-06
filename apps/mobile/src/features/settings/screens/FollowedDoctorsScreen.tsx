import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/shared/auth';
import { FollowedDoctor, settingsService } from '@/features/settings';

const confirmDestructive = (params: {
  title: string;
  message?: string;
  cancelText: string;
  confirmText: string;
  onConfirm: () => void;
}) => {
  if (Platform.OS === 'web') {
    const confirmFn = (globalThis as any)?.confirm as ((msg: string) => boolean) | undefined;
    const msg = params.message ? `${params.title}\n\n${params.message}` : params.title;
    const ok = typeof confirmFn === 'function' ? confirmFn(msg) : false;
    if (ok) params.onConfirm();
    return;
  }

  Alert.alert(params.title, params.message, [
    { text: params.cancelText, style: 'cancel' },
    { text: params.confirmText, style: 'destructive', onPress: params.onConfirm },
  ]);
};

const normalizeSpecialtyCode = (raw: string) => {
  const s = String(raw || '').trim();
  if (!s) return '';

  if (s === 'generalPractice') return 'generalPractice';

  const compact = s.toLowerCase().replace(/[\s_\-]/g, '');
  if (!compact) return '';
  if (compact === 'general' || compact === 'generalpractice') return 'generalPractice';
  if (compact === 'ent' || compact === 'orl') return 'ent';
  if (compact === 'ophthalmology' || compact === 'ophtalmology' || compact === 'ophtalmologie') return 'ophthalmology';

  const lowerFirst = s.charAt(0).toLowerCase() + s.slice(1);
  const maybeCompact = lowerFirst.toLowerCase().replace(/[\s_\-]/g, '');
  return maybeCompact === 'generalpractice' ? 'generalPractice' : lowerFirst;
};

export default function FollowedDoctorsScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { user } = useAuth();

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [items, setItems] = useState<FollowedDoctor[]>([]);
  const [unfollowingId, setUnfollowingId] = useState<string>('');

  const userId = user?.userId || '';
  const isArabic = useMemo(() => String(i18n.language || '').toLowerCase().startsWith('ar'), [i18n.language]);

  const doctorPrefix = useMemo(() => t('search.doctorCard.doctorPrefix'), [t]);

  const getDoctorName = useCallback(
    (d: FollowedDoctor) => {
      const first = (isArabic ? (d.firstNameAr || d.firstName) : d.firstName) || d.firstNameAr || '';
      const last = (isArabic ? (d.lastNameAr || d.lastName) : d.lastName) || d.lastNameAr || '';
      return `${String(first).trim()} ${String(last).trim()}`.trim();
    },
    [isArabic]
  );

  const getSpecialtyLabel = useCallback(
    (d: FollowedDoctor) => {
      const code = normalizeSpecialtyCode(d.specialtyCode || d.specialty || '');
      if (!code) return '';
      const key = `medical.specialties.${code}`;
      const translated = t(key);
      return translated === key ? code : translated;
    },
    [t]
  );

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError('');
    try {
      const doctors = await settingsService.getFollowedDoctors(userId);
      setItems(Array.isArray(doctors) ? doctors : []);
    } catch (e: any) {
      setError(String(e?.message || t('settings.followedDoctors.errors.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [t, userId]);

  useEffect(() => {
    load();
  }, [load]);

  const handleUnfollow = useCallback(
    (d: FollowedDoctor) => {
      const name = getDoctorName(d);
      const doctorLabel = `${doctorPrefix} ${name}`.trim();
      confirmDestructive({
        title: t('settings.followedDoctors.confirmDialog.title'),
        message: t('settings.followedDoctors.confirmDialog.message', { doctorName: doctorLabel }),
        cancelText: t('settings.followedDoctors.buttons.cancel'),
        confirmText: t('settings.followedDoctors.buttons.unfollow'),
        onConfirm: async () => {
          try {
            setUnfollowingId(d.doctorId);
            setError('');
            await settingsService.unfollowDoctor(d.doctorId);
            setItems((prev) => prev.filter((x) => x.doctorId !== d.doctorId));
            setSuccess(t('settings.followedDoctors.success.unfollowed', { doctorName: doctorLabel }));
            setTimeout(() => setSuccess(''), 3000);
          } catch (e: any) {
            setError(String(e?.message || t('settings.followedDoctors.errors.unfollowFailed')));
          } finally {
            setUnfollowingId('');
          }
        },
      });
    },
    [doctorPrefix, getDoctorName, t]
  );

  return (
    <View className="flex-1 bg-hc-bg">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
        <View className="px-5 pt-10">
          <View className="flex-row items-center justify-between">
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-hc-surface" onPress={() => router.back()}>
              <FontAwesome name="arrow-left" size={18} color="#1F2937" />
            </Pressable>
            <Text className="text-xl font-extrabold text-hc-text">{t('settings.followedDoctors.title')}</Text>
            <View className="h-10 w-10" />
          </View>

          {error ? (
            <View className="mt-4 rounded-2xl border border-hc-border bg-hc-errorBg px-4 py-3">
              <Text className="font-semibold text-hc-error">{error}</Text>
            </View>
          ) : null}

          {success ? (
            <View className="mt-4 rounded-2xl border border-hc-border bg-hc-successBg px-4 py-3">
              <Text className="font-semibold text-hc-success">{success}</Text>
            </View>
          ) : null}

          {loading ? (
            <View className="mt-6 rounded-2xl border border-hc-border bg-white px-4 py-6">
              <Text className="text-center font-semibold text-hc-muted">{t('profile.loading')}</Text>
            </View>
          ) : null}

          {!loading && items.length === 0 ? (
            <View className="mt-6 rounded-2xl border border-hc-border bg-white p-5">
              <Text className="text-base font-extrabold text-hc-text">{t('settings.followedDoctors.noDoctors.title')}</Text>
              <Text className="mt-2 text-sm font-semibold text-hc-muted">{t('settings.followedDoctors.noDoctors.description')}</Text>
            </View>
          ) : null}

          {!loading && items.length > 0 ? (
            <View className="mt-6">
              {items.map((d) => {
                const name = getDoctorName(d);
                const doctorLabel = `${doctorPrefix} ${name}`.trim();
                const specialty = getSpecialtyLabel(d);
                const busy = unfollowingId === d.doctorId;

                return (
                  <View key={d.doctorId} className="mb-3 rounded-2xl border border-hc-border bg-white p-4">
                    <View className="flex-row items-center justify-between">
                      <View className="flex-1 pr-3">
                        <Text className="text-base font-extrabold text-hc-text">{doctorLabel}</Text>
                        {specialty ? <Text className="mt-1 text-sm font-semibold text-hc-muted">{specialty}</Text> : null}
                      </View>

                      <Pressable
                        className={busy ? 'rounded-xl bg-hc-errorBg px-4 py-2' : 'rounded-xl bg-hc-error px-4 py-2'}
                        onPress={() => handleUnfollow(d)}
                        disabled={busy}
                      >
                        <Text className={busy ? 'font-bold text-hc-error' : 'font-bold text-white'}>
                          {busy ? t('settings.followedDoctors.buttons.unfollowing') : t('settings.followedDoctors.buttons.unfollow')}
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

import FontAwesome from '@expo/vector-icons/FontAwesome';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, I18nManager, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { staffService } from '../api/service';
import { ReceptionistCard } from '../components/ReceptionistCard';
import { StaffSubTabs } from '../components/StaffSubTabs';
import type { ReceptionistStaff } from '../types';
import { useAuth } from '@/shared/auth';

export default function StaffManagementScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { t, i18n } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const backIcon = isRTL ? 'arrow-right' : 'arrow-left';

  const isDoctor = user?.userType === 'doctor';
  const doctorId = String(user?.userId || '').trim();

  const [items, setItems] = useState<ReceptionistStaff[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [dismissOpen, setDismissOpen] = useState(false);
  const [dismissTarget, setDismissTarget] = useState<ReceptionistStaff | null>(null);
  const [dismissReason, setDismissReason] = useState('');
  const [dismissSaving, setDismissSaving] = useState(false);

  const formatName = useCallback(
    (r: ReceptionistStaff) => {
      const lang = String(i18n.language || '').toLowerCase();
      const f = lang === 'ar' ? String(r.firstNameAr || r.firstName || '').trim() : String(r.firstName || '').trim();
      const l = lang === 'ar' ? String(r.lastNameAr || r.lastName || '').trim() : String(r.lastName || '').trim();
      return `${f} ${l}`.trim() || t('staff.receptionistFallback');
    },
    [i18n.language, t]
  );

  const formatLocation = useCallback(
    (r: ReceptionistStaff) => {
      const lang = String(i18n.language || '').toLowerCase();
      if (lang === 'ar') return String(r.locationAr || r.location || '').trim();
      if (lang === 'fr') return String(r.locationFr || r.location || '').trim();
      return String(r.location || '').trim();
    },
    [i18n.language]
  );

  const load = useCallback(async () => {
    if (!doctorId || !isDoctor) return;
    setLoading(true);
    setError(null);
    try {
      const staff = await staffService.getDoctorStaff(doctorId);
      setItems(Array.isArray(staff) ? staff : []);
    } catch (e: any) {
      setItems([]);
      setError(String(e?.message || t('staff.errors.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [doctorId, isDoctor, t]);

  useEffect(() => {
    load();
  }, [load]);

  const stats = useMemo(() => {
    const total = items.length;
    const active = items.filter((s) => Boolean(s?.isActive)).length;
    return { total, active };
  }, [items]);

  const openDismiss = (r: ReceptionistStaff) => {
    setDismissTarget(r);
    setDismissReason('');
    setDismissOpen(true);
  };

  const confirmDismiss = async () => {
    if (!dismissTarget?.receptionistId) return;
    const reason = String(dismissReason || '').trim();
    if (!reason) {
      setError(t('staff.errors.dismissalReasonRequired'));
      return;
    }

    setDismissSaving(true);
    setError(null);
    try {
      await staffService.dismissReceptionist(dismissTarget.receptionistId, reason);
      setDismissOpen(false);
      setDismissTarget(null);
      setDismissReason('');
      await load();
    } catch (e: any) {
      setError(String(e?.message || t('staff.errors.dismissFailed')));
    } finally {
      setDismissSaving(false);
    }
  };

  if (!isDoctor) {
    return (
      <View className="flex-1 bg-slate-50">
        <View className="px-5 pt-12">
          <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={() => router.back()}>
            <FontAwesome name={backIcon as any} size={18} color="#0F172A" />
          </Pressable>
          <Text className="mt-5 text-xl font-extrabold text-slate-900">{t('staff.management.screenTitle')}</Text>
          <Text className="mt-2 text-sm font-semibold text-slate-600">{t('staff.onlyDoctors')}</Text>
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
        <View className="px-5 pt-12">
          <View className="flex-row items-center justify-between" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={() => router.back()}>
              <FontAwesome name={backIcon as any} size={18} color="#0F172A" />
            </Pressable>
            <Text className="text-xl font-extrabold text-slate-900">{t('staff.title')}</Text>
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={load}>
              <FontAwesome name="refresh" size={18} color="#0F172A" />
            </Pressable>
          </View>

          <StaffSubTabs />

          <View className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
            <Text className="text-sm font-extrabold text-slate-900">{t('staff.management.overview')}</Text>
            <View className="mt-3 flex-row items-center justify-between" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
              <View>
                <Text className="text-2xl font-extrabold text-indigo-600">{stats.total}</Text>
                <Text className="text-xs font-semibold text-slate-500">{t('staff.management.totalStaff')}</Text>
              </View>
              <View>
                <Text className="text-2xl font-extrabold text-emerald-600">{stats.active}</Text>
                <Text className="text-xs font-semibold text-slate-500">{t('staff.status.active')}</Text>
              </View>
            </View>
          </View>

          {error ? (
            <View className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3">
              <Text className="font-semibold text-rose-700">{error}</Text>
            </View>
          ) : null}

          {loading ? (
            <View className="mt-6">
              <ActivityIndicator />
              <Text className="mt-2 text-center text-sm font-semibold text-slate-500">{t('staff.loading')}</Text>
            </View>
          ) : null}

          {!loading && items.length === 0 ? (
            <View className="mt-6 rounded-2xl border border-slate-200 bg-white px-4 py-6">
              <Text className="text-center text-sm font-semibold text-slate-600">{t('staff.management.empty')}</Text>
            </View>
          ) : null}

          <View className="mt-6">
            {items.map((r) => {
              const name = formatName(r);
              const pic = String(r.profilePictureUrl || '').trim();
              const subtitle = [r.email, r.phoneNumber].filter(Boolean).join(' • ');
              const location = formatLocation(r);

              return (
                <ReceptionistCard
                  key={r.receptionistId}
                  onPress={() => {
                    router.push({
                      pathname: '/(tabs)/staff-management/receptionist/[receptionistId]' as any,
                      params: { receptionistId: String(r.receptionistId) },
                    });
                  }}
                  data={{
                    name,
                    avatarUrl: pic || null,
                    subtitle: subtitle || null,
                    meta: location ? location : null,
                  }}
                  chips={[
                    { label: r.isActive ? t('staff.status.active') : t('staff.status.inactive'), tone: r.isActive ? 'success' : 'neutral' },
                    ...(typeof r.experienceYears === 'number'
                      ? [{ label: t('staff.chips.years', { years: r.experienceYears.toFixed(1) }), tone: 'neutral' as const }]
                      : []),
                  ]}
                  actions={[
                    {
                      label: t('staff.management.actions.dismiss'),
                      tone: 'danger',
                      onPress: () => openDismiss(r),
                    },
                  ]}
                />
              );
            })}
          </View>
        </View>
      </ScrollView>

      <Modal transparent animationType="fade" visible={dismissOpen} onRequestClose={() => setDismissOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-xl rounded-2xl bg-white p-5">
            <Text className="text-lg font-extrabold text-slate-900">{t('staff.management.dismissModal.title')}</Text>
            <Text className="mt-2 text-sm font-semibold text-slate-600">{t('staff.management.dismissModal.subtitle')}</Text>

            <TextInput
              className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base"
              placeholder={t('staff.management.dismissModal.reasonPlaceholder')}
              value={dismissReason}
              onChangeText={setDismissReason}
              multiline
              style={{ minHeight: 90, textAlignVertical: 'top' as any, textAlign: isRTL ? 'right' : 'left' }}
            />

            <View className="mt-4 flex-row gap-3" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
              <Pressable
                className="flex-1 rounded-xl bg-white border border-slate-200 px-4 py-3"
                onPress={() => {
                  if (dismissSaving) return;
                  setDismissOpen(false);
                }}
              >
                <Text className="text-center font-extrabold text-slate-900">{t('common.cancel')}</Text>
              </Pressable>
              <Pressable className={dismissSaving ? 'flex-1 rounded-xl bg-slate-300 px-4 py-3' : 'flex-1 rounded-xl bg-rose-600 px-4 py-3'} onPress={confirmDismiss} disabled={dismissSaving}>
                <Text className="text-center font-extrabold text-white">{dismissSaving ? t('staff.saving') : t('staff.management.actions.dismiss')}</Text>
              </Pressable>
            </View>

            {Platform.OS === 'web' ? <View /> : null}
          </View>
        </View>
      </Modal>
    </View>
  );
}

import FontAwesome from '@expo/vector-icons/FontAwesome';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, I18nManager, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { staffService } from '../api/service';
import { ReceptionistCard } from '../components/ReceptionistCard';
import { StaffSubTabs } from '../components/StaffSubTabs';
import type { EmploymentHistoryItem } from '../types';
import { useAuth } from '@/shared/auth';

const formatDate = (value: string | null | undefined, language: string) => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  try {
    return d.toLocaleString(language || undefined, { year: 'numeric', month: 'short', day: '2-digit' });
  } catch {
    return raw;
  }
};

export default function StaffHistoryScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { t, i18n } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const backIcon = isRTL ? 'arrow-right' : 'arrow-left';

  const isDoctor = user?.userType === 'doctor';
  const doctorId = String(user?.userId || '').trim();

  const [items, setItems] = useState<EmploymentHistoryItem[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!doctorId || !isDoctor) return;
    setLoading(true);
    setError(null);
    try {
      const history = await staffService.getDoctorStaffHistory(doctorId);
      setItems(Array.isArray(history) ? history : []);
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

  const emptyLabel = useMemo(() => {
    return isDoctor ? t('staff.history.empty') : t('staff.onlyDoctors');
  }, [isDoctor, t]);

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
        <View className="px-5 pt-12">
          <View className="flex-row items-center justify-between" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={() => router.back()}>
              <FontAwesome name={backIcon as any} size={18} color="#0F172A" />
            </Pressable>
            <Text className="text-xl font-extrabold text-slate-900">{t('staff.history.title')}</Text>
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={load}>
              <FontAwesome name="refresh" size={18} color="#0F172A" />
            </Pressable>
          </View>

          <StaffSubTabs />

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
              <Text className="text-center text-sm font-semibold text-slate-600">{emptyLabel}</Text>
            </View>
          ) : null}

          <View className="mt-6">
            {items.map((it) => {
              const nameRaw = i18n.language === 'ar' ? String(it.receptionistNameAr || it.receptionistName || '') : String(it.receptionistName || '');
              const name = nameRaw.trim() || t('staff.receptionistFallback');
              const started = formatDate(it.startedAt, i18n.language);
              const ended = it.endedAt ? formatDate(it.endedAt, i18n.language) : null;

              const meta = ended
                ? t('staff.history.metaEnded', { started: started || '—', ended })
                : t('staff.history.metaStarted', { started: started || '—' });

              return (
                <ReceptionistCard
                  key={it.employmentId}
                  onPress={() => {
                    const rid = String(it.receptionistId || '').trim();
                    if (!rid) return;
                    router.push({
                      pathname: '/(tabs)/staff-management/receptionist/[receptionistId]' as any,
                      params: { receptionistId: rid },
                    });
                  }}
                  data={{
                    name,
                    avatarUrl: it.profilePictureUrl ? String(it.profilePictureUrl) : null,
                    subtitle: it.dismissedReason ? t('staff.history.reason', { reason: String(it.dismissedReason) }) : null,
                    meta,
                  }}
                  chips={[{ label: ended ? t('staff.history.status.ended') : t('staff.status.active'), tone: ended ? 'neutral' : 'success' }]}
                />
              );
            })}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

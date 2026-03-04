import FontAwesome from '@expo/vector-icons/FontAwesome';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, I18nManager, Image, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { receptionistService } from '../api/service';
import type { PatientSearchResult } from '../types';
import { useAuth } from '@/shared/auth';

const formatDate = (value: string | null | undefined, language: string) => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  try {
    return d.toLocaleDateString(language || undefined);
  } catch {
    return raw;
  }
};

export default function PatientSearchScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ mode?: string; returnTo?: string; q?: string }>();
  const { user } = useAuth();
  const { t, i18n } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const backIcon = isRTL ? 'arrow-right' : 'arrow-left';

  const isReceptionist = user?.userType === 'receptionist';
  const assignedDoctorId = user?.assignedDoctorId ? String(user.assignedDoctorId) : '';
  const isSelectMode = String(params.mode || '').toLowerCase() === 'select';
  const returnTo = String(params.returnTo || '/(tabs)/receptionist-tools/create-appointment').trim();
  const initialQuery = useMemo(() => String(params.q || '').trim(), [params.q]);

  const [items, setItems] = useState<PatientSearchResult[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState(initialQuery);
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);

  const pageSize = 12;

  const totalPages = useMemo(() => {
    return Math.max(1, Math.ceil((total || 0) / pageSize));
  }, [total]);

  const load = useCallback(async () => {
    if (!isReceptionist) return;
    if (!assignedDoctorId) {
      setItems([]);
      setTotal(0);
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await receptionistService.searchPatients({
        doctorId: assignedDoctorId,
        searchQuery: searchQuery.trim() || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
        page,
        pageSize,
      });

      setItems(Array.isArray(res?.patients) ? res.patients : []);
      setTotal(typeof res?.totalCount === 'number' ? res.totalCount : 0);
    } catch (e: any) {
      setItems([]);
      setTotal(0);
      setError(String(e?.message || t('receptionist.patients.errors.searchFailed')));
    } finally {
      setLoading(false);
    }
  }, [assignedDoctorId, isReceptionist, page, searchQuery, statusFilter, t]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    if (!initialQuery) return;
    setSearchQuery(initialQuery);
    setPage(1);
  }, [initialQuery]);

  const openPatient = useCallback(
    (patient: PatientSearchResult) => {
      const id = String(patient?.patientId || '').trim();
      if (!id) return;
      const patientCode = String(patient?.patientCode || '').trim();

      if (isSelectMode) {
        router.replace({
          pathname: returnTo || '/(tabs)/receptionist-tools/create-appointment',
          params: { patientId: id, patientCode: patientCode || undefined },
        } as any);
        return;
      }

      router.push(`/(tabs)/receptionist-tools/patients/${encodeURIComponent(patientCode || id)}` as any);
    },
    [isSelectMode, returnTo, router]
  );

  const submitSearch = () => {
    if (page !== 1) {
      setPage(1);
    } else {
      load();
    }
  };

  if (!isReceptionist) {
    return (
      <View className="flex-1 bg-slate-50">
        <View className="px-5 pt-12">
          <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={() => router.back()}>
            <FontAwesome name={backIcon as any} size={18} color="#0F172A" />
          </Pressable>
          <Text className="mt-5 text-xl font-extrabold text-slate-900">{t('receptionist.patients.title')}</Text>
          <Text className="mt-2 text-sm font-semibold text-slate-600">{t('receptionist.patients.onlyReceptionists')}</Text>
        </View>
      </View>
    );
  }

  if (!assignedDoctorId) {
    return (
      <View className="flex-1 bg-slate-50">
        <View className="px-5 pt-12">
          <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={() => router.back()}>
            <FontAwesome name={backIcon as any} size={18} color="#0F172A" />
          </Pressable>
          <Text className="mt-5 text-xl font-extrabold text-slate-900">{t('receptionist.patients.title')}</Text>
          <Text className="mt-2 text-sm font-semibold text-slate-600">{t('receptionist.common.mustAcceptOffer')}</Text>

          <Pressable className="mt-6 rounded-xl bg-indigo-600 px-4 py-3" onPress={() => router.push('/(tabs)/receptionist-tools' as any)}>
            <Text className="text-center font-extrabold text-white">{t('receptionist.jobOffers.title')}</Text>
          </Pressable>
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
            <Text className="text-xl font-extrabold text-slate-900">{t('receptionist.patients.title')}</Text>
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={load}>
              <FontAwesome name="refresh" size={18} color="#0F172A" />
            </Pressable>
          </View>

          <View className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
            <Text className="text-sm font-extrabold text-slate-900">{t('receptionist.patients.search.title')}</Text>
            <View className="mt-3 flex-row items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
              <FontAwesome name="search" size={14} color="#64748B" />
              <TextInput
                className="flex-1 text-base"
                placeholder={t('receptionist.patients.search.placeholder')}
                value={searchQuery}
                onChangeText={setSearchQuery}
                style={{ textAlign: isRTL ? 'right' : 'left' }}
              />
            </View>

            <View className="mt-3 flex-row gap-3" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
              <Pressable className={statusFilter === 'all' ? 'flex-1 rounded-xl bg-indigo-600 px-4 py-3' : 'flex-1 rounded-xl bg-white border border-slate-200 px-4 py-3'} onPress={() => setStatusFilter('all')}>
                <Text className={statusFilter === 'all' ? 'text-center font-extrabold text-white' : 'text-center font-extrabold text-slate-900'}>{t('receptionist.patients.filters.all')}</Text>
              </Pressable>
              <Pressable className={statusFilter === 'active' ? 'flex-1 rounded-xl bg-indigo-600 px-4 py-3' : 'flex-1 rounded-xl bg-white border border-slate-200 px-4 py-3'} onPress={() => setStatusFilter('active')}>
                <Text className={statusFilter === 'active' ? 'text-center font-extrabold text-white' : 'text-center font-extrabold text-slate-900'}>{t('receptionist.patients.filters.active')}</Text>
              </Pressable>
              <Pressable className={statusFilter === 'inactive' ? 'flex-1 rounded-xl bg-indigo-600 px-4 py-3' : 'flex-1 rounded-xl bg-white border border-slate-200 px-4 py-3'} onPress={() => setStatusFilter('inactive')}>
                <Text className={statusFilter === 'inactive' ? 'text-center font-extrabold text-white' : 'text-center font-extrabold text-slate-900'}>{t('receptionist.patients.filters.inactive')}</Text>
              </Pressable>
            </View>

            <Pressable className="mt-3 rounded-xl bg-indigo-600 px-4 py-3" onPress={submitSearch}>
              <Text className="text-center font-extrabold text-white">{t('receptionist.patients.search.action')}</Text>
            </Pressable>
          </View>

          {error ? (
            <View className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3">
              <Text className="font-semibold text-rose-700">{error}</Text>
            </View>
          ) : null}

          {loading ? (
            <View className="mt-6">
              <ActivityIndicator />
              <Text className="mt-2 text-center text-sm font-semibold text-slate-500">{t('receptionist.patients.loading')}</Text>
            </View>
          ) : null}

          {!loading && items.length === 0 ? (
            <View className="mt-6 rounded-2xl border border-slate-200 bg-white px-4 py-6">
              <Text className="text-center text-sm font-semibold text-slate-600">{t('receptionist.patients.empty')}</Text>
            </View>
          ) : null}

          <View className="mt-6">
            {items.map((p) => {
              const displayFirst = i18n.language === 'ar' && p.firstNameAr ? String(p.firstNameAr) : String(p.firstName || '');
              const displayLast = i18n.language === 'ar' && p.lastNameAr ? String(p.lastNameAr) : String(p.lastName || '');
              const name = `${displayFirst} ${displayLast}`.trim() || t('receptionist.patients.patientFallback');
              const pic = String(p.profilePictureUrl || '').trim();
              const lastAppt = p.lastAppointmentDate ? formatDate(p.lastAppointmentDate, i18n.language) : '';
              const patientCode = String(p.patientCode || '').trim();

              return (
                <Pressable key={p.patientId} className="mb-4 overflow-hidden rounded-2xl border border-slate-200 bg-white" onPress={() => openPatient(p)}>
                  <View className="flex-row items-center gap-3 px-4 py-4" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
                    {pic ? (
                      <Image source={{ uri: pic }} style={{ width: 44, height: 44, borderRadius: 16, backgroundColor: '#E5E7EB' }} />
                    ) : (
                      <View className="h-11 w-11 items-center justify-center rounded-2xl bg-slate-200">
                        <FontAwesome name="user" size={16} color="#0F172A" />
                      </View>
                    )}

                    <View className="flex-1 min-w-0">
                      <Text className="text-sm font-extrabold text-slate-900" numberOfLines={1} style={{ textAlign: isRTL ? 'right' : 'left' }}>
                        {name}
                      </Text>
                      <Text className="mt-1 text-xs font-semibold text-slate-600" numberOfLines={1} style={{ textAlign: isRTL ? 'right' : 'left' }}>
                        {String(p.email || '')}
                      </Text>
                      {patientCode ? (
                        <Text className="mt-1 text-[11px] font-bold text-slate-500" numberOfLines={1} style={{ textAlign: isRTL ? 'right' : 'left' }}>
                          {patientCode}
                        </Text>
                      ) : null}
                      {p.phoneNumber ? (
                        <Text className="mt-1 text-xs font-semibold text-slate-500" numberOfLines={1} style={{ textAlign: isRTL ? 'right' : 'left' }}>
                          {String(p.phoneNumber)}
                        </Text>
                      ) : null}
                      {lastAppt ? <Text className="mt-1 text-[11px] font-bold text-slate-400" style={{ textAlign: isRTL ? 'right' : 'left' }}>{t('receptionist.patients.lastAppt', { date: lastAppt })}</Text> : null}
                    </View>

                    <View className={p.hasActiveAppointments ? 'rounded-full bg-emerald-50 px-3 py-1' : 'rounded-full bg-slate-100 px-3 py-1'}>
                      <Text className={p.hasActiveAppointments ? 'text-xs font-bold text-emerald-700' : 'text-xs font-bold text-slate-700'}>
                        {p.hasActiveAppointments ? t('receptionist.patients.status.active') : t('receptionist.patients.status.inactive')}
                      </Text>
                    </View>
                  </View>
                </Pressable>
              );
            })}
          </View>

          <View className="mt-2 flex-row items-center justify-between" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
            <Pressable
              className={page <= 1 ? 'rounded-xl bg-slate-200 px-4 py-3' : 'rounded-xl bg-white border border-slate-200 px-4 py-3'}
              disabled={page <= 1}
              onPress={() => setPage((p) => Math.max(1, p - 1))}
            >
              <Text className="font-extrabold text-slate-900">{t('receptionist.patients.pagination.prev')}</Text>
            </Pressable>
            <Text className="text-sm font-bold text-slate-600">{t('receptionist.patients.pagination.page', { page, totalPages })}</Text>
            <Pressable
              className={page >= totalPages ? 'rounded-xl bg-slate-200 px-4 py-3' : 'rounded-xl bg-white border border-slate-200 px-4 py-3'}
              disabled={page >= totalPages}
              onPress={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              <Text className="font-extrabold text-slate-900">{t('receptionist.patients.pagination.next')}</Text>
            </Pressable>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

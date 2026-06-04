import React from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/shared/auth';
import { reportsService, type MedicalReport } from '@/features/reports';

const formatDate = (raw: string | null | undefined, locale: string | undefined) => {
  const d = raw ? new Date(raw) : null;
  if (!d || Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(locale || undefined, { dateStyle: 'medium' }).format(d);
  } catch {
    return d.toISOString().slice(0, 10);
  }
};

const localizedName = (
  params: { firstName?: string | null; lastName?: string | null; firstNameAr?: string | null; lastNameAr?: string | null },
  isArabic: boolean
) => {
  const en = `${params.firstName || ''} ${params.lastName || ''}`.trim();
  const ar = `${params.firstNameAr || params.firstName || ''} ${params.lastNameAr || params.lastName || ''}`.trim();
  return (isArabic ? ar : en) || en || ar;
};

export default function ReportsScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { user } = useAuth();

  const isDoctor = user?.userType === 'doctor';
  const isReceptionist = user?.userType === 'receptionist';
  const assignedDoctorId = user?.assignedDoctorId ? String(user.assignedDoctorId) : '';
  const effectiveDoctorId = isDoctor ? String(user?.userId || '') : isReceptionist ? assignedDoctorId : '';

  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [filterText, setFilterText] = React.useState('');
  const [filterDate, setFilterDate] = React.useState('');
  const [reports, setReports] = React.useState<MedicalReport[]>([]);

  const isArabic = String(i18n.language || '').toLowerCase().startsWith('ar');

  const contentStyle = Platform.OS === 'web' ? ({ width: '100%', maxWidth: '85%', alignSelf: 'center' } as const) : undefined;
  const cardStyle =
    Platform.OS === 'web'
      ? ({ width: '100%', maxWidth: 420, alignSelf: 'center' } as const)
      : ({ width: '100%' } as const);

  const load = React.useCallback(async () => {
    if (!effectiveDoctorId) return;

    const rawDate = String(filterDate || '').trim();
    const m = rawDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
    const filters = m
      ? {
          year: m[1],
          month: m[2],
          day: m[3],
        }
      : {};

    setLoading(true);
    setError('');
    try {
      const data = await reportsService.fetchReports(effectiveDoctorId, filters);
      setReports(data);
    } catch (e: any) {
      setError(String(e?.message || ''));
      setReports([]);
    } finally {
      setLoading(false);
    }
  }, [effectiveDoctorId, filterDate]);

  React.useEffect(() => {
    load();
  }, [load]);

  React.useEffect(() => {
    const raw = String(filterDate || '').trim();
    if (!raw) return;
    if (!/^(\d{4})-(\d{2})-(\d{2})$/.test(raw)) return;

    const handle = setTimeout(() => {
      load();
    }, 350);

    return () => clearTimeout(handle);
  }, [filterDate, load]);

  const filtered = React.useMemo(() => {
    const q = String(filterText || '').trim().toLowerCase();
    if (!q) return reports;
    return reports.filter((r) => {
      const patient = localizedName(
        { firstName: r.patientFirstName, lastName: r.patientLastName, firstNameAr: r.patientFirstNameAr, lastNameAr: r.patientLastNameAr },
        isArabic
      );
      const diagnosis = String(r.diagnosisName || '').toLowerCase();
      const referral = String(r.referralDoctorName || '').toLowerCase();
      return patient.toLowerCase().includes(q) || diagnosis.includes(q) || referral.includes(q);
    });
  }, [filterText, isArabic, reports]);

  if (!user || (!isDoctor && !isReceptionist)) {
    return (
      <View className="flex-1 bg-hc-surface">
        <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
          <View className="px-5 pt-10" style={contentStyle}>
            <Text className="text-2xl font-extrabold text-hc-text">{t('reports.title')}</Text>
            <Text className="mt-2 text-sm font-semibold text-hc-muted">
              {t('reports.onlyDoctors', { defaultValue: 'This page is only available for doctors.' })}
            </Text>
          </View>
        </ScrollView>
      </View>
    );
  }

  if (isReceptionist && !assignedDoctorId) {
    return (
      <View className="flex-1 bg-hc-surface">
        <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
          <View className="px-5 pt-10" style={contentStyle}>
            <Text className="text-2xl font-extrabold text-hc-text">{t('reports.title')}</Text>
            <Text className="mt-2 text-sm font-semibold text-hc-muted">
              {t('reports.receptionistMustBeAssigned', { defaultValue: 'You need to be assigned to a doctor to view reports.' })}
            </Text>

            <Pressable className="mt-6 rounded-2xl bg-hc-primary px-4 py-3" onPress={() => router.push('/(tabs)/receptionist-tools' as any)}>
              <Text className="text-center font-extrabold text-white">{t('receptionist.jobOffers.title', { defaultValue: 'Go to job offers' })}</Text>
            </Pressable>
          </View>
        </ScrollView>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-hc-surface">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
        <View className="px-5 pt-10" style={contentStyle}>
          <Text className="text-2xl font-extrabold text-hc-text">{t('reports.title')}</Text>
          <View className="mt-2 flex-row items-center justify-between">
            <Text className="text-sm font-semibold text-hc-muted">{t('reports.subtitle')}</Text>
            <Pressable className="h-11 w-11 items-center justify-center rounded-2xl bg-white" onPress={load} disabled={loading}>
              <FontAwesome name="refresh" size={16} color="#1F2937" />
            </Pressable>
          </View>

          <View className="mt-5 overflow-hidden rounded-3xl border border-hc-border bg-white">
            <View className="p-4">
              <View className="flex-row items-center gap-3 rounded-2xl border border-hc-border bg-hc-surface px-4 py-3">
                <FontAwesome name="search" size={14} color="#6B7280" />
                <TextInput
                  className="flex-1 text-base text-hc-text"
                  placeholder={t('appointments.searchPlaceholder')}
                  value={filterText}
                  onChangeText={setFilterText}
                />
              </View>

              <View className="mt-3 flex-row items-center gap-3 rounded-2xl border border-hc-border bg-hc-surface px-4 py-3">
                <FontAwesome name="calendar" size={14} color="#6B7280" />
                <TextInput
                  className="flex-1 text-base text-hc-text"
                  placeholder={t('reports.filters.datePlaceholder')}
                  value={filterDate}
                  onChangeText={(v) => {
                    setFilterDate(v);
                    if (!String(v || '').trim()) {
                      load();
                    }
                  }}
                />
                {String(filterDate || '').trim() ? (
                  <Pressable
                    className="h-8 w-8 items-center justify-center rounded-xl bg-white"
                    onPress={() => {
                      setFilterDate('');
                      load();
                    }}
                  >
                    <FontAwesome name="times" size={14} color="#6B7280" />
                  </Pressable>
                ) : null}
              </View>

              {error ? (
                <View className="mt-4 rounded-2xl border border-hc-border bg-hc-errorBg px-4 py-3">
                  <Text className="font-semibold text-hc-error">{error}</Text>
                </View>
              ) : null}

              {loading ? <Text className="mt-4 text-center font-semibold text-hc-muted">{t('reports.loading')}</Text> : null}

              {!loading && filtered.length === 0 ? <Text className="mt-4 text-center font-semibold text-hc-muted">{t('reports.empty')}</Text> : null}

              <View className="mt-4 flex-row flex-wrap gap-3">
                {filtered.map((r) => {
                  const patient = localizedName(
                    { firstName: r.patientFirstName, lastName: r.patientLastName, firstNameAr: r.patientFirstNameAr, lastNameAr: r.patientLastNameAr },
                    isArabic
                  );
                  const createdAt = formatDate(r.createdAt || null, i18n.language);
                  const diagnosis = String(r.diagnosisName || '-');
                  const medCount = Array.isArray(r.medications) ? r.medications.length : 0;
                  const hasReferral = Boolean(r.referralNeeded);

                  return (
                    <View key={r.reportId} className="overflow-hidden rounded-3xl border border-hc-border bg-white shadow-sm" style={cardStyle}>
                      <View style={{ height: 4, backgroundColor: '#312E81' }} />
                      <View className="p-4">
                        <Text className="text-lg font-extrabold text-hc-text" numberOfLines={1}>
                          {diagnosis}
                        </Text>

                        <View className="mt-2 flex-row items-center gap-3">
                          <View className="h-9 w-9 items-center justify-center rounded-full bg-hc-primary/10">
                            <FontAwesome name="user" size={16} color="#312E81" />
                          </View>
                          <Text className="flex-1 text-sm font-extrabold text-hc-text" numberOfLines={1}>
                            {patient || '-'}
                          </Text>
                        </View>

                        <View className="mt-3 flex-row flex-wrap items-center gap-2">
                          <View className="flex-row items-center gap-1.5 rounded-xl bg-hc-surface px-2.5 py-1">
                            <FontAwesome name="calendar" size={11} color="#9CA3AF" />
                            <Text className="text-[11px] font-semibold text-hc-muted">{createdAt}</Text>
                          </View>
                          {medCount > 0 ? (
                            <View className="flex-row items-center gap-1.5 rounded-xl bg-hc-primary/10 px-2.5 py-1">
                              <FontAwesome name="medkit" size={11} color="#312E81" />
                              <Text className="text-[11px] font-extrabold text-hc-primary">
                                {medCount} {t('reports.meds', { defaultValue: 'meds', count: medCount })}
                              </Text>
                            </View>
                          ) : null}
                          {hasReferral ? (
                            <View className="flex-row items-center gap-1.5 rounded-xl bg-amber-50 px-2.5 py-1">
                              <FontAwesome name="share" size={11} color="#D97706" />
                              <Text className="text-[11px] font-extrabold text-amber-700">
                                {t('reports.referral', { defaultValue: 'Referral' })}
                              </Text>
                            </View>
                          ) : null}
                        </View>

                        <Pressable
                          className="mt-3 rounded-2xl bg-hc-primary px-3 py-2.5"
                          onPress={() => router.push(`/reports/${r.reportId}` as any)}
                        >
                          <Text className="text-center text-sm font-extrabold text-white">{t('reports.actions.viewReport')}</Text>
                        </Pressable>
                      </View>
                    </View>
                  );
                })}
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

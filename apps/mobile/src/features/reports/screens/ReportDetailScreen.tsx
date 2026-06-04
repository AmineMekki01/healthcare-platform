import React from 'react';
import { Platform, Pressable, ScrollView, Text, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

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

export default function ReportDetailScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const params = useLocalSearchParams<{ reportId?: string }>();

  const reportId = String(params.reportId || '').trim();

  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [report, setReport] = React.useState<MedicalReport | null>(null);

  const isArabic = String(i18n.language || '').toLowerCase().startsWith('ar');

  const contentStyle = Platform.OS === 'web' ? ({ width: '100%', maxWidth: '85%', alignSelf: 'center' } as const) : undefined;
  const paperStyle = Platform.OS === 'web' ? ({ width: '100%', maxWidth: 720, alignSelf: 'center' } as const) : undefined;

  const load = React.useCallback(async () => {
    if (!reportId) return;
    setLoading(true);
    setError('');
    try {
      const data = await reportsService.fetchReportById(reportId);
      setReport(data);
    } catch (e: any) {
      setError(String(e?.message || ''));
      setReport(null);
    } finally {
      setLoading(false);
    }
  }, [reportId]);

  React.useEffect(() => {
    load();
  }, [load]);

  const createdAt = report ? formatDate(report.createdAt || null, i18n.language) : '';
  const patientName = report
    ? localizedName(
        { firstName: report.patientFirstName, lastName: report.patientLastName, firstNameAr: report.patientFirstNameAr, lastNameAr: report.patientLastNameAr },
        isArabic
      )
    : '';
  const doctorName = report
    ? localizedName(
        { firstName: report.doctorFirstName, lastName: report.doctorLastName, firstNameAr: report.doctorFirstNameAr, lastNameAr: report.doctorLastNameAr },
        isArabic
      )
    : '';

  return (
    <View className="flex-1 bg-hc-surface">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
        <View className="px-5 pt-10" style={contentStyle}>
          <View className="flex-row items-center justify-between">
            <Pressable className="h-11 w-11 items-center justify-center rounded-2xl bg-white" onPress={() => router.back()}>
              <FontAwesome name="arrow-left" size={18} color="#1F2937" />
            </Pressable>
            <Text className="text-lg font-extrabold text-hc-text" numberOfLines={1}>
              {t('reports.title')}
            </Text>
            <Pressable className="h-11 w-11 items-center justify-center rounded-2xl bg-white" onPress={load} disabled={loading}>
              <FontAwesome name="refresh" size={16} color="#1F2937" />
            </Pressable>
          </View>

          {error ? (
            <View className="mt-6 rounded-2xl border border-hc-border bg-hc-errorBg px-4 py-3">
              <Text className="font-semibold text-hc-error">{error}</Text>
            </View>
          ) : null}

          {loading ? <Text className="mt-6 text-center font-semibold text-hc-muted">{t('reports.loading')}</Text> : null}

          {!loading && report ? (
            <View className="mt-6 rounded-3xl border border-hc-border bg-white px-4 py-5" style={paperStyle}>
              {/* Hero */}
              <View className="flex-row items-center gap-3">
                <View className="h-12 w-12 items-center justify-center rounded-full bg-hc-primary/10">
                  <FontAwesome name="user" size={20} color="#312E81" />
                </View>
                <View className="flex-1">
                  <Text className="text-xl font-extrabold text-hc-text" numberOfLines={1}>
                    {patientName || '-'}
                  </Text>
                  <View className="mt-1 flex-row items-center gap-2">
                    <FontAwesome name="stethoscope" size={11} color="#9CA3AF" />
                    <Text className="text-xs font-semibold text-hc-muted">{doctorName || '-'}</Text>
                  </View>
                </View>
              </View>

              <View className="mt-3 flex-row items-center gap-2">
                <View className="flex-row items-center gap-1.5 rounded-xl bg-hc-surface px-2.5 py-1">
                  <FontAwesome name="calendar" size={11} color="#9CA3AF" />
                  <Text className="text-[11px] font-semibold text-hc-muted">{createdAt}</Text>
                </View>
                {report.diagnosisMade ? (
                  <View className="flex-row items-center gap-1.5 rounded-xl bg-hc-success/10 px-2.5 py-1">
                    <FontAwesome name="check" size={11} color="#10B981" />
                    <Text className="text-[11px] font-extrabold text-hc-success">
                      {t('reports.diagnosis.confirmed', { defaultValue: 'Diagnosed' })}
                    </Text>
                  </View>
                ) : null}
              </View>

              {/* Diagnosis */}
              <View className="mt-5 rounded-2xl bg-hc-surface px-4 py-4">
                <View className="flex-row items-center gap-2">
                  <View className="h-8 w-8 items-center justify-center rounded-full bg-white">
                    <FontAwesome name="heartbeat" size={14} color="#312E81" />
                  </View>
                  <Text className="text-xs font-extrabold text-hc-text">{t('reports.fields.diagnosisName')}</Text>
                </View>
                <Text className="mt-2 text-base font-extrabold text-hc-text">{String(report.diagnosisName || '-')}</Text>

                {report.diagnosisDetails ? (
                  <>
                    <View className="mt-3 border-t border-hc-border/50" />
                    <Text className="mt-3 text-xs font-bold text-hc-muted">{t('reports.fields.diagnosisDetails')}</Text>
                    <Text className="mt-1 text-sm font-semibold text-hc-text">{String(report.diagnosisDetails)}</Text>
                  </>
                ) : null}

                {report.reportContent ? (
                  <>
                    <View className="mt-3 border-t border-hc-border/50" />
                    <Text className="mt-3 text-xs font-bold text-hc-muted">{t('reports.fields.reportContent')}</Text>
                    <Text className="mt-1 text-sm font-semibold text-hc-text">{String(report.reportContent)}</Text>
                  </>
                ) : null}
              </View>

              {/* Medications */}
              {Array.isArray(report.medications) && report.medications.length > 0 ? (
                <View className="mt-5">
                  <Text className="text-xs font-extrabold text-hc-text">{t('reports.fields.medications')}</Text>
                  <View className="mt-2 flex-col gap-2">
                    {report.medications.map((m, idx) => (
                      <View key={idx} className="rounded-2xl border border-hc-border bg-white px-3 py-3">
                        <View className="flex-row items-center gap-2">
                          <View className="h-7 w-7 items-center justify-center rounded-full bg-hc-primary/10">
                            <FontAwesome name="medkit" size={12} color="#312E81" />
                          </View>
                          <Text className="flex-1 text-sm font-extrabold text-hc-text" numberOfLines={1}>
                            {m.medicationName || '-'}
                          </Text>
                        </View>
                        <View className="mt-2 flex-row flex-wrap gap-2">
                          {m.dosage ? (
                            <View className="rounded-lg bg-hc-surface px-2 py-1">
                              <Text className="text-[10px] font-semibold text-hc-muted">{m.dosage}</Text>
                            </View>
                          ) : null}
                          {m.frequency ? (
                            <View className="rounded-lg bg-hc-surface px-2 py-1">
                              <Text className="text-[10px] font-semibold text-hc-muted">{m.frequency}</Text>
                            </View>
                          ) : null}
                          {m.duration ? (
                            <View className="rounded-lg bg-hc-surface px-2 py-1">
                              <Text className="text-[10px] font-semibold text-hc-muted">{m.duration}</Text>
                            </View>
                          ) : null}
                        </View>
                        {m.instructions ? (
                          <Text className="mt-2 text-xs font-semibold text-hc-muted">{String(m.instructions)}</Text>
                        ) : null}
                      </View>
                    ))}
                  </View>
                </View>
              ) : null}

              {/* Referral */}
              {report.referralNeeded ? (
                <View className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4">
                  <View className="flex-row items-center gap-2">
                    <FontAwesome name="share" size={14} color="#D97706" />
                    <Text className="text-xs font-extrabold text-amber-900">{t('reports.fields.referralNeeded')}</Text>
                  </View>
                  {report.referralSpecialty ? (
                    <Text className="mt-3 text-sm font-semibold text-hc-text">
                      {t('reports.fields.referralSpecialty')}: {String(report.referralSpecialty)}
                    </Text>
                  ) : null}
                  {report.referralDoctorName ? (
                    <Text className="mt-2 text-sm font-semibold text-hc-text">
                      {t('reports.fields.referredDoctorName')}: {String(report.referralDoctorName)}
                    </Text>
                  ) : null}
                  {report.referralMessage ? (
                    <Text className="mt-2 text-sm font-semibold text-hc-text">
                      {t('reports.fields.referralMessage')}: {String(report.referralMessage)}
                    </Text>
                  ) : null}
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

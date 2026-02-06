import React from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/shared/auth';
import { formatMoroccoDateMedium, formatMoroccoTimeShort } from '@/shared/time/moroccoTime';
import { appointmentsService, type ReferralDoctor, type Reservation } from '@/features/appointments';
import { reportsService, type ReportMedication } from '@/features/reports';

const normalizeSpecialtyKey = (raw: string) => {
  const s = String(raw || '').trim().toLowerCase();
  const compact = s.replace(/[^a-z0-9]+/g, '');
  if (!compact) return '';

  const map: Record<string, string> = {
    generalpractice: 'generalPractice',
    generalpractitioner: 'generalPractice',
    gp: 'generalPractice',
    ortho: 'orthopedics',
    orthopaedics: 'orthopedics',
  };

  return map[compact] || compact;
};

export default function AppointmentReportScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ appointmentId?: string }>();

  const appointmentId = String(params.appointmentId || '').trim();

  const [loadingAppointment, setLoadingAppointment] = React.useState(false);
  const [appointmentError, setAppointmentError] = React.useState('');
  const [appointment, setAppointment] = React.useState<Reservation | null>(null);

  const [submitting, setSubmitting] = React.useState(false);
  const [submitError, setSubmitError] = React.useState('');

  const [diagnosisMade, setDiagnosisMade] = React.useState(true);
  const [diagnosisName, setDiagnosisName] = React.useState('');
  const [diagnosisDetails, setDiagnosisDetails] = React.useState('');
  const [reportContent, setReportContent] = React.useState('');
  const [referralNeeded, setReferralNeeded] = React.useState(false);
  const [referralSpecialty, setReferralSpecialty] = React.useState('');
  const [referralDoctorName, setReferralDoctorName] = React.useState('');
  const [referralDoctorId, setReferralDoctorId] = React.useState<string | null>(null);
  const [referralMessage, setReferralMessage] = React.useState('');
  const [medications, setMedications] = React.useState<ReportMedication[]>([]);

  const [referralSearchLoading, setReferralSearchLoading] = React.useState(false);
  const [referralSearchError, setReferralSearchError] = React.useState('');
  const [referralSearchResults, setReferralSearchResults] = React.useState<ReferralDoctor[]>([]);

  const isArabic = String(i18n.language || '').toLowerCase().startsWith('ar');

  const formatDate = React.useCallback(
    (raw: string | null | undefined) => {
      return formatMoroccoDateMedium(raw || '', i18n.language || undefined);
    },
    [i18n.language]
  );

  const formatTime = React.useCallback(
    (raw: string | null | undefined) => {
      return formatMoroccoTimeShort(raw || '', i18n.language || undefined);
    },
    [i18n.language]
  );

  const localizedName = React.useCallback(
    (p: { firstName?: string | null; lastName?: string | null; firstNameAr?: string | null; lastNameAr?: string | null }) => {
      const en = `${p.firstName || ''} ${p.lastName || ''}`.trim();
      const ar = `${p.firstNameAr || p.firstName || ''} ${p.lastNameAr || p.lastName || ''}`.trim();
      return (isArabic ? ar : en) || en || ar;
    },
    [isArabic]
  );

  const onBack = React.useCallback(() => {
    router.replace('/appointments' as any);
  }, [router]);

  const showMessage = React.useCallback((title: string, message?: string) => {
    const g: any = globalThis as any;
    if (Platform.OS === 'web' && typeof g?.alert === 'function') {
      g.alert([title, message].filter(Boolean).join('\n'));
      return;
    }
    Alert.alert(title, message);
  }, []);

  const loadAppointment = React.useCallback(async () => {
    if (!appointmentId) return;
    setLoadingAppointment(true);
    setAppointmentError('');
    try {
      const data = await appointmentsService.getAppointmentById(appointmentId);
      setAppointment(data);
    } catch (e: any) {
      setAppointmentError(String(e?.message || t('chatbot.errorGeneric')));
      setAppointment(null);
    } finally {
      setLoadingAppointment(false);
    }
  }, [appointmentId, t]);

  React.useEffect(() => {
    loadAppointment();
  }, [loadAppointment]);

  React.useEffect(() => {
    if (!referralNeeded) {
      setReferralSearchLoading(false);
      setReferralSearchError('');
      setReferralSearchResults([]);
      return;
    }

    const q = String(referralDoctorName || '').trim();
    if (q.length < 2) {
      setReferralSearchLoading(false);
      setReferralSearchError('');
      setReferralSearchResults([]);
      return;
    }

    let canceled = false;
    const handle = setTimeout(async () => {
      try {
        setReferralSearchLoading(true);
        setReferralSearchError('');
        const data = await appointmentsService.searchDoctorsForReferral({
          q,
          specialty: String(referralSpecialty || '').trim() || undefined,
          limit: 10,
        });
        if (canceled) return;
        setReferralSearchResults(data);
      } catch (e: any) {
        if (canceled) return;
        setReferralSearchResults([]);
        setReferralSearchError(String(e?.message || t('chatbot.errorGeneric')));
      } finally {
        if (canceled) return;
        setReferralSearchLoading(false);
      }
    }, 300);

    return () => {
      canceled = true;
      clearTimeout(handle);
    };
  }, [referralDoctorName, referralNeeded, referralSpecialty, t]);

  const pickReferralDoctor = React.useCallback(
    (doc: ReferralDoctor) => {
      const enFull = `${doc.firstName || ''} ${doc.lastName || ''}`.trim();
      const arFull = `${doc.firstNameAr || doc.firstName || ''} ${doc.lastNameAr || doc.lastName || ''}`.trim();
      const fullName = isArabic && arFull ? arFull : enFull || arFull;
      setReferralDoctorName(fullName);
      setReferralDoctorId(String(doc.doctorId || ''));
      setReferralSearchResults([]);
      setReferralSearchError('');
    },
    [isArabic]
  );

  const addMedication = React.useCallback(() => {
    setMedications((prev) => [
      ...prev,
      {
        medicationName: '',
        dosage: '',
        frequency: '',
        duration: '',
        instructions: '',
      },
    ]);
  }, []);

  const removeMedication = React.useCallback((idx: number) => {
    setMedications((prev) => prev.filter((_, i) => i !== idx));
  }, []);

  const updateMedication = React.useCallback((idx: number, patch: Partial<ReportMedication>) => {
    setMedications((prev) => prev.map((m, i) => (i === idx ? { ...m, ...patch } : m)));
  }, []);

  const submit = React.useCallback(async () => {
    setSubmitError('');
    if (!user || user.userType !== 'doctor') {
      setSubmitError(t('reports.onlyDoctors'));
      return;
    }
    if (!appointment) {
      setSubmitError(t('appointments.details.comingSoon'));
      return;
    }
    if (!String(reportContent || '').trim()) {
      setSubmitError(t('reports.messages.reportContentRequired'));
      return;
    }
    if (diagnosisMade && !String(diagnosisName || '').trim()) {
      setSubmitError(t('reports.messages.diagnosisNameRequired'));
      return;
    }

    if (
      medications.some(
        (m) =>
          !String(m.medicationName || '').trim() ||
          !String(m.dosage || '').trim() ||
          !String(m.frequency || '').trim() ||
          !String(m.duration || '').trim()
      )
    ) {
      setSubmitError(t('reports.messages.invalidMedication'));
      return;
    }

    if (referralNeeded) {
      if (!String(referralSpecialty || '').trim() || !String(referralDoctorName || '').trim()) {
        setSubmitError(t('reports.messages.referralRequiredFields'));
        return;
      }
    }

    setSubmitting(true);
    try {
      await reportsService.createReport({
        appointmentId: appointment.appointmentId,
        doctorId: appointment.doctorId,
        patientId: appointment.patientId,
        patientFirstName: String(appointment.patientFirstName || appointment.patientFirstNameAr || ''),
        patientLastName: String(appointment.patientLastName || appointment.patientLastNameAr || ''),
        doctorFirstName: String(appointment.doctorFirstName || appointment.doctorFirstNameAr || ''),
        doctorLastName: String(appointment.doctorLastName || appointment.doctorLastNameAr || ''),
        reportContent: String(reportContent || ''),
        diagnosisMade: Boolean(diagnosisMade),
        diagnosisName: diagnosisMade ? String(diagnosisName || '') : undefined,
        diagnosisDetails: diagnosisMade ? String(diagnosisDetails || '') : undefined,
        medications: medications.map((m) => ({
          medicationName: String(m.medicationName || ''),
          dosage: String(m.dosage || ''),
          frequency: String(m.frequency || ''),
          duration: String(m.duration || ''),
          instructions: String(m.instructions || ''),
        })),
        referralNeeded: Boolean(referralNeeded),
        referralSpecialty: referralNeeded ? String(referralSpecialty || '') : undefined,
        referralDoctorId: referralNeeded ? referralDoctorId || undefined : undefined,
        referralDoctorName: referralNeeded ? String(referralDoctorName || '') : undefined,
        referralMessage: referralNeeded ? String(referralMessage || '') : undefined,
      });

      showMessage(t('reports.messages.createSuccess'));
      router.replace('/reports' as any);
    } catch (e: any) {
      setSubmitError(String(e?.message || t('reports.messages.createError')));
      showMessage(t('reports.messages.createError'), String(e?.message || ''));
    } finally {
      setSubmitting(false);
    }
  }, [appointment, diagnosisDetails, diagnosisMade, diagnosisName, medications, referralDoctorId, referralDoctorName, referralMessage, referralNeeded, referralSpecialty, reportContent, router, showMessage, t, user]);

  return (
    <View className="flex-1 bg-hc-surface">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
        <View className="px-5 pt-10">
          <View className="flex-row items-center justify-between">
            <Pressable className="h-11 w-11 items-center justify-center rounded-2xl bg-white" onPress={onBack}>
              <FontAwesome name="arrow-left" size={18} color="#1F2937" />
            </Pressable>
            <Text className="text-lg font-extrabold text-hc-text" numberOfLines={1}>
              {t('reports.actions.writeReport')}
            </Text>
            <Pressable className="h-11 w-11 items-center justify-center rounded-2xl bg-white" onPress={loadAppointment} disabled={loadingAppointment}>
              <FontAwesome name="refresh" size={16} color="#1F2937" />
            </Pressable>
          </View>

          {appointmentError ? (
            <View className="mt-6 rounded-2xl border border-hc-border bg-hc-errorBg px-4 py-3">
              <Text className="font-semibold text-hc-error">{appointmentError}</Text>
            </View>
          ) : null}

          {submitError ? (
            <View className="mt-4 rounded-2xl border border-hc-border bg-hc-errorBg px-4 py-3">
              <Text className="font-semibold text-hc-error">{submitError}</Text>
            </View>
          ) : null}

          {loadingAppointment ? <Text className="mt-6 text-center font-semibold text-hc-muted">{t('appointments.loading')}</Text> : null}

          {!loadingAppointment && appointment ? (
            <View className="rounded-3xl border border-hc-border bg-white px-4 py-5">
              <Text className="text-base font-extrabold text-hc-text" numberOfLines={1}>
                {t('appointments.details.id')}: {appointmentId || '-'}
              </Text>

              <View className="mt-4 flex-row items-center gap-3">
                <FontAwesome name="calendar" size={14} color="#6B7280" />
                <Text className="text-sm font-semibold text-hc-text">{formatDate(appointment.appointmentStart)}</Text>
              </View>
              <View className="mt-2 flex-row items-center gap-3">
                <FontAwesome name="clock-o" size={14} color="#6B7280" />
                <Text className="text-sm font-semibold text-hc-text">
                  {formatTime(appointment.appointmentStart)} - {formatTime(appointment.appointmentEnd)}
                </Text>
              </View>

              <View className="mt-5">
                <Text className="text-xs font-bold text-hc-muted">{t('reports.fields.diagnosisMade')}</Text>
                <Pressable
                  className={diagnosisMade ? 'mt-2 rounded-2xl bg-hc-primary px-4 py-3' : 'mt-2 rounded-2xl bg-hc-surface px-4 py-3'}
                  onPress={() => setDiagnosisMade((v) => !v)}
                  disabled={submitting}
                >
                  <Text className={diagnosisMade ? 'text-center font-extrabold text-white' : 'text-center font-extrabold text-hc-text'}>
                    {diagnosisMade ? t('common.yes') : t('common.no')}
                  </Text>
                </Pressable>
              </View>

              {diagnosisMade ? (
                <>
                  <View className="mt-5">
                    <Text className="text-xs font-bold text-hc-muted">{t('reports.fields.diagnosisName')}</Text>
                    <TextInput
                      className="mt-2 rounded-2xl border border-hc-border bg-hc-surface px-4 py-3 text-base text-hc-text"
                      value={diagnosisName}
                      onChangeText={setDiagnosisName}
                      editable={!submitting}
                    />
                  </View>
                  <View className="mt-5">
                    <Text className="text-xs font-bold text-hc-muted">{t('reports.fields.diagnosisDetails')}</Text>
                    <TextInput
                      className="mt-2 min-h-24 rounded-2xl border border-hc-border bg-hc-surface px-4 py-3 text-base text-hc-text"
                      value={diagnosisDetails}
                      onChangeText={setDiagnosisDetails}
                      editable={!submitting}
                      multiline
                    />
                  </View>
                </>
              ) : null}

              <View className="mt-5">
                <Text className="text-xs font-bold text-hc-muted">{t('reports.fields.reportContent')}</Text>
                <TextInput
                  className="mt-2 min-h-24 rounded-2xl border border-hc-border bg-hc-surface px-4 py-3 text-base text-hc-text"
                  value={reportContent}
                  onChangeText={setReportContent}
                  editable={!submitting}
                  multiline
                />
              </View>

              <View className="mt-6 rounded-2xl bg-hc-surface px-4 py-4">
                <View className="flex-row items-center justify-between">
                  <Text className="text-xs font-extrabold text-hc-text">{t('reports.fields.medications')}</Text>
                  <Pressable className="rounded-2xl bg-hc-primary px-3 py-2" onPress={addMedication} disabled={submitting}>
                    <Text className="font-extrabold text-white">{t('reports.buttons.addMedication')}</Text>
                  </Pressable>
                </View>

                {medications.length === 0 ? <Text className="mt-3 text-sm font-semibold text-hc-muted">-</Text> : null}

                {medications.map((m, idx) => (
                  <View key={idx} className="mt-4 rounded-2xl border border-hc-border bg-white px-3 py-3">
                    <View className="flex-row items-center justify-between">
                      <Text className="text-sm font-extrabold text-hc-text">{t('reports.fields.medicationName')}</Text>
                      <Pressable className="rounded-2xl bg-hc-error px-3 py-2" onPress={() => removeMedication(idx)} disabled={submitting}>
                        <Text className="font-extrabold text-white">{t('reports.buttons.remove')}</Text>
                      </Pressable>
                    </View>
                    <TextInput
                      className="mt-2 rounded-2xl border border-hc-border bg-hc-surface px-3 py-2 text-base text-hc-text"
                      value={m.medicationName}
                      onChangeText={(v) => updateMedication(idx, { medicationName: v })}
                      editable={!submitting}
                    />
                    <View className="mt-3">
                      <Text className="text-xs font-bold text-hc-muted">{t('reports.fields.dosage')}</Text>
                      <TextInput
                        className="mt-2 rounded-2xl border border-hc-border bg-hc-surface px-3 py-2 text-base text-hc-text"
                        value={m.dosage}
                        onChangeText={(v) => updateMedication(idx, { dosage: v })}
                        editable={!submitting}
                      />
                    </View>
                    <View className="mt-3">
                      <Text className="text-xs font-bold text-hc-muted">{t('reports.fields.frequency')}</Text>
                      <TextInput
                        className="mt-2 rounded-2xl border border-hc-border bg-hc-surface px-3 py-2 text-base text-hc-text"
                        value={m.frequency}
                        onChangeText={(v) => updateMedication(idx, { frequency: v })}
                        editable={!submitting}
                      />
                    </View>
                    <View className="mt-3">
                      <Text className="text-xs font-bold text-hc-muted">{t('reports.fields.duration')}</Text>
                      <TextInput
                        className="mt-2 rounded-2xl border border-hc-border bg-hc-surface px-3 py-2 text-base text-hc-text"
                        value={m.duration}
                        onChangeText={(v) => updateMedication(idx, { duration: v })}
                        editable={!submitting}
                      />
                    </View>
                    <View className="mt-3">
                      <Text className="text-xs font-bold text-hc-muted">{t('reports.fields.instructions')}</Text>
                      <TextInput
                        className="mt-2 rounded-2xl border border-hc-border bg-hc-surface px-3 py-2 text-base text-hc-text"
                        value={String(m.instructions || '')}
                        onChangeText={(v) => updateMedication(idx, { instructions: v })}
                        editable={!submitting}
                      />
                    </View>
                  </View>
                ))}
              </View>

              <View className="mt-6">
                <Text className="text-xs font-bold text-hc-muted">{t('reports.fields.referralNeeded')}</Text>
                <Pressable
                  className={referralNeeded ? 'mt-2 rounded-2xl bg-hc-primary px-4 py-3' : 'mt-2 rounded-2xl bg-hc-surface px-4 py-3'}
                  onPress={() => setReferralNeeded((v) => !v)}
                  disabled={submitting}
                >
                  <Text className={referralNeeded ? 'text-center font-extrabold text-white' : 'text-center font-extrabold text-hc-text'}>
                    {referralNeeded ? t('common.yes') : t('common.no')}
                  </Text>
                </Pressable>
              </View>

              {referralNeeded ? (
                <>
                  <View className="mt-5">
                    <Text className="text-xs font-bold text-hc-muted">{t('reports.fields.referralSpecialty')}</Text>
                    <TextInput
                      className="mt-2 rounded-2xl border border-hc-border bg-hc-surface px-4 py-3 text-base text-hc-text"
                      value={referralSpecialty}
                      onChangeText={setReferralSpecialty}
                      editable={!submitting}
                    />
                  </View>
                  <View className="mt-5">
                    <Text className="text-xs font-bold text-hc-muted">{t('reports.fields.referredDoctorName')}</Text>
                    <TextInput
                      className="mt-2 rounded-2xl border border-hc-border bg-hc-surface px-4 py-3 text-base text-hc-text"
                      value={referralDoctorName}
                      onChangeText={(v) => {
                        setReferralDoctorName(v);
                        setReferralDoctorId(null);
                      }}
                      editable={!submitting}
                    />

                    {referralSearchLoading ? <Text className="mt-2 text-sm font-semibold text-hc-muted">{t('reports.loading')}</Text> : null}
                    {referralSearchError ? <Text className="mt-2 text-sm font-semibold text-hc-error">{referralSearchError}</Text> : null}

                    {referralSearchResults.length > 0 ? (
                      <View className="mt-3 overflow-hidden rounded-2xl border border-hc-border bg-white">
                        {referralSearchResults.slice(0, 10).map((doc) => {
                          const name = localizedName({
                            firstName: doc.firstName,
                            lastName: doc.lastName,
                            firstNameAr: doc.firstNameAr,
                            lastNameAr: doc.lastNameAr,
                          });
                          const specialtyLabel = doc.specialty
                            ? t(`medical.specialties.${normalizeSpecialtyKey(String(doc.specialty))}`, { defaultValue: String(doc.specialty) })
                            : '';
                          return (
                            <Pressable
                              key={String(doc.doctorId)}
                              className="border-b border-hc-border px-4 py-3"
                              onPress={() => pickReferralDoctor(doc)}
                              disabled={submitting}
                            >
                              <Text className="text-sm font-extrabold text-hc-text" numberOfLines={1}>
                                {name || '-'}
                              </Text>
                              {specialtyLabel ? (
                                <Text className="mt-1 text-xs font-semibold text-hc-muted" numberOfLines={1}>
                                  {specialtyLabel}
                                </Text>
                              ) : null}
                            </Pressable>
                          );
                        })}
                      </View>
                    ) : null}
                  </View>
                  <View className="mt-5">
                    <Text className="text-xs font-bold text-hc-muted">{t('reports.fields.referralMessage')}</Text>
                    <TextInput
                      className="mt-2 min-h-24 rounded-2xl border border-hc-border bg-hc-surface px-4 py-3 text-base text-hc-text"
                      value={referralMessage}
                      onChangeText={setReferralMessage}
                      editable={!submitting}
                      multiline
                    />
                  </View>
                </>
              ) : null}

              <View className="mt-6 flex-row gap-3">
                <Pressable
                  className={submitting ? 'flex-1 rounded-2xl bg-hc-muted px-3 py-3' : 'flex-1 rounded-2xl bg-hc-primary px-3 py-3'}
                  onPress={submit}
                  disabled={submitting}
                >
                  <Text className="text-center font-extrabold text-white">{t('reports.actions.submit')}</Text>
                </Pressable>
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

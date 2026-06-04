import React from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/shared/auth';
import { formatMoroccoDateMedium, formatMoroccoTimeShort } from '@/shared/time/moroccoTime';
import { appointmentsService, type Reservation } from '@/features/appointments';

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

export default function AppointmentDetailScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { user } = useAuth();
  const params = useLocalSearchParams<{ appointmentId?: string }>();

  const appointmentId = String(params.appointmentId || '').trim();

  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [appointment, setAppointment] = React.useState<Reservation | null>(null);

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

  const isArabic = String(i18n.language || '').toLowerCase().startsWith('ar');
  const localizedName = React.useCallback(
    (p: { firstName?: string | null; lastName?: string | null; firstNameAr?: string | null; lastNameAr?: string | null }) => {
      const en = `${p.firstName || ''} ${p.lastName || ''}`.trim();
      const ar = `${p.firstNameAr || p.firstName || ''} ${p.lastNameAr || p.lastName || ''}`.trim();
      return (isArabic ? ar : en) || en || ar;
    },
    [isArabic]
  );

  const load = React.useCallback(async () => {
    if (!appointmentId) return;
    setLoading(true);
    setError('');
    try {
      const data = await appointmentsService.getAppointmentById(appointmentId);
      setAppointment(data);
    } catch (e: any) {
      setError(String(e?.message || t('chatbot.errorGeneric')));
      setAppointment(null);
    } finally {
      setLoading(false);
    }
  }, [appointmentId, t]);

  React.useEffect(() => {
    load();
  }, [load]);

  const userType = user?.userType;
  const canWriteReport = Boolean(userType === 'doctor' && appointment && !appointment.canceled && !appointment.reportExists);
  const hasReport = Boolean(appointment?.reportExists);

  const date = appointment ? formatDate(appointment.appointmentStart) : '';
  const timeStart = appointment ? formatTime(appointment.appointmentStart) : '';
  const timeEnd = appointment ? formatTime(appointment.appointmentEnd) : '';
  const timeRange = timeEnd ? `${timeStart} - ${timeEnd}` : timeStart;

  const doctorName = appointment
    ? localizedName({
        firstName: appointment.doctorFirstName,
        lastName: appointment.doctorLastName,
        firstNameAr: appointment.doctorFirstNameAr,
        lastNameAr: appointment.doctorLastNameAr,
      })
    : '';
  const patientName = appointment
    ? localizedName({
        firstName: appointment.patientFirstName,
        lastName: appointment.patientLastName,
        firstNameAr: appointment.patientFirstNameAr,
        lastNameAr: appointment.patientLastNameAr,
      })
    : '';

  const specialtyLabel = appointment?.specialty
    ? t(`medical.specialties.${normalizeSpecialtyKey(String(appointment.specialty))}`, { defaultValue: String(appointment.specialty) })
    : '';

  const statusLabel = appointment?.canceled
    ? t('appointments.badges.canceled')
    : appointment && new Date(appointment.appointmentEnd) <= new Date()
      ? t('appointments.badges.completed')
      : t('appointments.badges.upcoming');

  return (
    <View className="flex-1 bg-hc-surface">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
        <View className="px-5 pt-10">
          <View className="flex-row items-center justify-between">
            <Pressable className="h-11 w-11 items-center justify-center rounded-2xl bg-white" onPress={() => router.back()}>
              <FontAwesome name="arrow-left" size={18} color="#1F2937" />
            </Pressable>
            <Text className="text-lg font-extrabold text-hc-text" numberOfLines={1}>
              {t('appointments.details.title')}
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

          {loading ? <Text className="mt-6 text-center font-semibold text-hc-muted">{t('appointments.loading')}</Text> : null}

          {!loading && appointment ? (
            <View className="mt-6 rounded-3xl border border-hc-border bg-white px-4 py-5">
              <View className="flex-row items-start justify-between">
                <View className="flex-1 pr-3">
                  <Text className="text-base font-extrabold text-hc-text" numberOfLines={1}>
                    {t('appointments.details.id')}: {appointmentId || '-'}
                  </Text>
                  <Text className="mt-2 text-sm font-semibold text-hc-muted" numberOfLines={2}>
                    {statusLabel}
                  </Text>
                </View>
                <View className={appointment.canceled ? 'rounded-full bg-hc-errorBg px-3 py-1' : 'rounded-full bg-hc-surface px-3 py-1'}>
                  <Text className={appointment.canceled ? 'text-xs font-extrabold text-hc-error' : 'text-xs font-extrabold text-hc-text'}>{statusLabel}</Text>
                </View>
              </View>

              <View className="mt-4 flex-row items-center gap-3">
                <FontAwesome name="calendar" size={14} color="#6B7280" />
                <Text className="text-sm font-semibold text-hc-text">{date}</Text>
              </View>
              <View className="mt-2 flex-row items-center gap-3">
                <FontAwesome name="clock-o" size={14} color="#6B7280" />
                <Text className="text-sm font-semibold text-hc-text">{timeRange}</Text>
              </View>

              <View className="mt-5 rounded-2xl bg-hc-surface px-4 py-4">
                <Text className="text-xs font-bold text-hc-muted">{t('appointments.modes.doctor')}</Text>
                <Text className="mt-1 text-base font-extrabold text-hc-text">{doctorName || '-'}</Text>

                <Text className="mt-4 text-xs font-bold text-hc-muted">{t('appointments.modes.patient')}</Text>
                <Text className="mt-1 text-base font-extrabold text-hc-text">{patientName || '-'}</Text>

                <Text className="mt-4 text-xs font-bold text-hc-muted">{t('appointments.details.specialty')}</Text>
                <Text className="mt-1 text-base font-extrabold text-hc-text">{specialtyLabel || '-'}</Text>
              </View>

              {appointment.title ? (
                <View className="mt-5">
                  <Text className="text-xs font-bold text-hc-muted">{t('appointments.details.titleLabel')}</Text>
                  <Text className="mt-1 text-base font-extrabold text-hc-text">{appointment.title}</Text>
                </View>
              ) : null}

              {appointment.notes ? (
                <View className="mt-5">
                  <Text className="text-xs font-bold text-hc-muted">{t('appointments.details.notesLabel')}</Text>
                  <Text className="mt-1 text-sm font-semibold text-hc-text">{String(appointment.notes)}</Text>
                </View>
              ) : null}

              {appointment.canceled ? (
                <View className="mt-5 rounded-2xl bg-hc-errorBg px-4 py-4">
                  <Text className="text-xs font-extrabold text-hc-error">{t('appointments.badges.canceled')}</Text>
                  {appointment.canceledBy ? (
                    <Text className="mt-2 text-sm font-semibold text-hc-text">
                      {t('appointments.details.canceledBy')}: {String(appointment.canceledBy)}
                    </Text>
                  ) : null}
                  {appointment.cancellationReason ? (
                    <Text className="mt-2 text-sm font-semibold text-hc-text">
                      {t('appointments.details.cancellationReason')}: {String(appointment.cancellationReason)}
                    </Text>
                  ) : null}
                </View>
              ) : null}

              <View className="mt-5 rounded-2xl bg-hc-surface px-4 py-4">
                <Text className="text-xs font-bold text-hc-muted">{t('appointments.details.reportLabel', { defaultValue: 'Medical Report' })}</Text>
                <View className="mt-2 flex-row items-center gap-2">
                  <FontAwesome name={hasReport ? 'check-circle' : 'circle-o'} size={16} color={hasReport ? '#10B981' : '#9CA3AF'} />
                  <Text className={`text-sm font-extrabold ${hasReport ? 'text-hc-success' : 'text-hc-muted'}`}>
                    {hasReport
                      ? t('appointments.report.exists', { defaultValue: 'Report available' })
                      : t('appointments.report.none', { defaultValue: 'No report yet' })}
                  </Text>
                </View>
              </View>

              <View className="mt-6 flex-row gap-3">
                {canWriteReport ? (
                  <Pressable className="flex-1 rounded-2xl bg-hc-primary px-3 py-3" onPress={() => router.push(`/appointments/report/${appointmentId}` as any)}>
                    <Text className="text-center font-extrabold text-white">{t('appointments.actions.writeReport')}</Text>
                  </Pressable>
                ) : null}
                {hasReport ? (
                  <Pressable
                    className="flex-1 rounded-2xl border border-hc-primary bg-white px-3 py-3"
                    onPress={() => {
                      const rid = String((appointment as any)?.reportId || '').trim();
                      if (!rid) return;
                      router.push(`/reports/${rid}` as any);
                    }}
                  >
                    <Text className="text-center font-extrabold text-hc-primary">{t('reports.actions.viewReport')}</Text>
                  </Pressable>
                ) : null}
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

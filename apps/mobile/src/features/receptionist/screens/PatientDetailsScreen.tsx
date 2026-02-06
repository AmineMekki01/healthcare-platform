import FontAwesome from '@expo/vector-icons/FontAwesome';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Image, I18nManager, Pressable, ScrollView, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { receptionistService } from '../api/service';
import type { PatientAppointmentDetail, PatientDetailedInfo } from '../types';
import { useAuth } from '@/shared/auth';

const formatDateTime = (value: string | null | undefined, language: string) => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  try {
    return d.toLocaleString(language || undefined);
  } catch {
    return raw;
  }
};

export default function PatientDetailsScreen() {
  const router = useRouter();
  const params = useLocalSearchParams();
  const { user } = useAuth();
  const { t, i18n } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const backIcon = isRTL ? 'arrow-right' : 'arrow-left';

  const isReceptionist = user?.userType === 'receptionist';
  const assignedDoctorId = user?.assignedDoctorId ? String(user.assignedDoctorId) : null;

  const patientId = useMemo(() => {
    const v = (params as any)?.patientId;
    return String(v || '').trim();
  }, [params]);

  const [patient, setPatient] = useState<PatientDetailedInfo | null>(null);
  const [appointments, setAppointments] = useState<PatientAppointmentDetail[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    if (!isReceptionist) return;
    if (!patientId) return;

    setLoading(true);
    setError(null);
    try {
      const res = await receptionistService.getPatientDetails({ patientId, doctorId: assignedDoctorId });
      setPatient(res.patient);
      setAppointments(Array.isArray(res.appointments) ? res.appointments : []);
    } catch (e: any) {
      setPatient(null);
      setAppointments([]);
      setError(String(e?.message || t('receptionist.patientDetails.errors.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [assignedDoctorId, isReceptionist, patientId, t]);

  useEffect(() => {
    load();
  }, [load]);

  if (!isReceptionist) {
    return (
      <View className="flex-1 bg-slate-50">
        <View className="px-5 pt-12">
          <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={() => router.back()}>
            <FontAwesome name={backIcon as any} size={18} color="#0F172A" />
          </Pressable>
          <Text className="mt-5 text-xl font-extrabold text-slate-900">{t('receptionist.patientDetails.title')}</Text>
          <Text className="mt-2 text-sm font-semibold text-slate-600">{t('receptionist.patientDetails.onlyReceptionists')}</Text>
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
            <Text className="text-xl font-extrabold text-slate-900">{t('receptionist.patientDetails.title')}</Text>
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={load}>
              <FontAwesome name="refresh" size={18} color="#0F172A" />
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
              <Text className="mt-2 text-center text-sm font-semibold text-slate-500">{t('receptionist.patientDetails.loading')}</Text>
            </View>
          ) : null}

          {patient ? (
            <View className="mt-6 rounded-2xl border border-slate-200 bg-white p-4">
              <View className="flex-row items-center gap-3" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
                {patient.profilePictureUrl ? (
                  <Image source={{ uri: patient.profilePictureUrl }} style={{ width: 54, height: 54, borderRadius: 18, backgroundColor: '#E5E7EB' }} />
                ) : (
                  <View className="h-14 w-14 items-center justify-center rounded-2xl bg-slate-200">
                    <FontAwesome name="user" size={18} color="#0F172A" />
                  </View>
                )}

                <View className="flex-1 min-w-0">
                  <Text className="text-base font-extrabold text-slate-900" numberOfLines={1} style={{ textAlign: isRTL ? 'right' : 'left' }}>
                    {`${patient.firstName || ''} ${patient.lastName || ''}`.trim() || t('receptionist.patients.patientFallback')}
                  </Text>
                  <Text className="mt-1 text-xs font-semibold text-slate-600" numberOfLines={1} style={{ textAlign: isRTL ? 'right' : 'left' }}>
                    {patient.email}
                  </Text>
                  {patient.phoneNumber ? <Text className="mt-1 text-xs font-semibold text-slate-500" style={{ textAlign: isRTL ? 'right' : 'left' }}>{patient.phoneNumber}</Text> : null}
                </View>
              </View>

              <View className="mt-4">
                <Text className="text-xs font-bold text-slate-500">{t('receptionist.patientDetails.fields.age')}</Text>
                <Text className="mt-1 text-sm font-semibold text-slate-900">{patient.age ?? '—'}</Text>

                <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.patientDetails.fields.sex')}</Text>
                <Text className="mt-1 text-sm font-semibold text-slate-900">{patient.sex ?? '—'}</Text>

                <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.patientDetails.fields.location')}</Text>
                <Text className="mt-1 text-sm font-semibold text-slate-900">{patient.location ?? patient.cityName ?? '—'}</Text>
              </View>
            </View>
          ) : null}

          <View className="mt-6">
            <Text className="text-sm font-extrabold text-slate-900">{t('receptionist.patientDetails.appointments.title')}</Text>

            {appointments.length === 0 && !loading ? (
              <View className="mt-3 rounded-2xl border border-slate-200 bg-white px-4 py-6">
                <Text className="text-center text-sm font-semibold text-slate-600">{t('receptionist.patientDetails.appointments.empty')}</Text>
              </View>
            ) : null}

            <View className="mt-3">
              {appointments.map((a) => {
                const status = String(a.status || '').toLowerCase();
                const start = formatDateTime(a.appointmentStart, i18n.language);
                const end = formatDateTime(a.appointmentEnd, i18n.language);

                return (
                  <View key={a.appointmentId} className="mb-3 rounded-2xl border border-slate-200 bg-white px-4 py-4">
                    <View className="flex-row items-center justify-between" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
                      <Text className="text-sm font-extrabold text-slate-900">{a.appointmentType || t('receptionist.patientDetails.appointments.appointmentFallback')}</Text>
                      <View className={status === 'scheduled' ? 'rounded-full bg-amber-50 px-3 py-1' : status === 'completed' ? 'rounded-full bg-emerald-50 px-3 py-1' : 'rounded-full bg-slate-100 px-3 py-1'}>
                        <Text className={status === 'scheduled' ? 'text-xs font-bold text-amber-900' : status === 'completed' ? 'text-xs font-bold text-emerald-700' : 'text-xs font-bold text-slate-700'}>
                          {status || '—'}
                        </Text>
                      </View>
                    </View>

                    <Text className="mt-2 text-xs font-semibold text-slate-600">{t('receptionist.patientDetails.appointments.start', { value: start || '—' })}</Text>
                    <Text className="mt-1 text-xs font-semibold text-slate-600">{t('receptionist.patientDetails.appointments.end', { value: end || '—' })}</Text>
                    {a.notes ? <Text className="mt-2 text-xs font-semibold text-slate-500">{t('receptionist.patientDetails.appointments.notes', { notes: a.notes })}</Text> : null}
                  </View>
                );
              })}
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

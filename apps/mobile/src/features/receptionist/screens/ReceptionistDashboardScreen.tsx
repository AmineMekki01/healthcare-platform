import FontAwesome from '@expo/vector-icons/FontAwesome';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, I18nManager, Pressable, ScrollView, Text, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { receptionistService } from '../api/service';
import type { AppointmentStats, PatientStats, ReceptionistAssignmentStatus } from '../types';
import { useAuth } from '@/shared/auth';

export default function ReceptionistDashboardScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const backIcon = isRTL ? 'arrow-right' : 'arrow-left';

  const doctorPrefix = t('search.doctorCard.doctorPrefix');

  const isReceptionist = user?.userType === 'receptionist';
  const receptionistId = String(user?.userId || '').trim();
  const assignedDoctorId = user?.assignedDoctorId ? String(user.assignedDoctorId) : '';

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<ReceptionistAssignmentStatus | null>(null);
  const [appointmentStats, setAppointmentStats] = useState<AppointmentStats | null>(null);
  const [patientStats, setPatientStats] = useState<PatientStats | null>(null);

  const doctorName = useMemo(() => {
    const d = status?.assignedDoctor;
    const raw = `${String(d?.firstName || '').trim()} ${String(d?.lastName || '').trim()}`.trim();
    return raw ? `${doctorPrefix} ${raw}`.trim() : '';
  }, [doctorPrefix, status?.assignedDoctor]);

  const load = useCallback(async () => {
    if (!isReceptionist || !receptionistId) return;

    setLoading(true);
    setError(null);

    try {
      const nextStatus = await receptionistService.getAssignmentStatus(receptionistId);
      setStatus(nextStatus);

      const effectiveDoctorId = nextStatus?.assignedDoctor?.doctorId ? String(nextStatus.assignedDoctor.doctorId) : assignedDoctorId;
      if (!effectiveDoctorId) {
        setAppointmentStats(null);
        setPatientStats(null);
        return;
      }

      const [a, p] = await Promise.all([
        receptionistService.getAppointmentStats({ doctorId: effectiveDoctorId }),
        receptionistService.getPatientStats({ doctorId: effectiveDoctorId }),
      ]);

      setAppointmentStats(a);
      setPatientStats(p);
    } catch (e: any) {
      setStatus(null);
      setAppointmentStats(null);
      setPatientStats(null);
      setError(String(e?.message || t('receptionist.dashboard.errors.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [assignedDoctorId, isReceptionist, receptionistId, t]);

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
          <Text className="mt-5 text-xl font-extrabold text-slate-900">{t('receptionist.dashboard.title')}</Text>
          <Text className="mt-2 text-sm font-semibold text-slate-600">{t('receptionist.dashboard.onlyReceptionists')}</Text>
        </View>
      </View>
    );
  }

  const isAssigned = Boolean(assignedDoctorId || status?.assignedDoctor?.doctorId);

  if (!isAssigned) {
    return (
      <View className="flex-1 bg-slate-50">
        <View className="px-5 pt-12">
          <View className="flex-row items-center justify-between" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={() => router.back()}>
              <FontAwesome name={backIcon as any} size={18} color="#0F172A" />
            </Pressable>
            <Text className="text-xl font-extrabold text-slate-900">{t('receptionist.dashboard.title')}</Text>
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={load}>
              <FontAwesome name="refresh" size={18} color="#0F172A" />
            </Pressable>
          </View>

          <View className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-4">
            <Text className="text-sm font-extrabold text-amber-900">{t('receptionist.dashboard.mustBeAssigned')}</Text>
            <Pressable className="mt-4 rounded-xl bg-indigo-600 px-4 py-3" onPress={() => router.push('/(tabs)/receptionist-tools' as any)}>
              <Text className="text-center font-extrabold text-white">{t('receptionist.jobOffers.title')}</Text>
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
              <Text className="mt-2 text-center text-sm font-semibold text-slate-500">{t('receptionist.dashboard.loading')}</Text>
            </View>
          ) : null}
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
            <Text className="text-xl font-extrabold text-slate-900">{t('receptionist.dashboard.title')}</Text>
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={load} disabled={loading}>
              <FontAwesome name="refresh" size={18} color="#0F172A" />
            </Pressable>
          </View>

          {doctorName ? (
            <View className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
              <Text className="text-sm font-extrabold text-emerald-800">{t('receptionist.jobOffers.assignedTo', { doctorName })}</Text>
            </View>
          ) : null}

          {error ? (
            <View className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3">
              <Text className="font-semibold text-rose-700">{error}</Text>
            </View>
          ) : null}

          {loading ? (
            <View className="mt-6">
              <ActivityIndicator />
              <Text className="mt-2 text-center text-sm font-semibold text-slate-500">{t('receptionist.dashboard.loading')}</Text>
            </View>
          ) : null}

          <View className="mt-6 rounded-2xl border border-slate-200 bg-white p-4">
            <Text className="text-sm font-extrabold text-slate-900">{t('receptionist.dashboard.quickActions.title')}</Text>
            <View className="mt-3 flex-row flex-wrap gap-3" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
              <Pressable className="rounded-xl bg-indigo-600 px-4 py-3" onPress={() => router.push('/(tabs)/receptionist-tools/patients' as any)}>
                <Text className="font-extrabold text-white">{t('receptionist.patients.title')}</Text>
              </Pressable>
              <Pressable className="rounded-xl bg-white border border-slate-200 px-4 py-3" onPress={() => router.push('/(tabs)/receptionist-tools/create-patient' as any)}>
                <Text className="font-extrabold text-slate-900">{t('receptionist.createPatient.title')}</Text>
              </Pressable>
              <Pressable className="rounded-xl bg-white border border-slate-200 px-4 py-3" onPress={() => router.push('/(tabs)/receptionist-tools/create-appointment' as any)}>
                <Text className="font-extrabold text-slate-900">{t('receptionist.createAppointment.title')}</Text>
              </Pressable>
              <Pressable className="rounded-xl bg-white border border-slate-200 px-4 py-3" onPress={() => router.push('/(tabs)/appointments' as any)}>
                <Text className="font-extrabold text-slate-900">{t('appointments.title')}</Text>
              </Pressable>
              <Pressable className="rounded-xl bg-white border border-slate-200 px-4 py-3" onPress={() => router.push('/(tabs)/reports' as any)}>
                <Text className="font-extrabold text-slate-900">{t('reports.title')}</Text>
              </Pressable>
            </View>
          </View>

          <View className="mt-6">
            <Text className="text-sm font-extrabold text-slate-900">{t('receptionist.dashboard.stats.title')}</Text>

            <View className="mt-3 rounded-2xl border border-slate-200 bg-white p-4">
              <Text className="text-sm font-extrabold text-slate-900">{t('appointments.title')}</Text>
              <View className="mt-3 flex-row flex-wrap gap-3" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
                <View className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
                  <Text className="text-xs font-bold text-slate-500">{t('receptionist.dashboard.stats.total')}</Text>
                  <Text className="mt-1 text-base font-extrabold text-slate-900">{appointmentStats?.totalAppointments ?? '—'}</Text>
                </View>
                <View className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
                  <Text className="text-xs font-bold text-slate-500">{t('receptionist.dashboard.stats.today')}</Text>
                  <Text className="mt-1 text-base font-extrabold text-slate-900">{appointmentStats?.todayAppointments ?? '—'}</Text>
                </View>
                <View className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
                  <Text className="text-xs font-bold text-slate-500">{t('receptionist.dashboard.stats.upcoming')}</Text>
                  <Text className="mt-1 text-base font-extrabold text-slate-900">{appointmentStats?.upcomingAppointments ?? '—'}</Text>
                </View>
                <View className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
                  <Text className="text-xs font-bold text-slate-500">{t('receptionist.dashboard.stats.completed')}</Text>
                  <Text className="mt-1 text-base font-extrabold text-slate-900">{appointmentStats?.completedAppointments ?? '—'}</Text>
                </View>
                <View className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
                  <Text className="text-xs font-bold text-slate-500">{t('receptionist.dashboard.stats.canceled')}</Text>
                  <Text className="mt-1 text-base font-extrabold text-slate-900">{appointmentStats?.canceledAppointments ?? '—'}</Text>
                </View>
              </View>
            </View>

            <View className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
              <Text className="text-sm font-extrabold text-slate-900">{t('receptionist.patients.title')}</Text>
              <View className="mt-3 flex-row flex-wrap gap-3" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
                <View className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
                  <Text className="text-xs font-bold text-slate-500">{t('receptionist.dashboard.stats.total')}</Text>
                  <Text className="mt-1 text-base font-extrabold text-slate-900">{patientStats?.totalPatients ?? '—'}</Text>
                </View>
                <View className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
                  <Text className="text-xs font-bold text-slate-500">{t('receptionist.dashboard.stats.active')}</Text>
                  <Text className="mt-1 text-base font-extrabold text-slate-900">{patientStats?.activePatients ?? '—'}</Text>
                </View>
                <View className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
                  <Text className="text-xs font-bold text-slate-500">{t('receptionist.dashboard.stats.inactive')}</Text>
                  <Text className="mt-1 text-base font-extrabold text-slate-900">{patientStats?.inactivePatients ?? '—'}</Text>
                </View>
                <View className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-3">
                  <Text className="text-xs font-bold text-slate-500">{t('receptionist.dashboard.stats.newToday')}</Text>
                  <Text className="mt-1 text-base font-extrabold text-slate-900">{patientStats?.newPatientsToday ?? '—'}</Text>
                </View>
              </View>
            </View>
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

import FontAwesome from '@expo/vector-icons/FontAwesome';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, I18nManager, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { receptionistService } from '../api/service';
import type { AppointmentConflict, CreateAppointmentInput } from '../types';
import { useAuth } from '@/shared/auth';

const toIsoFromDateTime = (date: string, time: string) => {
  const d = String(date || '').trim();
  const t = String(time || '').trim();
  if (!d || !t) return '';
  const js = new Date(`${d}T${t}:00`);
  if (Number.isNaN(js.getTime())) return '';
  return js.toISOString();
};

export default function CreateAppointmentScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ patientId?: string }>();
  const { user } = useAuth();
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const backIcon = isRTL ? 'arrow-right' : 'arrow-left';

  const defaultTitle = t('appointments.defaults.consultationTitle');

  const isReceptionist = user?.userType === 'receptionist';
  const assignedDoctorId = user?.assignedDoctorId ? String(user.assignedDoctorId) : '';

  const prefillPatientId = useMemo(() => String(params.patientId || '').trim(), [params.patientId]);

  const [patientId, setPatientId] = useState(prefillPatientId);
  const [date, setDate] = useState('');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [appointmentType, setAppointmentType] = useState('consultation');
  const [title, setTitle] = useState(() => defaultTitle);
  const [notes, setNotes] = useState('');

  const [conflicts, setConflicts] = useState<AppointmentConflict[]>([]);
  const [checking, setChecking] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = useMemo(() => {
    if (!patientId.trim()) return false;
    if (!date.trim()) return false;
    if (!startTime.trim()) return false;
    if (!endTime.trim()) return false;
    return !submitting;
  }, [date, endTime, patientId, startTime, submitting]);

  const checkConflicts = async () => {
    if (!assignedDoctorId) return;
    const startIso = toIsoFromDateTime(date, startTime);
    const endIso = toIsoFromDateTime(date, endTime);
    if (!startIso || !endIso) {
      setError(t('receptionist.createAppointment.errors.invalidDateTime'));
      return;
    }

    if (new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      setError(t('receptionist.createAppointment.errors.endMustBeAfterStart'));
      return;
    }

    setChecking(true);
    setError(null);
    try {
      const res = await receptionistService.checkAppointmentConflict({ doctorId: assignedDoctorId, startTime: startIso, endTime: endIso });
      setConflicts(Array.isArray(res.conflicts) ? res.conflicts : []);
      if (res.hasConflict) {
        setError(t('receptionist.createAppointment.errors.conflict'));
      }
    } catch (e: any) {
      setConflicts([]);
      setError(String(e?.message || t('receptionist.createAppointment.errors.checkConflictsFailed')));
    } finally {
      setChecking(false);
    }
  };

  const submit = async () => {
    if (!canSubmit) return;
    if (!assignedDoctorId) return;

    const startIso = toIsoFromDateTime(date, startTime);
    const endIso = toIsoFromDateTime(date, endTime);
    if (!startIso || !endIso) {
      setError(t('receptionist.createAppointment.errors.invalidDateTime'));
      return;
    }

    if (new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      setError(t('receptionist.createAppointment.errors.endMustBeAfterStart'));
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const conflictRes = await receptionistService.checkAppointmentConflict({ doctorId: assignedDoctorId, startTime: startIso, endTime: endIso });
      if (conflictRes.hasConflict) {
        setConflicts(Array.isArray(conflictRes.conflicts) ? conflictRes.conflicts : []);
        setError(t('receptionist.createAppointment.errors.conflict'));
        return;
      }

      const input: CreateAppointmentInput = {
        patientId: patientId.trim(),
        doctorId: assignedDoctorId,
        appointmentStart: startIso,
        appointmentEnd: endIso,
        appointmentType: appointmentType.trim() || 'consultation',
        title: title.trim() || defaultTitle,
        notes: notes.trim() || undefined,
      };

      await receptionistService.createAppointment(input);
      router.replace('/(tabs)/appointments' as any);
    } catch (e: any) {
      setError(String(e?.message || t('receptionist.createAppointment.errors.createFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  if (!isReceptionist) {
    return (
      <View className="flex-1 bg-slate-50">
        <View className="px-5 pt-12">
          <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={() => router.back()}>
            <FontAwesome name={backIcon as any} size={18} color="#0F172A" />
          </Pressable>
          <Text className="mt-5 text-xl font-extrabold text-slate-900">{t('receptionist.createAppointment.title')}</Text>
          <Text className="mt-2 text-sm font-semibold text-slate-600">{t('receptionist.createAppointment.onlyReceptionists')}</Text>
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
          <Text className="mt-5 text-xl font-extrabold text-slate-900">{t('receptionist.createAppointment.title')}</Text>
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
            <Text className="text-xl font-extrabold text-slate-900">{t('receptionist.createAppointment.title')}</Text>
            <View className="h-10 w-10" />
          </View>

          {error ? (
            <View className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3">
              <Text className="font-semibold text-rose-700">{error}</Text>
            </View>
          ) : null}

          <View className="mt-6 rounded-2xl border border-slate-200 bg-white p-4">
            <Text className="text-sm font-extrabold text-slate-900">{t('receptionist.createAppointment.sections.patient')}</Text>
            <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.createAppointment.fields.patientId')}</Text>
            <TextInput
              className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
              value={patientId}
              onChangeText={setPatientId}
              autoCapitalize="none"
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            />

            <Pressable className="mt-3 rounded-xl bg-white border border-slate-200 px-4 py-3" onPress={() => router.push('/(tabs)/receptionist-tools/patients' as any)}>
              <Text className="text-center font-extrabold text-slate-900">{t('receptionist.createAppointment.actions.browsePatients')}</Text>
            </Pressable>
          </View>

          <View className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
            <Text className="text-sm font-extrabold text-slate-900">{t('receptionist.createAppointment.sections.time')}</Text>

            <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.createAppointment.fields.date')}</Text>
            <TextInput
              className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
              value={date}
              onChangeText={setDate}
              autoCapitalize="none"
              placeholder={t('receptionist.createAppointment.placeholders.date')}
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            />

            <View className="mt-3 flex-row gap-3" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
              <View className="flex-1">
                <Text className="text-xs font-bold text-slate-500">{t('receptionist.createAppointment.fields.startTime')}</Text>
                <TextInput
                  className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
                  value={startTime}
                  onChangeText={setStartTime}
                  autoCapitalize="none"
                  placeholder={t('receptionist.createAppointment.placeholders.startTime')}
                  style={{ textAlign: isRTL ? 'right' : 'left' }}
                />
              </View>
              <View className="flex-1">
                <Text className="text-xs font-bold text-slate-500">{t('receptionist.createAppointment.fields.endTime')}</Text>
                <TextInput
                  className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
                  value={endTime}
                  onChangeText={setEndTime}
                  autoCapitalize="none"
                  placeholder={t('receptionist.createAppointment.placeholders.endTime')}
                  style={{ textAlign: isRTL ? 'right' : 'left' }}
                />
              </View>
            </View>

            <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.createAppointment.fields.type')}</Text>
            <TextInput
              className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
              value={appointmentType}
              onChangeText={setAppointmentType}
              autoCapitalize="none"
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            />

            <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.createAppointment.fields.title')}</Text>
            <TextInput className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3" value={title} onChangeText={setTitle} style={{ textAlign: isRTL ? 'right' : 'left' }} />

            <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.createAppointment.fields.notes')}</Text>
            <TextInput
              className="mt-2 min-h-20 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
              value={notes}
              onChangeText={setNotes}
              multiline
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            />

            <Pressable className="mt-4 rounded-xl bg-white border border-slate-200 px-4 py-3" onPress={checkConflicts} disabled={checking}>
              {checking ? <ActivityIndicator /> : <Text className="text-center font-extrabold text-slate-900">{t('receptionist.createAppointment.actions.checkConflicts')}</Text>}
            </Pressable>

            {conflicts.length > 0 ? (
              <View className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
                <Text className="text-sm font-extrabold text-amber-900">{t('receptionist.createAppointment.conflictsTitle')}</Text>
                {conflicts.slice(0, 3).map((c, idx) => (
                  <Text key={`${c.appointmentId}-${idx}`} className="mt-1 text-xs font-semibold text-amber-900">
                    {String(c.appointmentStart)} - {String(c.appointmentEnd)}
                  </Text>
                ))}
              </View>
            ) : null}
          </View>

          <Pressable className={canSubmit ? 'mt-6 rounded-xl bg-indigo-600 px-4 py-4' : 'mt-6 rounded-xl bg-slate-300 px-4 py-4'} onPress={submit} disabled={!canSubmit}>
            {submitting ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-center text-base font-extrabold text-white">{t('receptionist.createAppointment.actions.create')}</Text>}
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

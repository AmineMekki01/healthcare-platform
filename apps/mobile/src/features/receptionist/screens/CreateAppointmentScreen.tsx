import FontAwesome from '@expo/vector-icons/FontAwesome';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, I18nManager, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { receptionistService } from '../api/service';
import type { AppointmentConflict, CreateAppointmentInput, PatientSearchResult } from '../types';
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
  const params = useLocalSearchParams<{ patientId?: string; patientCode?: string; date?: string; startTime?: string; endTime?: string }>();
  const { user } = useAuth();
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const backIcon = isRTL ? 'arrow-right' : 'arrow-left';

  const defaultTitle = t('appointments.defaults.consultationTitle');

  const isReceptionist = user?.userType === 'receptionist';
  const assignedDoctorId = user?.assignedDoctorId ? String(user.assignedDoctorId) : '';

  const prefillPatientId = useMemo(() => String(params.patientId || '').trim(), [params.patientId]);
  const prefillPatientCode = useMemo(() => String(params.patientCode || '').trim(), [params.patientCode]);
  const prefillDate = useMemo(() => String(params.date || '').trim(), [params.date]);
  const prefillStartTime = useMemo(() => String(params.startTime || '').trim(), [params.startTime]);
  const prefillEndTime = useMemo(() => String(params.endTime || '').trim(), [params.endTime]);

  const [patientId, setPatientId] = useState(prefillPatientId);
  const [patientLookup, setPatientLookup] = useState('');
  const [patientResults, setPatientResults] = useState<PatientSearchResult[]>([]);
  const [hasSearchedPatients, setHasSearchedPatients] = useState(false);
  const [searchingPatients, setSearchingPatients] = useState(false);
  const [selectedPatient, setSelectedPatient] = useState<PatientSearchResult | null>(null);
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

  useEffect(() => {
    if (!prefillPatientId) return;
    setPatientId(prefillPatientId);
    setSelectedPatient(null);
    setPatientLookup(prefillPatientCode || prefillPatientId);
  }, [prefillPatientCode, prefillPatientId]);

  useEffect(() => {
    if (prefillDate) {
      setDate(prefillDate);
    }
    if (prefillStartTime) {
      setStartTime(prefillStartTime);
    }
    if (prefillEndTime) {
      setEndTime(prefillEndTime);
    }
  }, [prefillDate, prefillEndTime, prefillStartTime]);

  const selectedPatientCode = useMemo(() => {
    return String(selectedPatient?.patientCode || prefillPatientCode || '').trim();
  }, [prefillPatientCode, selectedPatient?.patientCode]);

  const pickPatient = useCallback((patient: PatientSearchResult) => {
    const nextPatientID = String(patient?.patientId || '').trim();
    if (!nextPatientID) return;
    setPatientId(nextPatientID);
    setSelectedPatient(patient);
    const code = String(patient?.patientCode || '').trim();
    if (code) {
      setPatientLookup(code);
    }
    setError(null);
  }, []);

  const searchPatients = useCallback(async () => {
    if (!assignedDoctorId) return;
    const query = String(patientLookup || '').trim();
    if (!query) {
      setPatientResults([]);
      setHasSearchedPatients(false);
      return;
    }

    setSearchingPatients(true);
    setError(null);
    setHasSearchedPatients(true);

    try {
      const res = await receptionistService.searchPatients({
        doctorId: assignedDoctorId,
        searchQuery: query,
        page: 1,
        pageSize: 8,
      });
      const results = Array.isArray(res?.patients) ? res.patients : [];
      setPatientResults(results);

      if (results.length === 1) {
        pickPatient(results[0]);
      }
    } catch (e: any) {
      setPatientResults([]);
      setError(String(e?.message || t('receptionist.createAppointment.errors.patientLookupFailed', { defaultValue: 'Failed to search patients' })));
    } finally {
      setSearchingPatients(false);
    }
  }, [assignedDoctorId, patientLookup, pickPatient, t]);

  const openPatientPicker = useCallback(() => {
    const query = String(patientLookup || '').trim();
    router.push({
      pathname: '/(tabs)/receptionist-tools/patients',
      params: {
        mode: 'select',
        returnTo: '/(tabs)/receptionist-tools/create-appointment',
        q: query || undefined,
      },
    } as any);
  }, [patientLookup, router]);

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
        patientCode: selectedPatientCode || undefined,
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

            <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.createAppointment.fields.patientSearch', { defaultValue: 'Patient search (name, email, code)' })}</Text>
            <TextInput
              className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
              value={patientLookup}
              onChangeText={setPatientLookup}
              autoCapitalize="none"
              autoCorrect={false}
              placeholder={t('receptionist.createAppointment.placeholders.patientSearch', { defaultValue: 'Type patient name, email, or code' })}
              style={{ textAlign: isRTL ? 'right' : 'left' }}
            />

            <View className="mt-3 flex-row gap-3" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
              <Pressable
                className="flex-1 rounded-xl bg-indigo-600 px-4 py-3"
                onPress={searchPatients}
                disabled={searchingPatients}
              >
                {searchingPatients ? (
                  <ActivityIndicator color="#FFFFFF" />
                ) : (
                  <Text className="text-center font-extrabold text-white">{t('receptionist.createAppointment.actions.searchPatients', { defaultValue: 'Search patient' })}</Text>
                )}
              </Pressable>

              <Pressable className="flex-1 rounded-xl bg-white border border-slate-200 px-4 py-3" onPress={openPatientPicker}>
                <Text className="text-center font-extrabold text-slate-900">{t('receptionist.createAppointment.actions.browsePatients')}</Text>
              </Pressable>
            </View>

            {patientResults.length > 0 ? (
              <View className="mt-3 rounded-xl border border-slate-200 bg-slate-50">
                {patientResults.map((p) => {
                  const patientKey = String(p.patientId || '');
                  const isSelected = patientKey === String(patientId || '').trim();
                  const fullName = `${String(p.firstName || '').trim()} ${String(p.lastName || '').trim()}`.trim();
                  const patientCodeLabel = String(p.patientCode || '').trim();

                  return (
                    <Pressable
                      key={patientKey}
                      className={isSelected ? 'border-b border-slate-200 bg-indigo-50 px-3 py-3' : 'border-b border-slate-200 px-3 py-3'}
                      onPress={() => pickPatient(p)}
                    >
                      <Text className="text-sm font-extrabold text-slate-900" numberOfLines={1}>
                        {fullName || t('receptionist.patients.patientFallback')}
                      </Text>
                      <Text className="mt-1 text-xs font-semibold text-slate-600" numberOfLines={1}>{String(p.email || '')}</Text>
                      <Text className="mt-1 text-[11px] font-bold text-slate-500" numberOfLines={1}>
                        {patientCodeLabel || t('receptionist.createAppointment.placeholders.patientCode', { defaultValue: 'Patient code unavailable' })}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}

            {hasSearchedPatients && !searchingPatients && patientResults.length === 0 ? (
              <View className="mt-3 rounded-xl border border-slate-200 bg-slate-50 px-3 py-3">
                <Text className="text-xs font-semibold text-slate-600">{t('receptionist.createAppointment.emptySearch', { defaultValue: 'No patient matched this search' })}</Text>
              </View>
            ) : null}

            {selectedPatient ? (
              <View className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-3">
                <Text className="text-xs font-bold text-emerald-700">{t('receptionist.createAppointment.selectedPatient', { defaultValue: 'Selected patient' })}</Text>
                <Text className="mt-1 text-sm font-extrabold text-emerald-900" numberOfLines={1}>
                  {`${String(selectedPatient.firstName || '').trim()} ${String(selectedPatient.lastName || '').trim()}`.trim()}
                </Text>
                <Text className="mt-1 text-xs font-semibold text-emerald-800" numberOfLines={1}>{String(selectedPatient.email || '')}</Text>
                {selectedPatientCode ? <Text className="mt-1 text-[11px] font-bold text-emerald-800" numberOfLines={1}>{selectedPatientCode}</Text> : null}
              </View>
            ) : null}

            <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.createAppointment.fields.patientCode', { defaultValue: 'Patient code' })}</Text>
            <View className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
              <Text className="text-sm font-semibold text-slate-700" numberOfLines={1} style={{ textAlign: isRTL ? 'right' : 'left' }}>
                {selectedPatientCode || (patientId ? t('receptionist.createAppointment.placeholders.patientSelected', { defaultValue: 'Patient selected' }) : t('receptionist.createAppointment.placeholders.patientCode', { defaultValue: 'Select a patient first' }))}
              </Text>
            </View>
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

import FontAwesome from '@expo/vector-icons/FontAwesome';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, I18nManager, Image, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { receptionistService } from '../api/service';
import type { ReceptionistAssignmentStatus, ReceptionistHiringProposal } from '../types';
import { useAuth } from '@/shared/auth';
import { getLocalizedLocation, getLocalizedSpecialty } from '@/features/search/utils/translationMaps';

const formatDoctorName = (p: ReceptionistHiringProposal, doctorPrefix: string, doctorFallback: string) => {
  const d = p.doctor;
  const f = String(d?.firstName || '').trim();
  const l = String(d?.lastName || '').trim();
  const raw = `${f} ${l}`.trim();
  return raw ? `${doctorPrefix} ${raw}`.trim() : doctorFallback;
};

const formatLocation = (p: ReceptionistHiringProposal, language: string) => {
  const d = p.doctor;
  const city = d?.cityName ? getLocalizedLocation(String(d.cityName), language) : '';
  const state = d?.stateName ? getLocalizedLocation(String(d.stateName), language) : '';
  const country = d?.countryName ? getLocalizedLocation(String(d.countryName), language) : '';
  return [city, state, country].filter(Boolean).join(', ');
};

const formatDate = (value: string | undefined, language: string) => {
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

export default function JobOffersScreen() {
  const router = useRouter();
  const { user, refreshMe } = useAuth();
  const { t, i18n } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const backIcon = isRTL ? 'arrow-right' : 'arrow-left';

  const doctorPrefix = t('search.doctorCard.doctorPrefix');
  const doctorFallback = t('search.doctorCard.doctorFallback');

  const receptionistId = String(user?.userId || '').trim();
  const isReceptionist = user?.userType === 'receptionist';

  const [status, setStatus] = useState<ReceptionistAssignmentStatus | null>(null);
  const [proposals, setProposals] = useState<ReceptionistHiringProposal[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [actionOpen, setActionOpen] = useState(false);
  const [actionType, setActionType] = useState<'accept' | 'reject'>('accept');
  const [actionTarget, setActionTarget] = useState<ReceptionistHiringProposal | null>(null);
  const [actionMessage, setActionMessage] = useState('');
  const [actionSaving, setActionSaving] = useState(false);

  const load = useCallback(async () => {
    if (!isReceptionist || !receptionistId) return;

    setLoading(true);
    setError(null);
    try {
      const [s, p] = await Promise.all([
        receptionistService.getAssignmentStatus(receptionistId),
        receptionistService.listHiringProposals(receptionistId),
      ]);
      setStatus(s);
      setProposals(Array.isArray(p) ? p : []);
    } catch (e: any) {
      setStatus(null);
      setProposals([]);
      setError(String(e?.message || t('receptionist.jobOffers.errors.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [isReceptionist, receptionistId, t]);

  useEffect(() => {
    load();
  }, [load]);

  const assignedDoctorName = useMemo(() => {
    const d = status?.assignedDoctor;
    const f = String(d?.firstName || '').trim();
    const l = String(d?.lastName || '').trim();
    const name = `${f} ${l}`.trim();
    return name ? `${doctorPrefix} ${name}`.trim() : '';
  }, [doctorPrefix, status?.assignedDoctor]);

  const isAssigned = Boolean(status?.assignedDoctor?.doctorId || user?.assignedDoctorId);

  const openAction = (p: ReceptionistHiringProposal, type: 'accept' | 'reject') => {
    setActionTarget(p);
    setActionType(type);
    setActionMessage('');
    setActionOpen(true);
  };

  const submitAction = async () => {
    if (!actionTarget?.proposalId) return;
    if (!receptionistId) return;

    setActionSaving(true);
    setError(null);

    try {
      await receptionistService.respondToProposal({
        receptionistId,
        proposalId: actionTarget.proposalId,
        action: actionType,
        message: actionMessage.trim() ? actionMessage.trim() : null,
      });

      setActionOpen(false);
      setActionTarget(null);
      setActionMessage('');

      await refreshMe();
      await load();

      if (actionType === 'accept') {
        router.replace('/(tabs)/receptionist-tools' as any);
      }
    } catch (e: any) {
      setError(String(e?.message || t('receptionist.jobOffers.errors.actionFailed')));
    } finally {
      setActionSaving(false);
    }
  };

  if (!isReceptionist) {
    return (
      <View className="flex-1 bg-slate-50">
        <View className="px-5 pt-12">
          <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={() => router.back()}>
            <FontAwesome name={backIcon as any} size={18} color="#0F172A" />
          </Pressable>
          <Text className="mt-5 text-xl font-extrabold text-slate-900">{t('receptionist.jobOffers.screenTitle')}</Text>
          <Text className="mt-2 text-sm font-semibold text-slate-600">{t('receptionist.jobOffers.onlyReceptionists')}</Text>
        </View>
      </View>
    );
  }

  const lastDismissal = status?.lastDismissal;
  const lastDismissalDate = lastDismissal?.dismissedAt ? formatDate(String(lastDismissal.dismissedAt), i18n.language) : '';
  const lastDismissalReason = String(lastDismissal?.reason || '').trim();

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
        <View className="px-5 pt-12">
          <View className="flex-row items-center justify-between" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={() => router.back()}>
              <FontAwesome name={backIcon as any} size={18} color="#0F172A" />
            </Pressable>
            <Text className="text-xl font-extrabold text-slate-900">{t('receptionist.jobOffers.screenTitle')}</Text>
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={load}>
              <FontAwesome name="refresh" size={18} color="#0F172A" />
            </Pressable>
          </View>

          {assignedDoctorName ? (
            <View className="mt-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3">
              <Text className="text-sm font-extrabold text-emerald-800">{t('receptionist.jobOffers.assignedTo', { doctorName: assignedDoctorName })}</Text>
              <Text className="mt-1 text-xs font-semibold text-emerald-800">{t('receptionist.jobOffers.assignedSubtitle')}</Text>
            </View>
          ) : null}

          {!isAssigned && lastDismissalDate && lastDismissalReason ? (
            <View className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
              <Text className="text-sm font-extrabold text-amber-900">{t('receptionist.jobOffers.lastDismissal')}</Text>
              <Text className="mt-1 text-xs font-semibold text-amber-900">{lastDismissalDate}</Text>
              <Text className="mt-1 text-xs font-semibold text-amber-900">{t('receptionist.jobOffers.reason', { reason: lastDismissalReason })}</Text>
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
              <Text className="mt-2 text-center text-sm font-semibold text-slate-500">{t('receptionist.jobOffers.loading')}</Text>
            </View>
          ) : null}

          {!loading && proposals.length === 0 ? (
            <View className="mt-6 rounded-2xl border border-slate-200 bg-white px-4 py-6">
              <Text className="text-center text-sm font-semibold text-slate-600">{t('receptionist.jobOffers.empty')}</Text>
            </View>
          ) : null}

          <View className="mt-6">
            {proposals.map((p) => {
              const doctorName = formatDoctorName(p, doctorPrefix, doctorFallback);
              const location = formatLocation(p, i18n.language);
              const specialtyRaw = String(p.doctor?.specialty || p.doctor?.specialtyCode || '').trim();
              const specialty = specialtyRaw ? getLocalizedSpecialty(specialtyRaw, i18n.language) : '';
              const pic = String(p.doctor?.profilePictureUrl || '').trim();
              const statusText = String(p.status || '').toLowerCase();
              const isPending = statusText === 'sent';

              return (
                <View key={p.proposalId} className="mb-4 overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <View className="flex-row items-center gap-3 px-4 py-4" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
                    {pic ? (
                      <Image source={{ uri: pic }} style={{ width: 44, height: 44, borderRadius: 16, backgroundColor: '#E5E7EB' }} />
                    ) : (
                      <View className="h-11 w-11 items-center justify-center rounded-2xl bg-slate-200">
                        <FontAwesome name="user-md" size={16} color="#0F172A" />
                      </View>
                    )}

                    <View className="flex-1 min-w-0">
                      <Text className="text-sm font-extrabold text-slate-900" numberOfLines={1} style={{ textAlign: isRTL ? 'right' : 'left' }}>
                        {doctorName}
                      </Text>
                      {specialty ? <Text className="mt-1 text-xs font-semibold text-slate-600" style={{ textAlign: isRTL ? 'right' : 'left' }}>{specialty}</Text> : null}
                      {location ? <Text className="mt-1 text-xs font-semibold text-slate-500" style={{ textAlign: isRTL ? 'right' : 'left' }}>{location}</Text> : null}
                      <Text className="mt-1 text-[11px] font-bold text-slate-400" style={{ textAlign: isRTL ? 'right' : 'left' }}>{formatDate(p.createdAt, i18n.language)}</Text>
                    </View>

                    <View className={isPending ? 'rounded-full bg-amber-50 px-3 py-1' : statusText === 'accepted' ? 'rounded-full bg-emerald-50 px-3 py-1' : 'rounded-full bg-slate-100 px-3 py-1'}>
                      <Text className={isPending ? 'text-xs font-bold text-amber-900' : statusText === 'accepted' ? 'text-xs font-bold text-emerald-800' : 'text-xs font-bold text-slate-700'}>
                        {isPending
                          ? t('receptionist.jobOffers.status.pending')
                          : statusText === 'accepted'
                            ? t('receptionist.jobOffers.status.accepted')
                            : statusText === 'rejected'
                              ? t('receptionist.jobOffers.status.rejected')
                              : String(p.status || '')}
                      </Text>
                    </View>
                  </View>

                  {isPending ? (
                    <View className="flex-row gap-3 border-t border-slate-100 px-4 py-3" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
                      <Pressable
                        className={isAssigned ? 'flex-1 rounded-xl bg-slate-300 px-4 py-3' : 'flex-1 rounded-xl bg-white border border-slate-200 px-4 py-3'}
                        disabled={isAssigned}
                        onPress={() => openAction(p, 'reject')}
                      >
                        <Text className={isAssigned ? 'text-center font-extrabold text-slate-600' : 'text-center font-extrabold text-slate-900'}>{t('receptionist.jobOffers.actions.reject')}</Text>
                      </Pressable>
                      <Pressable
                        className={isAssigned ? 'flex-1 rounded-xl bg-slate-300 px-4 py-3' : 'flex-1 rounded-xl bg-indigo-600 px-4 py-3'}
                        disabled={isAssigned}
                        onPress={() => openAction(p, 'accept')}
                      >
                        <Text className="text-center font-extrabold text-white">{t('receptionist.jobOffers.actions.accept')}</Text>
                      </Pressable>
                    </View>
                  ) : null}
                </View>
              );
            })}
          </View>
        </View>
      </ScrollView>

      <Modal visible={actionOpen} transparent animationType="fade" onRequestClose={() => setActionOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-xl rounded-2xl bg-white p-5">
            <Text className="text-lg font-extrabold text-slate-900">{actionType === 'accept' ? t('receptionist.jobOffers.actions.acceptOffer') : t('receptionist.jobOffers.actions.rejectOffer')}</Text>
            <Text className="mt-2 text-sm font-semibold text-slate-600">{t('receptionist.jobOffers.modal.subtitle')}</Text>

            <TextInput
              className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base"
              placeholder={t('receptionist.jobOffers.modal.messagePlaceholder')}
              value={actionMessage}
              onChangeText={setActionMessage}
              multiline
              style={{ minHeight: 90, textAlignVertical: 'top' as any, textAlign: isRTL ? 'right' : 'left' }}
            />

            <View className="mt-4 flex-row gap-3" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
              <Pressable
                className="flex-1 rounded-xl bg-white border border-slate-200 px-4 py-3"
                onPress={() => {
                  if (actionSaving) return;
                  setActionOpen(false);
                }}
              >
                <Text className="text-center font-extrabold text-slate-900">{t('common.cancel')}</Text>
              </Pressable>
              <Pressable
                className={actionSaving ? 'flex-1 rounded-xl bg-slate-300 px-4 py-3' : actionType === 'accept' ? 'flex-1 rounded-xl bg-indigo-600 px-4 py-3' : 'flex-1 rounded-xl bg-rose-600 px-4 py-3'}
                disabled={actionSaving}
                onPress={submitAction}
              >
                <Text className="text-center font-extrabold text-white">{actionSaving ? t('receptionist.jobOffers.actions.saving') : t('receptionist.jobOffers.actions.confirm')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

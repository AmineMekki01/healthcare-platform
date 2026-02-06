import FontAwesome from '@expo/vector-icons/FontAwesome';
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, I18nManager, Modal, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { staffService } from '../api/service';
import { ReceptionistCard } from '../components/ReceptionistCard';
import { StaffSubTabs } from '../components/StaffSubTabs';
import type { ReceptionistStaff } from '../types';
import { useAuth } from '@/shared/auth';

export default function TalentPoolScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { t, i18n } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const backIcon = isRTL ? 'arrow-right' : 'arrow-left';

  const isDoctor = user?.userType === 'doctor';

  const [items, setItems] = useState<ReceptionistStaff[]>([]);
  const [hiringProposals, setHiringProposals] = useState<any[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState('');
  const [experienceLevel, setExperienceLevel] = useState<'all' | 'entry' | 'mid' | 'senior'>('all');
  const [sortBy, setSortBy] = useState<'name' | 'experience'>('name');

  const [hiringInFlight, setHiringInFlight] = useState<Set<string>>(new Set());

  const [hireOpen, setHireOpen] = useState(false);
  const [hireTarget, setHireTarget] = useState<ReceptionistStaff | null>(null);
  const [hireMessage, setHireMessage] = useState('');
  const [hireSaving, setHireSaving] = useState(false);

  const [withdrawInFlight, setWithdrawInFlight] = useState<Set<string>>(new Set());

  const formatName = useCallback(
    (r: ReceptionistStaff) => {
      const lang = String(i18n.language || '').toLowerCase();
      const f = lang === 'ar' ? String(r.firstNameAr || r.firstName || '').trim() : String(r.firstName || '').trim();
      const l = lang === 'ar' ? String(r.lastNameAr || r.lastName || '').trim() : String(r.lastName || '').trim();
      return `${f} ${l}`.trim() || t('staff.receptionistFallback');
    },
    [i18n.language, t]
  );

  const formatLocation = useCallback(
    (r: ReceptionistStaff) => {
      const lang = String(i18n.language || '').toLowerCase();
      if (lang === 'ar') return String(r.locationAr || r.location || '').trim();
      if (lang === 'fr') return String(r.locationFr || r.location || '').trim();
      return String(r.location || '').trim();
    },
    [i18n.language]
  );

  const formatProposalDate = useCallback(
    (proposal: any) => {
      const raw = proposal?.updatedAt ?? proposal?.createdAt;
      if (!raw) return '';
      const d = new Date(String(raw));
      if (Number.isNaN(d.getTime())) return '';
      try {
        return d.toLocaleDateString(i18n.language || undefined);
      } catch {
        return '';
      }
    },
    [i18n.language]
  );

  const load = useCallback(async () => {
    if (!isDoctor) return;
    setLoading(true);
    setError(null);
    try {
      const [pool, proposals] = await Promise.all([staffService.getTalentPool(), staffService.getDoctorHiringProposals()]);
      setItems(Array.isArray(pool) ? pool : []);
      setHiringProposals(Array.isArray(proposals) ? proposals : []);
    } catch (e: any) {
      setItems([]);
      setHiringProposals([]);
      setError(String(e?.message || t('staff.errors.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [isDoctor, t]);

  useEffect(() => {
    load();
  }, [load]);

  const openHire = (r: ReceptionistStaff) => {
    setHireTarget(r);
    setHireMessage('');
    setHireOpen(true);
  };

  const withdrawOffer = async (proposalId: string) => {
    const pid = String(proposalId || '').trim();
    if (!pid) return;
    if (withdrawInFlight.has(pid)) return;

    setWithdrawInFlight((prev) => {
      const next = new Set(prev);
      next.add(pid);
      return next;
    });
    setError(null);
    try {
      await staffService.withdrawHiringProposal(pid);
      await load();
    } catch (e: any) {
      setError(String(e?.message || t('staff.errors.withdrawFailed', { defaultValue: 'Failed to cancel offer' })));
    } finally {
      setWithdrawInFlight((prev) => {
        const next = new Set(prev);
        next.delete(pid);
        return next;
      });
    }
  };

  const confirmHire = async () => {
    if (!hireTarget) return;
    if (hireSaving) return;
    setHireSaving(true);
    setError(null);

    const receptionistId = String(hireTarget.receptionistId || '').trim();
    if (receptionistId) {
      setHiringInFlight((prev) => {
        const next = new Set(prev);
        next.add(receptionistId);
        return next;
      });
    }
    try {
      const message = String(hireMessage || '').trim();
      await staffService.hireReceptionist({ receptionistId: String(hireTarget.receptionistId), message: message ? message : null });
      setHireOpen(false);
      setHireTarget(null);
      setHireMessage('');
      await load();
    } catch (e: any) {
      setError(String(e?.message || t('staff.errors.hireFailed')));
    } finally {
      setHireSaving(false);

      if (receptionistId) {
        setHiringInFlight((prev) => {
          const next = new Set(prev);
          next.delete(receptionistId);
          return next;
        });
      }
    }
  };

  const proposalByReceptionistId = useMemo(() => {
    const map = new Map<string, any>();
    (hiringProposals || []).forEach((p) => {
      const rid = p?.receptionistId;
      if (!rid) return;
      const key = String(rid);
      if (!map.has(key)) {
        map.set(key, p);
      }
    });
    return map;
  }, [hiringProposals]);

  const filtered = useMemo(() => {
    let arr = [...(items || [])];

    const lang = String(i18n.language || '').toLowerCase();

    const q = search.trim().toLowerCase();
    if (q) {
      arr = arr.filter((p) => {
        const fullName = `${p.firstName || ''} ${p.lastName || ''}`.trim().toLowerCase();
        const fullNameAr = `${p.firstNameAr || ''} ${p.lastNameAr || ''}`.trim().toLowerCase();
        const email = String(p.email || '').toLowerCase();
        const phone = String(p.phoneNumber || '').toLowerCase();
        const loc = String(p.location || '').toLowerCase();
        const locAr = String(p.locationAr || '').toLowerCase();
        const locFr = String(p.locationFr || '').toLowerCase();
        return (
          fullName.includes(q) ||
          (lang === 'ar' && fullNameAr.includes(q)) ||
          email.includes(q) ||
          phone.includes(q) ||
          loc.includes(q) ||
          (lang === 'ar' && locAr.includes(q)) ||
          (lang === 'fr' && locFr.includes(q))
        );
      });
    }

    if (experienceLevel !== 'all') {
      arr = arr.filter((p) => {
        const years = typeof p.experienceYears === 'number' ? p.experienceYears : 0;
        if (experienceLevel === 'entry') return years < 2;
        if (experienceLevel === 'mid') return years >= 2 && years < 5;
        if (experienceLevel === 'senior') return years >= 5;
        return true;
      });
    }

    arr.sort((a, b) => {
      if (sortBy === 'experience') {
        const ay = typeof a.experienceYears === 'number' ? a.experienceYears : 0;
        const by = typeof b.experienceYears === 'number' ? b.experienceYears : 0;
        return by - ay;
      }
      const an = lang === 'ar' ? `${a.firstNameAr || a.firstName || ''} ${a.lastNameAr || a.lastName || ''}`.trim() : `${a.firstName || ''} ${a.lastName || ''}`.trim();
      const bn = lang === 'ar' ? `${b.firstNameAr || b.firstName || ''} ${b.lastNameAr || b.lastName || ''}`.trim() : `${b.firstName || ''} ${b.lastName || ''}`.trim();
      return an.localeCompare(bn);
    });

    return arr;
  }, [experienceLevel, i18n.language, items, search, sortBy]);

  const stats = useMemo(() => {
    const total = items.length;
    const experienced = items.filter((p) => (p.experienceYears || 0) >= 3).length;
    return { total, experienced };
  }, [items]);

  const resultsLabel = useMemo(() => {
    if (items.length === 0) return t('staff.talentPool.results.zero');
    if (filtered.length === items.length) return t('staff.talentPool.results.count', { count: filtered.length });
    return t('staff.talentPool.results.filteredOfTotal', { filtered: filtered.length, total: items.length });
  }, [filtered.length, items.length, t]);

  if (!isDoctor) {
    return (
      <View className="flex-1 bg-slate-50">
        <View className="px-5 pt-12">
          <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={() => router.back()}>
            <FontAwesome name={backIcon as any} size={18} color="#0F172A" />
          </Pressable>
          <Text className="mt-5 text-xl font-extrabold text-slate-900">{t('staff.talentPool.title')}</Text>
          <Text className="mt-2 text-sm font-semibold text-slate-600">{t('staff.onlyDoctors')}</Text>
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
            <Text className="text-xl font-extrabold text-slate-900">{t('staff.talentPool.title')}</Text>
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={load}>
              <FontAwesome name="refresh" size={18} color="#0F172A" />
            </Pressable>
          </View>

          <StaffSubTabs />

          <View className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
            <Text className="text-sm font-extrabold text-slate-900">{t('staff.talentPool.filters.title')}</Text>

            <View className="mt-3 flex-row items-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
              <FontAwesome name="search" size={14} color="#64748B" />
              <TextInput
                className="flex-1 text-base"
                placeholder={t('staff.talentPool.filters.searchPlaceholder')}
                value={search}
                onChangeText={setSearch}
                style={{ textAlign: isRTL ? 'right' : 'left' }}
              />
            </View>

            <View className="mt-3 flex-row gap-2" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
              <Pressable className={experienceLevel === 'all' ? 'flex-1 rounded-xl bg-indigo-600 px-3 py-3' : 'flex-1 rounded-xl bg-white border border-slate-200 px-3 py-3'} onPress={() => setExperienceLevel('all')}>
                <Text className={experienceLevel === 'all' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-slate-700'}>{t('staff.talentPool.filters.experience.all')}</Text>
              </Pressable>
              <Pressable className={experienceLevel === 'entry' ? 'flex-1 rounded-xl bg-indigo-600 px-3 py-3' : 'flex-1 rounded-xl bg-white border border-slate-200 px-3 py-3'} onPress={() => setExperienceLevel('entry')}>
                <Text className={experienceLevel === 'entry' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-slate-700'}>{t('staff.talentPool.filters.experience.entry')}</Text>
              </Pressable>
              <Pressable className={experienceLevel === 'mid' ? 'flex-1 rounded-xl bg-indigo-600 px-3 py-3' : 'flex-1 rounded-xl bg-white border border-slate-200 px-3 py-3'} onPress={() => setExperienceLevel('mid')}>
                <Text className={experienceLevel === 'mid' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-slate-700'}>{t('staff.talentPool.filters.experience.mid')}</Text>
              </Pressable>
              <Pressable className={experienceLevel === 'senior' ? 'flex-1 rounded-xl bg-indigo-600 px-3 py-3' : 'flex-1 rounded-xl bg-white border border-slate-200 px-3 py-3'} onPress={() => setExperienceLevel('senior')}>
                <Text className={experienceLevel === 'senior' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-slate-700'}>{t('staff.talentPool.filters.experience.senior')}</Text>
              </Pressable>
            </View>

            <View className="mt-3 flex-row gap-2" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
              <Pressable
                className={sortBy === 'name' ? 'flex-1 rounded-xl bg-indigo-600 px-3 py-3' : 'flex-1 rounded-xl bg-white border border-slate-200 px-3 py-3'}
                onPress={() => setSortBy('name')}
              >
                <Text className={sortBy === 'name' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-slate-700'}>{t('staff.talentPool.filters.sort.name')}</Text>
              </Pressable>
              <Pressable
                className={sortBy === 'experience' ? 'flex-1 rounded-xl bg-indigo-600 px-3 py-3' : 'flex-1 rounded-xl bg-white border border-slate-200 px-3 py-3'}
                onPress={() => setSortBy('experience')}
              >
                <Text className={sortBy === 'experience' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-slate-700'}>{t('staff.talentPool.filters.sort.experience')}</Text>
              </Pressable>
            </View>

            <Text className="mt-3 text-xs font-semibold text-slate-500">{resultsLabel}</Text>

            <View className="mt-4 flex-row items-center justify-between" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
              <View>
                <Text className="text-xl font-extrabold text-indigo-600">{stats.total}</Text>
                <Text className="text-xs font-semibold text-slate-500">{t('staff.talentPool.stats.total')}</Text>
              </View>
              <View>
                <Text className="text-xl font-extrabold text-amber-600">{stats.experienced}</Text>
                <Text className="text-xs font-semibold text-slate-500">{t('staff.talentPool.stats.experienced')}</Text>
              </View>
            </View>
          </View>

          {error ? (
            <View className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3">
              <Text className="font-semibold text-rose-700">{error}</Text>
            </View>
          ) : null}

          {loading ? (
            <View className="mt-6">
              <ActivityIndicator />
              <Text className="mt-2 text-center text-sm font-semibold text-slate-500">{t('staff.loading')}</Text>
            </View>
          ) : null}

          {!loading && filtered.length === 0 ? (
            <View className="mt-6 rounded-2xl border border-slate-200 bg-white px-4 py-6">
              <Text className="text-center text-sm font-semibold text-slate-600">{t('staff.talentPool.empty')}</Text>
            </View>
          ) : null}

          <View className="mt-6">
            {filtered.map((r) => {
              const name = formatName(r);
              const pic = String(r.profilePictureUrl || '').trim();
              const subtitle = [r.email, r.phoneNumber].filter(Boolean).join(' • ');
              const meta = formatLocation(r);
              const proposal = proposalByReceptionistId.get(String(r.receptionistId));
              const proposalStatus = String(proposal?.status || '').toLowerCase();
              const isPending = proposalStatus === 'sent';
              const isAccepted = proposalStatus === 'accepted';
              const isRejected = proposalStatus === 'rejected';
              const isWithdrawn = proposalStatus === 'withdrawn';
              const isHiring = hiringInFlight.has(String(r.receptionistId));
              const proposalId = String(proposal?.proposalId || '').trim();
              const isWithdrawing = proposalId ? withdrawInFlight.has(proposalId) : false;
              const proposalDate = proposal ? formatProposalDate(proposal) : '';

              const rejectedChipLabel = proposalDate
                ? t('staff.talentPool.chips.offerRejectedOn', { date: proposalDate, defaultValue: `Offer rejected • ${proposalDate}` })
                : t('staff.talentPool.chips.offerRejected', { defaultValue: 'Offer rejected' });
              const withdrawnChipLabel = proposalDate
                ? t('staff.talentPool.chips.offerCanceledOn', { date: proposalDate, defaultValue: `Offer canceled • ${proposalDate}` })
                : t('staff.talentPool.chips.offerCanceled', { defaultValue: 'Offer canceled' });

              return (
                <ReceptionistCard
                  key={r.receptionistId}
                  onPress={() => {
                    router.push({
                      pathname: '/(tabs)/staff-management/receptionist/[receptionistId]' as any,
                      params: { receptionistId: String(r.receptionistId) },
                    });
                  }}
                  data={{
                    name,
                    avatarUrl: pic || null,
                    subtitle: subtitle || null,
                    meta: meta ? meta : null,
                  }}
                  chips={[
                    { label: t('staff.talentPool.chips.available'), tone: 'success' },
                    ...(typeof r.experienceYears === 'number'
                      ? [{ label: t('staff.chips.years', { years: r.experienceYears.toFixed(1) }), tone: 'neutral' as const }]
                      : []),
                    ...(isPending ? [{ label: t('staff.talentPool.chips.offerSent'), tone: 'warning' as const }] : []),
                    ...(isAccepted ? [{ label: t('staff.talentPool.chips.hired', { defaultValue: 'Hired' }), tone: 'warning' as const }] : []),
                    ...(isRejected ? [{ label: rejectedChipLabel, tone: 'danger' as const }] : []),
                    ...(isWithdrawn ? [{ label: withdrawnChipLabel, tone: 'neutral' as const }] : []),
                  ]}
                  actions={[
                    {
                      label: isPending
                        ? t('staff.talentPool.actions.cancelOffer', { defaultValue: 'Cancel offer' })
                        : isAccepted
                          ? t('staff.talentPool.chips.hired', { defaultValue: 'Hired' })
                          : isRejected || isWithdrawn
                            ? t('staff.talentPool.actions.hireAgain', { defaultValue: 'Hire again' })
                            : t('staff.talentPool.actions.hire'),
                      tone: 'primary',
                      disabled: (isPending && (!proposalId || isWithdrawing)) || (isAccepted ? true : isHiring || loading),
                      onPress: () => {
                        if (isPending) {
                          if (!proposalId) return;
                          withdrawOffer(proposalId);
                          return;
                        }
                        if (isAccepted) {
                          return;
                        }
                        openHire(r);
                      },
                    },
                  ]}
                />
              );
            })}
          </View>
        </View>
      </ScrollView>

      <Modal transparent animationType="fade" visible={hireOpen} onRequestClose={() => setHireOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full max-w-xl rounded-2xl bg-white p-5">
            <Text className="text-lg font-extrabold text-slate-900">{t('staff.talentPool.hireModal.title')}</Text>
            <Text className="mt-2 text-sm font-semibold text-slate-600">{t('staff.talentPool.hireModal.subtitle')}</Text>

            <TextInput
              className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-base"
              placeholder={t('staff.talentPool.hireModal.messagePlaceholder')}
              value={hireMessage}
              onChangeText={setHireMessage}
              multiline
              style={{ minHeight: 90, textAlignVertical: 'top' as any, textAlign: isRTL ? 'right' : 'left' }}
            />

            <View className="mt-4 flex-row gap-3" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
              <Pressable
                className="flex-1 rounded-xl bg-white border border-slate-200 px-4 py-3"
                onPress={() => {
                  if (hireSaving) return;
                  setHireOpen(false);
                }}
              >
                <Text className="text-center font-extrabold text-slate-900">{t('common.cancel')}</Text>
              </Pressable>
              <Pressable className={hireSaving ? 'flex-1 rounded-xl bg-slate-300 px-4 py-3' : 'flex-1 rounded-xl bg-indigo-600 px-4 py-3'} onPress={confirmHire} disabled={hireSaving}>
                <Text className="text-center font-extrabold text-white">{hireSaving ? t('staff.talentPool.actions.sending') : t('staff.talentPool.actions.send')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

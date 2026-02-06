import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import { ActivityIndicator, I18nManager, Image, Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { staffService } from '../api/service';
import type { ReceptionistExperience, ReceptionistProfile } from '../types';

const formatDate = (value: string | null | undefined, language: string) => {
  const raw = String(value || '').trim();
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return raw;
  try {
    return d.toLocaleString(language || undefined, { year: 'numeric', month: 'short', day: '2-digit' });
  } catch {
    return raw;
  }
};

const sortExperiences = (arr: ReceptionistExperience[]) => {
  return [...arr].sort((a, b) => {
    const aStart = new Date(String(a.startDate || '')).getTime();
    const bStart = new Date(String(b.startDate || '')).getTime();
    if (!Number.isNaN(aStart) && !Number.isNaN(bStart)) return bStart - aStart;
    return String(b.startDate || '').localeCompare(String(a.startDate || ''));
  });
};

export default function ReceptionistResumeScreen() {
  const { receptionistId } = useLocalSearchParams<{ receptionistId?: string }>();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const backIcon = isRTL ? 'arrow-right' : 'arrow-left';

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState('');
  const [profile, setProfile] = React.useState<ReceptionistProfile | null>(null);

  const load = React.useCallback(async () => {
    const id = String(receptionistId || '').trim();
    if (!id) {
      setError(t('staff.resume.errors.missingReceptionistId', { defaultValue: 'Missing receptionistId' }));
      setLoading(false);
      setProfile(null);
      return;
    }

    setLoading(true);
    setError('');
    try {
      const data = await staffService.getReceptionistProfile(id);
      setProfile(data);
    } catch (e: any) {
      setProfile(null);
      setError(String(e?.message || t('staff.resume.errors.loadFailed', { defaultValue: 'Failed to load profile' })));
    } finally {
      setLoading(false);
    }
  }, [receptionistId, t]);

  React.useEffect(() => {
    load();
  }, [load]);

  const displayName = React.useMemo(() => {
    if (!profile) return '';
    const lang = String(i18n.language || '').toLowerCase();
    const f = lang === 'ar' ? String(profile.firstNameAr || profile.firstName || '').trim() : String(profile.firstName || '').trim();
    const l = lang === 'ar' ? String(profile.lastNameAr || profile.lastName || '').trim() : String(profile.lastName || '').trim();
    return `${f} ${l}`.trim();
  }, [i18n.language, profile]);

  const displayLocation = React.useMemo(() => {
    if (!profile) return '';
    const lang = String(i18n.language || '').toLowerCase();
    if (lang === 'ar') return String(profile.locationAr || profile.location || '').trim();
    if (lang === 'fr') return String(profile.locationFr || profile.location || '').trim();
    return String(profile.location || '').trim();
  }, [i18n.language, profile]);

  const displayBio = React.useMemo(() => {
    if (!profile) return '';
    const lang = String(i18n.language || '').toLowerCase();
    if (lang === 'ar') return String(profile.bioAr || profile.bio || '').trim();
    return String(profile.bio || '').trim();
  }, [i18n.language, profile]);

  const experiences = React.useMemo(() => {
    const raw = Array.isArray(profile?.experiences) ? profile!.experiences : [];
    return sortExperiences(raw);
  }, [profile]);

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
        <View className="px-5 pt-12">
          <View className="flex-row items-center justify-between" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={() => router.back()}>
              <FontAwesome name={backIcon as any} size={18} color="#0F172A" />
            </Pressable>
            <Text className="text-xl font-extrabold text-slate-900" numberOfLines={1}>
              {t('staff.resume.title', { defaultValue: 'Receptionist Profile' })}
            </Text>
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
            <View className="mt-8">
              <ActivityIndicator />
              <Text className="mt-2 text-center text-sm font-semibold text-slate-500">{t('staff.loading')}</Text>
            </View>
          ) : null}

          {!loading && profile ? (
            <View>
              <View className="mt-4 overflow-hidden rounded-3xl border border-slate-200 bg-white">
                <View className="bg-slate-100 px-4 py-4">
                  <View className="flex-row items-center gap-4" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
                    {profile.profilePictureUrl ? (
                      <Image source={{ uri: String(profile.profilePictureUrl) }} style={{ width: 68, height: 68, borderRadius: 22, backgroundColor: '#E5E7EB' }} />
                    ) : (
                      <View className="h-[68px] w-[68px] items-center justify-center rounded-3xl bg-white border border-slate-200">
                        <FontAwesome name="user" size={22} color="#0F172A" />
                      </View>
                    )}

                    <View className="flex-1 min-w-0" style={{ alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
                      <Text className="text-lg font-extrabold text-slate-900" numberOfLines={1} style={{ textAlign: isRTL ? 'right' : 'left' }}>
                        {displayName || t('staff.receptionistFallback')}
                      </Text>
                      <Text className="mt-1 text-xs font-semibold text-slate-600" numberOfLines={2} style={{ textAlign: isRTL ? 'right' : 'left' }}>
                        {[profile.email, profile.phoneNumber].filter(Boolean).join(' • ')}
                      </Text>
                      {displayLocation ? (
                        <Text className="mt-1 text-xs font-semibold text-slate-500" numberOfLines={2} style={{ textAlign: isRTL ? 'right' : 'left' }}>
                          {displayLocation}
                        </Text>
                      ) : null}
                    </View>
                  </View>
                </View>

                <View className="px-4 py-4">
                  <View className="flex-row flex-wrap items-center gap-2" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
                    <View className={profile.isActive ? 'rounded-full bg-emerald-50 px-3 py-1.5' : 'rounded-full bg-slate-100 px-3 py-1.5'}>
                      <Text className={profile.isActive ? 'text-xs font-bold text-emerald-700' : 'text-xs font-bold text-slate-700'}>
                        {profile.isActive ? t('staff.status.active') : t('staff.status.inactive')}
                      </Text>
                    </View>
                    {typeof profile.experienceYears === 'number' ? (
                      <View className="rounded-full bg-slate-100 px-3 py-1.5">
                        <Text className="text-xs font-bold text-slate-700">{t('staff.chips.years', { years: profile.experienceYears.toFixed(1) })}</Text>
                      </View>
                    ) : null}
                    {profile.assignedDoctorId ? (
                      <View className="rounded-full bg-amber-50 px-3 py-1.5">
                        <Text className="text-xs font-bold text-amber-900">{t('staff.resume.chips.assigned', { defaultValue: 'Assigned' })}</Text>
                      </View>
                    ) : (
                      <View className="rounded-full bg-indigo-50 px-3 py-1.5">
                        <Text className="text-xs font-bold text-indigo-700">{t('staff.talentPool.chips.available')}</Text>
                      </View>
                    )}
                  </View>

                  {displayBio ? (
                    <View className="mt-4">
                      <Text className="text-sm font-extrabold text-slate-900">{t('staff.resume.sections.about', { defaultValue: 'About' })}</Text>
                      <Text className="mt-2 text-sm font-semibold text-slate-600" style={{ textAlign: isRTL ? 'right' : 'left' }}>
                        {displayBio}
                      </Text>
                    </View>
                  ) : null}
                </View>
              </View>

              <View className="mt-4 overflow-hidden rounded-3xl border border-slate-200 bg-white">
                <View className="flex-row items-center gap-3 bg-slate-100 px-4 py-3" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
                  <View className="h-10 w-10 items-center justify-center rounded-2xl bg-white">
                    <FontAwesome name="briefcase" size={16} color="#4F46E5" />
                  </View>
                  <Text className="text-base font-extrabold text-slate-900">{t('staff.resume.sections.experience', { defaultValue: 'Work Experience' })}</Text>
                </View>

                <View className="px-4 py-4">
                  {experiences.length === 0 ? (
                    <View className="rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-4 py-4">
                      <Text className="text-sm font-semibold text-slate-600">{t('staff.resume.experience.empty', { defaultValue: 'No experience entries yet.' })}</Text>
                    </View>
                  ) : (
                    <View className="gap-3">
                      {experiences.map((exp) => {
                        const start = formatDate(exp.startDate, i18n.language);
                        const end = exp.endDate ? formatDate(exp.endDate, i18n.language) : t('staff.resume.experience.present', { defaultValue: 'Present' });
                        const dates = [start, end].filter(Boolean).join(' - ');
                        const loc = String(exp.location || '').trim();
                        const desc = String(exp.description || '').trim();

                        return (
                          <View key={String(exp.experienceId || `${exp.organizationName}-${exp.positionTitle}-${exp.startDate}`)} className="rounded-2xl border border-slate-200 bg-white px-4 py-4">
                            <View className="flex-row items-start justify-between" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
                              <View className="flex-1 min-w-0" style={{ alignItems: isRTL ? 'flex-end' : 'flex-start' }}>
                                <Text className="text-sm font-extrabold text-slate-900" numberOfLines={2} style={{ textAlign: isRTL ? 'right' : 'left' }}>
                                  {String(exp.organizationName || '').trim() || t('staff.resume.experience.unknownOrg', { defaultValue: 'Unknown Organization' })}
                                </Text>
                                <Text className="mt-1 text-xs font-semibold text-slate-600" numberOfLines={2} style={{ textAlign: isRTL ? 'right' : 'left' }}>
                                  {String(exp.positionTitle || '').trim() || t('staff.resume.experience.roleFallback', { defaultValue: 'Role' })}
                                </Text>
                              </View>

                              {dates ? (
                                <View className="rounded-full bg-slate-100 px-3 py-1.5">
                                  <Text className="text-xs font-bold text-slate-700">{dates}</Text>
                                </View>
                              ) : null}
                            </View>

                            {loc ? (
                              <Text className="mt-2 text-xs font-semibold text-slate-500" style={{ textAlign: isRTL ? 'right' : 'left' }}>
                                {loc}
                              </Text>
                            ) : null}

                            {desc ? (
                              <Text className="mt-3 text-sm font-semibold text-slate-600" style={{ textAlign: isRTL ? 'right' : 'left' }}>
                                {desc}
                              </Text>
                            ) : null}
                          </View>
                        );
                      })}
                    </View>
                  )}
                </View>
              </View>
            </View>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

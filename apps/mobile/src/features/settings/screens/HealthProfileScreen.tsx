import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/shared/auth';
import {
  CreateVaccinationInput,
  InsuranceProvider,
  settingsService,
  UpdateHealthProfileInput,
  UpdateVaccinationInput,
  UserHealthProfile,
  UserVaccination,
} from '@/features/settings';

const confirmDestructive = (params: {
  titleText: string;
  message?: string;
  cancelText: string;
  confirmText: string;
  onConfirm: () => void;
}) => {
  if (Platform.OS === 'web') {
    const confirmFn = (globalThis as any)?.confirm as ((msg: string) => boolean) | undefined;
    const msg = params.message ? `${params.titleText}\n\n${params.message}` : params.titleText;
    const ok = typeof confirmFn === 'function' ? confirmFn(msg) : false;
    if (ok) params.onConfirm();
    return;
  }
  Alert.alert(params.titleText, params.message, [
    { text: params.cancelText, style: 'cancel' },
    { text: params.confirmText, style: 'destructive', onPress: params.onConfirm },
  ]);
};

const toNumberOrNull = (raw: string) => {
  const s = String(raw || '').trim();
  if (!s) return null;
  const n = Number(s);
  if (Number.isNaN(n)) return null;
  return n;
};

const INSURANCE_CATEGORIES = ['amo', 'mutuelle', 'assurance'] as const;
type InsuranceCategory = (typeof INSURANCE_CATEGORIES)[number];

const normalizeInsuranceCategory = (raw: string): InsuranceCategory => {
  const value = String(raw || '').trim().toLowerCase();
  if (value === 'amo' || value === 'base' || value === 'assurance_maladie_obligatoire') return 'amo';
  if (value === 'mutuelle' || value === 'mutuelles' || value === 'complementaire' || value === 'complementary') return 'mutuelle';
  return 'assurance';
};

const categoryLabel = (category: string, t: (key: string, opts?: any) => string) => {
  const normalized = normalizeInsuranceCategory(category);
  switch (normalized) {
    case 'amo':
      return t('medical.healthProfile.insuranceCategories.amo', { defaultValue: 'AMO base' });
    case 'mutuelle':
      return t('medical.healthProfile.insuranceCategories.mutuelle', { defaultValue: 'Mutuelles' });
    case 'assurance':
    default:
      return t('medical.healthProfile.insuranceCategories.assurance', { defaultValue: 'Assurances' });
  }
};

export default function HealthProfileScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { user } = useAuth();

  const isWeb = Platform.OS === 'web';

  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [error, setError] = useState<string>('');
  const [success, setSuccess] = useState<string>('');

  const [profile, setProfile] = useState<UserHealthProfile | null>(null);
  const [vaccinations, setVaccinations] = useState<UserVaccination[]>([]);
  const [insuranceProviders, setInsuranceProviders] = useState<InsuranceProvider[]>([]);
  const [editMode, setEditMode] = useState(false);

  const [form, setForm] = useState({
    bloodGroup: '',
    heightCm: '',
    weightKg: '',
    allergies: [] as string[],
    chronicConditions: [] as string[],
    currentMedications: [] as string[],
    insuranceCodes: [] as string[],
    emergencyContactName: '',
    emergencyContactPhone: '',
    emergencyContactRelationship: '',
    smokingStatus: '',
    alcoholConsumption: '',
    exerciseFrequency: '',
    dietaryRestrictions: [] as string[],
    familyHistory: '',
    notes: '',
  });

  const [newItem, setNewItem] = useState({
    allergy: '',
    condition: '',
    medication: '',
    restriction: '',
  });

  const [vaccinationOpen, setVaccinationOpen] = useState(false);
  const [vaccinationSaving, setVaccinationSaving] = useState(false);
  const [currentVaccination, setCurrentVaccination] = useState<UserVaccination | null>(null);
  const [vaccinationForm, setVaccinationForm] = useState({
    vaccineName: '',
    vaccineType: '',
    dateAdministered: '',
    nextDoseDate: '',
    administeredBy: '',
    location: '',
    batchNumber: '',
    notes: '',
  });

  const userId = user?.userId || '';
  const userType = user?.userType || 'patient';

  const bmi = useMemo(() => {
    const h = toNumberOrNull(form.heightCm);
    const w = toNumberOrNull(form.weightKg);
    if (!h || !w) return '-';
    const hm = h / 100;
    if (!hm) return '-';
    const v = w / (hm * hm);
    if (!Number.isFinite(v)) return '-';
    return v.toFixed(1);
  }, [form.heightCm, form.weightKg]);

  const load = useCallback(async () => {
    if (!userId) return;
    setLoading(true);
    setError('');
    try {
      const [hp, vax, insuranceCatalog] = await Promise.all([
        settingsService.getHealthProfile({ userId, userType }),
        settingsService.getVaccinations({ userId, userType }),
        settingsService.getInsuranceProviders(),
      ]);
      setProfile(hp);
      setVaccinations(vax);
      setInsuranceProviders(Array.isArray(insuranceCatalog) ? (insuranceCatalog as InsuranceProvider[]) : []);

      setForm({
        bloodGroup: (hp.bloodGroup || '') as any,
        heightCm: hp.heightCm != null ? String(hp.heightCm) : '',
        weightKg: hp.weightKg != null ? String(hp.weightKg) : '',
        allergies: Array.isArray(hp.allergies) ? hp.allergies : [],
        chronicConditions: Array.isArray(hp.chronicConditions) ? hp.chronicConditions : [],
        currentMedications: Array.isArray(hp.currentMedications) ? hp.currentMedications : [],
        insuranceCodes: Array.isArray((hp as any).insuranceCodes) ? (hp as any).insuranceCodes : [],
        emergencyContactName: hp.emergencyContactName || '',
        emergencyContactPhone: hp.emergencyContactPhone || '',
        emergencyContactRelationship: hp.emergencyContactRelationship || '',
        smokingStatus: hp.smokingStatus || '',
        alcoholConsumption: hp.alcoholConsumption || '',
        exerciseFrequency: hp.exerciseFrequency || '',
        dietaryRestrictions: Array.isArray(hp.dietaryRestrictions) ? hp.dietaryRestrictions : [],
        familyHistory: hp.familyHistory || '',
        notes: hp.notes || '',
      });
    } catch (e: any) {
      setError(String(e?.message || t('chatbot.errorGeneric')));
    } finally {
      setLoading(false);
    }
  }, [t, userId, userType]);

  useEffect(() => {
    load();
  }, [load]);

  const addArrayItem = useCallback((field: 'allergies' | 'chronicConditions' | 'currentMedications' | 'dietaryRestrictions', raw: string) => {
    const value = String(raw || '').trim();
    if (!value) return;
    setForm((prev) => ({ ...prev, [field]: [...prev[field], value] }));
  }, []);

  const removeArrayItem = useCallback((field: 'allergies' | 'chronicConditions' | 'currentMedications' | 'dietaryRestrictions', idx: number) => {
    setForm((prev) => ({ ...prev, [field]: prev[field].filter((_, i) => i !== idx) }));
  }, []);

  const groupedInsuranceProviders = useMemo(() => {
    return INSURANCE_CATEGORIES.map((category) => ({
      category,
      providers: insuranceProviders
        .filter((p) => normalizeInsuranceCategory(p.category) === category)
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))),
    }));
  }, [insuranceProviders]);

  const toggleInsuranceCode = useCallback((code: string) => {
    setForm((prev) => {
      const next = new Set(prev.insuranceCodes);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return { ...prev, insuranceCodes: Array.from(next) };
    });
  }, []);

  const handleSaveProfile = useCallback(async () => {
    if (!userId) return;
    setSaving(true);
    setError('');
    setSuccess('');

    const updateData: UpdateHealthProfileInput = {
      bloodGroup: form.bloodGroup ? form.bloodGroup : null,
      heightCm: toNumberOrNull(form.heightCm),
      weightKg: toNumberOrNull(form.weightKg),
      allergies: form.allergies.length > 0 ? form.allergies : null,
      chronicConditions: form.chronicConditions.length > 0 ? form.chronicConditions : null,
      currentMedications: form.currentMedications.length > 0 ? form.currentMedications : null,
      insuranceCodes: form.insuranceCodes.length > 0 ? form.insuranceCodes : null,
      emergencyContactName: form.emergencyContactName ? form.emergencyContactName : null,
      emergencyContactPhone: form.emergencyContactPhone ? form.emergencyContactPhone : null,
      emergencyContactRelationship: form.emergencyContactRelationship ? form.emergencyContactRelationship : null,
      smokingStatus: form.smokingStatus ? form.smokingStatus : null,
      alcoholConsumption: form.alcoholConsumption ? form.alcoholConsumption : null,
      exerciseFrequency: form.exerciseFrequency ? form.exerciseFrequency : null,
      dietaryRestrictions: form.dietaryRestrictions.length > 0 ? form.dietaryRestrictions : null,
      familyHistory: form.familyHistory ? form.familyHistory : null,
      notes: form.notes ? form.notes : null,
    };

    try {
      const updated = await settingsService.updateHealthProfile({ userId, userType, input: updateData });
      setProfile(updated);
      setEditMode(false);
      setSuccess(t('medical.healthProfile.successUpdate'));
      setTimeout(() => setSuccess(''), 3000);
    } catch (e: any) {
      setError(String(e?.message || t('medical.healthProfile.errorUpdate')));
    } finally {
      setSaving(false);
    }
  }, [form, t, userId, userType]);

  const openVaccinationModal = useCallback(
    (v?: UserVaccination | null) => {
      const vv = v || null;
      setCurrentVaccination(vv);
      setVaccinationForm({
        vaccineName: vv?.vaccineName || '',
        vaccineType: vv?.vaccineType || '',
        dateAdministered: vv?.dateAdministered ? String(vv.dateAdministered).slice(0, 10) : '',
        nextDoseDate: vv?.nextDoseDate ? String(vv.nextDoseDate).slice(0, 10) : '',
        administeredBy: vv?.administeredBy || '',
        location: vv?.location || '',
        batchNumber: vv?.batchNumber || '',
        notes: vv?.notes || '',
      });
      setVaccinationOpen(true);
    },
    [setVaccinationOpen]
  );

  const handleSaveVaccination = useCallback(async () => {
    if (!userId) return;
    setVaccinationSaving(true);
    setError('');
    setSuccess('');

    try {
      if (currentVaccination) {
        const input: UpdateVaccinationInput = {
          vaccineName: vaccinationForm.vaccineName ? vaccinationForm.vaccineName : null,
          vaccineType: vaccinationForm.vaccineType ? vaccinationForm.vaccineType : null,
          dateAdministered: vaccinationForm.dateAdministered ? vaccinationForm.dateAdministered : null,
          nextDoseDate: vaccinationForm.nextDoseDate ? vaccinationForm.nextDoseDate : null,
          administeredBy: vaccinationForm.administeredBy ? vaccinationForm.administeredBy : null,
          location: vaccinationForm.location ? vaccinationForm.location : null,
          batchNumber: vaccinationForm.batchNumber ? vaccinationForm.batchNumber : null,
          notes: vaccinationForm.notes ? vaccinationForm.notes : null,
        };

        await settingsService.updateVaccination({
          userId,
          userType,
          vaccinationId: currentVaccination.vaccinationId,
          input,
        });
      } else {
        const input: CreateVaccinationInput = {
          vaccineName: String(vaccinationForm.vaccineName || '').trim(),
          vaccineType: vaccinationForm.vaccineType ? vaccinationForm.vaccineType : null,
          dateAdministered: vaccinationForm.dateAdministered ? vaccinationForm.dateAdministered : null,
          nextDoseDate: vaccinationForm.nextDoseDate ? vaccinationForm.nextDoseDate : null,
          administeredBy: vaccinationForm.administeredBy ? vaccinationForm.administeredBy : null,
          location: vaccinationForm.location ? vaccinationForm.location : null,
          batchNumber: vaccinationForm.batchNumber ? vaccinationForm.batchNumber : null,
          notes: vaccinationForm.notes ? vaccinationForm.notes : null,
        };

        if (!input.vaccineName) {
          throw new Error(t('medical.healthProfile.errorVaccination'));
        }

        await settingsService.createVaccination({ userId, userType, input });
      }

      const next = await settingsService.getVaccinations({ userId, userType });
      setVaccinations(next);

      setVaccinationOpen(false);
      setCurrentVaccination(null);
      setSuccess(t('medical.healthProfile.successVaccination'));
      setTimeout(() => setSuccess(''), 3000);
    } catch (e: any) {
      setError(String(e?.message || t('medical.healthProfile.errorVaccination')));
    } finally {
      setVaccinationSaving(false);
    }
  }, [currentVaccination, t, userId, userType, vaccinationForm]);

  const handleDeleteVaccination = useCallback(
    (vaccinationId: string) => {
      confirmDestructive({
        titleText: t('medical.healthProfile.delete'),
        message: t('medical.healthProfile.confirmDelete'),
        cancelText: t('common.cancel'),
        confirmText: t('common.delete'),
        onConfirm: async () => {
          try {
            await settingsService.deleteVaccination({ userId, userType, vaccinationId });
            const next = await settingsService.getVaccinations({ userId, userType });
            setVaccinations(next);
            setSuccess(t('medical.healthProfile.successVaccination'));
            setTimeout(() => setSuccess(''), 3000);
          } catch (e: any) {
            setError(String(e?.message || t('medical.healthProfile.errorVaccination')));
          }
        },
      });
    },
    [t, userId, userType]
  );

  return (
    <View className="flex-1 bg-hc-bg">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
        <View className={isWeb ? 'px-5 pt-10 w-full max-w-[900px] self-center' : 'px-5 pt-10'}>
          <View className="flex-row items-center">
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-hc-surface" onPress={() => router.back()}>
              <FontAwesome name="arrow-left" size={18} color="#1F2937" />
            </Pressable>

            <View className="flex-1 items-center">
              <Text className="text-xl font-extrabold text-hc-text">{t('medical.healthProfile.title')}</Text>
            </View>

            <Pressable
              className={editMode ? 'rounded-xl bg-hc-surface px-4 py-2' : 'rounded-xl bg-hc-primary px-4 py-2'}
              onPress={() => {
                if (editMode) {
                  setEditMode(false);
                  load();
                } else {
                  setEditMode(true);
                }
              }}
              disabled={saving}
            >
              <Text className={editMode ? 'font-bold text-hc-text' : 'font-bold text-white'}>
                {editMode ? t('medical.healthProfile.cancel') : t('medical.healthProfile.edit')}
              </Text>
            </Pressable>
          </View>

          <Text className="mt-3 text-base text-hc-muted">{t('medical.healthProfile.subtitle')}</Text>

          {error ? (
            <View className="mt-4 rounded-2xl border border-hc-border bg-hc-errorBg px-4 py-3">
              <Text className="font-semibold text-hc-error">{error}</Text>
            </View>
          ) : null}

          {success ? (
            <View className="mt-4 rounded-2xl border border-hc-border bg-hc-successBg px-4 py-3">
              <Text className="font-semibold text-hc-success">{success}</Text>
            </View>
          ) : null}

          {loading ? (
            <View className="mt-6 rounded-2xl border border-hc-border bg-white px-4 py-6">
              <Text className="text-center font-semibold text-hc-muted">{t('profile.loading')}</Text>
            </View>
          ) : null}

          {!loading && profile ? (
            <>
              <View className="mt-6 overflow-hidden rounded-2xl border border-hc-border bg-white">
                <View className="bg-hc-surface px-4 py-3">
                  <Text className="text-base font-extrabold text-hc-text">{t('medical.healthProfile.basicInfo')}</Text>
                </View>

                <View className="p-4">

                <Text className="mt-4 text-xs font-bold text-hc-muted">{t('medical.healthProfile.bloodGroup')}</Text>
                <TextInput
                  className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                  editable={editMode}
                  value={form.bloodGroup}
                  onChangeText={(v) => setForm((p) => ({ ...p, bloodGroup: v }))}
                  placeholder={t('medical.healthProfile.bloodGroup')}
                />

                <View className="mt-4 flex-row gap-3">
                  <View className="flex-1">
                    <Text className="text-xs font-bold text-hc-muted">{t('medical.healthProfile.height')}</Text>
                    <TextInput
                      className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                      keyboardType="numeric"
                      editable={editMode}
                      value={form.heightCm}
                      onChangeText={(v) => setForm((p) => ({ ...p, heightCm: v }))}
                    />
                  </View>
                  <View className="flex-1">
                    <Text className="text-xs font-bold text-hc-muted">{t('medical.healthProfile.weight')}</Text>
                    <TextInput
                      className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                      keyboardType="numeric"
                      editable={editMode}
                      value={form.weightKg}
                      onChangeText={(v) => setForm((p) => ({ ...p, weightKg: v }))}
                    />
                  </View>
                </View>

                <View className="mt-4 rounded-xl bg-hc-surface px-4 py-3">
                  <Text className="font-semibold text-hc-text">
                    {t('medical.healthProfile.bmi')}: <Text className="font-extrabold">{bmi}</Text>
                  </Text>
                </View>

                </View>
              </View>

              <View className="mt-5 overflow-hidden rounded-2xl border border-hc-border bg-white">
                <View className="bg-hc-surface px-4 py-3">
                  <Text className="text-base font-extrabold text-hc-text">{t('medical.healthProfile.insuranceCoverage', { defaultValue: 'Insurance coverage' })}</Text>
                </View>

                <View className="p-4">
                  {insuranceProviders.length === 0 ? (
                    <Text className="text-sm font-semibold text-hc-muted">
                      {t('medical.healthProfile.noInsuranceProviders', { defaultValue: 'No insurance providers are configured yet.' })}
                    </Text>
                  ) : (
                    <>
                      {editMode ? (
                        <Text className="text-xs font-semibold text-hc-muted">
                          {t('medical.healthProfile.insuranceHint', {
                            defaultValue: 'Select the AMO, mutuelle, and/or assurance providers you currently have.',
                          })}
                        </Text>
                      ) : null}

                      {groupedInsuranceProviders.map((group) => {
                        if (group.providers.length === 0) return null;
                        return (
                          <View key={group.category} className="mt-4">
                            <Text className="text-xs font-extrabold uppercase tracking-wide text-hc-muted">
                              {categoryLabel(group.category, t)}
                            </Text>
                            {editMode ? (
                              <View className="mt-2">
                                {group.providers.map((provider) => {
                                  const selected = form.insuranceCodes.includes(provider.code);
                                  return (
                                    <Pressable
                                      key={provider.code}
                                      className={
                                        selected
                                          ? 'mt-2 flex-row items-center justify-between rounded-xl border border-hc-primary bg-hc-surface px-4 py-3'
                                          : 'mt-2 flex-row items-center justify-between rounded-xl border border-hc-border bg-hc-bg px-4 py-3'
                                      }
                                      onPress={() => toggleInsuranceCode(provider.code)}
                                    >
                                      <Text className="flex-1 font-semibold text-hc-text">{String(provider.name || provider.code)}</Text>
                                      <View
                                        className={
                                          selected
                                            ? 'h-6 w-6 items-center justify-center rounded-lg bg-hc-primary'
                                            : 'h-6 w-6 items-center justify-center rounded-lg border border-hc-border bg-white'
                                        }
                                      >
                                        {selected ? <FontAwesome name="check" size={14} color="#ffffff" /> : null}
                                      </View>
                                    </Pressable>
                                  );
                                })}
                              </View>
                            ) : (
                              <View className="mt-2 flex-row flex-wrap gap-2">
                                {group.providers
                                  .filter((provider) => form.insuranceCodes.includes(provider.code))
                                  .map((provider) => (
                                    <View key={provider.code} className="rounded-full bg-hc-surface px-4 py-2">
                                      <Text className="text-xs font-extrabold text-hc-text">{String(provider.name || provider.code)}</Text>
                                    </View>
                                  ))}
                              </View>
                            )}
                          </View>
                        );
                      })}

                      {!editMode && form.insuranceCodes.length === 0 ? (
                        <Text className="mt-3 text-sm font-semibold text-hc-muted">
                          {t('medical.healthProfile.noInsuranceSelected', { defaultValue: 'No insurance coverage has been selected yet.' })}
                        </Text>
                      ) : null}
                    </>
                  )}
                </View>
              </View>

              <View className="mt-5 overflow-hidden rounded-2xl border border-hc-border bg-white">
                <View className="bg-hc-surface px-4 py-3">
                  <Text className="text-base font-extrabold text-hc-text">{t('medical.healthProfile.allergies')}</Text>
                </View>

                <View className="p-4">
                {form.allergies.length === 0 ? <Text className="mt-2 text-sm text-hc-muted">{t('medical.healthProfile.noAllergies')}</Text> : null}
                {form.allergies.map((x, idx) => (
                  <View key={`${x}-${idx}`} className="mt-2 flex-row items-center justify-between rounded-xl bg-hc-surface px-4 py-3">
                    <Text className="text-hc-text">{x}</Text>
                    {editMode ? (
                      <Pressable onPress={() => removeArrayItem('allergies', idx)}>
                        <FontAwesome name="trash" size={16} color="#EF4444" />
                      </Pressable>
                    ) : null}
                  </View>
                ))}

                {editMode ? (
                  <View className="mt-3 flex-row gap-3">
                    <TextInput
                      className="flex-1 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                      value={newItem.allergy}
                      onChangeText={(v) => setNewItem((p) => ({ ...p, allergy: v }))}
                      placeholder={t('medical.healthProfile.addAllergy')}
                    />
                    <Pressable
                      className="h-[48px] w-[48px] items-center justify-center rounded-xl bg-hc-primary"
                      onPress={() => {
                        addArrayItem('allergies', newItem.allergy);
                        setNewItem((p) => ({ ...p, allergy: '' }));
                      }}
                    >
                      <FontAwesome name="plus" size={16} color="#FFFFFF" />
                    </Pressable>
                  </View>
                ) : null}
                </View>
              </View>

              <View className="mt-5 overflow-hidden rounded-2xl border border-hc-border bg-white">
                <View className="bg-hc-surface px-4 py-3">
                  <Text className="text-base font-extrabold text-hc-text">{t('medical.healthProfile.chronicConditions')}</Text>
                </View>

                <View className="p-4">
                {form.chronicConditions.length === 0 ? <Text className="mt-2 text-sm text-hc-muted">{t('medical.healthProfile.noConditions')}</Text> : null}
                {form.chronicConditions.map((x, idx) => (
                  <View key={`${x}-${idx}`} className="mt-2 flex-row items-center justify-between rounded-xl bg-hc-surface px-4 py-3">
                    <Text className="text-hc-text">{x}</Text>
                    {editMode ? (
                      <Pressable onPress={() => removeArrayItem('chronicConditions', idx)}>
                        <FontAwesome name="trash" size={16} color="#EF4444" />
                      </Pressable>
                    ) : null}
                  </View>
                ))}

                {editMode ? (
                  <View className="mt-3 flex-row gap-3">
                    <TextInput
                      className="flex-1 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                      value={newItem.condition}
                      onChangeText={(v) => setNewItem((p) => ({ ...p, condition: v }))}
                      placeholder={t('medical.healthProfile.addCondition')}
                    />
                    <Pressable
                      className="h-[48px] w-[48px] items-center justify-center rounded-xl bg-hc-primary"
                      onPress={() => {
                        addArrayItem('chronicConditions', newItem.condition);
                        setNewItem((p) => ({ ...p, condition: '' }));
                      }}
                    >
                      <FontAwesome name="plus" size={16} color="#FFFFFF" />
                    </Pressable>
                  </View>
                ) : null}
                </View>
              </View>

              <View className="mt-5 overflow-hidden rounded-2xl border border-hc-border bg-white">
                <View className="bg-hc-surface px-4 py-3">
                  <Text className="text-base font-extrabold text-hc-text">{t('medical.healthProfile.currentMedications')}</Text>
                </View>

                <View className="p-4">
                {form.currentMedications.length === 0 ? <Text className="mt-2 text-sm text-hc-muted">{t('medical.healthProfile.noMedications')}</Text> : null}
                {form.currentMedications.map((x, idx) => (
                  <View key={`${x}-${idx}`} className="mt-2 flex-row items-center justify-between rounded-xl bg-hc-surface px-4 py-3">
                    <Text className="text-hc-text">{x}</Text>
                    {editMode ? (
                      <Pressable onPress={() => removeArrayItem('currentMedications', idx)}>
                        <FontAwesome name="trash" size={16} color="#EF4444" />
                      </Pressable>
                    ) : null}
                  </View>
                ))}

                {editMode ? (
                  <View className="mt-3 flex-row gap-3">
                    <TextInput
                      className="flex-1 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                      value={newItem.medication}
                      onChangeText={(v) => setNewItem((p) => ({ ...p, medication: v }))}
                      placeholder={t('medical.healthProfile.addMedication')}
                    />
                    <Pressable
                      className="h-[48px] w-[48px] items-center justify-center rounded-xl bg-hc-primary"
                      onPress={() => {
                        addArrayItem('currentMedications', newItem.medication);
                        setNewItem((p) => ({ ...p, medication: '' }));
                      }}
                    >
                      <FontAwesome name="plus" size={16} color="#FFFFFF" />
                    </Pressable>
                  </View>
                ) : null}
                </View>
              </View>

              <View className="mt-5 overflow-hidden rounded-2xl border border-hc-border bg-white">
                <View className="flex-row items-center justify-between bg-hc-surface px-4 py-3">
                  <Text className="text-base font-extrabold text-hc-text">{t('medical.healthProfile.vaccinations')}</Text>
                  <Pressable className="rounded-xl bg-hc-primary px-4 py-2" onPress={() => openVaccinationModal(null)}>
                    <Text className="font-bold text-white">{t('medical.healthProfile.addVaccination')}</Text>
                  </Pressable>
                </View>

                <View className="p-4">

                {vaccinations.length === 0 ? <Text className="mt-2 text-sm text-hc-muted">{t('medical.healthProfile.noVaccinations')}</Text> : null}

                {vaccinations.map((v) => (
                  <View key={v.vaccinationId} className="mt-3 rounded-2xl border border-hc-border bg-hc-bg p-4">
                    <View className="flex-row items-center justify-between">
                      <Text className="text-base font-extrabold text-hc-text">{v.vaccineName}</Text>
                      <View className="flex-row gap-3">
                        <Pressable onPress={() => openVaccinationModal(v)}>
                          <FontAwesome name="edit" size={16} color="#4F46E5" />
                        </Pressable>
                        <Pressable onPress={() => handleDeleteVaccination(v.vaccinationId)}>
                          <FontAwesome name="trash" size={16} color="#EF4444" />
                        </Pressable>
                      </View>
                    </View>
                    <Text className="mt-2 text-sm text-hc-muted">
                      {t('medical.healthProfile.dateAdministered')}: {v.dateAdministered ? String(v.dateAdministered).slice(0, 10) : '-'}
                    </Text>
                    <Text className="mt-1 text-sm text-hc-muted">
                      {t('medical.healthProfile.nextDoseDate')}: {v.nextDoseDate ? String(v.nextDoseDate).slice(0, 10) : '-'}
                    </Text>
                  </View>
                ))}
                </View>
              </View>

              {editMode ? (
                <Pressable className={saving ? 'mt-6 rounded-xl bg-hc-primarySoft px-4 py-4' : 'mt-6 rounded-xl bg-hc-primary px-4 py-4'} onPress={handleSaveProfile} disabled={saving}>
                  <Text className="text-center font-bold text-white">{saving ? t('profile.saving') : t('medical.healthProfile.save')}</Text>
                </Pressable>
              ) : null}
            </>
          ) : null}
        </View>
      </ScrollView>

      <Modal visible={vaccinationOpen} transparent animationType="slide" onRequestClose={() => setVaccinationOpen(false)}>
        <View className="flex-1 items-center justify-end bg-black/40">
          <View className="w-full rounded-t-3xl bg-white p-5">
            <View className="flex-row items-center justify-between">
              <Text className="text-lg font-extrabold text-hc-text">{currentVaccination ? t('medical.healthProfile.edit') : t('medical.healthProfile.addVaccination')}</Text>
              <Pressable onPress={() => setVaccinationOpen(false)}>
                <FontAwesome name="times" size={18} color="#6B7280" />
              </Pressable>
            </View>

            <Text className="mt-4 text-xs font-bold text-hc-muted">{t('medical.healthProfile.vaccineName')}</Text>
            <TextInput
              className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
              value={vaccinationForm.vaccineName}
              onChangeText={(v) => setVaccinationForm((p) => ({ ...p, vaccineName: v }))}
            />

            <Text className="mt-4 text-xs font-bold text-hc-muted">{t('medical.healthProfile.vaccineType')}</Text>
            <TextInput
              className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
              value={vaccinationForm.vaccineType}
              onChangeText={(v) => setVaccinationForm((p) => ({ ...p, vaccineType: v }))}
            />

            <View className="mt-4 flex-row gap-3">
              <View className="flex-1">
                <Text className="text-xs font-bold text-hc-muted">{t('medical.healthProfile.dateAdministered')}</Text>
                <TextInput
                  className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                  value={vaccinationForm.dateAdministered}
                  onChangeText={(v) => setVaccinationForm((p) => ({ ...p, dateAdministered: v }))}
                  placeholder={t('common.placeholders.dateYmd')}
                />
              </View>
              <View className="flex-1">
                <Text className="text-xs font-bold text-hc-muted">{t('medical.healthProfile.nextDoseDate')}</Text>
                <TextInput
                  className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                  value={vaccinationForm.nextDoseDate}
                  onChangeText={(v) => setVaccinationForm((p) => ({ ...p, nextDoseDate: v }))}
                  placeholder={t('common.placeholders.dateYmd')}
                />
              </View>
            </View>

            <Text className="mt-4 text-xs font-bold text-hc-muted">{t('medical.healthProfile.administeredBy')}</Text>
            <TextInput
              className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
              value={vaccinationForm.administeredBy}
              onChangeText={(v) => setVaccinationForm((p) => ({ ...p, administeredBy: v }))}
            />

            <Text className="mt-4 text-xs font-bold text-hc-muted">{t('medical.healthProfile.location')}</Text>
            <TextInput
              className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
              value={vaccinationForm.location}
              onChangeText={(v) => setVaccinationForm((p) => ({ ...p, location: v }))}
            />

            <Text className="mt-4 text-xs font-bold text-hc-muted">{t('medical.healthProfile.batchNumber')}</Text>
            <TextInput
              className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
              value={vaccinationForm.batchNumber}
              onChangeText={(v) => setVaccinationForm((p) => ({ ...p, batchNumber: v }))}
            />

            <Text className="mt-4 text-xs font-bold text-hc-muted">{t('medical.healthProfile.notes')}</Text>
            <TextInput
              className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
              multiline
              style={{ minHeight: 88 }}
              value={vaccinationForm.notes}
              onChangeText={(v) => setVaccinationForm((p) => ({ ...p, notes: v }))}
            />

            <Pressable className="mt-6 rounded-xl bg-hc-primary px-4 py-4" onPress={handleSaveVaccination} disabled={vaccinationSaving}>
              <Text className="text-center text-base font-bold text-white">{vaccinationSaving ? t('profile.saving') : t('medical.healthProfile.save')}</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

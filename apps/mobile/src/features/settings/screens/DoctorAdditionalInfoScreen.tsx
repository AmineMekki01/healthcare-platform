import React from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/shared/auth';
import {
  DoctorAdditionalInfo,
  DoctorAward,
  DoctorCertification,
  DoctorHospital,
  DoctorLanguage,
  DoctorOrganization,
  InsuranceProvider,
  settingsService,
} from '@/features/settings';

type FieldDef<T> = {
  name: keyof T;
  label: string;
  multiline?: boolean;
  keyboardType?: 'default' | 'numeric';
  options?: Array<string | { value: string; label: string }>;
};

const PROFICIENCY_CODES = ['basic', 'conversational', 'fluent', 'native'] as const;
type ProficiencyCode = (typeof PROFICIENCY_CODES)[number];

const normalizeProficiencyCode = (raw: string): ProficiencyCode => {
  const s = String(raw || '').trim();
  const lower = s.toLowerCase();
  if (lower === 'basic' || lower === 'conversational' || lower === 'fluent' || lower === 'native') return lower as ProficiencyCode;
  return 'basic';
};

const confirmDestructive = (params: {
  title: string;
  message?: string;
  cancelText: string;
  confirmText: string;
  onConfirm: () => void;
}) => {
  if (Platform.OS === 'web') {
    const confirmFn = (globalThis as any)?.confirm as ((msg: string) => boolean) | undefined;
    const msg = params.message ? `${params.title}\n\n${params.message}` : params.title;
    const ok = typeof confirmFn === 'function' ? confirmFn(msg) : false;
    if (ok) params.onConfirm();
    return;
  }
  Alert.alert(params.title, params.message, [
    { text: params.cancelText, style: 'cancel' },
    { text: params.confirmText, style: 'destructive', onPress: params.onConfirm },
  ]);
};

const toNumberOrZero = (raw: string) => {
  const s = String(raw || '').trim();
  if (!s) return 0;
  const n = Number(s);
  if (Number.isNaN(n)) return 0;
  return n;
};

const uniqStrings = (arr: string[]) => {
  const seen = new Set<string>();
  const out: string[] = [];
  arr.forEach((x) => {
    const v = String(x || '').trim();
    if (!v) return;
    if (seen.has(v)) return;
    seen.add(v);
    out.push(v);
  });
  return out;
};

const normalizeInsuranceProviderCode = (raw: string) => {
  const input = String(raw || '').trim().toUpperCase();
  if (!input) return '';

  let out = '';
  let prevUnderscore = false;
  for (const ch of input) {
    if ((ch >= 'A' && ch <= 'Z') || (ch >= '0' && ch <= '9')) {
      out += ch;
      prevUnderscore = false;
    } else if (!prevUnderscore) {
      out += '_';
      prevUnderscore = true;
    }
  }

  return out.replace(/^_+|_+$/g, '').slice(0, 80);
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
      return t('settings.doctorInfo.insuranceCategories.amo', { defaultValue: 'AMO base' });
    case 'mutuelle':
      return t('settings.doctorInfo.insuranceCategories.mutuelle', { defaultValue: 'Mutuelles' });
    case 'assurance':
    default:
      return t('settings.doctorInfo.insuranceCategories.assurance', { defaultValue: 'Assurances' });
  }
};

export default function DoctorAdditionalInfoScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { user } = useAuth();

  const isDoctor = user?.userType === 'doctor';
  const isWeb = Platform.OS === 'web';

  const doctorId = user?.userId || '';

  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);

  const [error, setError] = React.useState('');
  const [success, setSuccess] = React.useState('');

  const [providers, setProviders] = React.useState<InsuranceProvider[]>([]);
  const [insuranceModalOpen, setInsuranceModalOpen] = React.useState(false);
  const [insuranceCreating, setInsuranceCreating] = React.useState(false);
  const [insuranceFormError, setInsuranceFormError] = React.useState('');
  const [insuranceFormName, setInsuranceFormName] = React.useState('');
  const [insuranceFormCode, setInsuranceFormCode] = React.useState('');
  const [insuranceFormNameAr, setInsuranceFormNameAr] = React.useState('');
  const [insuranceFormNameFr, setInsuranceFormNameFr] = React.useState('');
  const [insuranceFormCategory, setInsuranceFormCategory] = React.useState<InsuranceCategory>('assurance');

  const [consultationFee, setConsultationFee] = React.useState('0');
  const [acceptedInsuranceCodes, setAcceptedInsuranceCodes] = React.useState<string[]>([]);

  const [hospitals, setHospitals] = React.useState<DoctorHospital[]>([]);
  const [organizations, setOrganizations] = React.useState<DoctorOrganization[]>([]);
  const [awards, setAwards] = React.useState<DoctorAward[]>([]);
  const [certifications, setCertifications] = React.useState<DoctorCertification[]>([]);
  const [languages, setLanguages] = React.useState<DoctorLanguage[]>([]);

  const [editorOpen, setEditorOpen] = React.useState(false);
  const [editorTitle, setEditorTitle] = React.useState('');
  const [editorFields, setEditorFields] = React.useState<FieldDef<any>[]>([]);
  const [editorValue, setEditorValue] = React.useState<any>({});
  const [editorOnSave, setEditorOnSave] = React.useState<((next: any) => void) | null>(null);

  const isArabic = String(i18n.language || '').toLowerCase().startsWith('ar');
  const isFrench = String(i18n.language || '').toLowerCase().startsWith('fr');

  const tEn = React.useMemo(() => i18n.getFixedT('en'), [i18n]);
  const tFr = React.useMemo(() => i18n.getFixedT('fr'), [i18n]);
  const tAr = React.useMemo(() => i18n.getFixedT('ar'), [i18n]);

  const pickLocalized = React.useCallback(
    (base: any, ar: any, fr: any) => {
      const b = String(base ?? '').trim();
      const a = String(ar ?? '').trim();
      const f = String(fr ?? '').trim();
      if (isArabic) return a || b || f;
      if (isFrench) return f || b || a;
      return b || f || a;
    },
    [isArabic, isFrench]
  );

  const openInsuranceProviderModal = React.useCallback(() => {
    setInsuranceFormError('');
    setInsuranceFormName('');
    setInsuranceFormCode('');
    setInsuranceFormNameAr('');
    setInsuranceFormNameFr('');
    setInsuranceFormCategory('assurance');
    setInsuranceModalOpen(true);
  }, []);

  const closeInsuranceProviderModal = React.useCallback(() => {
    if (insuranceCreating) return;
    setInsuranceModalOpen(false);
    setInsuranceFormError('');
  }, [insuranceCreating]);

  const proficiencyLabels = React.useCallback(
    (codeRaw: string) => {
      const code = normalizeProficiencyCode(codeRaw);
      return {
        code,
        en: tEn(`settings.doctorInfo.sections.languages.proficiency.${code}`),
        fr: tFr(`settings.doctorInfo.sections.languages.proficiency.${code}`),
        ar: tAr(`settings.doctorInfo.sections.languages.proficiency.${code}`),
        current: t(`settings.doctorInfo.sections.languages.proficiency.${code}`),
      };
    },
    [t, tAr, tEn, tFr]
  );

  const createInsuranceProvider = React.useCallback(async () => {
    if (!doctorId || !isDoctor) return;

    const name = String(insuranceFormName || '').trim();
    const code = normalizeInsuranceProviderCode(insuranceFormCode || insuranceFormName);
    if (!name || !code) {
      setInsuranceFormError(t('common.errors.invalidInput', { defaultValue: 'Please enter a provider name.' }));
      return;
    }

    setInsuranceCreating(true);
    setInsuranceFormError('');
    try {
      const created = await settingsService.createInsuranceProvider({
        code,
        name,
        nameAr: String(insuranceFormNameAr || '').trim() || undefined,
        nameFr: String(insuranceFormNameFr || '').trim() || undefined,
        category: insuranceFormCategory,
      });

      const nextAcceptedInsuranceCodes = uniqStrings([...acceptedInsuranceCodes, created.code]);

      setProviders((prev) => {
        const next = prev.filter((p) => p.code !== created.code);
        return [...next, created].sort((a, b) => String(a.name || '').localeCompare(String(b.name || '')));
      });
      setAcceptedInsuranceCodes(nextAcceptedInsuranceCodes);

      await settingsService.updateDoctorAdditionalInfo({
        doctorId,
        input: {
          consultationFee: toNumberOrZero(consultationFee),
          acceptedInsuranceCodes: nextAcceptedInsuranceCodes,
          hospitals,
          organizations,
          awards,
          certifications,
          languages: (Array.isArray(languages) ? languages : []).map((l) => {
            const labels = proficiencyLabels(l.proficiencyLevel);
            return {
              ...l,
              languageName: String(l.languageName || '').trim(),
              languageNameAr: String((l as any).languageNameAr || '').trim(),
              languageNameFr: String((l as any).languageNameFr || '').trim(),
              proficiencyLevel: labels.en,
              proficiencyLevelAr: labels.ar,
              proficiencyLevelFr: labels.fr,
            } as any;
          }),
        },
      });

      setSuccess(t('settings.doctorInfo.success.informationUpdated'));
      setTimeout(() => setSuccess(''), 3000);
      setInsuranceModalOpen(false);
    } catch (e: any) {
      setInsuranceFormError(String(e?.message || t('chatbot.errorGeneric')));
    } finally {
      setInsuranceCreating(false);
    }
  }, [
    acceptedInsuranceCodes,
    awards,
    certifications,
    consultationFee,
    doctorId,
    hospitals,
    insuranceFormCode,
    insuranceFormCategory,
    insuranceFormName,
    insuranceFormNameAr,
    insuranceFormNameFr,
    isDoctor,
    languages,
    organizations,
    proficiencyLabels,
    t,
  ]);

  const inferProficiencyCode = React.useCallback(
    (lvl: string | undefined, lvlAr: string | undefined, lvlFr: string | undefined): ProficiencyCode => {
      const candidates = [lvl, lvlAr, lvlFr].map((x) => String(x || '').trim()).filter(Boolean);
      for (const code of PROFICIENCY_CODES) {
        const en = String(tEn(`settings.doctorInfo.sections.languages.proficiency.${code}`) || '').trim();
        const fr = String(tFr(`settings.doctorInfo.sections.languages.proficiency.${code}`) || '').trim();
        const ar = String(tAr(`settings.doctorInfo.sections.languages.proficiency.${code}`) || '').trim();
        if (candidates.some((c) => c === code || c === en || c === fr || c === ar)) return code;
      }
      return 'basic';
    },
    [tAr, tEn, tFr]
  );

  const getProviderDisplayName = React.useCallback(
    (p: InsuranceProvider) => {
      if (!p) return '';
      if (isArabic) return p.nameAr || p.name || p.code;
      if (isFrench) return p.nameFr || p.name || p.code;
      return p.name || p.code;
    },
    [isArabic, isFrench]
  );

  const groupedProviders = React.useMemo(() => {
    const entries = INSURANCE_CATEGORIES.map((category) => ({
      category,
      providers: providers
        .filter((p) => normalizeInsuranceCategory(p.category) === category)
        .sort((a, b) => String(a.name || '').localeCompare(String(b.name || ''))),
    }));
    return entries;
  }, [providers]);

  const toggleInsuranceCode = React.useCallback((code: string) => {
    setAcceptedInsuranceCodes((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return Array.from(next);
    });
  }, []);

  const openEditor = React.useCallback(
    <T extends object>(params: {
      title: string;
      fields: FieldDef<T>[];
      initial: T;
      onSave: (next: T) => void;
    }) => {
      setEditorTitle(params.title);
      setEditorFields(params.fields as any);
      setEditorValue(params.initial as any);
      setEditorOnSave(() => params.onSave as any);
      setEditorOpen(true);
    },
    []
  );

  const closeEditor = React.useCallback(() => {
    setEditorOpen(false);
    setEditorTitle('');
    setEditorFields([]);
    setEditorValue({});
    setEditorOnSave(null);
  }, []);

  const load = React.useCallback(async () => {
    if (!doctorId || !isDoctor) return;
    setLoading(true);
    setError('');
    try {
      const [info, prov] = await Promise.all([
        settingsService.getDoctorAdditionalInfo(doctorId),
        settingsService.getInsuranceProviders(),
      ]);

      setProviders(Array.isArray(prov) ? prov : []);
      setConsultationFee(String(Number(info?.consultationFee || 0)));
      setAcceptedInsuranceCodes(Array.isArray(info?.acceptedInsuranceCodes) ? info.acceptedInsuranceCodes : []);

      setHospitals(Array.isArray(info?.hospitals) ? info.hospitals : []);
      setOrganizations(Array.isArray(info?.organizations) ? info.organizations : []);
      setAwards(Array.isArray(info?.awards) ? info.awards : []);
      setCertifications(Array.isArray(info?.certifications) ? info.certifications : []);
      setLanguages(
        (Array.isArray(info?.languages) ? info.languages : []).map((l: any) => ({
          ...l,
          proficiencyLevel: inferProficiencyCode(l?.proficiencyLevel, l?.proficiencyLevelAr, l?.proficiencyLevelFr),
        }))
      );
    } catch (e: any) {
      setError(String(e?.message || t('settings.doctorInfo.errors.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [doctorId, inferProficiencyCode, isDoctor, t]);

  React.useEffect(() => {
    load();
  }, [load]);

  const handleSave = React.useCallback(async () => {
    if (!doctorId || !isDoctor) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const languagesInput = (Array.isArray(languages) ? languages : []).map((l) => {
        const labels = proficiencyLabels(l.proficiencyLevel);
        return {
          ...l,
          languageName: String(l.languageName || '').trim(),
          languageNameAr: String((l as any).languageNameAr || '').trim(),
          languageNameFr: String((l as any).languageNameFr || '').trim(),
          proficiencyLevel: labels.en,
          proficiencyLevelAr: labels.ar,
          proficiencyLevelFr: labels.fr,
        };
      });

      const input: DoctorAdditionalInfo = {
        consultationFee: toNumberOrZero(consultationFee),
        acceptedInsuranceCodes: uniqStrings(acceptedInsuranceCodes),
        hospitals,
        organizations,
        awards,
        certifications,
        languages: languagesInput as any,
      };
      await settingsService.updateDoctorAdditionalInfo({ doctorId, input });
      setSuccess(t('settings.doctorInfo.success.informationUpdated'));
      setTimeout(() => setSuccess(''), 3000);
    } catch (e: any) {
      setError(String(e?.message || t('settings.doctorInfo.errors.updateFailed')));
    } finally {
      setSaving(false);
    }
  }, [acceptedInsuranceCodes, awards, certifications, consultationFee, doctorId, hospitals, isDoctor, languages, organizations, proficiencyLabels, t]);

  const sectionCard = (params: { title: string; children: React.ReactNode }) => {
    return (
      <View className="mt-5 overflow-hidden rounded-2xl border border-hc-border bg-white">
        <View className="bg-hc-surface px-4 py-3">
          <Text className="text-base font-extrabold text-hc-text">{params.title}</Text>
        </View>
        <View className="p-4">{params.children}</View>
      </View>
    );
  };

  const renderEditableList = <T extends { [k: string]: any }>(params: {
    title: string;
    emptyText: string;
    items: T[];
    setItems: React.Dispatch<React.SetStateAction<T[]>>;
    newItem: T;
    fields: FieldDef<T>[];
    itemTitle: (item: T) => string;
  }) => {
    return (
      <View className="mt-5 overflow-hidden rounded-2xl border border-hc-border bg-white">
        <View className="flex-row items-center justify-between bg-hc-surface px-4 py-3">
          <Text className="text-base font-extrabold text-hc-text">{params.title}</Text>
          <Pressable
            className="flex-row items-center gap-2 rounded-xl border border-hc-border bg-white px-3 py-2"
            onPress={() => {
              openEditor<T>({
                title: params.title,
                fields: params.fields,
                initial: params.newItem,
                onSave: (next) => params.setItems((prev) => [...prev, next]),
              });
            }}
          >
            <FontAwesome name="plus" size={14} color="#1F2937" />
            <Text className="font-bold text-hc-text">{t('settings.doctorInfo.buttons.add')}</Text>
          </Pressable>
        </View>

        <View className="p-4">
          {params.items.length === 0 ? <Text className="text-sm font-semibold text-hc-muted">{params.emptyText}</Text> : null}

          {params.items.map((item, idx) => {
            const title = params.itemTitle(item);
            return (
              <Pressable
                key={String((item as any)?.id || idx)}
                className="mt-3 flex-row items-center justify-between gap-3 rounded-xl border border-hc-border bg-white px-4 py-3"
                onPress={() => {
                  openEditor<T>({
                    title: params.title,
                    fields: params.fields,
                    initial: item,
                    onSave: (next) => {
                      params.setItems((prev) => prev.map((x, i) => (i === idx ? next : x)));
                    },
                  });
                }}
              >
                <Text className="flex-1 font-semibold text-hc-text">{title}</Text>
                <Pressable
                  className="h-9 w-9 items-center justify-center rounded-xl bg-hc-error"
                  onPress={() => {
                    confirmDestructive({
                      title: t('settings.doctorInfo.confirmDelete.title'),
                      message: t('settings.doctorInfo.confirmDelete.message'),
                      cancelText: t('settings.doctorInfo.buttons.cancel'),
                      confirmText: t('settings.doctorInfo.buttons.delete'),
                      onConfirm: () => params.setItems((prev) => prev.filter((_, i) => i !== idx)),
                    });
                  }}
                >
                  <FontAwesome name="trash" size={16} color="#ffffff" />
                </Pressable>
              </Pressable>
            );
          })}
        </View>
      </View>
    );
  };

  return (
    <View className="flex-1 bg-hc-bg">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
        <View className={isWeb ? 'px-5 pt-10 w-full max-w-[1100px] self-center' : 'px-5 pt-10'}>
          <View className="flex-row items-center justify-between">
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-hc-surface" onPress={() => router.back()}>
              <FontAwesome name="arrow-left" size={18} color="#1F2937" />
            </Pressable>
            <Text className="text-xl font-extrabold text-hc-text">{t('settings.doctorInfo.title')}</Text>
            <View className="h-10 w-10" />
          </View>

          <Text className="mt-3 text-base text-hc-muted">{t('settings.doctorInfo.subtitle')}</Text>

          {!isDoctor ? (
            <View className="mt-6 rounded-2xl border border-hc-border bg-white px-4 py-6">
              <Text className="text-center font-semibold text-hc-muted">{t('chatbot.errorGeneric')}</Text>
            </View>
          ) : (
            <>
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
              ) : (
                <>
                  <View className={isWeb ? 'flex-row gap-5' : ''}>
                    <View className={isWeb ? 'flex-1' : ''}>
                      {sectionCard({
                        title: t('settings.doctorInfo.sections.practice.title'),
                        children: (
                          <>
                            <Text className="text-xs font-bold text-hc-muted">{t('settings.doctorInfo.sections.practice.fields.consultationFee')}</Text>
                            <TextInput
                              className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                              keyboardType="numeric"
                              value={consultationFee}
                              onChangeText={setConsultationFee}
                              placeholder={t('common.placeholders.zero')}
                            />

                            <Text className="mt-4 text-xs font-bold text-hc-muted">{t('settings.doctorInfo.sections.practice.fields.acceptedInsurances')}</Text>
                            <Pressable className="mt-3 self-start rounded-xl bg-hc-primary px-4 py-2" onPress={openInsuranceProviderModal}>
                              <Text className="text-sm font-bold text-white">{t('settings.doctorInfo.buttons.addInsuranceProvider', { defaultValue: 'Add insurance provider' })}</Text>
                            </Pressable>
                            {providers.length === 0 ? (
                              <View className="mt-2 rounded-xl border border-dashed border-hc-border bg-hc-bg px-4 py-4">
                                <Text className="text-sm font-semibold text-hc-muted">
                                  {t('settings.doctorInfo.sections.practice.noProviders', { defaultValue: 'No insurance providers are available yet.' })}
                                </Text>
                                <Text className="mt-1 text-xs font-semibold text-hc-muted">
                                  {t('settings.doctorInfo.sections.practice.noProvidersHint', {
                                    defaultValue: 'Create one with the button above, then select it here.',
                                  })}
                                </Text>
                              </View>
                            ) : (
                              <View className="mt-2">
                                {groupedProviders.map((group) => {
                                  if (group.providers.length === 0) return null;
                                  return (
                                    <View key={group.category} className="mt-4">
                                      <Text className="text-xs font-extrabold uppercase tracking-wide text-hc-muted">
                                        {categoryLabel(group.category, t)}
                                      </Text>
                                      {group.providers.map((p) => {
                                        const checked = acceptedInsuranceCodes.includes(p.code);
                                        return (
                                          <Pressable
                                            key={p.code}
                                            className={
                                              checked
                                                ? 'mt-2 flex-row items-center justify-between rounded-xl border border-hc-primary bg-hc-surface px-4 py-3'
                                                : 'mt-2 flex-row items-center justify-between rounded-xl border border-hc-border bg-hc-bg px-4 py-3'
                                            }
                                            onPress={() => toggleInsuranceCode(p.code)}
                                          >
                                            <Text className="flex-1 font-semibold text-hc-text">{getProviderDisplayName(p)}</Text>
                                            <View
                                              className={
                                                checked
                                                  ? 'h-6 w-6 items-center justify-center rounded-lg bg-hc-primary'
                                                  : 'h-6 w-6 items-center justify-center rounded-lg border border-hc-border bg-white'
                                              }
                                            >
                                              {checked ? <FontAwesome name="check" size={14} color="#ffffff" /> : null}
                                            </View>
                                          </Pressable>
                                        );
                                      })}
                                    </View>
                                  );
                                })}
                              </View>
                            )}
                          </>
                        ),
                      })}
                    </View>

                    <View className={isWeb ? 'flex-1' : ''}>
                      {renderEditableList<DoctorHospital>({
                        title: t('settings.doctorInfo.sections.hospitals.title'),
                        emptyText: t('settings.doctorInfo.sections.hospitals.empty'),
                        items: hospitals,
                        setItems: setHospitals,
                        newItem: {
                          hospitalName: '',
                          hospitalNameAr: '',
                          hospitalNameFr: '',
                          position: '',
                          positionAr: '',
                          positionFr: '',
                          startDate: '',
                          endDate: '',
                          description: '',
                          descriptionAr: '',
                          descriptionFr: '',
                        },
                        fields: [
                          {
                            name: 'hospitalName',
                            label: t('settings.doctorInfo.sections.hospitals.fields.hospitalName'),
                          },
                          {
                            name: 'hospitalNameAr',
                            label: `${t('settings.doctorInfo.sections.hospitals.fields.hospitalName')} ${t('common.languageSuffix.arabic')}`,
                          },
                          {
                            name: 'hospitalNameFr',
                            label: `${t('settings.doctorInfo.sections.hospitals.fields.hospitalName')} ${t('common.languageSuffix.french')}`,
                          },
                          { name: 'position', label: t('settings.doctorInfo.sections.hospitals.fields.position') },
                          {
                            name: 'positionAr',
                            label: `${t('settings.doctorInfo.sections.hospitals.fields.position')} ${t('common.languageSuffix.arabic')}`,
                          },
                          {
                            name: 'positionFr',
                            label: `${t('settings.doctorInfo.sections.hospitals.fields.position')} ${t('common.languageSuffix.french')}`,
                          },
                          { name: 'startDate', label: t('settings.doctorInfo.sections.hospitals.fields.startDate') },
                          { name: 'endDate', label: t('settings.doctorInfo.sections.hospitals.fields.endDate') },
                          {
                            name: 'description',
                            label: t('settings.doctorInfo.sections.hospitals.fields.description'),
                            multiline: true,
                          },
                          {
                            name: 'descriptionAr',
                            label: `${t('settings.doctorInfo.sections.hospitals.fields.description')} ${t('common.languageSuffix.arabic')}`,
                            multiline: true,
                          },
                          {
                            name: 'descriptionFr',
                            label: `${t('settings.doctorInfo.sections.hospitals.fields.description')} ${t('common.languageSuffix.french')}`,
                            multiline: true,
                          },
                        ],
                        itemTitle: (x) => {
                          const name = pickLocalized((x as any).hospitalName, (x as any).hospitalNameAr, (x as any).hospitalNameFr);
                          const pos = pickLocalized((x as any).position, (x as any).positionAr, (x as any).positionFr);
                          return `${name || '-'}${pos ? ` • ${pos}` : ''}`;
                        },
                      })}

                      {renderEditableList<DoctorOrganization>({
                        title: t('settings.doctorInfo.sections.organizations.title'),
                        emptyText: t('settings.doctorInfo.sections.organizations.empty'),
                        items: organizations,
                        setItems: setOrganizations,
                        newItem: {
                          organizationName: '',
                          organizationNameAr: '',
                          organizationNameFr: '',
                          role: '',
                          roleAr: '',
                          roleFr: '',
                          startDate: '',
                          endDate: '',
                          description: '',
                          descriptionAr: '',
                          descriptionFr: '',
                        },
                        fields: [
                          {
                            name: 'organizationName',
                            label: t('settings.doctorInfo.sections.organizations.fields.organizationName'),
                          },
                          {
                            name: 'organizationNameAr',
                            label: `${t('settings.doctorInfo.sections.organizations.fields.organizationName')} ${t('common.languageSuffix.arabic')}`,
                          },
                          {
                            name: 'organizationNameFr',
                            label: `${t('settings.doctorInfo.sections.organizations.fields.organizationName')} ${t('common.languageSuffix.french')}`,
                          },
                          { name: 'role', label: t('settings.doctorInfo.sections.organizations.fields.role') },
                          { name: 'roleAr', label: `${t('settings.doctorInfo.sections.organizations.fields.role')} ${t('common.languageSuffix.arabic')}` },
                          { name: 'roleFr', label: `${t('settings.doctorInfo.sections.organizations.fields.role')} ${t('common.languageSuffix.french')}` },
                          { name: 'startDate', label: t('settings.doctorInfo.sections.organizations.fields.startDate') },
                          { name: 'endDate', label: t('settings.doctorInfo.sections.organizations.fields.endDate') },
                          {
                            name: 'description',
                            label: t('settings.doctorInfo.sections.organizations.fields.description'),
                            multiline: true,
                          },
                          {
                            name: 'descriptionAr',
                            label: `${t('settings.doctorInfo.sections.organizations.fields.description')} ${t('common.languageSuffix.arabic')}`,
                            multiline: true,
                          },
                          {
                            name: 'descriptionFr',
                            label: `${t('settings.doctorInfo.sections.organizations.fields.description')} ${t('common.languageSuffix.french')}`,
                            multiline: true,
                          },
                        ],
                        itemTitle: (x) => {
                          const name = pickLocalized((x as any).organizationName, (x as any).organizationNameAr, (x as any).organizationNameFr);
                          const role = pickLocalized((x as any).role, (x as any).roleAr, (x as any).roleFr);
                          return `${name || '-'}${role ? ` • ${role}` : ''}`;
                        },
                      })}

                      {renderEditableList<DoctorAward>({
                        title: t('settings.doctorInfo.sections.awards.title'),
                        emptyText: t('settings.doctorInfo.sections.awards.empty'),
                        items: awards,
                        setItems: setAwards,
                        newItem: {
                          awardName: '',
                          awardNameAr: '',
                          awardNameFr: '',
                          dateAwarded: '',
                          issuingOrganization: '',
                          issuingOrganizationAr: '',
                          issuingOrganizationFr: '',
                          description: '',
                          descriptionAr: '',
                          descriptionFr: '',
                        },
                        fields: [
                          { name: 'awardName', label: t('settings.doctorInfo.sections.awards.fields.awardName') },
                          {
                            name: 'awardNameAr',
                            label: `${t('settings.doctorInfo.sections.awards.fields.awardName')} ${t('common.languageSuffix.arabic')}`,
                          },
                          {
                            name: 'awardNameFr',
                            label: `${t('settings.doctorInfo.sections.awards.fields.awardName')} ${t('common.languageSuffix.french')}`,
                          },
                          { name: 'dateAwarded', label: t('settings.doctorInfo.sections.awards.fields.dateAwarded') },
                          {
                            name: 'issuingOrganization',
                            label: t('settings.doctorInfo.sections.awards.fields.issuingOrganization'),
                          },
                          {
                            name: 'issuingOrganizationAr',
                            label: `${t('settings.doctorInfo.sections.awards.fields.issuingOrganization')} ${t('common.languageSuffix.arabic')}`,
                          },
                          {
                            name: 'issuingOrganizationFr',
                            label: `${t('settings.doctorInfo.sections.awards.fields.issuingOrganization')} ${t('common.languageSuffix.french')}`,
                          },
                          { name: 'description', label: t('settings.doctorInfo.sections.awards.fields.description'), multiline: true },
                          {
                            name: 'descriptionAr',
                            label: `${t('settings.doctorInfo.sections.awards.fields.description')} ${t('common.languageSuffix.arabic')}`,
                            multiline: true,
                          },
                          {
                            name: 'descriptionFr',
                            label: `${t('settings.doctorInfo.sections.awards.fields.description')} ${t('common.languageSuffix.french')}`,
                            multiline: true,
                          },
                        ],
                        itemTitle: (x) => {
                          const name = pickLocalized((x as any).awardName, (x as any).awardNameAr, (x as any).awardNameFr);
                          const date = String((x as any).dateAwarded || '').trim();
                          return `${name || '-'}${date ? ` • ${date}` : ''}`;
                        },
                      })}

                      {renderEditableList<DoctorCertification>({
                        title: t('settings.doctorInfo.sections.certifications.title'),
                        emptyText: t('settings.doctorInfo.sections.certifications.empty'),
                        items: certifications,
                        setItems: setCertifications,
                        newItem: {
                          certificationName: '',
                          certificationNameAr: '',
                          certificationNameFr: '',
                          issuedBy: '',
                          issuedByAr: '',
                          issuedByFr: '',
                          issueDate: '',
                          expirationDate: '',
                          description: '',
                          descriptionAr: '',
                          descriptionFr: '',
                        },
                        fields: [
                          {
                            name: 'certificationName',
                            label: t('settings.doctorInfo.sections.certifications.fields.certificationName'),
                          },
                          {
                            name: 'certificationNameAr',
                            label: `${t('settings.doctorInfo.sections.certifications.fields.certificationName')} ${t('common.languageSuffix.arabic')}`,
                          },
                          {
                            name: 'certificationNameFr',
                            label: `${t('settings.doctorInfo.sections.certifications.fields.certificationName')} ${t('common.languageSuffix.french')}`,
                          },
                          { name: 'issuedBy', label: t('settings.doctorInfo.sections.certifications.fields.issuedBy') },
                          {
                            name: 'issuedByAr',
                            label: `${t('settings.doctorInfo.sections.certifications.fields.issuedBy')} ${t('common.languageSuffix.arabic')}`,
                          },
                          {
                            name: 'issuedByFr',
                            label: `${t('settings.doctorInfo.sections.certifications.fields.issuedBy')} ${t('common.languageSuffix.french')}`,
                          },
                          { name: 'issueDate', label: t('settings.doctorInfo.sections.certifications.fields.issueDate') },
                          {
                            name: 'expirationDate',
                            label: t('settings.doctorInfo.sections.certifications.fields.expirationDate'),
                          },
                          {
                            name: 'description',
                            label: t('settings.doctorInfo.sections.certifications.fields.description'),
                            multiline: true,
                          },
                          {
                            name: 'descriptionAr',
                            label: `${t('settings.doctorInfo.sections.certifications.fields.description')} ${t('common.languageSuffix.arabic')}`,
                            multiline: true,
                          },
                          {
                            name: 'descriptionFr',
                            label: `${t('settings.doctorInfo.sections.certifications.fields.description')} ${t('common.languageSuffix.french')}`,
                            multiline: true,
                          },
                        ],
                        itemTitle: (x) => {
                          const name = pickLocalized((x as any).certificationName, (x as any).certificationNameAr, (x as any).certificationNameFr);
                          const issuedBy = pickLocalized((x as any).issuedBy, (x as any).issuedByAr, (x as any).issuedByFr);
                          return `${name || '-'}${issuedBy ? ` • ${issuedBy}` : ''}`;
                        },
                      })}

                      {renderEditableList<DoctorLanguage>({
                        title: t('settings.doctorInfo.sections.languages.title'),
                        emptyText: t('settings.doctorInfo.sections.languages.empty'),
                        items: languages,
                        setItems: setLanguages,
                        newItem: {
                          languageName: '',
                          languageNameAr: '',
                          languageNameFr: '',
                          proficiencyLevel: 'basic',
                        },
                        fields: [
                          { name: 'languageName', label: t('settings.doctorInfo.sections.languages.fields.languageName') },
                          {
                            name: 'languageNameAr',
                            label: `${t('settings.doctorInfo.sections.languages.fields.languageName')} ${t('common.languageSuffix.arabic')}`,
                          },
                          {
                            name: 'languageNameFr',
                            label: `${t('settings.doctorInfo.sections.languages.fields.languageName')} ${t('common.languageSuffix.french')}`,
                          },
                          {
                            name: 'proficiencyLevel',
                            label: t('settings.doctorInfo.sections.languages.fields.proficiencyLevel'),
                            options: PROFICIENCY_CODES.map((code) => ({
                              value: code,
                              label: t(`settings.doctorInfo.sections.languages.proficiency.${code}`),
                            })),
                          },
                        ],
                        itemTitle: (x) => {
                          const name = pickLocalized((x as any).languageName, (x as any).languageNameAr, (x as any).languageNameFr);
                          const prof = proficiencyLabels((x as any).proficiencyLevel).current;
                          return `${name || '-'}${prof ? ` • ${prof}` : ''}`;
                        },
                      })}
                    </View>
                  </View>

                  <Pressable
                    className={saving ? 'mt-6 rounded-xl bg-hc-surface px-4 py-4' : 'mt-6 rounded-xl bg-hc-primary px-4 py-4'}
                    onPress={handleSave}
                    disabled={saving}
                  >
                    <Text className={saving ? 'text-center font-bold text-hc-text' : 'text-center font-bold text-white'}>
                      {saving ? t('profile.saving') : t('settings.doctorInfo.buttons.saveInformation')}
                    </Text>
                  </Pressable>
                </>
              )}
            </>
          )}
        </View>
      </ScrollView>

      <Modal visible={editorOpen} transparent animationType="fade" onRequestClose={closeEditor}>
        <View className="flex-1 items-center justify-center bg-black/40 px-5">
          <View className="w-full max-w-[520px] rounded-2xl bg-white p-5">
            <View className="flex-row items-center justify-between">
              <Text className="text-base font-extrabold text-hc-text">{editorTitle}</Text>
              <Pressable className="h-9 w-9 items-center justify-center rounded-xl bg-hc-surface" onPress={closeEditor}>
                <FontAwesome name="close" size={16} color="#6B7280" />
              </Pressable>
            </View>

            <ScrollView className="mt-4" style={{ maxHeight: 420 }}>
              {editorFields.map((f) => {
                const v = editorValue?.[f.name as any];
                const options = Array.isArray((f as any).options) ? ((f as any).options as Array<string | { value: string; label: string }>) : null;
                const textValue = v === null || v === undefined ? '' : String(v);

                if (options && options.length > 0) {
                  return (
                    <View key={String(f.name)} className="mt-3">
                      <Text className="text-xs font-bold text-hc-muted">{f.label}</Text>
                      <View className="mt-2">
                        {options.map((opt) => {
                          const optValue = typeof opt === 'string' ? opt : String(opt.value);
                          const optLabel = typeof opt === 'string' ? opt : String(opt.label);
                          const selected = String(textValue) === String(optValue);
                          return (
                            <Pressable
                              key={optValue}
                              className={
                                selected
                                  ? 'mt-2 flex-row items-center justify-between rounded-xl border border-hc-primary bg-hc-surface px-4 py-3'
                                  : 'mt-2 flex-row items-center justify-between rounded-xl border border-hc-border bg-hc-bg px-4 py-3'
                              }
                              onPress={() => setEditorValue((p: any) => ({ ...p, [f.name]: optValue }))}
                            >
                              <Text className="font-semibold text-hc-text">{optLabel}</Text>
                              {selected ? <FontAwesome name="check" size={14} color="#16A34A" /> : null}
                            </Pressable>
                          );
                        })}
                      </View>
                    </View>
                  );
                }

                return (
                  <View key={String(f.name)} className="mt-3">
                    <Text className="text-xs font-bold text-hc-muted">{f.label}</Text>
                    <TextInput
                      className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                      value={textValue}
                      multiline={Boolean(f.multiline)}
                      keyboardType={f.keyboardType}
                      onChangeText={(txt) => setEditorValue((p: any) => ({ ...p, [f.name]: txt }))}
                    />
                  </View>
                );
              })}
            </ScrollView>

            <View className="mt-5 flex-row gap-3">
              <Pressable className="flex-1 rounded-xl bg-hc-surface px-4 py-3" onPress={closeEditor}>
                <Text className="text-center font-bold text-hc-text">{t('settings.doctorInfo.buttons.cancel')}</Text>
              </Pressable>
              <Pressable
                className="flex-1 rounded-xl bg-hc-primary px-4 py-3"
                onPress={() => {
                  if (typeof editorOnSave === 'function') {
                    editorOnSave(editorValue);
                  }
                  closeEditor();
                }}
              >
                <Text className="text-center font-bold text-white">{t('settings.doctorInfo.buttons.save')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>

      <Modal visible={insuranceModalOpen} transparent animationType="fade" onRequestClose={closeInsuranceProviderModal}>
        <View className="flex-1 items-center justify-center bg-black/40 px-5">
          <View className="w-full max-w-[520px] rounded-2xl bg-white p-5">
            <View className="flex-row items-center justify-between">
              <Text className="text-base font-extrabold text-hc-text">
                {t('settings.doctorInfo.buttons.addInsuranceProvider', { defaultValue: 'Add insurance provider' })}
              </Text>
              <Pressable className="h-9 w-9 items-center justify-center rounded-xl bg-hc-surface" onPress={closeInsuranceProviderModal} disabled={insuranceCreating}>
                <FontAwesome name="close" size={16} color="#6B7280" />
              </Pressable>
            </View>

            {insuranceFormError ? (
              <View className="mt-4 rounded-2xl border border-hc-border bg-hc-errorBg px-4 py-3">
                <Text className="font-semibold text-hc-error">{insuranceFormError}</Text>
              </View>
            ) : null}

            <ScrollView className="mt-4" style={{ maxHeight: 420 }}>
              <Text className="text-xs font-bold text-hc-muted">
                {t('settings.doctorInfo.sections.practice.fields.insuranceProviderCategory', { defaultValue: 'Provider category' })}
              </Text>
              <View className="mt-2 flex-row flex-wrap gap-2">
                {INSURANCE_CATEGORIES.map((category) => {
                  const selected = insuranceFormCategory === category;
                  return (
                    <Pressable
                      key={category}
                      className={
                        selected
                          ? 'rounded-full border border-hc-primary bg-hc-primary px-4 py-2'
                          : 'rounded-full border border-hc-border bg-white px-4 py-2'
                      }
                      onPress={() => setInsuranceFormCategory(category)}
                    >
                      <Text className={selected ? 'font-bold text-white' : 'font-bold text-hc-text'}>{categoryLabel(category, t)}</Text>
                    </Pressable>
                  );
                })}
              </View>

              <View className="mt-3">
                <Text className="text-xs font-bold text-hc-muted">
                  {t('settings.doctorInfo.sections.practice.fields.insuranceProviderName', { defaultValue: 'Provider name' })}
                </Text>
                <TextInput
                  className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                  value={insuranceFormName}
                  onChangeText={(txt) => {
                    setInsuranceFormName(txt);
                    if (!insuranceFormCode.trim()) {
                      setInsuranceFormCode(normalizeInsuranceProviderCode(txt));
                    }
                  }}
                  placeholder={t('settings.doctorInfo.sections.practice.fields.insuranceProviderName', { defaultValue: 'Provider name' })}
                />
              </View>

              <View className="mt-3">
                <Text className="text-xs font-bold text-hc-muted">
                  {t('settings.doctorInfo.sections.practice.fields.insuranceProviderCode', { defaultValue: 'Provider code' })}
                </Text>
                <TextInput
                  className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                  value={insuranceFormCode}
                  onChangeText={(txt) => setInsuranceFormCode(normalizeInsuranceProviderCode(txt))}
                  placeholder={t('settings.doctorInfo.sections.practice.fields.insuranceProviderCode', { defaultValue: 'Provider code' })}
                  autoCapitalize="characters"
                />
              </View>

              <View className="mt-3">
                <Text className="text-xs font-bold text-hc-muted">
                  {t('settings.doctorInfo.sections.practice.fields.insuranceProviderNameAr', { defaultValue: 'Provider name (Arabic)' })}
                </Text>
                <TextInput
                  className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                  value={insuranceFormNameAr}
                  onChangeText={setInsuranceFormNameAr}
                  placeholder={t('settings.doctorInfo.sections.practice.fields.insuranceProviderNameAr', { defaultValue: 'Provider name (Arabic)' })}
                />
              </View>

              <View className="mt-3">
                <Text className="text-xs font-bold text-hc-muted">
                  {t('settings.doctorInfo.sections.practice.fields.insuranceProviderNameFr', { defaultValue: 'Provider name (French)' })}
                </Text>
                <TextInput
                  className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                  value={insuranceFormNameFr}
                  onChangeText={setInsuranceFormNameFr}
                  placeholder={t('settings.doctorInfo.sections.practice.fields.insuranceProviderNameFr', { defaultValue: 'Provider name (French)' })}
                />
              </View>
            </ScrollView>

            <View className="mt-5 flex-row gap-3">
              <Pressable className="flex-1 rounded-xl bg-hc-surface px-4 py-3" onPress={closeInsuranceProviderModal} disabled={insuranceCreating}>
                <Text className="text-center font-bold text-hc-text">{t('settings.doctorInfo.buttons.cancel')}</Text>
              </Pressable>
              <Pressable className={insuranceCreating ? 'flex-1 rounded-xl bg-hc-surface px-4 py-3' : 'flex-1 rounded-xl bg-hc-primary px-4 py-3'} onPress={createInsuranceProvider} disabled={insuranceCreating}>
                <Text className={insuranceCreating ? 'text-center font-bold text-hc-text' : 'text-center font-bold text-white'}>
                  {insuranceCreating ? t('profile.saving') : t('settings.doctorInfo.buttons.save', { defaultValue: 'Save' })}
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

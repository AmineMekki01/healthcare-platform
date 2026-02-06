import React from 'react';
import { Alert, Image, Platform, Pressable, ScrollView, Switch, Text, TextInput, View } from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/shared/auth';
import { profileService, useMyProfile, type ProfileUpdateInput } from '@/features/profile';

const showMessage = (title: string, message?: string) => {
  const g: any = globalThis as any;
  if (Platform.OS === 'web' && typeof g?.alert === 'function') {
    g.alert([title, message].filter(Boolean).join('\n'));
    return;
  }
  Alert.alert(title, message);
};

const getInitials = (firstName?: string, lastName?: string) => {
  const f = String(firstName || '').trim();
  const l = String(lastName || '').trim();
  return `${f.charAt(0)}${l.charAt(0)}`.toUpperCase() || '?';
};

export default function ProfileScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { user } = useAuth();

  const { profile, loading, error: profileError, refreshProfile, setProfile } = useMyProfile();

  const [saving, setSaving] = React.useState(false);
  const [editing, setEditing] = React.useState(false);

  const [form, setForm] = React.useState<ProfileUpdateInput>({});
  const [pickedPhoto, setPickedPhoto] = React.useState<any>(null);

  const [error, setError] = React.useState<string>('');
  const [success, setSuccess] = React.useState<string>('');

  const isDoctor = user?.userType === 'doctor';
  const isWeb = Platform.OS === 'web';
  const isArabic = String(i18n.language || '').toLowerCase().startsWith('ar');

  const latinFullName = React.useMemo(() => {
    const f = String(profile?.firstName || '').trim();
    const l = String(profile?.lastName || '').trim();
    return `${f} ${l}`.trim();
  }, [profile?.firstName, profile?.lastName]);

  const arabicFullName = React.useMemo(() => {
    const f = String(profile?.firstNameAr || '').trim();
    const l = String(profile?.lastNameAr || '').trim();
    return `${f} ${l}`.trim();
  }, [profile?.firstNameAr, profile?.lastNameAr]);

  const primaryFullName = isArabic ? (arabicFullName || latinFullName) : (latinFullName || arabicFullName);
  const secondaryFullName = isArabic ? latinFullName : arabicFullName;
  const shouldShowSecondary = Boolean(primaryFullName && secondaryFullName && primaryFullName !== secondaryFullName);

  const userTypeLabel = React.useMemo(() => {
    const raw = String(user?.userType || '').trim();
    if (!raw) return '';
    const key = `auth.${raw}`;
    const translated = t(key);
    return translated === key ? raw : translated;
  }, [t, user?.userType]);

  React.useEffect(() => {
    refreshProfile();
  }, [refreshProfile]);

  React.useEffect(() => {
    if (editing) return;
    if (!profile) return;

    setForm({
      firstName: profile.firstName || '',
      firstNameAr: profile.firstNameAr || '',
      lastName: profile.lastName || '',
      lastNameAr: profile.lastNameAr || '',
      email: profile.email || '',
      phoneNumber: profile.phoneNumber || '',
      clinicPhoneNumber: profile.doctorInfo?.clinicPhoneNumber || '',
      showClinicPhone: profile.doctorInfo?.showClinicPhone ?? true,
      bio: profile.bio || '',
      bioAr: profile.bioAr || '',
      bioFr: profile.bioFr || '',
      streetAddress: profile.streetAddress || '',
      streetAddressAr: profile.streetAddressAr || '',
      streetAddressFr: profile.streetAddressFr || '',
      cityName: profile.cityName || '',
      cityNameAr: profile.cityNameAr || '',
      cityNameFr: profile.cityNameFr || '',
      stateName: profile.stateName || '',
      stateNameAr: profile.stateNameAr || '',
      stateNameFr: profile.stateNameFr || '',
      zipCode: profile.zipCode || '',
      countryName: profile.countryName || '',
      countryNameAr: profile.countryNameAr || '',
      countryNameFr: profile.countryNameFr || '',
    });
    setPickedPhoto(null);
  }, [editing, profile]);

  const canEdit = !!profile && !saving;

  const handlePickPhoto = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({ type: ['image/*'], multiple: false, copyToCacheDirectory: true });
      if (result.canceled) return;
      const asset = (result.assets || [])[0];
      if (!asset) return;
      setPickedPhoto(asset);
    } catch {
      showMessage(t('profile.errors.photoTitle'), t('chatbot.errorGeneric'));
    }
  };

  const handleSave = async () => {
    if (!user?.userId || !user?.userType) return;

    setSaving(true);
    setError('');
    setSuccess('');

    try {
      const updated = await profileService.updateMyProfile({
        userId: user.userId,
        userType: user.userType,
        input: form,
        profilePhoto: pickedPhoto,
      });
      setProfile(updated);
      setEditing(false);
      setPickedPhoto(null);
      setSuccess(t('profile.saved'));
      showMessage(t('profile.saved'));
    } catch (e: any) {
      const msg = String(e?.message || t('chatbot.errorGeneric'));
      setError(msg);
      showMessage(t('profile.errors.saveTitle'), msg);
    } finally {
      setSaving(false);
    }
  };

  const resetEdits = () => {
    if (!profile) return;

    setForm({
      firstName: profile.firstName || '',
      firstNameAr: profile.firstNameAr || '',
      lastName: profile.lastName || '',
      lastNameAr: profile.lastNameAr || '',
      email: profile.email || '',
      phoneNumber: profile.phoneNumber || '',
      clinicPhoneNumber: profile.doctorInfo?.clinicPhoneNumber || '',
      showClinicPhone: profile.doctorInfo?.showClinicPhone ?? true,
      bio: profile.bio || '',
      bioAr: profile.bioAr || '',
      bioFr: profile.bioFr || '',
      streetAddress: profile.streetAddress || '',
      streetAddressAr: profile.streetAddressAr || '',
      streetAddressFr: profile.streetAddressFr || '',
      cityName: profile.cityName || '',
      cityNameAr: profile.cityNameAr || '',
      cityNameFr: profile.cityNameFr || '',
      stateName: profile.stateName || '',
      stateNameAr: profile.stateNameAr || '',
      stateNameFr: profile.stateNameFr || '',
      zipCode: profile.zipCode || '',
      countryName: profile.countryName || '',
      countryNameAr: profile.countryNameAr || '',
      countryNameFr: profile.countryNameFr || '',
    });
    setPickedPhoto(null);
  };

  const photoUri = pickedPhoto?.uri || profile?.profilePictureUrl || '';

  const errorMessage = error || profileError;

  return (
    <View className="flex-1 bg-hc-bg">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
        <View className="px-5 pt-10">
          <View className="flex-row items-center justify-between">
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-hc-surface" onPress={() => router.back()}>
              <FontAwesome name="arrow-left" size={18} color="#1F2937" />
            </Pressable>
            <Text className="text-xl font-extrabold text-hc-text">{t('profile.title')}</Text>
            <View className="h-10 w-10" />
          </View>
          <Text className="mt-2 text-base text-hc-muted">{t('profile.subtitle')}</Text>

          {errorMessage ? (
            <View className="mt-4 rounded-2xl border border-hc-border bg-hc-errorBg px-4 py-3">
              <Text className="font-semibold text-hc-error">{errorMessage}</Text>
            </View>
          ) : null}

          {success ? (
            <View className="mt-4 rounded-2xl border border-hc-border bg-hc-successBg px-4 py-3">
              <Text className="font-semibold text-hc-success">{success}</Text>
            </View>
          ) : null}

          <View className="mt-6 rounded-2xl border border-hc-border bg-white p-4">
            <View className="flex-row items-center justify-between">
              <View className="flex-row items-center gap-4">
                {photoUri ? (
                  <Image source={{ uri: photoUri }} style={{ width: 64, height: 64, borderRadius: 20 }} />
                ) : (
                  <View className="h-16 w-16 items-center justify-center rounded-2xl bg-hc-surface">
                    <Text className="text-xl font-extrabold text-hc-text">
                      {getInitials(profile?.firstName || profile?.firstNameAr, profile?.lastName || profile?.lastNameAr)}
                    </Text>
                  </View>
                )}

                <View>
                  <Text className="text-base font-extrabold text-hc-text">{primaryFullName || t('profile.unknown')}</Text>
                  {shouldShowSecondary ? (
                    <Text className="mt-1 text-sm font-semibold text-hc-muted">{secondaryFullName}</Text>
                  ) : null}
                  <Text className="mt-1 text-sm font-semibold text-hc-muted">{userTypeLabel}</Text>
                </View>
              </View>

              <Pressable
                className={editing ? 'rounded-xl bg-hc-surface px-4 py-3' : 'rounded-xl bg-hc-primary px-4 py-3'}
                onPress={() => {
                  if (!profile) return;
                  if (editing) {
                    resetEdits();
                  }
                  setEditing(!editing);
                }}
                disabled={!profile || saving}
              >
                <Text className={editing ? 'font-bold text-hc-text' : 'font-bold text-white'}>{editing ? t('profile.cancel') : t('profile.edit')}</Text>
              </Pressable>
            </View>

            {editing ? (
              <Pressable className="mt-4 rounded-xl bg-hc-surface px-4 py-3" onPress={handlePickPhoto} disabled={saving}>
                <Text className="text-center font-bold text-hc-text">{t('profile.changePhoto')}</Text>
              </Pressable>
            ) : null}
          </View>

          <View className="mt-6">
            {loading ? (
              <View className="rounded-2xl border border-hc-border bg-white px-4 py-6">
                <Text className="text-center font-semibold text-hc-muted">{t('profile.loading')}</Text>
              </View>
            ) : null}

            {!loading && profile ? (
              <>
                <View className="overflow-hidden rounded-2xl border border-hc-border bg-white">
                  <View className="bg-hc-surface px-4 py-3">
                    <Text className="text-base font-extrabold text-hc-text">{t('profile.sections.personal')}</Text>
                  </View>

                  <View className="p-4">
                    <View className={isWeb ? 'flex-row gap-3' : ''}>
                      <View className={isWeb ? 'flex-1' : ''}>
                        <Text className="mt-1 text-xs font-bold text-hc-muted">{t('profile.fields.firstName')}</Text>
                        <TextInput
                          className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                          editable={editing && canEdit}
                          value={form.firstName || ''}
                          onChangeText={(v) => setForm((p) => ({ ...p, firstName: v }))}
                        />
                      </View>

                      <View className={isWeb ? 'flex-1' : ''}>
                        <Text className={isWeb ? 'mt-1 text-xs font-bold text-hc-muted' : 'mt-4 text-xs font-bold text-hc-muted'}>
                          {t('profile.fields.lastName')}
                        </Text>
                        <TextInput
                          className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                          editable={editing && canEdit}
                          value={form.lastName || ''}
                          onChangeText={(v) => setForm((p) => ({ ...p, lastName: v }))}
                        />
                      </View>

                      <View className={isWeb ? 'flex-1' : ''}>
                        <Text className={isWeb ? 'mt-1 text-xs font-bold text-hc-muted' : 'mt-4 text-xs font-bold text-hc-muted'}>
                          {t('profile.fields.email')}
                        </Text>
                        <TextInput
                          className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                          autoCapitalize="none"
                          editable={editing && canEdit}
                          value={form.email || ''}
                          onChangeText={(v) => setForm((p) => ({ ...p, email: v }))}
                        />
                      </View>
                    </View>

                    <View className={isWeb ? 'mt-4 flex-row gap-3' : ''}>
                      <View className={isWeb ? 'flex-1' : ''}>
                        <Text className={isWeb ? 'mt-1 text-xs font-bold text-hc-muted' : 'mt-4 text-xs font-bold text-hc-muted'}>
                          {t('profile.fields.firstNameAr')}
                        </Text>
                        <TextInput
                          className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                          editable={editing && canEdit}
                          value={form.firstNameAr || ''}
                          onChangeText={(v) => setForm((p) => ({ ...p, firstNameAr: v }))}
                        />
                      </View>

                      <View className={isWeb ? 'flex-1' : ''}>
                        <Text className={isWeb ? 'mt-1 text-xs font-bold text-hc-muted' : 'mt-4 text-xs font-bold text-hc-muted'}>
                          {t('profile.fields.lastNameAr')}
                        </Text>
                        <TextInput
                          className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                          editable={editing && canEdit}
                          value={form.lastNameAr || ''}
                          onChangeText={(v) => setForm((p) => ({ ...p, lastNameAr: v }))}
                        />
                      </View>
                    </View>

                    <View className={isWeb ? 'mt-4 flex-row gap-3' : ''}>
                      <View className={isWeb ? 'flex-1' : ''}>
                        <Text className={isWeb ? 'mt-1 text-xs font-bold text-hc-muted' : 'mt-4 text-xs font-bold text-hc-muted'}>
                          {t('profile.fields.phone')}
                        </Text>
                        <TextInput
                          className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                          autoCapitalize="none"
                          editable={editing && canEdit}
                          value={form.phoneNumber || ''}
                          onChangeText={(v) => setForm((p) => ({ ...p, phoneNumber: v }))}
                        />
                      </View>

                      {isDoctor ? (
                        <>
                          <View className={isWeb ? 'flex-1' : ''}>
                            <Text className={isWeb ? 'mt-1 text-xs font-bold text-hc-muted' : 'mt-4 text-xs font-bold text-hc-muted'}>
                              {t('profile.fields.clinicPhone')}
                            </Text>
                            <TextInput
                              className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                              autoCapitalize="none"
                              editable={editing && canEdit}
                              value={form.clinicPhoneNumber || ''}
                              onChangeText={(v) => setForm((p) => ({ ...p, clinicPhoneNumber: v }))}
                            />
                          </View>

                          <View className={isWeb ? 'flex-1' : ''}>
                            <Text className={isWeb ? 'mt-1 text-xs font-bold text-hc-muted' : 'mt-4 text-xs font-bold text-hc-muted'}>
                              {t('profile.fields.showClinicPhone')}
                            </Text>
                            <View className="mt-2 flex-row items-center justify-between rounded-xl border border-hc-border bg-hc-bg px-4 py-3">
                              <Text className="font-semibold text-hc-text">{form.showClinicPhone ? t('common.on') : t('common.off')}</Text>
                              <Switch
                                value={!!form.showClinicPhone}
                                onValueChange={(v) => setForm((p) => ({ ...p, showClinicPhone: v }))}
                                disabled={!editing || !canEdit}
                              />
                            </View>
                          </View>
                        </>
                      ) : null}
                    </View>

                    <Text className="mt-4 text-xs font-bold text-hc-muted">{t('profile.fields.bio')}</Text>
                    <TextInput
                      className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                      editable={editing && canEdit}
                      multiline
                      style={{ minHeight: 96 }}
                      value={form.bio || ''}
                      onChangeText={(v) => setForm((p) => ({ ...p, bio: v }))}
                    />

                    <Text className="mt-4 text-xs font-bold text-hc-muted">
                      {t('profile.fields.bio')} {t('common.languageSuffix.arabic')}
                    </Text>
                    <TextInput
                      className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                      editable={editing && canEdit}
                      multiline
                      style={{ minHeight: 96 }}
                      value={form.bioAr || ''}
                      onChangeText={(v) => setForm((p) => ({ ...p, bioAr: v }))}
                    />

                    <Text className="mt-4 text-xs font-bold text-hc-muted">
                      {t('profile.fields.bio')} {t('common.languageSuffix.french')}
                    </Text>
                    <TextInput
                      className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                      editable={editing && canEdit}
                      multiline
                      style={{ minHeight: 96 }}
                      value={form.bioFr || ''}
                      onChangeText={(v) => setForm((p) => ({ ...p, bioFr: v }))}
                    />
                  </View>
                </View>

                <View className="mt-5 overflow-hidden rounded-2xl border border-hc-border bg-white">
                  <View className="bg-hc-surface px-4 py-3">
                    <Text className="text-base font-extrabold text-hc-text">{t('profile.sections.address')}</Text>
                  </View>

                  <View className="p-4">
                    <Text className="mt-1 text-xs font-bold text-hc-muted">{t('profile.fields.street')}</Text>
                    <TextInput
                      className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                      editable={editing && canEdit}
                      value={form.streetAddress || ''}
                      onChangeText={(v) => setForm((p) => ({ ...p, streetAddress: v }))}
                    />

                    <Text className="mt-4 text-xs font-bold text-hc-muted">
                      {t('profile.fields.street')} {t('common.languageSuffix.arabic')}
                    </Text>
                    <TextInput
                      className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                      editable={editing && canEdit}
                      value={form.streetAddressAr || ''}
                      onChangeText={(v) => setForm((p) => ({ ...p, streetAddressAr: v }))}
                    />

                    <Text className="mt-4 text-xs font-bold text-hc-muted">
                      {t('profile.fields.street')} {t('common.languageSuffix.french')}
                    </Text>
                    <TextInput
                      className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                      editable={editing && canEdit}
                      value={form.streetAddressFr || ''}
                      onChangeText={(v) => setForm((p) => ({ ...p, streetAddressFr: v }))}
                    />

                    <View className={isWeb ? 'mt-4 flex-row gap-3' : ''}>
                      <View className={isWeb ? 'flex-1' : ''}>
                        <Text className={isWeb ? 'mt-1 text-xs font-bold text-hc-muted' : 'mt-4 text-xs font-bold text-hc-muted'}>
                          {t('profile.fields.city')}
                        </Text>
                        <TextInput
                          className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                          editable={editing && canEdit}
                          value={form.cityName || ''}
                          onChangeText={(v) => setForm((p) => ({ ...p, cityName: v }))}
                        />
                      </View>

                      <View className={isWeb ? 'flex-1' : ''}>
                        <Text className={isWeb ? 'mt-1 text-xs font-bold text-hc-muted' : 'mt-4 text-xs font-bold text-hc-muted'}>
                          {t('profile.fields.city')} {t('common.languageSuffix.arabic')}
                        </Text>
                        <TextInput
                          className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                          editable={editing && canEdit}
                          value={form.cityNameAr || ''}
                          onChangeText={(v) => setForm((p) => ({ ...p, cityNameAr: v }))}
                        />
                      </View>

                      <View className={isWeb ? 'flex-1' : ''}>
                        <Text className={isWeb ? 'mt-1 text-xs font-bold text-hc-muted' : 'mt-4 text-xs font-bold text-hc-muted'}>
                          {t('profile.fields.city')} {t('common.languageSuffix.french')}
                        </Text>
                        <TextInput
                          className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                          editable={editing && canEdit}
                          value={form.cityNameFr || ''}
                          onChangeText={(v) => setForm((p) => ({ ...p, cityNameFr: v }))}
                        />
                      </View>
                    </View>

                    <View className={isWeb ? 'mt-4 flex-row gap-3' : ''}>
                      <View className={isWeb ? 'flex-1' : ''}>
                        <Text className={isWeb ? 'mt-1 text-xs font-bold text-hc-muted' : 'mt-4 text-xs font-bold text-hc-muted'}>
                          {t('profile.fields.state')}
                        </Text>
                        <TextInput
                          className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                          editable={editing && canEdit}
                          value={form.stateName || ''}
                          onChangeText={(v) => setForm((p) => ({ ...p, stateName: v }))}
                        />
                      </View>

                      <View className={isWeb ? 'flex-1' : ''}>
                        <Text className={isWeb ? 'mt-1 text-xs font-bold text-hc-muted' : 'mt-4 text-xs font-bold text-hc-muted'}>
                          {t('profile.fields.state')} {t('common.languageSuffix.arabic')}
                        </Text>
                        <TextInput
                          className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                          editable={editing && canEdit}
                          value={form.stateNameAr || ''}
                          onChangeText={(v) => setForm((p) => ({ ...p, stateNameAr: v }))}
                        />
                      </View>

                      <View className={isWeb ? 'flex-1' : ''}>
                        <Text className={isWeb ? 'mt-1 text-xs font-bold text-hc-muted' : 'mt-4 text-xs font-bold text-hc-muted'}>
                          {t('profile.fields.state')} {t('common.languageSuffix.french')}
                        </Text>
                        <TextInput
                          className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                          editable={editing && canEdit}
                          value={form.stateNameFr || ''}
                          onChangeText={(v) => setForm((p) => ({ ...p, stateNameFr: v }))}
                        />
                      </View>
                    </View>

                    <View className={isWeb ? 'mt-4 flex-row gap-3' : ''}>
                      <View className={isWeb ? 'flex-1' : ''}>
                        <Text className={isWeb ? 'mt-1 text-xs font-bold text-hc-muted' : 'mt-4 text-xs font-bold text-hc-muted'}>
                          {t('profile.fields.zip')}
                        </Text>
                        <TextInput
                          className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                          editable={editing && canEdit}
                          value={form.zipCode || ''}
                          onChangeText={(v) => setForm((p) => ({ ...p, zipCode: v }))}
                        />
                      </View>

                      <View className={isWeb ? 'flex-1' : ''}>
                        <Text className={isWeb ? 'mt-1 text-xs font-bold text-hc-muted' : 'mt-4 text-xs font-bold text-hc-muted'}>
                          {t('profile.fields.country')}
                        </Text>
                        <TextInput
                          className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                          editable={editing && canEdit}
                          value={form.countryName || ''}
                          onChangeText={(v) => setForm((p) => ({ ...p, countryName: v }))}
                        />
                      </View>

                      <View className={isWeb ? 'flex-1' : ''}>
                        <Text className={isWeb ? 'mt-1 text-xs font-bold text-hc-muted' : 'mt-4 text-xs font-bold text-hc-muted'}>
                          {t('profile.fields.country')} {t('common.languageSuffix.arabic')}
                        </Text>
                        <TextInput
                          className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                          editable={editing && canEdit}
                          value={form.countryNameAr || ''}
                          onChangeText={(v) => setForm((p) => ({ ...p, countryNameAr: v }))}
                        />
                      </View>
                    </View>

                    <View className={isWeb ? 'mt-4 flex-row gap-3' : ''}>
                      <View className={isWeb ? 'flex-1' : ''}>
                        <Text className={isWeb ? 'mt-1 text-xs font-bold text-hc-muted' : 'mt-4 text-xs font-bold text-hc-muted'}>
                          {t('profile.fields.country')} {t('common.languageSuffix.french')}
                        </Text>
                        <TextInput
                          className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                          editable={editing && canEdit}
                          value={form.countryNameFr || ''}
                          onChangeText={(v) => setForm((p) => ({ ...p, countryNameFr: v }))}
                        />
                      </View>

                      {isWeb ? <View className="flex-1" /> : null}
                    </View>
                  </View>
                </View>

                {editing ? (
                  <Pressable
                    className={saving ? 'mt-6 rounded-xl bg-hc-primarySoft px-4 py-4' : 'mt-6 rounded-xl bg-hc-primary px-4 py-4'}
                    onPress={handleSave}
                    disabled={!canEdit}
                  >
                    <Text className="text-center text-base font-bold text-white">{saving ? t('profile.saving') : t('profile.save')}</Text>
                  </Pressable>
                ) : null}
              </>
            ) : null}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

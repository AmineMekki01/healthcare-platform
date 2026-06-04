import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AuthInput } from '../../components';
import { UserType } from '@/shared/auth';

interface StepRoleDetailsProps {
  userType: UserType;
  medicalLicense: string;
  onChangeMedicalLicense: (v: string) => void;
  clinicPhoneNumber: string;
  onChangeClinicPhoneNumber: (v: string) => void;
  specialtyCode: string;
  onChangeSpecialtyCode: (v: string) => void;
  experience: string;
  onChangeExperience: (v: string) => void;
  showClinicPhone: boolean;
  onChangeShowClinicPhone: (v: boolean) => void;
  bio: string;
  onChangeBio: (v: string) => void;
  bioAr: string;
  onChangeBioAr: (v: string) => void;
  errors: Record<string, string | undefined>;
}

export default function StepRoleDetails({
  userType,
  medicalLicense,
  onChangeMedicalLicense,
  clinicPhoneNumber,
  onChangeClinicPhoneNumber,
  specialtyCode,
  onChangeSpecialtyCode,
  experience,
  onChangeExperience,
  showClinicPhone,
  onChangeShowClinicPhone,
  bio,
  onChangeBio,
  bioAr,
  onChangeBioAr,
  errors,
}: StepRoleDetailsProps) {
  const { t } = useTranslation();

  if (userType === 'patient') {
    return (
      <View className="gap-4">
        <Text className="text-base font-extrabold text-hc-text">
          {t('auth.patientDetails', { defaultValue: 'Patient details' })}
        </Text>
        <AuthInput
          label={t('auth.bio', { defaultValue: 'Bio (optional)' })}
          value={bio}
          onChangeText={onChangeBio}
          multiline
          textAlignVertical="top"
          placeholder={t('common.optional', { defaultValue: 'Optional' })}
        />
        <AuthInput
          label={`${t('auth.bio', { defaultValue: 'Bio (optional)' })} ${t('common.languageSuffix.arabic', { defaultValue: '(AR)' })}`}
          value={bioAr}
          onChangeText={onChangeBioAr}
          multiline
          textAlignVertical="top"
          placeholder={t('common.optional', { defaultValue: 'Optional' })}
        />
      </View>
    );
  }

  if (userType === 'receptionist') {
    return (
      <View className="gap-4">
        <Text className="text-base font-extrabold text-hc-text">
          {t('auth.receptionistDetails', { defaultValue: 'Receptionist details' })}
        </Text>
        <AuthInput
          label={t('auth.bio', { defaultValue: 'Bio (optional)' })}
          value={bio}
          onChangeText={onChangeBio}
          multiline
          textAlignVertical="top"
          placeholder={t('common.optional', { defaultValue: 'Optional' })}
        />
        <AuthInput
          label={`${t('auth.bio', { defaultValue: 'Bio (optional)' })} ${t('common.languageSuffix.arabic', { defaultValue: '(AR)' })}`}
          value={bioAr}
          onChangeText={onChangeBioAr}
          multiline
          textAlignVertical="top"
          placeholder={t('common.optional', { defaultValue: 'Optional' })}
        />
      </View>
    );
  }

  // Doctor
  return (
    <View className="gap-4">
      <Text className="text-base font-extrabold text-hc-text">
        {t('auth.doctorInfo', { defaultValue: 'Doctor details' })}
      </Text>

      <AuthInput
        label={t('auth.medicalLicense', { defaultValue: 'Medical license' })}
        icon="certificate"
        value={medicalLicense}
        onChangeText={onChangeMedicalLicense}
        error={errors.medicalLicense}
      />

      <AuthInput
        label={t('auth.clinicPhoneNumber', { defaultValue: 'Clinic phone number' })}
        icon="phone"
        keyboardType="phone-pad"
        value={clinicPhoneNumber}
        onChangeText={onChangeClinicPhoneNumber}
        error={errors.clinicPhoneNumber}
      />

      <AuthInput
        label={t('auth.specialtyCode', { defaultValue: 'Specialty code' })}
        icon="briefcase"
        value={specialtyCode}
        onChangeText={onChangeSpecialtyCode}
        error={errors.specialtyCode}
      />

      <AuthInput
        label={t('auth.experience', { defaultValue: 'Experience (years)' })}
        icon="graduation-cap"
        keyboardType="numeric"
        value={experience}
        onChangeText={onChangeExperience}
        error={errors.experience}
      />

      <Pressable
        className="flex-row items-center justify-between rounded-2xl border border-hc-border bg-white px-4 py-3"
        onPress={() => onChangeShowClinicPhone(!showClinicPhone)}
      >
        <Text className="text-sm font-semibold text-hc-text">
          {t('auth.showClinicPhone', { defaultValue: 'Show clinic phone on profile' })}
        </Text>
        <View className={showClinicPhone ? 'h-7 w-12 rounded-full bg-hc-primary p-1' : 'h-7 w-12 rounded-full bg-hc-border p-1'}>
          <View className={showClinicPhone ? 'h-5 w-5 self-end rounded-full bg-white' : 'h-5 w-5 self-start rounded-full bg-white'} />
        </View>
      </Pressable>

      <AuthInput
        label={t('auth.bio', { defaultValue: 'Bio (optional)' })}
        value={bio}
        onChangeText={onChangeBio}
        multiline
        textAlignVertical="top"
        placeholder={t('common.optional', { defaultValue: 'Optional' })}
      />

      <AuthInput
        label={`${t('auth.bio', { defaultValue: 'Bio (optional)' })} ${t('common.languageSuffix.arabic', { defaultValue: '(AR)' })}`}
        value={bioAr}
        onChangeText={onChangeBioAr}
        multiline
        textAlignVertical="top"
        placeholder={t('common.optional', { defaultValue: 'Optional' })}
      />
    </View>
  );
}

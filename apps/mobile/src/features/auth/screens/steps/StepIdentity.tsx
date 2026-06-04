import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AuthInput, AvatarPicker } from '../../components';
import { UserType } from '@/shared/auth';

interface PickedFile {
  uri: string;
  name: string;
  type: string;
}

interface StepIdentityProps {
  userType: UserType;
  onChangeUserType: (type: UserType) => void;
  profilePhoto: PickedFile | null;
  onChangeProfilePhoto: (file: PickedFile | null) => void;
  username: string;
  onChangeUsername: (v: string) => void;
  cin: string;
  onChangeCin: (v: string) => void;
  firstName: string;
  onChangeFirstName: (v: string) => void;
  firstNameAr: string;
  onChangeFirstNameAr: (v: string) => void;
  lastName: string;
  onChangeLastName: (v: string) => void;
  lastNameAr: string;
  onChangeLastNameAr: (v: string) => void;
  sex: 'male' | 'female';
  onChangeSex: (v: 'male' | 'female') => void;
  birthDate: string;
  onChangeBirthDate: (v: string) => void;
  errors: Record<string, string | undefined>;
}

const TypeButton = ({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) => (
  <Pressable
    className={active ? 'rounded-2xl bg-hc-primary px-3 py-3' : 'rounded-2xl bg-white border border-hc-border px-3 py-3'}
    onPress={onPress}
  >
    <Text className={active ? 'text-center font-extrabold text-white' : 'text-center font-extrabold text-hc-text'}>
      {label}
    </Text>
  </Pressable>
);

export default function StepIdentity({
  userType,
  onChangeUserType,
  profilePhoto,
  onChangeProfilePhoto,
  username,
  onChangeUsername,
  cin,
  onChangeCin,
  firstName,
  onChangeFirstName,
  firstNameAr,
  onChangeFirstNameAr,
  lastName,
  onChangeLastName,
  lastNameAr,
  onChangeLastNameAr,
  sex,
  onChangeSex,
  birthDate,
  onChangeBirthDate,
  errors,
}: StepIdentityProps) {
  const { t } = useTranslation();

  return (
    <View className="gap-4">
      <Text className="text-base font-extrabold text-hc-text">
        {t('auth.accountType', { defaultValue: 'Account type' })}
      </Text>
      <View className="flex-row flex-wrap -mx-1">
        <View className="w-1/2 p-1">
          <TypeButton
            label={t('auth.patient', { defaultValue: 'Patient' })}
            active={userType === 'patient'}
            onPress={() => onChangeUserType('patient')}
          />
        </View>
        <View className="w-1/2 p-1">
          <TypeButton
            label={t('auth.doctor', { defaultValue: 'Doctor' })}
            active={userType === 'doctor'}
            onPress={() => onChangeUserType('doctor')}
          />
        </View>
        <View className="w-1/2 p-1">
          <TypeButton
            label={t('auth.receptionist', { defaultValue: 'Receptionist' })}
            active={userType === 'receptionist'}
            onPress={() => onChangeUserType('receptionist')}
          />
        </View>
      </View>

      <View className="mt-2 items-center">
        <AvatarPicker
          uri={profilePhoto?.uri}
          onPick={onChangeProfilePhoto}
          onClear={() => onChangeProfilePhoto(null)}
          label={t('auth.profilePhoto', { defaultValue: 'Profile photo' })}
          hint={userType === 'patient' ? t('auth.photoRequired.patient', { defaultValue: 'Required for patient accounts.' }) : undefined}
        />
        {errors.profilePhoto ? <Text className="mt-1 text-xs font-semibold text-hc-error">{errors.profilePhoto}</Text> : null}
      </View>

      <AuthInput
        label={t('auth.username', { defaultValue: 'Username' })}
        icon="user"
        value={username}
        onChangeText={onChangeUsername}
        error={errors.username}
        autoCapitalize="none"
      />

      <AuthInput
        label={t('auth.cin', { defaultValue: 'CIN' })}
        icon="id-card"
        value={cin}
        onChangeText={onChangeCin}
        placeholder="AB123456"
        error={errors.cin}
        autoCapitalize="characters"
      />

      <View className="flex-row gap-3">
        <View className="flex-1">
          <AuthInput
            label={t('auth.firstName', { defaultValue: 'First name' })}
            value={firstName}
            onChangeText={onChangeFirstName}
            error={errors.firstName}
          />
        </View>
        <View className="flex-1">
          <AuthInput
            label={`${t('auth.firstName', { defaultValue: 'First name' })} ${t('common.languageSuffix.arabic', { defaultValue: '(AR)' })}`}
            value={firstNameAr}
            onChangeText={onChangeFirstNameAr}
            error={errors.firstNameAr}
            placeholder={t('common.optional', { defaultValue: 'Optional' })}
          />
        </View>
      </View>

      <View className="flex-row gap-3">
        <View className="flex-1">
          <AuthInput
            label={t('auth.lastName', { defaultValue: 'Last name' })}
            value={lastName}
            onChangeText={onChangeLastName}
            error={errors.lastName}
          />
        </View>
        <View className="flex-1">
          <AuthInput
            label={`${t('auth.lastName', { defaultValue: 'Last name' })} ${t('common.languageSuffix.arabic', { defaultValue: '(AR)' })}`}
            value={lastNameAr}
            onChangeText={onChangeLastNameAr}
            error={errors.lastNameAr}
            placeholder={t('common.optional', { defaultValue: 'Optional' })}
          />
        </View>
      </View>

      <View>
        <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.sex.label', { defaultValue: 'Sex' })}</Text>
        <View className="flex-row gap-3">
          <View className="flex-1">
            <TypeButton
              label={t('auth.sex.male', { defaultValue: 'Male' })}
              active={sex === 'male'}
              onPress={() => onChangeSex('male')}
            />
          </View>
          <View className="flex-1">
            <TypeButton
              label={t('auth.sex.female', { defaultValue: 'Female' })}
              active={sex === 'female'}
              onPress={() => onChangeSex('female')}
            />
          </View>
        </View>
        {errors.sex ? <Text className="mt-1 text-xs font-semibold text-hc-error">{errors.sex}</Text> : null}
      </View>

      <AuthInput
        label={t('auth.birthDate', { defaultValue: 'Birth date' })}
        icon="calendar"
        value={birthDate}
        onChangeText={onChangeBirthDate}
        placeholder="YYYY-MM-DD"
        error={errors.birthDate}
      />
    </View>
  );
}

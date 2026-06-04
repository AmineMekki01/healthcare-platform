import React from 'react';
import { View, Text } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AuthInput, PasswordInput } from '../../components';

interface StepContactProps {
  email: string;
  onChangeEmail: (v: string) => void;
  phoneNumber: string;
  onChangePhoneNumber: (v: string) => void;
  password: string;
  onChangePassword: (v: string) => void;
  confirmPassword: string;
  onChangeConfirmPassword: (v: string) => void;
  errors: Record<string, string | undefined>;
}

export default function StepContact({
  email,
  onChangeEmail,
  phoneNumber,
  onChangePhoneNumber,
  password,
  onChangePassword,
  confirmPassword,
  onChangeConfirmPassword,
  errors,
}: StepContactProps) {
  const { t } = useTranslation();

  return (
    <View className="gap-4">
      <Text className="text-base font-extrabold text-hc-text">
        {t('auth.contactAndSecurity', { defaultValue: 'Contact & Security' })}
      </Text>

      <AuthInput
        label={t('auth.email', { defaultValue: 'Email' })}
        icon="envelope"
        autoCapitalize="none"
        autoCorrect={false}
        keyboardType="email-address"
        value={email}
        onChangeText={onChangeEmail}
        error={errors.email}
      />

      <AuthInput
        label={t('auth.phoneNumber', { defaultValue: 'Phone number' })}
        icon="phone"
        keyboardType="phone-pad"
        value={phoneNumber}
        onChangeText={onChangePhoneNumber}
        error={errors.phoneNumber}
      />

      <PasswordInput
        label={t('auth.password', { defaultValue: 'Password' })}
        value={password}
        onChangeText={onChangePassword}
        showStrength
        error={errors.password}
      />

      <PasswordInput
        label={t('auth.confirmPassword', { defaultValue: 'Confirm password' })}
        value={confirmPassword}
        onChangeText={onChangeConfirmPassword}
        error={errors.confirmPassword}
      />
    </View>
  );
}

import React, { useMemo, useState } from 'react';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { Alert, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth, UserType } from '@/shared/auth';
import { canOverrideApiBaseUrl, getApiBaseUrl, persistApiBaseUrl } from '@/lib/config';
import { setAppLanguage } from '@/lib/i18n';

const LanguagePill = ({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) => {
  return (
    <Pressable className={active ? 'rounded-xl bg-hc-text px-3 py-2' : 'rounded-xl bg-hc-surface px-3 py-2'} onPress={onPress}>
      <Text className={active ? 'font-extrabold text-white' : 'font-extrabold text-hc-text'}>{label}</Text>
    </Pressable>
  );
};

const accountTypeCardShadowStyle =
  Platform.OS === 'web'
    ? { boxShadow: '0px 8px 14px rgba(0, 0, 0, 0.06)' }
    : { shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 14, shadowOffset: { width: 0, height: 8 } };

const TypeButton = ({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) => {
  return (
    <Pressable
      className={
        active
          ? 'rounded-2xl bg-hc-primary px-3 py-3'
          : 'rounded-2xl bg-hc-surface px-3 py-3'
      }
      onPress={onPress}
    >
      <Text className={active ? 'text-center font-extrabold text-white' : 'text-center font-extrabold text-hc-text'}>{label}</Text>
    </Pressable>
  );
};

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();
  const { t, i18n } = useTranslation();

  const [apiBaseUrl, setApiBaseUrl] = useState(getApiBaseUrl());
  const showApiOverride = canOverrideApiBaseUrl();

  const [userType, setUserType] = useState<UserType>('patient');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const canSubmit = useMemo(() => {
    return email.trim().length > 0 && password.length > 0 && !submitting;
  }, [email, password, submitting]);

  const onSubmit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);

    try {
      await login({ email: email.trim(), password, userType });
      if (Platform.OS === 'web') {
        router.replace('/');
      } else {
        router.replace('/(tabs)/home' as any);
      }
    } catch (e: any) {
      setError(e?.message || 'Login failed');
    } finally {
      setSubmitting(false);
    }
  };

  const userTypeLabel = useMemo(() => {
    const key = `auth.${userType}` as any;
    return t(key, { defaultValue: userType });
  }, [t, userType]);

  const onForgotPassword = () => {
    Alert.alert(t('auth.forgotPassword.title', { defaultValue: 'Forgot password?' }), t('auth.forgotPassword.body', { defaultValue: 'Password reset is not available yet.' }));
  };

  return (
    <ScrollView className="flex-1 bg-hc-bg" contentContainerStyle={{ paddingBottom: 28 }}>
      <View className="px-5 pt-14">
        <Pressable className="self-start flex-row items-center gap-2 rounded-2xl bg-hc-surface px-3 py-2" onPress={() => router.replace('/')}> 
          <FontAwesome name="arrow-left" size={14} color="#312E81" />
          <Text className="text-xs font-extrabold text-hc-text">{t('common.backToHome', { defaultValue: 'Back to home' })}</Text>
        </Pressable>

        <View className="mt-5 flex-row items-center gap-2">
          <View className="h-9 w-9 items-center justify-center rounded-2xl bg-hc-surface">
            <FontAwesome name="plus-square" size={16} color="#312E81" />
          </View>
          <Text className="text-sm font-extrabold text-hc-text">{t('common.appName', { defaultValue: 'TBIBI' })}</Text>
        </View>

        <Text className="mt-6 text-4xl font-extrabold text-hc-text">{t('auth.signIn', { defaultValue: 'Sign in' })}</Text>
        <Text className="mt-2 text-base font-semibold text-hc-muted">
          {t('auth.subtitle', { defaultValue: 'Welcome back! Please choose your account type and sign in.' })}
        </Text>

        <View className="mt-5 flex-row gap-2">
          <LanguagePill active={i18n.language === 'en'} label="EN" onPress={() => setAppLanguage('en')} />
          <LanguagePill active={i18n.language === 'fr'} label="FR" onPress={() => setAppLanguage('fr')} />
          <LanguagePill active={i18n.language === 'ar'} label="AR" onPress={() => setAppLanguage('ar')} />
        </View>
      </View>

      <View className="px-5 pt-7">
        <View
          className="rounded-3xl bg-hc-surface p-5"
          style={accountTypeCardShadowStyle}
        >
          <Text className="text-base font-extrabold text-hc-text">{t('auth.accountType', { defaultValue: 'Account Type' })}</Text>
          <View className="mt-4 flex-row flex-wrap -mx-1">
            <View className="w-1/2 p-1">
              <TypeButton label={t('auth.patient', { defaultValue: 'Patient' })} active={userType === 'patient'} onPress={() => setUserType('patient')} />
            </View>
            <View className="w-1/2 p-1">
              <TypeButton label={t('auth.doctor', { defaultValue: 'Doctor' })} active={userType === 'doctor'} onPress={() => setUserType('doctor')} />
            </View>
            <View className="w-1/2 p-1">
              <TypeButton
                label={t('auth.receptionist', { defaultValue: 'Receptionist' })}
                active={userType === 'receptionist'}
                onPress={() => setUserType('receptionist')}
              />
            </View>
          </View>

          <View className="mt-7">
            <Text className="text-base font-extrabold text-hc-text">{t('auth.loginDetails', { defaultValue: 'Login Details' })}</Text>

            <View className="mt-4">
              <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.email', { defaultValue: 'Email' })}</Text>
              <TextInput
                className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
                placeholder="name@example.com"
              />
            </View>

            <View className="mt-4">
              <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.password', { defaultValue: 'Password' })}</Text>
              <TextInput
                className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base"
                secureTextEntry
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
              />
            </View>

            {error ? <Text className="mt-4 text-sm font-semibold text-hc-error">{error}</Text> : null}

            <Pressable
              className={canSubmit ? 'mt-6 rounded-2xl bg-hc-primary px-4 py-4' : 'mt-6 rounded-2xl bg-hc-border px-4 py-4'}
              onPress={onSubmit}
              disabled={!canSubmit}
            >
              <Text className="text-center text-base font-extrabold text-white">
                {submitting ? t('auth.signingIn', { defaultValue: 'Signing in...' }) : t('auth.signIn', { defaultValue: 'Sign in' })}
              </Text>
            </Pressable>

            <Pressable className="mt-4 self-center" onPress={onForgotPassword}>
              <Text className="text-xs font-semibold text-hc-muted underline">
                {t('auth.forgotPassword.link', { defaultValue: 'Forgot Password?' })}
              </Text>
            </Pressable>

            <Pressable className="mt-4 self-center" onPress={() => router.replace('/signup')}>
              <Text className="text-xs font-semibold text-hc-muted underline">
                {t('auth.noAccount', { defaultValue: "Don't have an account? Sign up" })}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>

      {showApiOverride ? (
        <View className="px-5 pt-7">
          <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.apiBaseUrl', { defaultValue: 'API Base URL' })}</Text>
          <View className="flex-row items-center gap-3">
            <View className="flex-1">
              <TextInput
                className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base"
                autoCapitalize="none"
                autoCorrect={false}
                value={apiBaseUrl}
                onChangeText={setApiBaseUrl}
                placeholder="http://192.168.x.x:3001"
              />
            </View>
            <Pressable
              className="rounded-2xl bg-hc-text px-4 py-3"
              onPress={async () => {
                try {
                  await persistApiBaseUrl(apiBaseUrl);
                  Alert.alert(t('common.saved', { defaultValue: 'Saved' }));
                } catch {
                  Alert.alert(t('chatbot.errorGeneric', { defaultValue: 'Something went wrong' }));
                }
              }}
            >
              <Text className="font-extrabold text-white">{t('common.save', { defaultValue: 'Save' })}</Text>
            </Pressable>
          </View>
          <Text className="mt-3 text-xs font-semibold text-hc-muted">{t('auth.apiHint')}</Text>
        </View>
      ) : null}
    </ScrollView>
  );
}

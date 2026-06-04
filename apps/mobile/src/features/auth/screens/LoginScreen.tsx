import React, { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import FontAwesome from '@expo/vector-icons/FontAwesome';

import { useAuth } from '@/shared/auth';
import { canOverrideApiBaseUrl, getApiBaseUrl, persistApiBaseUrl } from '@/lib/config';
import { setAppLanguage } from '@/lib/i18n';
import {
  AuthInput,
  AuthButton,
  PasswordInput,
  FormSection,
  ErrorBanner,
  LanguageSwitcher,
} from '../components';

export default function LoginScreen() {
  const router = useRouter();
  const { login } = useAuth();
  const { t, i18n } = useTranslation();

  const [apiBaseUrl, setApiBaseUrl] = useState(getApiBaseUrl());
  const showApiOverride = canOverrideApiBaseUrl();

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
      await login({ email: email.trim(), password });
      if (Platform.OS === 'web') {
        router.replace('/');
      } else {
        router.replace('/(tabs)/home' as any);
      }
    } catch (e: any) {
      setError(e?.message || t('auth.loginFailed', { defaultValue: 'Login failed' }));
    } finally {
      setSubmitting(false);
    }
  };

  const onForgotPassword = () => {
    Alert.alert(
      t('auth.forgotPassword.title', { defaultValue: 'Forgot password?' }),
      t('auth.forgotPassword.body', { defaultValue: 'Password reset is not available yet.' })
    );
  };

  const Wrapper = Platform.OS === 'ios' ? KeyboardAvoidingView : View;
  const wrapperProps = Platform.OS === 'ios' ? { behavior: 'padding' as const, className: 'flex-1' } : { className: 'flex-1' };

  return (
    <Wrapper {...wrapperProps}>
      <ScrollView className="flex-1 bg-hc-bg" contentContainerStyle={{ paddingBottom: 40 }}>
        {/* Hero accent */}
        <View className="relative overflow-hidden bg-hc-primary px-5 pb-8 pt-14">
          <View
            className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white opacity-10"
          />
          <View
            className="absolute -bottom-6 -left-6 h-24 w-24 rounded-full bg-white opacity-10"
          />

          <Pressable
            className="self-start flex-row items-center gap-2 rounded-2xl bg-white/15 px-3 py-2"
            onPress={() => router.replace('/')}
          >
            <FontAwesome name="arrow-left" size={14} color="#fff" />
            <Text className="text-xs font-extrabold text-white">
              {t('common.backToHome', { defaultValue: 'Back to home' })}
            </Text>
          </Pressable>

          <View className="mt-6 items-center">
            <View className="h-16 w-16 items-center justify-center rounded-3xl bg-white/20">
              <FontAwesome name="stethoscope" size={32} color="#fff" />
            </View>
            <Text className="mt-4 text-3xl font-extrabold text-white">
              {t('auth.signIn', { defaultValue: 'Sign in' })}
            </Text>
            <Text className="mt-1 text-sm font-semibold text-white/80">
              {t('auth.subtitle', { defaultValue: 'Welcome back! Please sign in to continue.' })}
            </Text>
          </View>
        </View>

        {/* Form */}
        <View className="-mt-4 px-5">
          <FormSection>
            <AuthInput
              label={t('auth.email', { defaultValue: 'Email' })}
              icon="envelope"
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="email-address"
              value={email}
              onChangeText={setEmail}
              placeholder="name@example.com"
              returnKeyType="next"
            />

            <View className="mt-4">
              <PasswordInput
                label={t('auth.password', { defaultValue: 'Password' })}
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                returnKeyType="done"
                onSubmitEditing={onSubmit}
              />
            </View>

            <View className="mt-4">
              <ErrorBanner message={error} />
            </View>

            <AuthButton
              title={submitting ? t('auth.signingIn', { defaultValue: 'Signing in...' }) : t('auth.signIn', { defaultValue: 'Sign in' })}
              onPress={onSubmit}
              disabled={!canSubmit}
              loading={submitting}
            />

            <View className="mt-5 flex-row items-center justify-center gap-4">
              <Pressable onPress={onForgotPassword}>
                <Text className="text-sm font-semibold text-hc-muted">
                  {t('auth.forgotPassword.link', { defaultValue: 'Forgot Password?' })}
                </Text>
              </Pressable>
            </View>

            <View className="mt-5 items-center">
              <Pressable onPress={() => router.replace('/signup')}>
                <Text className="text-sm font-semibold text-hc-primarySoft">
                  {t('auth.noAccount', { defaultValue: "Don't have an account? Sign up" })}
                </Text>
              </Pressable>
            </View>
          </FormSection>
        </View>

        {/* Language switcher at bottom */}
        <View className="mt-6 items-center px-5">
          <LanguageSwitcher
            activeLanguage={i18n.language}
            onChange={(lang) => setAppLanguage(lang)}
          />
        </View>

        {showApiOverride ? (
          <View className="mt-8 px-5">
            <Text className="mb-2 text-sm font-semibold text-hc-muted">
              {t('auth.apiBaseUrl', { defaultValue: 'API Base URL' })}
            </Text>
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
    </Wrapper>
  );
}

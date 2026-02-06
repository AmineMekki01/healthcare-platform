import React from 'react';
import { Alert, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useTranslation } from 'react-i18next';
import { useRouter } from 'expo-router';

import { useAuth } from '@/shared/auth';
import { canOverrideApiBaseUrl, getApiBaseUrl, persistApiBaseUrl } from '@/lib/config';

const SettingsItem = ({
  icon,
  title,
  subtitle,
  onPress,
  isLast,
}: {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  onPress: () => void;
  isLast?: boolean;
}) => {
  return (
    <Pressable className={isLast ? 'flex-row items-center justify-between px-4 py-4' : 'flex-row items-center justify-between px-4 py-4'} onPress={onPress}>
      <View className="flex-row flex-1 items-center gap-3 pr-3">
        <View className="h-10 w-10 items-center justify-center rounded-xl bg-hc-surface">{icon}</View>
        <View className="flex-1">
          <Text className="text-base font-extrabold text-hc-text" numberOfLines={1} ellipsizeMode="tail">
            {title}
          </Text>
          {subtitle ? (
            <Text className="mt-1 text-sm font-semibold text-hc-muted" numberOfLines={1} ellipsizeMode="tail">
              {subtitle}
            </Text>
          ) : null}
        </View>
      </View>
      <View style={{ flexShrink: 0 }}>
        <FontAwesome name="chevron-right" size={16} color="#6B7280" />
      </View>
    </Pressable>
  );
};

export default function SettingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { user, logout } = useAuth();
  const [apiBaseUrl, setApiBaseUrl] = React.useState(getApiBaseUrl());
  const isDoctor = user?.userType === 'doctor';
  const isWeb = Platform.OS === 'web';
  const showApiOverride = canOverrideApiBaseUrl();

  return (
    <View className="flex-1 bg-hc-bg">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
        <View className="px-5 pt-12">
          <Text className="text-2xl font-extrabold text-hc-text">{t('tabs.settings')}</Text>
          <Text className="mt-2 text-base text-hc-muted">{t('settings.subtitle')}</Text>

          <Text className="mt-6 text-sm font-extrabold text-hc-muted">{t('settings.sections.account')}</Text>
          <View className="mt-3 overflow-hidden rounded-3xl border border-hc-border bg-white">
            <View className="border-b border-hc-border">
              <SettingsItem
                icon={<FontAwesome name="user" size={18} color="#6B7280" />}
                title={t('profile.title')}
                subtitle={t('profile.subtitle')}
                onPress={() => router.push('/profile')}
              />
            </View>
            <View className="border-b border-hc-border">
              <SettingsItem
                icon={<FontAwesome name="heart" size={18} color="#6B7280" />}
                title={t('settings.navigation.healthProfile')}
                subtitle={t('medical.healthProfile.subtitle')}
                onPress={() => router.push('/settings/health-profile')}
              />
            </View>
            <SettingsItem
              icon={<FontAwesome name="users" size={18} color="#6B7280" />}
              title={t('settings.navigation.followedDoctors')}
              subtitle={t('settings.followedDoctors.title')}
              onPress={() => router.push('/settings/followed-doctors')}
              isLast
            />
          </View>

          {isDoctor ? (
            <>
              <Text className="mt-6 text-sm font-extrabold text-hc-muted">{t('settings.sections.doctor')}</Text>
              <View className="mt-3 overflow-hidden rounded-3xl border border-hc-border bg-white">
                <View className="border-b border-hc-border">
                  <SettingsItem
                    icon={<FontAwesome name="calendar" size={18} color="#6B7280" />}
                    title={t('settings.navigation.availability')}
                    subtitle={t('settings.availability.title')}
                    onPress={() => router.push('/settings/doctor-availability')}
                  />
                </View>
                <SettingsItem
                  icon={<FontAwesome name="stethoscope" size={18} color="#6B7280" />}
                  title={t('settings.navigation.professionalInfo')}
                  subtitle={t('settings.doctorInfo.title')}
                  onPress={() => router.push('/settings/doctor-additional-info')}
                  isLast
                />
              </View>
            </>
          ) : null}

          <Text className="mt-6 text-sm font-extrabold text-hc-muted">{t('settings.sections.preferences')}</Text>
          <View />

          {showApiOverride ? (
            <>
              <Text className="mt-6 text-sm font-extrabold text-hc-muted">{t('settings.sections.developer')}</Text>
              <View className="mt-3 overflow-hidden rounded-3xl border border-hc-border bg-white p-4">
                <Text className="mb-2 text-sm font-semibold text-hc-text">{t('settings.developer.apiBaseUrl.label')}</Text>
                <TextInput
                  className="rounded-2xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                  autoCapitalize="none"
                  autoCorrect={false}
                  value={apiBaseUrl}
                  onChangeText={setApiBaseUrl}
                  placeholder={t('settings.developer.apiBaseUrl.placeholder')}
                />
                <Pressable
                  className="mt-3 rounded-2xl bg-hc-primary px-4 py-3"
                  onPress={async () => {
                    try {
                      await persistApiBaseUrl(apiBaseUrl);
                      Alert.alert(t('settings.developer.apiBaseUrl.saved'));
                    } catch {
                      Alert.alert(t('chatbot.errorGeneric'));
                    }
                  }}
                >
                  <Text className="text-center font-extrabold text-white">{t('settings.developer.apiBaseUrl.save')}</Text>
                </Pressable>
                <Text className="mt-4 text-xs font-semibold text-hc-muted">{t('auth.apiHint')}</Text>
              </View>
            </>
          ) : null}

          {!isWeb ? (
            <>
              <Text className="mt-6 text-sm font-extrabold text-hc-muted">{t('settings.sections.danger')}</Text>
              <Pressable
                className="mt-3 flex-row items-center justify-center gap-2 rounded-2xl border border-hc-error bg-white px-4 py-3"
                onPress={async () => {
                  try {
                    await logout();
                  } catch {
                  }
                }}
              >
                <FontAwesome name="sign-out" size={16} color="#EF4444" />
                <Text className="text-center text-sm font-extrabold text-hc-error">{t('chatbot.logout')}</Text>
              </Pressable>
            </>
          ) : null}
        </View>
      </ScrollView>
    </View>
  );
}

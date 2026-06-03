import React from 'react';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { Link, Tabs } from 'expo-router';
import { Alert, Image, Platform, Pressable, ScrollView, Text, View, useColorScheme as useRnColorScheme, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import Colors from '@/constants/Colors';
import { useMyProfile } from '@/features/profile';
import { setAppLanguage } from '@/lib/i18n';
import { useAuth, type UserType } from '@/shared/auth';

function useClientOnlyValue<S, C>(server: S, client: C): S | C {
  const [value, setValue] = React.useState<S | C>(Platform.OS === 'web' ? server : client);

  React.useEffect(() => {
    if (Platform.OS !== 'web') return;
    setValue(client);
  }, [client]);

  return value;
}

function TabBarIcon(props: {
  name: React.ComponentProps<typeof FontAwesome>['name'];
  color: string;
}) {
  return <FontAwesome size={28} style={{ marginBottom: -3 }} {...props} />;
}

function ScrollableTabBar(props: any) {
  const { state, descriptors, navigation, activeTintColor, inactiveTintColor, scrollEnabled, allowedRouteNames } = props;
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const enableScroll = scrollEnabled !== undefined ? Boolean(scrollEnabled) : true;
  const { t, i18n } = useTranslation();
  const { profile } = useMyProfile();
  const { user, switchRole } = useAuth();

  const showUserName = width >= 420;
  const photoUri = profile?.profilePictureUrl || '';
  const displayName = `${String(profile?.firstName || '').trim()} ${String(profile?.lastName || '').trim()}`.trim();
  const initials = `${String(profile?.firstName || '').trim().charAt(0)}${String(profile?.lastName || '').trim().charAt(0)}`.toUpperCase() || '?';

  const currentLang = React.useMemo(() => {
    const raw = String(i18n.language || '').toLowerCase();
    if (raw.startsWith('fr')) return 'fr';
    if (raw.startsWith('ar')) return 'ar';
    return 'en';
  }, [i18n.language]);

  const LANG_OPTIONS = React.useMemo(
    () =>
      [
        { lng: 'en', label: 'English', flag: '🇺🇸' },
        { lng: 'fr', label: 'Francais', flag: '🇫🇷' },
        { lng: 'ar', label: 'العربية', flag: '🇲🇦' },
      ] as const,
    []
  );

  const currentLangMeta = React.useMemo(() => {
    return LANG_OPTIONS.find((o) => o.lng === (currentLang as any)) || LANG_OPTIONS[0];
  }, [LANG_OPTIONS, currentLang]);

  const roles = React.useMemo(() => (user?.roles || []) as UserType[], [user]);
  const activeRole = (user?.activeRole || user?.userType || '') as UserType;
  const hasMultipleRoles = roles.length > 1;

  const ROLE_META: Record<UserType, { label: string; icon: React.ComponentProps<typeof FontAwesome>['name']; color: string }> = {
    doctor: { label: t('roles.doctor', { defaultValue: 'Doctor' }), icon: 'user-md', color: '#2563EB' },
    patient: { label: t('roles.patient', { defaultValue: 'Patient' }), icon: 'heart', color: '#059669' },
    receptionist: { label: t('roles.receptionist', { defaultValue: 'Receptionist' }), icon: 'briefcase', color: '#D97706' },
  };

  const openRoleSwitcher = React.useCallback(() => {
    if (!hasMultipleRoles) return;
    const title = t('roles.switchTitle', { defaultValue: 'Switch Role' });
    const buttons = roles
      .filter((r) => r !== activeRole)
      .map((role) => ({
        text: ROLE_META[role]?.label || role,
        onPress: () => switchRole(role),
      }));
    Alert.alert(title, undefined, [
      ...buttons,
      { text: t('common.cancel', { defaultValue: 'Cancel' }), style: 'cancel' },
    ]);
  }, [hasMultipleRoles, roles, activeRole, t, switchRole]);

  const openLanguagePicker = React.useCallback(() => {
    const title = t('settings.language', { defaultValue: 'Language' });

    Alert.alert(title, undefined, [
      {
        text: `${LANG_OPTIONS[0].flag} ${LANG_OPTIONS[0].label}`,
        onPress: () => setAppLanguage('en'),
      },
      {
        text: `${LANG_OPTIONS[1].flag} ${LANG_OPTIONS[1].label}`,
        onPress: () => setAppLanguage('fr'),
      },
      {
        text: `${LANG_OPTIONS[2].flag} ${LANG_OPTIONS[2].label}`,
        onPress: () => setAppLanguage('ar'),
      },
      {
        text: t('common.cancel', { defaultValue: 'Cancel' }),
        style: 'cancel',
      },
    ]);
  }, [LANG_OPTIONS, t]);
  const allowedTabRoutes = React.useMemo(() => {
    const raw = Array.isArray(allowedRouteNames) ? allowedRouteNames : [];
    if (raw.length > 0) return new Set(raw.map((v) => String(v)));
    return new Set([
      'home',
      'search',
      'feed',
      'chatbot',
      'messages',
      'reports',
      'appointments',
      'records',
      'settings',
    ]);
  }, [allowedRouteNames]);
  const visibleRoutes = state.routes.filter((route: any) => {
    const name = String(route?.name || '');
    if (!allowedTabRoutes.has(name)) return false;
    const opts: any = descriptors?.[route.key]?.options;
    if (opts?.href === null) return false;
    return true;
  });

  return (
    <View
      style={{
        borderTopWidth: 1,
        borderTopColor: 'rgba(0,0,0,0.08)',
        backgroundColor: '#fff',
        paddingTop: 6,
        paddingBottom: (insets?.bottom || 0),
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('profile.title', { defaultValue: 'Profile' })}
          onPress={() => navigation.navigate('profile')}
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            marginLeft: 8,
            marginRight: 6,
            paddingVertical: 8,
            paddingHorizontal: 10,
            borderRadius: 16,
            backgroundColor: '#F3F4F6',
            maxWidth: showUserName ? 180 : 48,
          }}
        >
          {photoUri ? (
            <Image source={{ uri: photoUri }} style={{ width: 28, height: 28, borderRadius: 10 }} />
          ) : (
            <View
              style={{
                width: 28,
                height: 28,
                borderRadius: 10,
                backgroundColor: '#E5E7EB',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Text style={{ fontSize: 12, fontWeight: '800', color: '#1F2937' }}>{initials}</Text>
            </View>
          )}
          {showUserName ? (
            <Text style={{ marginLeft: 8, fontSize: 12, fontWeight: '800', color: '#1F2937' }} numberOfLines={1}>
              {displayName || t('profile.title', { defaultValue: 'Profile' })}
            </Text>
          ) : null}
        </Pressable>

        {hasMultipleRoles ? (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('roles.switchTitle', { defaultValue: 'Switch Role' })}
            onPress={openRoleSwitcher}
            style={({ pressed }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              marginLeft: 6,
              marginRight: 6,
              paddingVertical: 8,
              paddingHorizontal: 10,
              borderRadius: 16,
              backgroundColor: ROLE_META[activeRole]?.color ? `${ROLE_META[activeRole].color}15` : '#F3F4F6',
              borderWidth: 1,
              borderColor: ROLE_META[activeRole]?.color ? `${ROLE_META[activeRole].color}30` : 'transparent',
              opacity: pressed ? 0.7 : 1,
              maxWidth: showUserName ? 160 : 48,
            })}
          >
            <FontAwesome
              name={ROLE_META[activeRole]?.icon || 'user'}
              size={16}
              color={ROLE_META[activeRole]?.color || '#6B7280'}
            />
            {showUserName ? (
              <Text
                style={{
                  marginLeft: 6,
                  fontSize: 12,
                  fontWeight: '800',
                  color: ROLE_META[activeRole]?.color || '#1F2937',
                }}
                numberOfLines={1}
              >
                {ROLE_META[activeRole]?.label || activeRole}
              </Text>
            ) : null}
          </Pressable>
        ) : null}

        <ScrollView
          horizontal
          scrollEnabled={enableScroll}
          showsHorizontalScrollIndicator={false}
          style={{ flex: 1 }}
          contentContainerStyle={{
            flexDirection: 'row',
            alignItems: 'center',
            paddingHorizontal: 8,
            ...(enableScroll
              ? {}
              : {
                  flexGrow: 1,
                  justifyContent: 'center',
                }),
          }}
        >
          {visibleRoutes.map((route: any) => {
            const { options } = descriptors[route.key];
            const isFocused = state.routes[state.index]?.key === route.key;

            const label =
              options.tabBarLabel !== undefined
                ? options.tabBarLabel
                : options.title !== undefined
                  ? options.title
                  : route.name;

            const onPress = () => {
              const event = navigation.emit({
                type: 'tabPress',
                target: route.key,
                canPreventDefault: true,
              });

              if (!isFocused && !event.defaultPrevented) {
                navigation.navigate(route.name);
              }
            };

            const onLongPress = () => {
              navigation.emit({
                type: 'tabLongPress',
                target: route.key,
              });
            };

            const color = isFocused ? activeTintColor : inactiveTintColor;
            const icon = typeof options.tabBarIcon === 'function' ? options.tabBarIcon({ focused: isFocused, color, size: 24 }) : null;

            return (
              <Pressable
                key={route.key}
                accessibilityRole="button"
                accessibilityState={isFocused ? { selected: true } : {}}
                onPress={onPress}
                onLongPress={onLongPress}
                style={{
                  minWidth: 90,
                  paddingHorizontal: 14,
                  paddingTop: 10,
                  paddingBottom: 8,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {icon}
                <Text
                  style={{
                    marginTop: 4,
                    fontSize: 12,
                    fontWeight: isFocused ? '700' : '600',
                    color,
                  }}
                  numberOfLines={1}
                >
                  {String(label)}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('settings.language', { defaultValue: 'Language' })}
          onPress={openLanguagePicker}
          style={({ pressed }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            marginRight: 10,
            paddingVertical: 8,
            paddingHorizontal: 12,
            borderRadius: 16,
            backgroundColor: '#F3F4F6',
            opacity: pressed ? 0.7 : 1,
          })}
        >
          <Text style={{ fontSize: 16 }}>
            {currentLangMeta.flag}
          </Text>
          <Text style={{ fontSize: 12, fontWeight: '800', color: '#1F2937' }} numberOfLines={1}>
            {currentLangMeta.label}
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

export default function TabLayout() {
  const rnScheme = useRnColorScheme();
  const colorScheme = Platform.OS === 'web' ? 'light' : rnScheme;
  const { t } = useTranslation();
  const { user } = useAuth();
  const activeTintColor = Colors[colorScheme ?? 'light'].tint;
  const inactiveTintColor = Colors[colorScheme ?? 'light'].tabIconDefault;
  const scrollEnabled = Platform.OS !== 'web';

  const activeRole = (user?.activeRole || (user as any)?.userType || '') as string;
  const isDoctor = activeRole === 'doctor';
  const isReceptionist = activeRole === 'receptionist';

  const allowedRouteNames = React.useMemo(() => {
    const base = ['home', 'search', 'feed', 'messages', 'reports', 'appointments', 'records', 'settings'];
    if (isDoctor) return [...base, 'chatbot', 'staff-management'];
    if (isReceptionist) return [...base, 'receptionist-tools'];
    return base;
  }, [isDoctor, isReceptionist]);

  return (
    <Tabs
      tabBar={(props) => (
        <ScrollableTabBar
          {...props}
          activeTintColor={activeTintColor}
          inactiveTintColor={inactiveTintColor}
          scrollEnabled={scrollEnabled}
          allowedRouteNames={allowedRouteNames}
        />
      )}
      screenOptions={{
        tabBarActiveTintColor: activeTintColor,
        headerShown: false,
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          title: t('tabs.home'),
          tabBarIcon: ({ color }) => <TabBarIcon name="home" color={color} />,
        }}
      />
      <Tabs.Screen
        name="dashboard"
        options={{
          title: t('tabs.home'),
          tabBarIcon: ({ color }) => <TabBarIcon name="home" color={color} />,
          href: null,
          headerRight: () => (
            <Link href="/modal" asChild>
              <Pressable>
                {({ pressed }) => (
                  <FontAwesome
                    name="info-circle"
                    size={25}
                    color={Colors[colorScheme ?? 'light'].text}
                    style={{ marginRight: 15, opacity: pressed ? 0.5 : 1 }}
                  />
                )}
              </Pressable>
            </Link>
          ),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          title: t('tabs.search'),
          tabBarIcon: ({ color }) => <TabBarIcon name="search" color={color} />,
        }}
      />
      <Tabs.Screen
        name="feed"
        options={{
          title: t('tabs.feed', { defaultValue: 'Feed' }),
          tabBarIcon: ({ color }) => <TabBarIcon name="newspaper-o" color={color} />,
        }}
      />
      <Tabs.Screen
        name="chatbot"
        options={{
          title: t('tabs.chatbot'),
          tabBarIcon: ({ color }) => <TabBarIcon name="comments" color={color} />,
          href: isDoctor ? '/(tabs)/chatbot' : null,
        }}
      />
      <Tabs.Screen
        name="messages"
        options={{
          title: t('tabs.messages'),
          tabBarIcon: ({ color }) => <TabBarIcon name="envelope" color={color} />,
        }}
      />
      <Tabs.Screen
        name="reports"
        options={{
          title: t('tabs.reports'),
          tabBarIcon: ({ color }) => <TabBarIcon name="file-text-o" color={color} />,
        }}
      />
      <Tabs.Screen
        name="appointments"
        options={{
          title: t('tabs.appointments'),
          tabBarIcon: ({ color }) => <TabBarIcon name="calendar" color={color} />,
        }}
      />
      <Tabs.Screen
        name="staff-management"
        options={{
          title: t('tabs.staff', { defaultValue: 'Staff' }),
          tabBarIcon: ({ color }) => <TabBarIcon name="users" color={color} />,
          href: isDoctor ? '/(tabs)/staff-management' : null,
        }}
      />

      <Tabs.Screen
        name="receptionist-tools"
        options={{
          title: t('tabs.jobOffers'),
          tabBarIcon: ({ color }) => <TabBarIcon name="briefcase" color={color} />,
          href: isReceptionist ? '/(tabs)/receptionist-tools' : null,
        }}
      />
      <Tabs.Screen
        name="records"
        options={{
          title: t('tabs.records'),
          tabBarIcon: ({ color }) => <TabBarIcon name="folder" color={color} />,
        }}
      />
      <Tabs.Screen
        name="settings"
        options={{
          title: t('tabs.settings'),
          tabBarIcon: ({ color }) => <TabBarIcon name="cog" color={color} />,
        }}
      />
    </Tabs>
  );
}

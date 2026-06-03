import React, { useMemo, useState } from 'react';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { Tabs, usePathname, useRouter } from 'expo-router';
import { Image, Pressable, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { useMyProfile } from '@/features/profile';
import { useAuth, type UserType } from '@/shared/auth';
import { setAppLanguage } from '@/lib/i18n';

type NavItem = {
  key: string;
  label: string;
  href: string;
  icon: React.ComponentProps<typeof FontAwesome>['name'];
  isActive: (pathname: string) => boolean;
  visible?: boolean;
};

const UI = {
  bg: '#F8FAFC',
  sidebarBg: '#FFFFFF',
  border: '#E2E8F0',
  text: '#0F172A',
  muted: '#64748B',
  icon: '#475569',
  hoverBg: '#F1F5F9',
  activeBg: '#4F46E5',
  activeText: '#FFFFFF',
};

const normalizePath = (value: string) => {
  const raw = String(value || '');
  if (raw === '/(tabs)') return '/';
  const trimmed = raw.replace(/^\/\(tabs\)/, '');
  return trimmed === '' ? '/' : trimmed;
};

function SidebarItem(props: {
  item: NavItem;
  collapsed: boolean;
  pathname: string;
  hoveredKey: string | null;
  setHoveredKey: React.Dispatch<React.SetStateAction<string | null>>;
  onNavigate: (href: string) => void;
}) {
  const { item, collapsed, pathname, hoveredKey, setHoveredKey, onNavigate } = props;
  const active = item.isActive(pathname);

  return (
    <View style={{ position: 'relative' }}>
      <Pressable
        onPress={() => onNavigate(item.href)}
        onHoverIn={() => setHoveredKey(item.key)}
        onHoverOut={() => setHoveredKey(null)}
        style={({ hovered }) => ({
          flexDirection: 'row',
          alignItems: 'center',
          gap: 12,
          paddingVertical: 12,
          paddingHorizontal: collapsed ? 14 : 16,
          borderRadius: 12,
          backgroundColor: active ? UI.activeBg : hovered ? UI.hoverBg : 'transparent',
          marginBottom: 6,
          boxShadow: active ? '0px 6px 10px rgba(79, 70, 229, 0.2)' : 'none',
        })}
        accessibilityRole="button"
        accessibilityLabel={item.label}
      >
        {active ? (
          <View
            style={{
              position: 'absolute',
              left: 0,
              top: 10,
              bottom: 10,
              width: 4,
              borderTopRightRadius: 8,
              borderBottomRightRadius: 8,
              backgroundColor: '#A5B4FC',
            }}
          />
        ) : null}

        <FontAwesome name={item.icon} size={18} color={active ? UI.activeText : UI.icon} />
        {!collapsed ? (
          <Text style={{ color: active ? UI.activeText : UI.text, fontWeight: active ? '800' : '700', fontSize: 14 }} numberOfLines={1}>
            {item.label}
          </Text>
        ) : null}
      </Pressable>

      {collapsed && hoveredKey === item.key ? (
        <View
          style={{
            position: 'absolute',
            left: 68,
            top: 6,
            paddingHorizontal: 10,
            paddingVertical: 8,
            backgroundColor: '#0F172A',
            borderRadius: 10,
            boxShadow: '0px 6px 12px rgba(15, 23, 42, 0.15)',
            zIndex: 50,
          }}
        >
          <Text style={{ color: '#FFFFFF', fontWeight: '800', fontSize: 12 }} numberOfLines={1}>
            {item.label}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

export default function TabLayout() {
  const { width } = useWindowDimensions();
  const collapsed = width < 1024;
  const { t, i18n } = useTranslation();
  const { user, logout, switchRole } = useAuth();
  const { profile } = useMyProfile();
  const pathname = normalizePath(usePathname());
  const router = useRouter();

  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [langOpen, setLangOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);

  const LANG_OPTIONS = useMemo(
    () =>
      [
        { lng: 'en', label: 'English', flag: '🇺🇸' },
        { lng: 'fr', label: 'Francais', flag: '🇫🇷' },
        { lng: 'ar', label: 'العربية', flag: '🇲🇦' },
      ] as const,
    []
  );

  const currentLang = React.useMemo(() => {
    const raw = String(i18n.language || '').toLowerCase();
    if (raw.startsWith('fr')) return 'fr';
    if (raw.startsWith('ar')) return 'ar';
    return 'en';
  }, [i18n.language]);

  const currentLangMeta = useMemo(() => {
    return LANG_OPTIONS.find((o) => o.lng === (currentLang as any)) || LANG_OPTIONS[0];
  }, [LANG_OPTIONS, currentLang]);

  const activeRole = (user?.activeRole || user?.userType || '') as UserType;
  const isDoctor = activeRole === 'doctor';
  const isReceptionist = activeRole === 'receptionist';

  const roles = useMemo(() => (user?.roles || []) as UserType[], [user]);
  const hasMultipleRoles = roles.length > 1;

  const ROLE_META: Record<UserType, { label: string; icon: React.ComponentProps<typeof FontAwesome>['name']; color: string }> = {
    doctor: { label: t('roles.doctor', { defaultValue: 'Doctor' }), icon: 'user-md', color: '#2563EB' },
    patient: { label: t('roles.patient', { defaultValue: 'Patient' }), icon: 'heart', color: '#059669' },
    receptionist: { label: t('roles.receptionist', { defaultValue: 'Receptionist' }), icon: 'briefcase', color: '#D97706' },
  };

  const items = useMemo<NavItem[]>(() => {
    return [
      {
        key: 'home',
        label: t('tabs.home'),
        href: '/',
        icon: 'home',
        isActive: (p) => p === '/',
      },
      {
        key: 'search',
        label: t('tabs.search'),
        href: '/(tabs)/search',
        icon: 'search',
        isActive: (p) => p.startsWith('/search'),
      },
      {
        key: 'feed',
        label: t('tabs.feed', { defaultValue: 'Feed' }),
        href: '/(tabs)/feed',
        icon: 'newspaper-o',
        isActive: (p) => p.startsWith('/feed') || p.startsWith('/posts'),
      },
      {
        key: 'chatbot',
        label: t('tabs.chatbot'),
        href: '/(tabs)/chatbot',
        icon: 'comments',
        isActive: (p) => p.startsWith('/chatbot'),
        visible: isDoctor,
      },
      {
        key: 'messages',
        label: t('tabs.messages'),
        href: '/(tabs)/messages',
        icon: 'envelope',
        isActive: (p) => p.startsWith('/messages'),
      },
      {
        key: 'reports',
        label: t('tabs.reports'),
        href: '/(tabs)/reports',
        icon: 'file-text-o',
        isActive: (p) => p.startsWith('/reports'),
      },
      {
        key: 'appointments',
        label: t('tabs.appointments'),
        href: '/(tabs)/appointments',
        icon: 'calendar',
        isActive: (p) => p.startsWith('/appointments'),
      },
      {
        key: 'staff',
        label: t('tabs.staff', { defaultValue: 'Staff' }),
        href: '/(tabs)/staff-management',
        icon: 'users',
        isActive: (p) => p.startsWith('/staff-management'),
        visible: isDoctor,
      },
      {
        key: 'receptionist',
        label: t('tabs.jobOffers'),
        href: '/(tabs)/receptionist-tools',
        icon: 'briefcase',
        isActive: (p) => p.startsWith('/receptionist-tools'),
        visible: isReceptionist,
      },
      {
        key: 'records',
        label: t('tabs.records'),
        href: '/(tabs)/records',
        icon: 'folder',
        isActive: (p) => p.startsWith('/records'),
      },
      {
        key: 'settings',
        label: t('tabs.settings'),
        href: '/(tabs)/settings',
        icon: 'cog',
        isActive: (p) => p.startsWith('/settings'),
      },
    ];
  }, [isDoctor, isReceptionist, t]);

  const onNavigate = (href: string) => {
    if (!href) return;
    if (pathname === normalizePath(href)) return;
    router.push(href as any);
  };

  const visibleItems = items.filter((it) => it.visible !== false);

  const photoUri = profile?.profilePictureUrl || '';
  const displayName = `${String(profile?.firstName || '').trim()} ${String(profile?.lastName || '').trim()}`.trim();
  const initials = `${String(profile?.firstName || '').trim().charAt(0)}${String(profile?.lastName || '').trim().charAt(0)}`.toUpperCase() || '?';

  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: UI.bg }}>
      <View
        style={{
          width: collapsed ? 72 : 260,
          backgroundColor: UI.sidebarBg,
          borderRightWidth: 1,
          borderRightColor: UI.border,
          paddingTop: 18,
          paddingHorizontal: 10,
          boxShadow: '6px 0px 18px rgba(15, 23, 42, 0.04)',
          justifyContent: 'space-between',
          zIndex: 50,
        }}
      >
        <View>
          <View style={{ paddingHorizontal: collapsed ? 8 : 12, paddingBottom: 14 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
              <View
                style={{
                  width: 36,
                  height: 36,
                  borderRadius: 14,
                  backgroundColor: UI.activeBg,
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <FontAwesome name="heartbeat" size={18} color="#FFFFFF" />
              </View>
              {!collapsed ? (
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={{ fontSize: 14, fontWeight: '900', color: UI.text }} numberOfLines={1}>
                    {t('common.appName')}
                  </Text>
                </View>
              ) : null}
            </View>
          </View>

          <Pressable
            onPress={() => onNavigate('/(tabs)/profile')}
            onHoverIn={() => setHoveredKey('profile-chip')}
            onHoverOut={() => setHoveredKey(null)}
            style={({ hovered }) => ({
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              marginHorizontal: collapsed ? 8 : 12,
              marginBottom: 14,
              paddingVertical: 10,
              paddingHorizontal: collapsed ? 10 : 12,
              borderRadius: 14,
              backgroundColor: hovered ? UI.hoverBg : '#F8FAFC',
              borderWidth: 1,
              borderColor: UI.border,
            })}
            accessibilityRole="button"
            accessibilityLabel={t('profile.title', { defaultValue: 'Profile' })}
          >
            {photoUri ? (
              <Image source={{ uri: photoUri }} style={{ width: 34, height: 34, borderRadius: 14 }} />
            ) : (
              <View
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: 14,
                  backgroundColor: '#E2E8F0',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Text style={{ fontSize: 12, fontWeight: '900', color: UI.text }}>{initials}</Text>
              </View>
            )}

            {!collapsed ? (
              <View style={{ flex: 1, minWidth: 0 }}>
                <Text style={{ fontSize: 13, fontWeight: '900', color: UI.text }} numberOfLines={1}>
                  {displayName || t('profile.title', { defaultValue: 'Profile' })}
                </Text>
                <Text style={{ marginTop: 2, fontSize: 12, fontWeight: '700', color: UI.muted }} numberOfLines={1}>
                  {profile?.userType}
                </Text>
              </View>
            ) : null}
          </Pressable>

          {hasMultipleRoles ? (
            <View style={{ paddingHorizontal: collapsed ? 8 : 12, marginBottom: 10 }}>
              <Pressable
                onPress={() => setRoleOpen((v) => !v)}
                style={({ pressed }) => ({
                  flexDirection: 'row',
                  alignItems: 'center',
                  gap: 10,
                  paddingVertical: 10,
                  paddingHorizontal: collapsed ? 10 : 12,
                  borderRadius: 12,
                  backgroundColor: `${ROLE_META[activeRole].color}08`,
                  borderWidth: 1,
                  borderColor: `${ROLE_META[activeRole].color}30`,
                  opacity: pressed ? 0.8 : 1,
                })}
                accessibilityRole="button"
                accessibilityLabel={t('roles.switchTitle', { defaultValue: 'Switch Role' })}
              >
                <FontAwesome name={ROLE_META[activeRole].icon} size={16} color={ROLE_META[activeRole].color} />
                {!collapsed ? (
                  <View style={{ flex: 1, minWidth: 0 }}>
                    <Text style={{ fontSize: 13, fontWeight: '900', color: ROLE_META[activeRole].color }} numberOfLines={1}>
                      {ROLE_META[activeRole].label}
                    </Text>
                    <Text style={{ marginTop: 1, fontSize: 11, fontWeight: '700', color: UI.muted }} numberOfLines={1}>
                      {t('roles.activeRole', { defaultValue: 'Active role' })}
                    </Text>
                  </View>
                ) : null}
                {!collapsed ? (
                  <FontAwesome name={roleOpen ? 'chevron-up' : 'chevron-down'} size={12} color={ROLE_META[activeRole].color} />
                ) : null}
              </Pressable>

              {roleOpen ? (
                <View
                  style={{
                    marginTop: 6,
                    backgroundColor: '#FFFFFF',
                    borderWidth: 1,
                    borderColor: UI.border,
                    borderRadius: 12,
                    padding: 6,
                    boxShadow: '0px 4px 10px rgba(15, 23, 42, 0.08)',
                  }}
                >
                  {roles
                    .filter((r: UserType) => r !== activeRole)
                    .map((role: UserType) => {
                      const meta = ROLE_META[role];
                      return (
                        <Pressable
                          key={role}
                          onPress={async () => {
                            await switchRole(role);
                            setRoleOpen(false);
                          }}
                          style={({ hovered }) => ({
                            flexDirection: 'row',
                            alignItems: 'center',
                            gap: 10,
                            paddingVertical: 10,
                            paddingHorizontal: 12,
                            borderRadius: 10,
                            backgroundColor: hovered ? UI.hoverBg : 'transparent',
                          })}
                        >
                          <FontAwesome name={meta.icon} size={16} color={meta.color} />
                          <Text style={{ fontWeight: '800', color: UI.text, fontSize: 13 }}>{meta.label}</Text>
                        </Pressable>
                      );
                    })}
                </View>
              ) : null}
            </View>
          ) : null}

          <View style={{ paddingHorizontal: 4 }}>
            {visibleItems.map((it) => (
              <SidebarItem
                key={it.key}
                item={it}
                collapsed={collapsed}
                pathname={pathname}
                hoveredKey={hoveredKey}
                setHoveredKey={setHoveredKey}
                onNavigate={onNavigate}
              />
            ))}
          </View>
        </View>

        <View style={{ paddingHorizontal: 10, paddingBottom: 10 }}>
          <View style={{ position: 'relative' }}>
            <Pressable
              onPress={() => setLangOpen((v) => !v)}
              style={({ hovered, pressed }) => ({
                flexDirection: 'row',
                alignItems: 'center',
                gap: 12,
                paddingVertical: 12,
                paddingHorizontal: collapsed ? 14 : 16,
                borderRadius: 12,
                backgroundColor: hovered ? UI.hoverBg : '#FFFFFF',
                borderWidth: 1,
                borderColor: UI.border,
                opacity: pressed ? 0.8 : 1,
              })}
              accessibilityRole="button"
              accessibilityLabel={t('settings.language', { defaultValue: 'Language' })}
            >
              <Text style={{ fontSize: 18 }}>
                {currentLangMeta.flag}
              </Text>
              {!collapsed ? (
                <Text style={{ color: UI.text, fontWeight: '900', fontSize: 14 }} numberOfLines={1}>
                  {currentLangMeta.label}
                </Text>
              ) : null}
            </Pressable>

            {langOpen ? (
              <View
                style={{
                  position: 'absolute',
                  left: collapsed ? 72 : 0,
                  right: collapsed ? 'auto' : 0,
                  bottom: 52,
                  backgroundColor: '#FFFFFF',
                  borderWidth: 1,
                  borderColor: UI.border,
                  borderRadius: 14,
                  padding: 8,
                  boxShadow: '0px 10px 16px rgba(15, 23, 42, 0.12)',
                  zIndex: 100,
                  minWidth: collapsed ? 170 : undefined,
                }}
              >
                {LANG_OPTIONS.map((opt) => {
                  const selected = opt.lng === currentLang;
                  return (
                    <Pressable
                      key={opt.lng}
                      onPress={async () => {
                        await setAppLanguage(opt.lng);
                        setLangOpen(false);
                      }}
                      style={({ hovered }) => ({
                        paddingVertical: 10,
                        paddingHorizontal: 12,
                        borderRadius: 10,
                        backgroundColor: selected ? '#EEF2FF' : hovered ? UI.hoverBg : 'transparent',
                      })}
                    >
                      <Text style={{ fontWeight: selected ? '900' : '800', color: UI.text, fontSize: 13 }}>
                        {opt.flag} {opt.label}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            ) : null}
          </View>
        </View>

        <Pressable
          onPress={async () => {
            try {
              await logout();
            } finally {
              router.replace('/');
            }
          }}
          onHoverIn={() => setHoveredKey('logout')}
          onHoverOut={() => setHoveredKey(null)}
          style={({ hovered }) => ({
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
            marginHorizontal: 10,
            marginBottom: 12,
            paddingVertical: 12,
            paddingHorizontal: collapsed ? 14 : 16,
            borderRadius: 12,
            backgroundColor: hovered ? '#FEF2F2' : '#FFFFFF',
            borderWidth: 1,
            borderColor: '#FCA5A5',
          })}
          accessibilityRole="button"
          accessibilityLabel={t('chatbot.logout', { defaultValue: 'Logout' })}
        >
          <FontAwesome name="sign-out" size={18} color="#EF4444" />
          {!collapsed ? (
            <Text style={{ color: '#EF4444', fontWeight: '900', fontSize: 14 }} numberOfLines={1}>
              {t('chatbot.logout', { defaultValue: 'Logout' })}
            </Text>
          ) : null}
        </Pressable>
      </View>

      <View style={{ flex: 1 }}>
        <Tabs tabBar={() => null} screenOptions={{ headerShown: false }}>
          <Tabs.Screen name="dashboard" options={{ title: t('tabs.home'), href: null }} />
          <Tabs.Screen name="search" options={{ title: t('tabs.search') }} />
          <Tabs.Screen name="feed" options={{ title: t('tabs.feed', { defaultValue: 'Feed' }) }} />
          <Tabs.Screen name="chatbot" options={{ title: t('tabs.chatbot'), href: isDoctor ? '/(tabs)/chatbot' : null }} />
          <Tabs.Screen name="messages" options={{ title: t('tabs.messages') }} />
          <Tabs.Screen name="reports" options={{ title: t('tabs.reports') }} />
          <Tabs.Screen
            name="staff-management"
            options={{
              title: t('tabs.staff', { defaultValue: 'Staff' }),
              href: isDoctor ? '/(tabs)/staff-management' : null,
            }}
          />
          <Tabs.Screen
            name="receptionist-tools"
            options={{
              title: t('tabs.jobOffers'),
              href: isReceptionist ? '/(tabs)/receptionist-tools' : null,
            }}
          />
          <Tabs.Screen name="records" options={{ title: t('tabs.records') }} />
          <Tabs.Screen name="settings" options={{ title: t('tabs.settings') }} />
        </Tabs>
      </View>
    </View>
  );
}

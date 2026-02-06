import React from 'react';
import { I18nManager, Pressable, Text, View } from 'react-native';
import { usePathname, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

type StaffTabKey = 'staff' | 'pool' | 'history';

const routes: Record<StaffTabKey, string> = {
  staff: '/(tabs)/staff-management',
  pool: '/(tabs)/staff-management/talent-pool',
  history: '/(tabs)/staff-management/history',
};

const labelKeys: Record<StaffTabKey, string> = {
  staff: 'staff.tabs.staff',
  pool: 'staff.tabs.talentPool',
  history: 'staff.tabs.history',
};

export function StaffSubTabs() {
  const router = useRouter();
  const pathname = usePathname();
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;

  const active: StaffTabKey = React.useMemo(() => {
    const p = String(pathname || '');
    if (p.includes('/staff-management/talent-pool')) return 'pool';
    if (p.includes('/staff-management/history')) return 'history';
    return 'staff';
  }, [pathname]);

  const go = React.useCallback(
    (key: StaffTabKey) => {
      const target = routes[key];
      if (!target) return;
      if (String(pathname || '') === target) return;
      router.replace(target as any);
    },
    [pathname, router]
  );

  return (
    <View className="mt-4 overflow-hidden rounded-3xl border border-slate-200 bg-white p-2">
      <View className="flex-row rounded-2xl bg-slate-100 p-1" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
        {(Object.keys(routes) as StaffTabKey[]).map((key) => {
          const isActive = active === key;
          return (
            <Pressable
              key={key}
              className={isActive ? 'flex-1 rounded-2xl bg-indigo-600 px-4 py-3' : 'flex-1 rounded-2xl bg-transparent px-4 py-3'}
              onPress={() => go(key)}
            >
              <Text className={isActive ? 'text-center font-extrabold text-white' : 'text-center font-bold text-slate-600'} numberOfLines={1}>
                {t(labelKeys[key])}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

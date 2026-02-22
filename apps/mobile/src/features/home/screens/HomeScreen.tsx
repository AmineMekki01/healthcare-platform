import React, { useCallback, useEffect, useMemo, useState } from 'react';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useRouter } from 'expo-router';
import { ActivityIndicator, Alert, Image, Platform, Pressable, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { apiFetch } from '@/lib/apiClient';
import { setAppLanguage } from '@/lib/i18n';
import { useAuth } from '@/shared/auth';

type CommunityStats = {
  totals?: {
    patients?: number;
    doctors?: number;
    receptionists?: number;
    specialties?: number;
    receptionistsAssigned?: number;
    receptionistsUnassigned?: number;
  };
};

type AdVariant = 'internal' | 'third_party' | 'sponsored';

const HERO_IMAGE = require('../../../../assets/images/tbibi_app_photo.png');

const StatCard = ({ label, value, subLabel }: { label: string; value: string; subLabel?: string | null }) => {
  return (
    <View className="w-1/2 p-2">
      <View className="rounded-2xl border border-hc-border bg-white p-4">
        <Text className="text-2xl font-extrabold text-hc-primary">{value}</Text>
        <Text className="mt-1 text-sm font-semibold text-hc-text">{label}</Text>
        {subLabel ? <Text className="mt-1 text-xs text-hc-muted">{subLabel}</Text> : null}
      </View>
    </View>
  );
};

const ActionCard = ({
  title,
  subtitle,
  icon,
  onPress,
}: {
  title: string;
  subtitle: string;
  icon: React.ComponentProps<typeof FontAwesome>['name'];
  onPress: () => void;
}) => {
  return (
    <Pressable className="w-1/2 p-2" onPress={onPress}>
      <View className="rounded-2xl border border-hc-border bg-white p-4 shadow-sm">
        <View className="h-10 w-10 items-center justify-center rounded-xl bg-hc-primary">
          <FontAwesome name={icon} size={18} color="white" />
        </View>
        <Text className="mt-3 text-base font-bold text-hc-text">{title}</Text>
        <Text className="mt-1 text-xs text-hc-muted">{subtitle}</Text>
      </View>
    </Pressable>
  );
};

const SectionHeader = ({ title }: { title: string }) => {
  return <Text className="text-lg font-extrabold text-hc-text">{title}</Text>;
};

const FeatureCard = ({ title, body }: { title: string; body: string }) => {
  return (
    <View className="w-1/2 p-2">
      <View className="rounded-2xl border border-hc-border bg-white p-4 shadow-sm">
        <Text className="text-base font-extrabold text-hc-text">{title}</Text>
        <Text className="mt-2 text-xs font-semibold text-hc-muted">{body}</Text>
      </View>
    </View>
  );
};

const KpiItem = ({ value, label }: { value: string; label: string }) => {
  return (
    <View className="flex-1 px-4 py-4">
      <Text className="text-lg font-extrabold text-hc-text">{value}</Text>
      <Text className="mt-1 text-[11px] font-semibold text-hc-muted">{label}</Text>
    </View>
  );
};

const LandingFeatureTile = ({ icon, title, body }: { icon: React.ComponentProps<typeof FontAwesome>['name']; title: string; body: string }) => {
  return (
    <View className="w-1/2 p-2">
      <View className="rounded-3xl bg-white p-4 shadow-sm" style={softCardShadowStyle}>
        <View className="h-10 w-10 items-center justify-center rounded-2xl bg-hc-surface">
          <FontAwesome name={icon} size={18} color="#4F46E5" />
        </View>
        <Text className="mt-3 text-sm font-extrabold text-hc-text">{title}</Text>
        <Text className="mt-1 text-[11px] font-semibold text-hc-muted">{body}</Text>
      </View>
    </View>
  );
};

const ImpactCard = ({ icon, title, body }: { icon: React.ComponentProps<typeof FontAwesome>['name']; title: string; body: string }) => {
  return (
    <View className="w-full p-2">
      <View className="rounded-3xl bg-white p-5 shadow-sm" style={softCardShadowStyle}>
        <View className="flex-row items-start gap-3">
          <View className="h-10 w-10 items-center justify-center rounded-2xl bg-hc-surface">
            <FontAwesome name={icon} size={18} color="#4F46E5" />
          </View>
          <View className="flex-1">
            <Text className="text-sm font-extrabold text-hc-text">{title}</Text>
            <Text className="mt-1 text-[11px] font-semibold text-hc-muted">{body}</Text>
          </View>
        </View>
      </View>
    </View>
  );
};

const FooterLink = ({ label, onPress }: { label: string; onPress: () => void }) => {
  return (
    <Pressable className="px-3 py-2" onPress={onPress}>
      <Text className="text-xs font-semibold text-white/80">{label}</Text>
    </Pressable>
  );
};

const softCardShadowStyle =
  Platform.OS === 'web'
    ? { boxShadow: '0px 6px 10px rgba(0, 0, 0, 0.06)' }
    : { shadowColor: '#000', shadowOpacity: 0.06, shadowRadius: 10, shadowOffset: { width: 0, height: 6 } };

const heroMediaShadowStyle =
  Platform.OS === 'web'
    ? { boxShadow: '0px 10px 18px rgba(0, 0, 0, 0.18)' }
    : { shadowColor: '#000', shadowOpacity: 0.18, shadowRadius: 18, shadowOffset: { width: 0, height: 10 } };

const LanguagePill = ({
  active,
  label,
  onPress,
  onDark,
}: {
  active: boolean;
  label: string;
  onPress: () => void;
  onDark?: boolean;
}) => {
  const activeClass = onDark ? 'rounded-xl bg-white px-3 py-2' : 'rounded-xl bg-hc-text px-3 py-2';
  const inactiveClass = onDark ? 'rounded-xl bg-white/15 px-3 py-2' : 'rounded-xl bg-hc-surface px-3 py-2';
  const activeTextClass = onDark ? 'font-extrabold text-hc-text' : 'font-extrabold text-white';
  const inactiveTextClass = onDark ? 'font-extrabold text-white' : 'font-extrabold text-hc-text';

  return (
    <Pressable className={active ? activeClass : inactiveClass} onPress={onPress}>
      <Text className={active ? activeTextClass : inactiveTextClass}>{label}</Text>
    </Pressable>
  );
};

export default function HomeScreen() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { user } = useAuth();

  const { width } = useWindowDimensions();
  const isWide = Platform.OS === 'web' ? width >= 900 : width >= 520;

  const isLoggedIn = Boolean(user?.userId);

  const [communityStats, setCommunityStats] = useState<CommunityStats | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const formatNumber = useCallback(
    (value: unknown) => {
      const n = typeof value === 'number' && Number.isFinite(value) ? value : 0;
      try {
        return new Intl.NumberFormat(i18n.language).format(n);
      } catch {
        return String(n);
      }
    },
    [i18n.language]
  );

  const loadCommunityStats = useCallback(async () => {
    setLoading(true);
    setError(null);

    try {
      const data = (await apiFetch('/api/v1/community/stats')) as any;
      setCommunityStats(data || null);
    } catch (e: any) {
      setCommunityStats(null);
      setError(String(e?.message || t('chatbot.errorGeneric')));
    } finally {
      setLoading(false);
    }
  }, [t]);

  const requireAuthNavigate = useCallback(
    (href: string) => {
      if (!isLoggedIn) {
        router.push('/login');
        return;
      }
      router.push(href as any);
    },
    [isLoggedIn, router]
  );

  useEffect(() => {
    loadCommunityStats();
  }, [loadCommunityStats]);

  const totals = communityStats?.totals;

  const receptionistBreakdown = useMemo(() => {
    const assigned = totals?.receptionistsAssigned;
    const unassigned = totals?.receptionistsUnassigned;
    if (typeof assigned !== 'number' || typeof unassigned !== 'number') return null;

    return `${t('common.assigned', { defaultValue: 'Assigned' })}: ${formatNumber(assigned)} | ${t('common.unassigned', { defaultValue: 'Unassigned' })}: ${formatNumber(unassigned)}`;
  }, [formatNumber, t, totals?.receptionistsAssigned, totals?.receptionistsUnassigned]);

  const userTypeLabel = user?.userType ? t(`auth.${user.userType}` as any, { defaultValue: String(user.userType) }) : '';
  const subtitleText = !isLoggedIn
    ? t('home.subtitle.public', { defaultValue: 'Discover doctors, book appointments, and manage your health.' })
    : userTypeLabel
      ? t('home.subtitle.withRole', { role: userTypeLabel, defaultValue: `Welcome back, ${userTypeLabel}.` })
      : t('home.subtitle.noRole', { defaultValue: 'Welcome back.' });

  const adPlacements = useMemo<{ slotId: string; variant: AdVariant }[]>(
    () => [
      { slotId: 'home.top', variant: 'sponsored' },
      { slotId: 'home.inline', variant: 'third_party' },
      { slotId: 'home.bottom', variant: 'internal' },
    ],
    []
  );

  const renderAdSlot = useCallback(
    ({ slotId, variant }: { slotId: string; variant: AdVariant }) => {
      const variantLabel =
        variant === 'internal'
          ? t('ads.variants.internal', { defaultValue: 'Internal' })
          : variant === 'third_party'
            ? t('ads.variants.thirdParty', { defaultValue: '3rd-party' })
            : t('ads.variants.sponsored', { defaultValue: 'Sponsored' });

      const title =
        variant === 'internal'
          ? t('ads.placeholders.internal.title', { defaultValue: 'Upgrade your experience' })
          : variant === 'third_party'
            ? t('ads.placeholders.thirdParty.title', { defaultValue: 'Partner offer' })
            : t('ads.placeholders.sponsored.title', { defaultValue: 'Sponsored recommendation' });

      const body =
        variant === 'internal'
          ? t('ads.placeholders.internal.body', { defaultValue: 'This is a placeholder for an internal promotion.' })
          : variant === 'third_party'
            ? t('ads.placeholders.thirdParty.body', { defaultValue: 'This is a placeholder for a 3rd-party ad spot.' })
            : t('ads.placeholders.sponsored.body', { defaultValue: 'This is a placeholder for sponsored content.' });

      return (
        <Pressable
          key={slotId}
          className="overflow-hidden rounded-3xl border border-hc-border bg-white"
          onPress={() => {
            Alert.alert(
              t('ads.placeholderTapped.title', { defaultValue: 'Ad slot' }),
              t('ads.placeholderTapped.body', { defaultValue: 'This is a placeholder. You will configure the ad source later.' })
            );
          }}
        >
          <View className="flex-row items-start justify-between gap-3 p-4">
            <View className="flex-1">
              <View className="flex-row items-center gap-2">
                <View className="rounded-full bg-hc-surface px-3 py-1">
                  <Text className="text-[11px] font-extrabold text-hc-muted">{variantLabel}</Text>
                </View>
                <Text className="text-[11px] font-extrabold text-hc-muted">{slotId}</Text>
              </View>
              <Text className="mt-3 text-base font-extrabold text-hc-text">{title}</Text>
              <Text className="mt-1 text-sm font-semibold text-hc-muted">{body}</Text>
              <View className="mt-4 self-start rounded-2xl bg-hc-primary px-4 py-2">
                <Text className="text-sm font-extrabold text-white">
                  {t('ads.cta.learnMore', { defaultValue: 'Learn more' })}
                </Text>
              </View>
            </View>

            <View className="h-12 w-12 items-center justify-center rounded-2xl bg-hc-surface">
              <FontAwesome name={variant === 'internal' ? 'star' : variant === 'third_party' ? 'bullhorn' : 'tag'} size={18} color="#312E81" />
            </View>
          </View>
        </Pressable>
      );
    },
    [t]
  );

  const heroDate = useMemo(() => {
    try {
      return new Intl.DateTimeFormat(i18n.language, { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }).format(new Date());
    } catch {
      return '';
    }
  }, [i18n.language]);

  const kpiProfessionalCount = useMemo(() => {
    const docs = typeof totals?.doctors === 'number' ? totals?.doctors : 0;
    const receps = typeof totals?.receptionists === 'number' ? totals?.receptionists : 0;
    const total = docs + receps;
    return total > 0 ? `${formatNumber(total)}+` : '—';
  }, [formatNumber, totals?.doctors, totals?.receptionists]);

  const kpiPatientCount = useMemo(() => {
    const p = typeof totals?.patients === 'number' ? totals?.patients : 0;
    return p > 0 ? `${formatNumber(p)}+` : '—';
  }, [formatNumber, totals?.patients]);

  return (
    <ScrollView className="flex-1 bg-hc-bg">
      <View className="overflow-hidden px-5 pb-10 pt-16" style={{ backgroundColor: '#0B1220' }}>
        <View className="absolute left-[-140px] top-[-260px] h-[460px] w-[460px] rounded-full" style={{ backgroundColor: '#4F46E5', opacity: 0.42 }} />
        <View className="absolute right-[-170px] top-[-170px] h-[560px] w-[560px] rounded-full" style={{ backgroundColor: '#7C3AED', opacity: 0.32 }} />

        <View className="flex-row items-center justify-between">
          <View className="flex-row items-center gap-2">
            <View className="h-10 w-10 items-center justify-center rounded-2xl bg-white/10">
              <FontAwesome name="plus-square" size={18} color="white" />
            </View>
            <Text className="text-base font-extrabold text-white">{t('common.appName', { defaultValue: 'TBIBI' })}</Text>
          </View>

          <View className="flex-row items-center gap-2 rounded-2xl bg-white/10 p-1">
            <LanguagePill active={i18n.language === 'en'} label="EN" onPress={() => setAppLanguage('en')} onDark />
            <LanguagePill active={i18n.language === 'fr'} label="FR" onPress={() => setAppLanguage('fr')} onDark />
            <LanguagePill active={i18n.language === 'ar'} label="AR" onPress={() => setAppLanguage('ar')} onDark />
          </View>
        </View>

        {isLoggedIn ? (
          <View className="mt-4 flex-row flex-wrap gap-2">
            <Pressable className="rounded-2xl bg-white/15 px-4 py-3" onPress={() => requireAuthNavigate('/appointments')}>
              <Text className="font-extrabold text-white">{t('tabs.appointments')}</Text>
            </Pressable>
            <Pressable className="rounded-2xl bg-white/15 px-4 py-3" onPress={() => requireAuthNavigate('/records')}>
              <Text className="font-extrabold text-white">{t('tabs.records')}</Text>
            </Pressable>
            <Pressable className="rounded-2xl bg-white/15 px-4 py-3" onPress={() => requireAuthNavigate('/messages')}>
              <Text className="font-extrabold text-white">{t('tabs.messages')}</Text>
            </Pressable>
            <Pressable className="rounded-2xl bg-white/15 px-4 py-3" onPress={() => requireAuthNavigate('/settings')}>
              <Text className="font-extrabold text-white">{t('tabs.settings')}</Text>
            </Pressable>
            <Pressable className="rounded-2xl bg-white/15 px-4 py-3" onPress={() => requireAuthNavigate('/profile')}>
              <Text className="font-extrabold text-white">{t('profile.title', { defaultValue: 'Profile' })}</Text>
            </Pressable>
          </View>
        ) : null}

        <View className={isWide ? 'mt-10 flex-row items-center justify-between gap-10' : 'mt-10'}>
          <View className={isWide ? 'flex-1' : ''}>
            <Text className="text-4xl font-extrabold text-white">
              {t('home.public.hero.title', { defaultValue: 'Care More, Click Less' })}
            </Text>
            <Text className="mt-2 text-base font-semibold text-white/80">
              {t('home.public.hero.subtitle', { defaultValue: 'The all-in-one platform for modern practices' })}
            </Text>

            {!isLoggedIn ? (
              <View className="mt-5 flex-row flex-wrap gap-3">
                <Pressable
                  className="rounded-2xl px-4 py-3"
                  style={{ backgroundColor: '#22C1C3' }}
                  onPress={() => router.push('/request-demo' as any)}
                >
                  <Text className="font-extrabold text-white">{t('home.public.hero.requestDemo', { defaultValue: 'Request demo' })}</Text>
                </Pressable>
                <Pressable className="rounded-2xl border border-white/40 bg-white/5 px-4 py-3" onPress={() => router.push('/login')}>
                  <Text className="font-extrabold text-white">{t('auth.signIn', { defaultValue: 'Sign in' })}</Text>
                </Pressable>
              </View>
            ) : null}

            {heroDate ? <Text className="mt-3 text-xs font-semibold text-white/60">{heroDate}</Text> : null}
          </View>

          <View className={isWide ? 'w-[420px]' : 'mt-7'}>
            <View
              className="overflow-hidden rounded-3xl border border-white/15 bg-white/5"
              style={heroMediaShadowStyle}
            >
              <Image
                source={HERO_IMAGE}
                resizeMode="cover"
                accessibilityLabel="TBIBI"
                style={{ width: '100%', height: isWide ? 320 : 260 }}
              />
            </View>
          </View>
        </View>
      </View>

      <View className="bg-hc-bg">
        <View className="border-y border-hc-border bg-white">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ flexGrow: 1 }}>
            <KpiItem value={kpiProfessionalCount} label={t('home.public.kpis.professionals', { defaultValue: 'Active Healthcare Professionals' })} />
            <View className="w-px bg-hc-border" />
            <KpiItem value={kpiPatientCount} label={t('home.public.kpis.records', { defaultValue: 'Patient Records Managed' })} />
            <View className="w-px bg-hc-border" />
            <KpiItem value="99.9%" label={t('home.public.kpis.uptime', { defaultValue: 'Uptime & Data Security' })} />
            <View className="w-px bg-hc-border" />
            <KpiItem value="99.9%" label={t('home.public.kpis.security', { defaultValue: 'Compliance-ready workflows' })} />
            <View className="w-px bg-hc-border" />
            <KpiItem value="24/7" label={t('home.public.kpis.support', { defaultValue: 'Dedicated Support' })} />
          </ScrollView>
        </View>

        <View className="px-5 pt-8">
          <Text className="text-2xl font-extrabold text-hc-text">{t('home.public.sections.streamline', { defaultValue: 'Streamline Your Practice' })}</Text>
          <View className="mt-4 flex-row flex-wrap -mx-2">
            <LandingFeatureTile
              icon="calendar"
              title={t('home.public.tiles.scheduling.title', { defaultValue: 'Smart Scheduling' })}
              body={t('home.public.tiles.scheduling.body', { defaultValue: 'Reduce no-shows with automated reminders.' })}
            />
            <LandingFeatureTile
              icon="folder"
              title={t('home.public.tiles.emr.title', { defaultValue: 'Secure Records (EMR)' })}
              body={t('home.public.tiles.emr.body', { defaultValue: 'HIPAA-ready storage for patient data.' })}
            />
            <LandingFeatureTile
              icon="bolt"
              title={t('home.public.tiles.ai.title', { defaultValue: 'AI Triage & FAQ' })}
              body={t('home.public.tiles.ai.body', { defaultValue: 'Automate common workflows with assistant tools.' })}
            />
            <LandingFeatureTile
              icon="comments"
              title={t('home.public.tiles.messaging.title', { defaultValue: 'Real-time Messaging' })}
              body={t('home.public.tiles.messaging.body', { defaultValue: 'Keep patients and staff aligned instantly.' })}
            />
          </View>
        </View>

        <View className="px-5 pt-8">
          <Text className="text-2xl font-extrabold text-hc-text">{t('home.public.sections.impact', { defaultValue: 'Real Impact, Real Growth' })}</Text>
          <View className="mt-4 -mx-2">
            <ImpactCard
              icon="user"
              title={t('home.public.impact.userManagement.title', { defaultValue: 'User Management' })}
              body={t('home.public.impact.userManagement.body', {
                defaultValue: 'Effortlessly manage staff members and patient onboarding with streamlined tools.',
              })}
            />
            <ImpactCard
              icon="line-chart"
              title={t('home.public.impact.growth.title', { defaultValue: 'Growth Tracking' })}
              body={t('home.public.impact.growth.body', {
                defaultValue: 'Track your clinic performance with real-time patient and appointment analytics.',
              })}
            />
          </View>
        </View>

        {!isLoggedIn ? (
          <View className="px-5 pt-8">
            <View className="rounded-3xl bg-hc-surface p-7">
              <Text className="text-center text-2xl font-extrabold text-hc-text">{t('home.public.finalCta.title', { defaultValue: 'Ready to modernize your clinic?' })}</Text>
              <View className="mt-4 items-center">
                <Pressable className="rounded-2xl px-6 py-3" style={{ backgroundColor: '#22C1C3' }} onPress={() => router.push('/signup' as any)}>
                  <Text className="font-extrabold text-white">{t('home.public.finalCta.button', { defaultValue: 'Sign Up Today' })}</Text>
                </Pressable>
              </View>
            </View>
          </View>
        ) : null}

        <View className="mt-10" style={{ backgroundColor: '#0B1220' }}>
          <View className="px-5 py-5">
            <View className={isWide ? 'flex-row items-center justify-between' : ''}>
              <View className="flex-row items-center gap-2">
                <View className="h-9 w-9 items-center justify-center rounded-2xl bg-white/10">
                  <FontAwesome name="plus-square" size={16} color="white" />
                </View>
                <Text className="text-sm font-extrabold text-white">{t('common.appName', { defaultValue: 'TBIBI' })}</Text>
              </View>

              <View className={isWide ? 'flex-row items-center' : 'mt-4 flex-row flex-wrap'}>
                <FooterLink label={t('home.public.footer.about', { defaultValue: 'About Us' })} onPress={() => router.push('/request-demo' as any)} />
                <FooterLink label={t('home.public.footer.features', { defaultValue: 'Features' })} onPress={() => router.push('/pricing' as any)} />
                <FooterLink label={t('home.public.footer.pricing', { defaultValue: 'Pricing' })} onPress={() => router.push('/pricing' as any)} />
                <FooterLink label={t('home.public.footer.privacy', { defaultValue: 'Privacy Policy' })} onPress={() => router.push('/request-demo' as any)} />
                {!isLoggedIn ? <FooterLink label={t('auth.signIn', { defaultValue: 'Sign in' })} onPress={() => router.push('/login')} /> : null}
              </View>
            </View>
          </View>
        </View>
      </View>

    </ScrollView>
  );
}

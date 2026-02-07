import React from 'react';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { setAppLanguage } from '@/lib/i18n';

const LanguagePill = ({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) => {
  return (
    <Pressable className={active ? 'rounded-xl bg-hc-text px-3 py-2' : 'rounded-xl bg-hc-surface px-3 py-2'} onPress={onPress}>
      <Text className={active ? 'font-extrabold text-white' : 'font-extrabold text-hc-text'}>{label}</Text>
    </Pressable>
  );
};

const Bullet = ({ children }: { children: React.ReactNode }) => {
  return (
    <View className="mt-2 flex-row items-start gap-2">
      <View className="mt-1.5 h-2 w-2 rounded-full bg-hc-primary" />
      <Text className="flex-1 text-sm font-semibold text-hc-muted">{children}</Text>
    </View>
  );
};

const PlanCard = ({
  title,
  price,
  badge,
  cta,
  onPress,
  children,
  highlighted,
}: {
  title: string;
  price: string;
  badge?: string;
  cta: string;
  onPress: () => void;
  highlighted?: boolean;
  children: React.ReactNode;
}) => {
  return (
    <View className="p-2 w-[30%]">
      <View className={highlighted ? 'rounded-3xl border-2 border-hc-primary bg-white p-6' : 'rounded-3xl border border-hc-border bg-white p-6'}>
        <View className="flex-row items-start justify-between gap-3">
          <View className="flex-1">
            <Text className="text-lg font-extrabold text-hc-text">{title}</Text>
            <Text className="mt-1 text-3xl font-extrabold text-hc-primary">{price}</Text>
          </View>
          {badge ? (
            <View className="rounded-full bg-hc-surface px-3 py-1">
              <Text className="text-[11px] font-extrabold text-hc-muted">{badge}</Text>
            </View>
          ) : null}
        </View>

        <View className="mt-4">{children}</View>

        <Pressable className={highlighted ? 'mt-6 rounded-2xl bg-hc-primary px-4 py-4' : 'mt-6 rounded-2xl bg-hc-text px-4 py-4'} onPress={onPress}>
          <Text className="text-center text-base font-extrabold text-white">{cta}</Text>
        </Pressable>
      </View>
    </View>
  );
};

export default function PricingScreen() {
  const router = useRouter();
  const { t, i18n } = useTranslation();

  return (
    <ScrollView className="flex-1 bg-hc-bg" contentContainerStyle={{ paddingBottom: 28 }}>
      <View className="bg-white px-5 pb-5 pt-16">
        <View className="flex-row items-center justify-between">
          <Pressable className="flex-row items-center gap-2 rounded-2xl bg-hc-surface px-3 py-2" onPress={() => router.replace('/')}> 
            <FontAwesome name="arrow-left" size={14} color="#1F2937" />
            <Text className="text-sm font-extrabold text-hc-text">{t('common.backToHome', { defaultValue: 'Back to home' })}</Text>
          </Pressable>

          <View className="flex-row items-center gap-2 rounded-2xl bg-hc-surface p-1">
            <LanguagePill active={i18n.language === 'en'} label="EN" onPress={() => setAppLanguage('en')} />
            <LanguagePill active={i18n.language === 'fr'} label="FR" onPress={() => setAppLanguage('fr')} />
            <LanguagePill active={i18n.language === 'ar'} label="AR" onPress={() => setAppLanguage('ar')} />
          </View>
        </View>

        <Text className="mt-6 text-3xl font-extrabold text-hc-text">{t('marketing.pricing.title', { defaultValue: 'Pricing' })}</Text>
        <Text className="mt-2 text-base font-semibold text-hc-muted">{t('marketing.pricing.subtitle', { defaultValue: 'Pick a plan that fits your clinic size and workflows.' })}</Text>
      </View>

      {/* show the cards in a row of 3 cols */}
      <View className="px-5 pt-6">
        <View className="flex flex-row w-[90%] mx-auto" >
          <PlanCard
            title={t('marketing.pricing.plans.starter.title')}
            price={t('marketing.pricing.plans.starter.price')}
            badge={t('marketing.pricing.plans.starter.badge')}
            cta={t('marketing.pricing.plans.starter.cta')}
            onPress={() => router.push('/request-demo' as any)}
          >
            <Bullet>{t('marketing.pricing.plans.starter.bullets.one')}</Bullet>
            <Bullet>{t('marketing.pricing.plans.starter.bullets.two')}</Bullet>
            <Bullet>{t('marketing.pricing.plans.starter.bullets.three')}</Bullet>
            <Bullet>{t('marketing.pricing.plans.starter.bullets.four')}</Bullet>
            <Bullet>{t('marketing.pricing.plans.starter.bullets.five')}</Bullet>
          </PlanCard>

          <PlanCard
          
            highlighted
            title={t('marketing.pricing.plans.clinic.title')}
            price={t('marketing.pricing.plans.clinic.price')}
            badge={t('marketing.pricing.plans.clinic.badge')}
            cta={t('marketing.pricing.plans.clinic.cta')}
            onPress={() => router.push('/request-demo' as any)}
          >
            <Bullet>{t('marketing.pricing.plans.clinic.bullets.one')}</Bullet>
            <Bullet>{t('marketing.pricing.plans.clinic.bullets.two')}</Bullet>
            <Bullet>{t('marketing.pricing.plans.clinic.bullets.three')}</Bullet>
            <Bullet>{t('marketing.pricing.plans.clinic.bullets.four')}</Bullet>
          </PlanCard>

          <PlanCard
            title={t('marketing.pricing.plans.enterprise.title')}
            price={t('marketing.pricing.plans.enterprise.price')}
            badge={t('marketing.pricing.plans.enterprise.badge')}
            cta={t('marketing.pricing.plans.enterprise.cta')}
            onPress={() => router.push('/request-demo' as any)}
          >
            <Bullet>{t('marketing.pricing.plans.enterprise.bullets.one')}</Bullet>
            <Bullet>{t('marketing.pricing.plans.enterprise.bullets.two')}</Bullet>
            <Bullet>{t('marketing.pricing.plans.enterprise.bullets.three')}</Bullet>
          </PlanCard>
        </View>
      </View>

      <View className="w-[90%] mx-auto mt-4 rounded-3xl border border-hc-border bg-white p-5">
          <View className="flex-row items-start gap-3">
            <View className="h-10 w-10 items-center justify-center rounded-2xl bg-hc-surface">
              <FontAwesome name="shield" size={18} color="#312E81" />
            </View>
            <View className="flex-1">
              <Text className="text-sm font-extrabold text-hc-text">{t('marketing.pricing.note.title')}</Text>
              <Text className="mt-1 text-sm font-semibold text-hc-muted">
                {t('marketing.pricing.note.body')}
              </Text>
            </View>
          </View>
        </View>
    </ScrollView>
  );
}

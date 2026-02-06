import React, { useMemo, useState } from 'react';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useRouter } from 'expo-router';
import { Alert, Linking, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { setAppLanguage } from '@/lib/i18n';

const LanguagePill = ({ active, label, onPress }: { active: boolean; label: string; onPress: () => void }) => {
  return (
    <Pressable className={active ? 'rounded-xl bg-hc-text px-3 py-2' : 'rounded-xl bg-hc-surface px-3 py-2'} onPress={onPress}>
      <Text className={active ? 'font-extrabold text-white' : 'font-extrabold text-hc-text'}>{label}</Text>
    </Pressable>
  );
};

const Field = ({
  label,
  value,
  placeholder,
  onChangeText,
  multiline,
}: {
  label: string;
  value: string;
  placeholder: string;
  onChangeText: (v: string) => void;
  multiline?: boolean;
}) => {
  return (
    <View className="mt-4">
      <Text className="mb-2 text-sm font-semibold text-hc-muted">{label}</Text>
      <TextInput
        className={multiline ? 'min-h-[110px] rounded-2xl border border-hc-border bg-white px-4 py-3 text-base' : 'rounded-2xl border border-hc-border bg-white px-4 py-3 text-base'}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        multiline={multiline}
        textAlignVertical={multiline ? 'top' : 'auto'}
      />
    </View>
  );
};

export default function RequestDemoScreen() {
  const router = useRouter();
  const { t, i18n } = useTranslation();

  const [fullName, setFullName] = useState('');
  const [clinicName, setClinicName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [notes, setNotes] = useState('');

  const canSubmit = useMemo(() => {
    return fullName.trim().length > 0 && (email.trim().length > 0 || phone.trim().length > 0);
  }, [email, fullName, phone]);

  const openUrl = async (url: string) => {
    try {
      await Linking.openURL(url);
    } catch {
      Alert.alert(t('chatbot.errorGeneric', { defaultValue: 'Something went wrong' }));
    }
  };

  const onSubmit = () => {
    if (!canSubmit) {
      Alert.alert(t('marketing.requestDemo.validation.title', { defaultValue: 'Missing info' }), t('marketing.requestDemo.validation.body', { defaultValue: 'Please enter your name and at least one contact method.' }));
      return;
    }

    Alert.alert(
      t('marketing.requestDemo.submitted.title', { defaultValue: 'Request received' }),
      t('marketing.requestDemo.submitted.body', { defaultValue: "Thanks! We'll contact you shortly." })
    );

    setFullName('');
    setClinicName('');
    setEmail('');
    setPhone('');
    setNotes('');
  };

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

        <Text className="mt-6 text-3xl font-extrabold text-hc-text">{t('marketing.requestDemo.title', { defaultValue: 'Request a demo' })}</Text>
        <Text className="mt-2 text-base font-semibold text-hc-muted">{t('marketing.requestDemo.subtitle', { defaultValue: 'Tell us a bit about your clinic and we will reach out.' })}</Text>
      </View>

      <View className="px-5 pt-6">
        <View className="rounded-3xl border border-hc-border bg-white p-5">
          <Field
            label={t('marketing.requestDemo.form.fullName.label', { defaultValue: 'Full name' })}
            value={fullName}
            onChangeText={setFullName}
            placeholder={t('marketing.requestDemo.form.fullName.placeholder', { defaultValue: 'Your name' })}
          />
          <Field
            label={t('marketing.requestDemo.form.clinicName.label', { defaultValue: 'Clinic / Organization' })}
            value={clinicName}
            onChangeText={setClinicName}
            placeholder={t('marketing.requestDemo.form.clinicName.placeholder', { defaultValue: 'Clinic name (optional)' })}
          />
          <Field
            label={t('marketing.requestDemo.form.email.label', { defaultValue: 'Email' })}
            value={email}
            onChangeText={setEmail}
            placeholder={t('marketing.requestDemo.form.email.placeholder', { defaultValue: 'name@example.com' })}
          />
          <Field
            label={t('marketing.requestDemo.form.phone.label', { defaultValue: 'Phone' })}
            value={phone}
            onChangeText={setPhone}
            placeholder={t('marketing.requestDemo.form.phone.placeholder', { defaultValue: '+216 …' })}
          />
          <Field
            label={t('marketing.requestDemo.form.notes.label', { defaultValue: 'What do you want to achieve?' })}
            value={notes}
            onChangeText={setNotes}
            placeholder={t('marketing.requestDemo.form.notes.placeholder', { defaultValue: 'Scheduling, EMR, messaging, reception…' })}
            multiline
          />

          <Pressable
            className={canSubmit ? 'mt-6 rounded-2xl bg-hc-primary px-4 py-4' : 'mt-6 rounded-2xl bg-hc-border px-4 py-4'}
            onPress={onSubmit}
          >
            <Text className="text-center text-base font-extrabold text-white">{t('marketing.requestDemo.form.submit', { defaultValue: 'Send request' })}</Text>
          </Pressable>

          <Text className="mt-3 text-xs font-semibold text-hc-muted">
            {t('marketing.requestDemo.form.disclaimer', { defaultValue: 'By submitting, you agree to be contacted about TBIBI.' })}
          </Text>
        </View>

        <View className="mt-6 rounded-3xl border border-hc-border bg-white p-5">
          <Text className="text-lg font-extrabold text-hc-text">{t('marketing.about.title', { defaultValue: 'About TBIBI' })}</Text>
          <Text className="mt-2 text-sm font-semibold text-hc-muted">
            {t('marketing.about.body', { defaultValue: 'TBIBI is a modern platform for clinics: scheduling, secure records, messaging, and staff workflows in one place.' })}
          </Text>

          <View className="mt-5">
            <Text className="text-lg font-extrabold text-hc-text">{t('marketing.contact.title', { defaultValue: 'Contact' })}</Text>

            <Pressable className="mt-3 flex-row items-center gap-3 rounded-2xl bg-hc-surface px-4 py-3" onPress={() => openUrl('mailto:contact@tbibi.app')}>
              <View className="h-9 w-9 items-center justify-center rounded-2xl bg-white">
                <FontAwesome name="envelope" size={16} color="#312E81" />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-extrabold text-hc-text">{t('marketing.contact.emailLabel', { defaultValue: 'Email' })}</Text>
                <Text className="mt-0.5 text-xs font-semibold text-hc-muted">contact@tbibi.app</Text>
              </View>
            </Pressable>

            <Pressable className="mt-3 flex-row items-center gap-3 rounded-2xl bg-hc-surface px-4 py-3" onPress={() => openUrl('https://tbibi.app')}>
              <View className="h-9 w-9 items-center justify-center rounded-2xl bg-white">
                <FontAwesome name="globe" size={16} color="#312E81" />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-extrabold text-hc-text">{t('marketing.contact.websiteLabel', { defaultValue: 'Website' })}</Text>
                <Text className="mt-0.5 text-xs font-semibold text-hc-muted">tbibi.app</Text>
              </View>
            </Pressable>

            <Pressable className="mt-3 flex-row items-center gap-3 rounded-2xl bg-hc-surface px-4 py-3" onPress={() => router.push('/pricing' as any)}>
              <View className="h-9 w-9 items-center justify-center rounded-2xl bg-white">
                <FontAwesome name="tag" size={16} color="#312E81" />
              </View>
              <View className="flex-1">
                <Text className="text-sm font-extrabold text-hc-text">{t('marketing.contact.pricingLabel', { defaultValue: 'Pricing' })}</Text>
                <Text className="mt-0.5 text-xs font-semibold text-hc-muted">{t('marketing.contact.pricingHint', { defaultValue: 'See plans and features' })}</Text>
              </View>
            </Pressable>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

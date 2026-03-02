import FontAwesome from '@expo/vector-icons/FontAwesome';
import React, { useMemo, useState } from 'react';
import { ActivityIndicator, I18nManager, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { receptionistService } from '../api/service';
import type { CreatePatientInput } from '../types';
import { useAuth } from '@/shared/auth';

export default function CreatePatientScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useTranslation();
  const isRTL = I18nManager.isRTL;
  const backIcon = isRTL ? 'arrow-right' : 'arrow-left';

  const isReceptionist = user?.userType === 'receptionist';
  const assignedDoctorId = user?.assignedDoctorId ? String(user.assignedDoctorId) : '';

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [username, setUsername] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [age, setAge] = useState('');
  const [sex, setSex] = useState<'Male' | 'Female'>('Male');
  const [birthDate, setBirthDate] = useState('');

  const [streetAddress, setStreetAddress] = useState('');
  const [cityName, setCityName] = useState('');
  const [stateName, setStateName] = useState('');
  const [zipCode, setZipCode] = useState('');
  const [countryName, setCountryName] = useState('');
  const [bio, setBio] = useState('');
  const [location, setLocation] = useState('');

  const canSubmit = useMemo(() => {
    if (!username.trim()) return false;
    if (!firstName.trim()) return false;
    if (!lastName.trim()) return false;
    if (!email.trim()) return false;
    if (!password) return false;
    if (!phoneNumber.trim()) return false;
    if (!age.trim()) return false;
    if (!birthDate.trim()) return false;
    if (!cityName.trim()) return false;
    if (!stateName.trim()) return false;
    if (!countryName.trim()) return false;
    return !submitting;
  }, [age, birthDate, cityName, countryName, email, firstName, lastName, password, phoneNumber, stateName, submitting, username]);

  const submit = async () => {
    if (!canSubmit) return;
    setSubmitting(true);
    setError(null);

    try {
      const input: CreatePatientInput = {
        username: username.trim(),
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        password,
        phoneNumber: phoneNumber.trim(),
        age: Number(age),
        sex,
        birthDate: birthDate.trim(),
        streetAddress: streetAddress.trim() || undefined,
        cityName: cityName.trim(),
        stateName: stateName.trim(),
        zipCode: zipCode.trim() || undefined,
        countryName: countryName.trim(),
        bio: bio.trim() || undefined,
        location: location.trim() || undefined,
      };

      const patient = await receptionistService.createPatient(input);
      const patientRef = String((patient as any)?.patientCode || (patient as any)?.patientId || '').trim();
      if (patientRef) {
        router.replace(`/(tabs)/receptionist-tools/patients/${encodeURIComponent(patientRef)}` as any);
      } else {
        router.replace('/(tabs)/receptionist-tools/patients' as any);
      }
    } catch (e: any) {
      setError(String(e?.message || t('receptionist.createPatient.errors.createFailed')));
    } finally {
      setSubmitting(false);
    }
  };

  if (!isReceptionist) {
    return (
      <View className="flex-1 bg-slate-50">
        <View className="px-5 pt-12">
          <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={() => router.back()}>
            <FontAwesome name={backIcon as any} size={18} color="#0F172A" />
          </Pressable>
          <Text className="mt-5 text-xl font-extrabold text-slate-900">{t('receptionist.createPatient.title')}</Text>
          <Text className="mt-2 text-sm font-semibold text-slate-600">{t('receptionist.createPatient.onlyReceptionists')}</Text>
        </View>
      </View>
    );
  }

  if (!assignedDoctorId) {
    return (
      <View className="flex-1 bg-slate-50">
        <View className="px-5 pt-12">
          <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={() => router.back()}>
            <FontAwesome name={backIcon as any} size={18} color="#0F172A" />
          </Pressable>
          <Text className="mt-5 text-xl font-extrabold text-slate-900">{t('receptionist.createPatient.title')}</Text>
          <Text className="mt-2 text-sm font-semibold text-slate-600">{t('receptionist.common.mustAcceptOffer')}</Text>

          <Pressable className="mt-6 rounded-xl bg-indigo-600 px-4 py-3" onPress={() => router.push('/(tabs)/receptionist-tools' as any)}>
            <Text className="text-center font-extrabold text-white">{t('receptionist.jobOffers.title')}</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  return (
    <View className="flex-1 bg-slate-50">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
        <View className="px-5 pt-12">
          <View className="flex-row items-center justify-between" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-white border border-slate-200" onPress={() => router.back()}>
              <FontAwesome name={backIcon as any} size={18} color="#0F172A" />
            </Pressable>
            <Text className="text-xl font-extrabold text-slate-900">{t('receptionist.createPatient.title')}</Text>
            <View className="h-10 w-10" />
          </View>

          {error ? (
            <View className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3">
              <Text className="font-semibold text-rose-700">{error}</Text>
            </View>
          ) : null}

          <View className="mt-6 rounded-2xl border border-slate-200 bg-white p-4">
            <Text className="text-sm font-extrabold text-slate-900">{t('receptionist.createPatient.sections.basicInfo')}</Text>

            <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.createPatient.fields.username')}</Text>
            <TextInput className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3" value={username} onChangeText={setUsername} autoCapitalize="none" style={{ textAlign: isRTL ? 'right' : 'left' }} />

            <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.createPatient.fields.firstName')}</Text>
            <TextInput className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3" value={firstName} onChangeText={setFirstName} style={{ textAlign: isRTL ? 'right' : 'left' }} />

            <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.createPatient.fields.lastName')}</Text>
            <TextInput className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3" value={lastName} onChangeText={setLastName} style={{ textAlign: isRTL ? 'right' : 'left' }} />

            <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.createPatient.fields.email')}</Text>
            <TextInput className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3" value={email} onChangeText={setEmail} autoCapitalize="none" style={{ textAlign: isRTL ? 'right' : 'left' }} />

            <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.createPatient.fields.password')}</Text>
            <TextInput className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3" value={password} onChangeText={setPassword} secureTextEntry style={{ textAlign: isRTL ? 'right' : 'left' }} />

            <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.createPatient.fields.phoneNumber')}</Text>
            <TextInput className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3" value={phoneNumber} onChangeText={setPhoneNumber} style={{ textAlign: isRTL ? 'right' : 'left' }} />

            <View className="mt-3 flex-row gap-3" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
              <View className="flex-1">
                <Text className="text-xs font-bold text-slate-500">{t('receptionist.createPatient.fields.age')}</Text>
                <TextInput className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3" value={age} onChangeText={setAge} keyboardType="numeric" style={{ textAlign: isRTL ? 'right' : 'left' }} />
              </View>
              <View className="flex-1">
                <Text className="text-xs font-bold text-slate-500">{t('receptionist.createPatient.fields.birthDate')}</Text>
                <TextInput
                  className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3"
                  value={birthDate}
                  onChangeText={setBirthDate}
                  autoCapitalize="none"
                  placeholder={t('receptionist.createPatient.placeholders.birthDate')}
                  style={{ textAlign: isRTL ? 'right' : 'left' }}
                />
              </View>
            </View>

            <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.createPatient.fields.sex')}</Text>
            <View className="mt-2 flex-row gap-3" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
              <Pressable className={sex === 'Male' ? 'flex-1 rounded-xl bg-indigo-600 px-4 py-3' : 'flex-1 rounded-xl bg-white border border-slate-200 px-4 py-3'} onPress={() => setSex('Male')}>
                <Text className={sex === 'Male' ? 'text-center font-extrabold text-white' : 'text-center font-extrabold text-slate-900'}>{t('receptionist.createPatient.sex.male')}</Text>
              </Pressable>
              <Pressable className={sex === 'Female' ? 'flex-1 rounded-xl bg-indigo-600 px-4 py-3' : 'flex-1 rounded-xl bg-white border border-slate-200 px-4 py-3'} onPress={() => setSex('Female')}>
                <Text className={sex === 'Female' ? 'text-center font-extrabold text-white' : 'text-center font-extrabold text-slate-900'}>{t('receptionist.createPatient.sex.female')}</Text>
              </Pressable>
            </View>
          </View>

          <View className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
            <Text className="text-sm font-extrabold text-slate-900">{t('receptionist.createPatient.sections.address')}</Text>

            <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.createPatient.fields.streetAddress')}</Text>
            <TextInput className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3" value={streetAddress} onChangeText={setStreetAddress} style={{ textAlign: isRTL ? 'right' : 'left' }} />

            <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.createPatient.fields.city')}</Text>
            <TextInput className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3" value={cityName} onChangeText={setCityName} style={{ textAlign: isRTL ? 'right' : 'left' }} />

            <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.createPatient.fields.state')}</Text>
            <TextInput className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3" value={stateName} onChangeText={setStateName} style={{ textAlign: isRTL ? 'right' : 'left' }} />

            <View className="mt-3 flex-row gap-3" style={{ flexDirection: isRTL ? 'row-reverse' : 'row' }}>
              <View className="flex-1">
                <Text className="text-xs font-bold text-slate-500">{t('receptionist.createPatient.fields.zipCode')}</Text>
                <TextInput className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3" value={zipCode} onChangeText={setZipCode} style={{ textAlign: isRTL ? 'right' : 'left' }} />
              </View>
              <View className="flex-1">
                <Text className="text-xs font-bold text-slate-500">{t('receptionist.createPatient.fields.country')}</Text>
                <TextInput className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3" value={countryName} onChangeText={setCountryName} style={{ textAlign: isRTL ? 'right' : 'left' }} />
              </View>
            </View>
          </View>

          <View className="mt-4 rounded-2xl border border-slate-200 bg-white p-4">
            <Text className="text-sm font-extrabold text-slate-900">{t('receptionist.createPatient.sections.other')}</Text>

            <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.createPatient.fields.location')}</Text>
            <TextInput className="mt-2 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3" value={location} onChangeText={setLocation} style={{ textAlign: isRTL ? 'right' : 'left' }} />

            <Text className="mt-3 text-xs font-bold text-slate-500">{t('receptionist.createPatient.fields.bio')}</Text>
            <TextInput className="mt-2 min-h-24 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3" value={bio} onChangeText={setBio} multiline style={{ textAlign: isRTL ? 'right' : 'left' }} />
          </View>

          <Pressable className={canSubmit ? 'mt-6 rounded-xl bg-indigo-600 px-4 py-4' : 'mt-6 rounded-xl bg-slate-300 px-4 py-4'} onPress={submit} disabled={!canSubmit}>
            {submitting ? <ActivityIndicator color="#FFFFFF" /> : <Text className="text-center text-base font-extrabold text-white">{t('receptionist.createPatient.actions.create')}</Text>}
          </Pressable>
        </View>
      </ScrollView>
    </View>
  );
}

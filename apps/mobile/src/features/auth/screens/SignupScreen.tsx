import React, { useMemo, useState } from 'react';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import * as DocumentPicker from 'expo-document-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Alert, Image, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { apiFetch } from '@/lib/apiClient';
import { setAppLanguage } from '@/lib/i18n';
import { UserType } from '@/shared/auth';

type PickedFile = {
  uri: string;
  name: string;
  type: string;
};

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
      className={active ? 'rounded-2xl bg-hc-primary px-3 py-3' : 'rounded-2xl bg-hc-surface px-3 py-3'}
      onPress={onPress}
    >
      <Text className={active ? 'text-center font-extrabold text-white' : 'text-center font-extrabold text-hc-text'}>{label}</Text>
    </Pressable>
  );
};

export default function SignupScreen() {
  const router = useRouter();
  const { t, i18n } = useTranslation();

  const params = useLocalSearchParams<{ type?: string }>();

  const initialType = useMemo<UserType>(() => {
    const raw = String(params?.type || '').toLowerCase().trim();
    if (raw === 'doctor' || raw === 'patient' || raw === 'receptionist') return raw;
    return 'patient';
  }, [params?.type]);

  const [userType, setUserType] = useState<UserType>(initialType);

  const [profilePhoto, setProfilePhoto] = useState<PickedFile | null>(null);

  const [username, setUsername] = useState('');
  const [firstName, setFirstName] = useState('');
  const [firstNameAr, setFirstNameAr] = useState('');
  const [lastName, setLastName] = useState('');
  const [lastNameAr, setLastNameAr] = useState('');
  const [sex, setSex] = useState<'male' | 'female'>('male');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [birthDate, setBirthDate] = useState('');
  const [streetAddress, setStreetAddress] = useState('');
  const [streetAddressAr, setStreetAddressAr] = useState('');
  const [streetAddressFr, setStreetAddressFr] = useState('');
  const [cityName, setCityName] = useState('');
  const [cityNameAr, setCityNameAr] = useState('');
  const [cityNameFr, setCityNameFr] = useState('');
  const [stateName, setStateName] = useState('');
  const [stateNameAr, setStateNameAr] = useState('');
  const [stateNameFr, setStateNameFr] = useState('');
  const [zipCode, setZipCode] = useState('');
  const [countryName, setCountryName] = useState('');
  const [countryNameAr, setCountryNameAr] = useState('');
  const [countryNameFr, setCountryNameFr] = useState('');

  const [clinicPhoneNumber, setClinicPhoneNumber] = useState('');
  const [specialtyCode, setSpecialtyCode] = useState('');
  const [experience, setExperience] = useState('');
  const [medicalLicense, setMedicalLicense] = useState('');
  const [bio, setBio] = useState('');
  const [bioAr, setBioAr] = useState('');
  const [showClinicPhone, setShowClinicPhone] = useState(true);

  const [submitting, setSubmitting] = useState(false);

  const canSubmitReceptionist = useMemo(() => {
    if (submitting) return false;
    return (
      username.trim().length > 0 &&
      firstName.trim().length > 0 &&
      lastName.trim().length > 0 &&
      email.trim().length > 0 &&
      password.length >= 6 &&
      phoneNumber.trim().length > 0 &&
      birthDate.trim().length > 0 &&
      streetAddress.trim().length > 0 &&
      cityName.trim().length > 0 &&
      stateName.trim().length > 0 &&
      zipCode.trim().length > 0 &&
      countryName.trim().length > 0
    );
  }, [birthDate, cityName, countryName, email, firstName, lastName, password.length, phoneNumber, stateName, streetAddress, submitting, username, zipCode]);

  const canSubmitPatient = useMemo(() => {
    if (submitting) return false;
    return (
      username.trim().length > 0 &&
      firstName.trim().length > 0 &&
      lastName.trim().length > 0 &&
      email.trim().length > 0 &&
      password.length >= 6 &&
      phoneNumber.trim().length > 0 &&
      birthDate.trim().length > 0 &&
      streetAddress.trim().length > 0 &&
      cityName.trim().length > 0 &&
      stateName.trim().length > 0 &&
      zipCode.trim().length > 0 &&
      countryName.trim().length > 0 &&
      Boolean(profilePhoto)
    );
  }, [birthDate, cityName, countryName, email, firstName, lastName, password.length, phoneNumber, profilePhoto, stateName, streetAddress, submitting, username, zipCode]);

  const canSubmitDoctor = useMemo(() => {
    if (submitting) return false;
    return (
      username.trim().length > 0 &&
      firstName.trim().length > 0 &&
      lastName.trim().length > 0 &&
      email.trim().length > 0 &&
      password.length >= 6 &&
      phoneNumber.trim().length > 0 &&
      birthDate.trim().length > 0 &&
      medicalLicense.trim().length > 0 &&
      streetAddress.trim().length > 0 &&
      cityName.trim().length > 0 &&
      stateName.trim().length > 0 &&
      zipCode.trim().length > 0 &&
      countryName.trim().length > 0 &&
      clinicPhoneNumber.trim().length > 0 &&
      specialtyCode.trim().length > 0 &&
      experience.trim().length > 0
    );
  }, [birthDate, cityName, clinicPhoneNumber, countryName, email, experience, firstName, lastName, medicalLicense, password.length, phoneNumber, specialtyCode, stateName, streetAddress, submitting, username, zipCode]);

  const canSubmit = userType === 'patient' ? canSubmitPatient : userType === 'doctor' ? canSubmitDoctor : canSubmitReceptionist;

  const pickProfilePhoto = async () => {
    const res = await DocumentPicker.getDocumentAsync({
      type: 'image/*',
      multiple: false,
      copyToCacheDirectory: true,
    });

    if (res.canceled) return;
    const asset = res.assets?.[0];
    if (!asset?.uri) return;

    setProfilePhoto({
      uri: asset.uri,
      name: asset.name || 'profile.jpg',
      type: asset.mimeType || 'image/jpeg',
    });
  };

  const clearProfilePhoto = () => {
    setProfilePhoto(null);
  };

  const buildFormData = () => {
    const form = new FormData();
    form.append('Username', username.trim());
    form.append('Password', password);
    form.append('Email', email.trim());
    form.append('PhoneNumber', phoneNumber.trim());
    form.append('FirstName', firstName.trim());
    if (firstNameAr.trim().length > 0) {
      form.append('FirstNameAr', firstNameAr.trim());
    }
    form.append('LastName', lastName.trim());
    if (lastNameAr.trim().length > 0) {
      form.append('LastNameAr', lastNameAr.trim());
    }
    form.append('Sex', sex);
    form.append('BirthDate', birthDate.trim());
    form.append('StreetAddress', streetAddress.trim());
    if (streetAddressAr.trim().length > 0) {
      form.append('StreetAddressAr', streetAddressAr.trim());
    }
    if (streetAddressFr.trim().length > 0) {
      form.append('StreetAddressFr', streetAddressFr.trim());
    }
    form.append('CityName', cityName.trim());
    if (cityNameAr.trim().length > 0) {
      form.append('CityNameAr', cityNameAr.trim());
    }
    if (cityNameFr.trim().length > 0) {
      form.append('CityNameFr', cityNameFr.trim());
    }
    form.append('StateName', stateName.trim());
    if (stateNameAr.trim().length > 0) {
      form.append('StateNameAr', stateNameAr.trim());
    }
    if (stateNameFr.trim().length > 0) {
      form.append('StateNameFr', stateNameFr.trim());
    }
    form.append('ZipCode', zipCode.trim());
    form.append('CountryName', countryName.trim());
    if (countryNameAr.trim().length > 0) {
      form.append('CountryNameAr', countryNameAr.trim());
    }
    if (countryNameFr.trim().length > 0) {
      form.append('CountryNameFr', countryNameFr.trim());
    }
    if (bio.trim().length > 0) {
      form.append(userType === 'patient' ? 'PatientBio' : 'Bio', bio.trim());
    }
    if (bioAr.trim().length > 0) {
      form.append(userType === 'patient' ? 'PatientBioAr' : 'BioAr', bioAr.trim());
    }

    if (userType === 'doctor') {
      form.append('ClinicPhoneNumber', clinicPhoneNumber.trim());
      form.append('SpecialtyCode', specialtyCode.trim());
      form.append('Experience', experience.trim());
      form.append('MedicalLicense', medicalLicense.trim());
      form.append('ShowClinicPhone', showClinicPhone ? 'true' : 'false');
    }

    if (profilePhoto) {
      form.append('file', {
        uri: profilePhoto.uri,
        name: profilePhoto.name,
        type: profilePhoto.type,
      } as any);
    }

    return form;
  };

  const onSubmit = async () => {
    if (!canSubmit) return;

    setSubmitting(true);

    try {
      if (userType === 'receptionist') {
        if (profilePhoto) {
          await apiFetch('/api/v1/auth/register/receptionist', {
            method: 'POST',
            body: buildFormData(),
          });
        } else {
          await apiFetch('/api/v1/auth/register/receptionist', {
            method: 'POST',
            body: JSON.stringify({
              username: username.trim(),
              firstName: firstName.trim(),
              firstNameAr: firstNameAr.trim() || undefined,
              lastName: lastName.trim(),
              lastNameAr: lastNameAr.trim() || undefined,
              sex,
              email: email.trim(),
              password,
              phoneNumber: phoneNumber.trim(),
              birthDate: birthDate.trim(),
              streetAddress: streetAddress.trim(),
              streetAddressAr: streetAddressAr.trim() || undefined,
              streetAddressFr: streetAddressFr.trim() || undefined,
              cityName: cityName.trim(),
              cityNameAr: cityNameAr.trim() || undefined,
              cityNameFr: cityNameFr.trim() || undefined,
              stateName: stateName.trim(),
              stateNameAr: stateNameAr.trim() || undefined,
              stateNameFr: stateNameFr.trim() || undefined,
              zipCode: zipCode.trim(),
              countryName: countryName.trim(),
              countryNameAr: countryNameAr.trim() || undefined,
              countryNameFr: countryNameFr.trim() || undefined,
              bio: bio.trim() || undefined,
              bioAr: bioAr.trim() || undefined,
            }),
          });
        }
      }

      if (userType === 'doctor') {
        await apiFetch('/api/v1/auth/register/doctor', {
          method: 'POST',
          body: buildFormData(),
        });
      }

      if (userType === 'patient') {
        await apiFetch('/api/v1/auth/register/patient', {
          method: 'POST',
          body: buildFormData(),
        });
      }

      const successBody =
        userType === 'doctor' || userType === 'patient'
          ? t('auth.signUpSuccess.verifyEmail', {
              defaultValue: 'Account created. Please check your email to verify your account, then sign in.',
            })
          : t('auth.signUpSuccess.body', { defaultValue: 'Your account was created. You can now sign in.' });

      Alert.alert(
        t('auth.signUpSuccess.title', { defaultValue: 'Account created' }),
        successBody,
        [{ text: t('auth.signIn', { defaultValue: 'Sign in' }), onPress: () => router.replace('/login') }]
      );
    } catch (e: any) {
      Alert.alert(t('auth.signUpError.title', { defaultValue: 'Sign up failed' }), String(e?.message || t('chatbot.errorGeneric')));
    } finally {
      setSubmitting(false);
    }
  };

  const Subtitle = useMemo(() => {
    return userType === 'patient'
      ? t('auth.signUpSubtitle.patient', { defaultValue: 'Create a patient account to book appointments and manage records.' })
      : userType === 'doctor'
        ? t('auth.signUpSubtitle.doctor', { defaultValue: 'Create a doctor account to manage your practice and patients.' })
        : t('auth.signUpSubtitle.receptionist', { defaultValue: 'Create a receptionist account to help doctors manage patients.' });
  }, [t, userType]);

  const userTypeLabel = useMemo(() => {
    const key = `auth.${userType}` as any;
    return t(key, { defaultValue: userType });
  }, [t, userType]);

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
          <Text className="text-sm font-extrabold text-hc-text">TBIBI</Text>
        </View>

        <Text className="mt-6 text-4xl font-extrabold text-hc-text">{t('auth.signUp', { defaultValue: 'Sign up' })}</Text>
        <Text className="mt-2 text-base font-semibold text-hc-muted">{Subtitle}</Text>

        <View className="mt-5 flex-row gap-2">
          <LanguagePill active={i18n.language === 'en'} label="EN" onPress={() => setAppLanguage('en')} />
          <LanguagePill active={i18n.language === 'fr'} label="FR" onPress={() => setAppLanguage('fr')} />
          <LanguagePill active={i18n.language === 'ar'} label="AR" onPress={() => setAppLanguage('ar')} />
        </View>
      </View>
      <View className="px-5 pt-7">
        <View className="rounded-3xl bg-hc-surface p-5" style={accountTypeCardShadowStyle}>
          <Text className="text-base font-extrabold text-hc-text">{t('auth.accountType', { defaultValue: 'Account type' })}</Text>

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

          <Pressable className="mt-5" onPress={() => router.replace('/login')} disabled={submitting}>
        <Text className="text-center text-sm font-semibold text-hc-muted">
          {t('auth.alreadyHaveAccount', { defaultValue: 'Already have an account? Sign in.' })}
        </Text>
      </Pressable>

          <View className="mt-7 rounded-3xl bg-white p-4">
            <Text className="text-sm font-extrabold text-hc-text">{t('auth.profilePhoto', { defaultValue: 'Profile photo' })}</Text>
            <View className="mt-3 flex-row items-center gap-4">
              <View className="h-16 w-16 overflow-hidden rounded-2xl bg-hc-surface">
                {profilePhoto ? <Image source={{ uri: profilePhoto.uri }} className="h-16 w-16" /> : null}
              </View>

              <View className="flex-1">
                <Pressable className="rounded-2xl bg-hc-primary px-4 py-3" onPress={pickProfilePhoto}>
                  <Text className="text-center font-extrabold text-white">
                    {profilePhoto
                      ? t('auth.changePhoto', { defaultValue: 'Change photo' })
                      : t('auth.addPhoto', { defaultValue: 'Add photo' })}
                  </Text>
                </Pressable>
                {profilePhoto ? (
                  <Pressable className="mt-2 rounded-2xl bg-hc-surface px-4 py-3" onPress={clearProfilePhoto}>
                    <Text className="text-center font-extrabold text-hc-text">{t('common.remove', { defaultValue: 'Remove' })}</Text>
                  </Pressable>
                ) : null}
                {userType === 'patient' ? (
                  <Text className="mt-2 text-xs font-semibold text-hc-muted">
                    {t('auth.photoRequired.patient', { defaultValue: 'Required for patient accounts.' })}
                  </Text>
                ) : null}
              </View>
            </View>
          </View>

          {userType === 'doctor' ? (
            <View className="mt-7 rounded-3xl bg-white p-4">
              <Text className="text-sm font-extrabold text-hc-text">{t('auth.doctorInfo', { defaultValue: 'Doctor details' })}</Text>

              <View className="mt-4">
                <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.medicalLicense', { defaultValue: 'Medical license' })}</Text>
                <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={medicalLicense} onChangeText={setMedicalLicense} />
              </View>

              <View className="mt-4">
                <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.clinicPhoneNumber', { defaultValue: 'Clinic phone number' })}</Text>
                <TextInput
                  className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base"
                  value={clinicPhoneNumber}
                  onChangeText={setClinicPhoneNumber}
                />
              </View>

              <View className="mt-4">
                <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.specialtyCode', { defaultValue: 'Specialty code' })}</Text>
                <TextInput
                  className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base"
                  value={specialtyCode}
                  onChangeText={setSpecialtyCode}
                />
              </View>

              <View className="mt-4">
                <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.experience', { defaultValue: 'Experience' })}</Text>
                <TextInput
                  className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base"
                  value={experience}
                  onChangeText={setExperience}
                />
              </View>

              <Pressable className="mt-4 flex-row items-center justify-between" onPress={() => setShowClinicPhone((v) => !v)}>
                <Text className="text-sm font-semibold text-hc-text">{t('auth.showClinicPhone', { defaultValue: 'Show clinic phone on profile' })}</Text>
                <View className={showClinicPhone ? 'h-7 w-12 rounded-full bg-hc-primary p-1' : 'h-7 w-12 rounded-full bg-hc-border p-1'}>
                  <View className={showClinicPhone ? 'h-5 w-5 self-end rounded-full bg-white' : 'h-5 w-5 self-start rounded-full bg-white'} />
                </View>
              </Pressable>
            </View>
          ) : null}

          <View className="mt-7">
            <Text className="text-base font-extrabold text-hc-text">{t('auth.details', { defaultValue: 'Your details' })}</Text>

            <View className="mt-4">
              <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.username', { defaultValue: 'Username' })}</Text>
              <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={username} onChangeText={setUsername} />
            </View>

            <View className="mt-4">
              <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.firstName', { defaultValue: 'First name' })}</Text>
              <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={firstName} onChangeText={setFirstName} />
            </View>

            <View className="mt-4">
              <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.lastName', { defaultValue: 'Last name' })}</Text>
              <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={lastName} onChangeText={setLastName} />
            </View>

            <View className="mt-4">
              <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.sex.label', { defaultValue: 'Sex' })}</Text>
              <View className="flex-row gap-3">
                <View className="flex-1">
                  <TypeButton label={t('auth.sex.male', { defaultValue: 'Male' })} active={sex === 'male'} onPress={() => setSex('male')} />
                </View>
                <View className="flex-1">
                  <TypeButton label={t('auth.sex.female', { defaultValue: 'Female' })} active={sex === 'female'} onPress={() => setSex('female')} />
                </View>
              </View>
            </View>

            <View className="mt-4">
              <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.email', { defaultValue: 'Email' })}</Text>
              <TextInput
                className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                value={email}
                onChangeText={setEmail}
              />
            </View>

            <View className="mt-4">
              <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.password', { defaultValue: 'Password' })}</Text>
              <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" secureTextEntry value={password} onChangeText={setPassword} />
            </View>

            <View className="mt-4">
              <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.phoneNumber', { defaultValue: 'Phone number' })}</Text>
              <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={phoneNumber} onChangeText={setPhoneNumber} />
            </View>

            <View className="mt-4">
              <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.birthDate', { defaultValue: 'Birth date' })}</Text>
              <TextInput
                className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base"
                value={birthDate}
                onChangeText={setBirthDate}
                placeholder={t('common.placeholders.dateYmd', { defaultValue: 'YYYY-MM-DD' })}
              />
            </View>

            <View className="mt-4">
              <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.streetAddress', { defaultValue: 'Street address' })}</Text>
              <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={streetAddress} onChangeText={setStreetAddress} />
            </View>

            <View className="mt-4">
              <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.cityName', { defaultValue: 'City' })}</Text>
              <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={cityName} onChangeText={setCityName} />
            </View>

            <View className="mt-4">
              <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.stateName', { defaultValue: 'State' })}</Text>
              <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={stateName} onChangeText={setStateName} />
            </View>

            <View className="mt-4">
              <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.zipCode', { defaultValue: 'Zip code' })}</Text>
              <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={zipCode} onChangeText={setZipCode} />
            </View>

            <View className="mt-4">
              <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.countryName', { defaultValue: 'Country' })}</Text>
              <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={countryName} onChangeText={setCountryName} />
            </View>

            <View className="mt-4">
              <Text className="mb-2 text-sm font-semibold text-hc-muted">{t('auth.bio', { defaultValue: 'Bio (optional)' })}</Text>
              <TextInput
                className="min-h-[96px] rounded-2xl border border-hc-border bg-white px-4 py-3 text-base"
                value={bio}
                onChangeText={setBio}
                multiline
                textAlignVertical="top"
              />
            </View>

            <View className="mt-7 rounded-3xl bg-white p-4">
              <Text className="text-sm font-extrabold text-hc-text">
                {t('auth.localizedFields.title', { defaultValue: 'Localized fields (recommended)' })}
              </Text>
              <Text className="mt-2 text-xs font-semibold text-hc-muted">
                {t('auth.localizedFields.hint', {
                  defaultValue:
                    'Adding Arabic and French versions improves search, trust, and adoption. For addresses, French may differ from English—please fill it when possible.',
                })}
              </Text>

              <View className="mt-4">
                <Text className="mb-2 text-sm font-semibold text-hc-muted">
                  {`${t('auth.firstName', { defaultValue: 'First name' })} ${t('common.languageSuffix.arabic', { defaultValue: '(Arabic)' })}`}
                </Text>
                <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={firstNameAr} onChangeText={setFirstNameAr} />
              </View>

              <View className="mt-4">
                <Text className="mb-2 text-sm font-semibold text-hc-muted">
                  {`${t('auth.lastName', { defaultValue: 'Last name' })} ${t('common.languageSuffix.arabic', { defaultValue: '(Arabic)' })}`}
                </Text>
                <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={lastNameAr} onChangeText={setLastNameAr} />
              </View>

              <View className="mt-4">
                <Text className="mb-2 text-sm font-semibold text-hc-muted">
                  {`${t('auth.streetAddress', { defaultValue: 'Street address' })} ${t('common.languageSuffix.arabic', { defaultValue: '(Arabic)' })}`}
                </Text>
                <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={streetAddressAr} onChangeText={setStreetAddressAr} />
              </View>

              <View className="mt-4">
                <Text className="mb-2 text-sm font-semibold text-hc-muted">
                  {`${t('auth.cityName', { defaultValue: 'City' })} ${t('common.languageSuffix.arabic', { defaultValue: '(Arabic)' })}`}
                </Text>
                <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={cityNameAr} onChangeText={setCityNameAr} />
              </View>

              <View className="mt-4">
                <Text className="mb-2 text-sm font-semibold text-hc-muted">
                  {`${t('auth.stateName', { defaultValue: 'State' })} ${t('common.languageSuffix.arabic', { defaultValue: '(Arabic)' })}`}
                </Text>
                <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={stateNameAr} onChangeText={setStateNameAr} />
              </View>

              <View className="mt-4">
                <Text className="mb-2 text-sm font-semibold text-hc-muted">
                  {`${t('auth.countryName', { defaultValue: 'Country' })} ${t('common.languageSuffix.arabic', { defaultValue: '(Arabic)' })}`}
                </Text>
                <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={countryNameAr} onChangeText={setCountryNameAr} />
              </View>

              <View className="mt-6">
                <Text className="text-sm font-extrabold text-hc-text">
                  {t('auth.frenchAddressFields', { defaultValue: 'French address (recommended)' })}
                </Text>
              </View>

              <View className="mt-4">
                <Text className="mb-2 text-sm font-semibold text-hc-muted">
                  {`${t('auth.streetAddress', { defaultValue: 'Street address' })} ${t('common.languageSuffix.french', { defaultValue: '(French)' })}`}
                </Text>
                <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={streetAddressFr} onChangeText={setStreetAddressFr} />
              </View>

              <View className="mt-4">
                <Text className="mb-2 text-sm font-semibold text-hc-muted">
                  {`${t('auth.cityName', { defaultValue: 'City' })} ${t('common.languageSuffix.french', { defaultValue: '(French)' })}`}
                </Text>
                <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={cityNameFr} onChangeText={setCityNameFr} />
              </View>

              <View className="mt-4">
                <Text className="mb-2 text-sm font-semibold text-hc-muted">
                  {`${t('auth.stateName', { defaultValue: 'State' })} ${t('common.languageSuffix.french', { defaultValue: '(French)' })}`}
                </Text>
                <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={stateNameFr} onChangeText={setStateNameFr} />
              </View>

              <View className="mt-4">
                <Text className="mb-2 text-sm font-semibold text-hc-muted">
                  {`${t('auth.countryName', { defaultValue: 'Country' })} ${t('common.languageSuffix.french', { defaultValue: '(French)' })}`}
                </Text>
                <TextInput className="rounded-2xl border border-hc-border bg-white px-4 py-3 text-base" value={countryNameFr} onChangeText={setCountryNameFr} />
              </View>

              <View className="mt-4">
                <Text className="mb-2 text-sm font-semibold text-hc-muted">
                  {`${t('auth.bio', { defaultValue: 'Bio (optional)' })} ${t('common.languageSuffix.arabic', { defaultValue: '(Arabic)' })}`}
                </Text>
                <TextInput
                  className="min-h-[96px] rounded-2xl border border-hc-border bg-white px-4 py-3 text-base"
                  value={bioAr}
                  onChangeText={setBioAr}
                  multiline
                  textAlignVertical="top"
                />
              </View>
            </View>

            <Pressable
              className={canSubmit ? 'mt-7 rounded-2xl bg-hc-primary px-4 py-4' : 'mt-7 rounded-2xl bg-hc-border px-4 py-4'}
              onPress={onSubmit}
              disabled={!canSubmit}
            >
              <Text className="text-center text-base font-extrabold text-white">
                {submitting ? t('auth.signingUp', { defaultValue: 'Signing up...' }) : userTypeLabel}
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </ScrollView>
  );
}

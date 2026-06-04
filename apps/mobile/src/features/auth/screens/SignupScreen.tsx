import React, { useMemo, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';
import FontAwesome from '@expo/vector-icons/FontAwesome';

import { apiFetch } from '@/lib/apiClient';
import { setAppLanguage } from '@/lib/i18n';
import { UserType } from '@/shared/auth';

import {
  AuthButton,
  FormSection,
  StepIndicator,
  ErrorBanner,
  LanguageSwitcher,
} from '../components';
import { StepIdentity, StepContact, StepAddress, StepRoleDetails } from './steps';

type PickedFile = {
  uri: string;
  name: string;
  type: string;
};

const TOTAL_STEPS = 4;

function validateEmail(email: string) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function validateDate(date: string) {
  return /^\d{4}-\d{2}-\d{2}$/.test(date);
}

export default function SignupScreen() {
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const params = useLocalSearchParams<{ type?: string }>();

  const initialType = useMemo<UserType>(() => {
    const raw = String(params?.type || '').toLowerCase().trim();
    if (raw === 'doctor' || raw === 'patient' || raw === 'receptionist') return raw;
    return 'patient';
  }, [params?.type]);

  const [step, setStep] = useState(0);

  const [userType, setUserType] = useState<UserType>(initialType);
  const [profilePhoto, setProfilePhoto] = useState<PickedFile | null>(null);
  const [username, setUsername] = useState('');
  const [cin, setCin] = useState('');
  const [firstName, setFirstName] = useState('');
  const [firstNameAr, setFirstNameAr] = useState('');
  const [lastName, setLastName] = useState('');
  const [lastNameAr, setLastNameAr] = useState('');
  const [sex, setSex] = useState<'male' | 'female'>('male');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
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
  const [bio, setBio] = useState('');
  const [bioAr, setBioAr] = useState('');
  const [clinicPhoneNumber, setClinicPhoneNumber] = useState('');
  const [specialtyCode, setSpecialtyCode] = useState('');
  const [experience, setExperience] = useState('');
  const [medicalLicense, setMedicalLicense] = useState('');
  const [showClinicPhone, setShowClinicPhone] = useState(true);

  const [errors, setErrors] = useState<Record<string, string | undefined>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [registrationSuccess, setRegistrationSuccess] = useState(false);

  const validateStep = (s: number): boolean => {
    const nextErrors: Record<string, string | undefined> = {};

    if (s === 0) {
      if (!username.trim()) nextErrors.username = t('auth.errors.required', { defaultValue: 'Required' });
      if (!cin.trim()) nextErrors.cin = t('auth.errors.required', { defaultValue: 'Required' });
      if (!firstName.trim()) nextErrors.firstName = t('auth.errors.required', { defaultValue: 'Required' });
      if (!lastName.trim()) nextErrors.lastName = t('auth.errors.required', { defaultValue: 'Required' });
      if (!birthDate.trim()) nextErrors.birthDate = t('auth.errors.required', { defaultValue: 'Required' });
      else if (!validateDate(birthDate)) nextErrors.birthDate = t('auth.errors.invalidDate', { defaultValue: 'Use YYYY-MM-DD' });
      if (userType === 'patient' && !profilePhoto) {
        nextErrors.profilePhoto = t('auth.errors.required', { defaultValue: 'Required' });
      }
    }

    if (s === 1) {
      if (!email.trim()) nextErrors.email = t('auth.errors.required', { defaultValue: 'Required' });
      else if (!validateEmail(email)) nextErrors.email = t('auth.errors.invalidEmail', { defaultValue: 'Invalid email' });
      if (!phoneNumber.trim()) nextErrors.phoneNumber = t('auth.errors.required', { defaultValue: 'Required' });
      if (password.length < 6) nextErrors.password = t('auth.errors.passwordMin', { defaultValue: 'At least 6 characters' });
      if (password !== confirmPassword) nextErrors.confirmPassword = t('auth.errors.passwordMismatch', { defaultValue: 'Passwords do not match' });
    }

    if (s === 2) {
      if (!streetAddress.trim()) nextErrors.streetAddress = t('auth.errors.required', { defaultValue: 'Required' });
      if (!cityName.trim()) nextErrors.cityName = t('auth.errors.required', { defaultValue: 'Required' });
      if (!stateName.trim()) nextErrors.stateName = t('auth.errors.required', { defaultValue: 'Required' });
      if (!zipCode.trim()) nextErrors.zipCode = t('auth.errors.required', { defaultValue: 'Required' });
      if (!countryName.trim()) nextErrors.countryName = t('auth.errors.required', { defaultValue: 'Required' });
    }

    if (s === 3 && userType === 'doctor') {
      if (!medicalLicense.trim()) nextErrors.medicalLicense = t('auth.errors.required', { defaultValue: 'Required' });
      if (!clinicPhoneNumber.trim()) nextErrors.clinicPhoneNumber = t('auth.errors.required', { defaultValue: 'Required' });
      if (!specialtyCode.trim()) nextErrors.specialtyCode = t('auth.errors.required', { defaultValue: 'Required' });
      if (!experience.trim()) nextErrors.experience = t('auth.errors.required', { defaultValue: 'Required' });
    }

    setErrors(nextErrors);
    return Object.keys(nextErrors).length === 0;
  };

  const onNext = () => {
    if (!validateStep(step)) return;
    if (step < TOTAL_STEPS - 1) {
      setStep((s) => s + 1);
      setSubmitError(null);
    }
  };

  const onBack = () => {
    if (step > 0) {
      setStep((s) => s - 1);
      setErrors({});
      setSubmitError(null);
    }
  };

  const appendFile = async (form: FormData, fieldName: string, file: PickedFile) => {
    if (Platform.OS === 'web') {
      const res = await fetch(file.uri);
      const blob = await res.blob();
      form.append(fieldName, blob, file.name);
    } else {
      form.append(fieldName, {
        uri: file.uri,
        name: file.name,
        type: file.type,
      } as any);
    }
  };

  const buildFormData = async () => {
    const form = new FormData();
    form.append('Type', userType);
    form.append('Username', username.trim());
    form.append('CIN', cin.trim());
    form.append('Password', password);
    form.append('Email', email.trim());
    form.append('PhoneNumber', phoneNumber.trim());
    form.append('FirstName', firstName.trim());
    if (firstNameAr.trim()) form.append('FirstNameAr', firstNameAr.trim());
    form.append('LastName', lastName.trim());
    if (lastNameAr.trim()) form.append('LastNameAr', lastNameAr.trim());
    form.append('Sex', sex);
    form.append('BirthDate', birthDate.trim());
    form.append('StreetAddress', streetAddress.trim());
    if (streetAddressAr.trim()) form.append('StreetAddressAr', streetAddressAr.trim());
    if (streetAddressFr.trim()) form.append('StreetAddressFr', streetAddressFr.trim());
    form.append('CityName', cityName.trim());
    if (cityNameAr.trim()) form.append('CityNameAr', cityNameAr.trim());
    if (cityNameFr.trim()) form.append('CityNameFr', cityNameFr.trim());
    form.append('StateName', stateName.trim());
    if (stateNameAr.trim()) form.append('StateNameAr', stateNameAr.trim());
    if (stateNameFr.trim()) form.append('StateNameFr', stateNameFr.trim());
    form.append('ZipCode', zipCode.trim());
    form.append('CountryName', countryName.trim());
    if (countryNameAr.trim()) form.append('CountryNameAr', countryNameAr.trim());
    if (countryNameFr.trim()) form.append('CountryNameFr', countryNameFr.trim());
    if (bio.trim()) form.append(userType === 'patient' ? 'PatientBio' : 'Bio', bio.trim());
    if (bioAr.trim()) form.append(userType === 'patient' ? 'PatientBioAr' : 'BioAr', bioAr.trim());

    if (userType === 'doctor') {
      form.append('ClinicPhoneNumber', clinicPhoneNumber.trim());
      form.append('SpecialtyCode', specialtyCode.trim());
      form.append('Experience', experience.trim());
      form.append('MedicalLicense', medicalLicense.trim());
      form.append('ShowClinicPhone', showClinicPhone ? 'true' : 'false');
    }

    if (profilePhoto) {
      await appendFile(form, 'file', profilePhoto);
    }

    return form;
  };

  const resetForm = () => {
    setStep(0);
    setProfilePhoto(null);
    setUsername('');
    setCin('');
    setFirstName('');
    setFirstNameAr('');
    setLastName('');
    setLastNameAr('');
    setSex('male');
    setEmail('');
    setPassword('');
    setConfirmPassword('');
    setPhoneNumber('');
    setBirthDate('');
    setStreetAddress('');
    setStreetAddressAr('');
    setStreetAddressFr('');
    setCityName('');
    setCityNameAr('');
    setCityNameFr('');
    setStateName('');
    setStateNameAr('');
    setStateNameFr('');
    setZipCode('');
    setCountryName('');
    setCountryNameAr('');
    setCountryNameFr('');
    setBio('');
    setBioAr('');
    setClinicPhoneNumber('');
    setSpecialtyCode('');
    setExperience('');
    setMedicalLicense('');
    setShowClinicPhone(true);
    setErrors({});
    setSubmitError(null);
  };

  const onSubmit = async () => {
    if (!validateStep(step)) return;
    setSubmitting(true);
    setSubmitError(null);

    try {
      const form = await buildFormData();
      await apiFetch('/api/v1/auth/register', {
        method: 'POST',
        body: form,
      });

      const successBody =
        userType === 'doctor' || userType === 'patient'
          ? t('auth.signUpSuccess.verifyEmail', {
              defaultValue: 'Account created. Please check your email to verify your account, then sign in.',
            })
          : t('auth.signUpSuccess.body', { defaultValue: 'Your account was created. You can now sign in.' });

      setRegistrationSuccess(true);
    } catch (e: any) {
      setSubmitError(String(e?.message || t('chatbot.errorGeneric')));
    } finally {
      setSubmitting(false);
    }
  };

  const stepTitles = [
    t('auth.step.identity', { defaultValue: 'Who are you?' }),
    t('auth.step.contact', { defaultValue: 'Contact & Security' }),
    t('auth.step.address', { defaultValue: 'Your Address' }),
    t('auth.step.roleDetails', { defaultValue: 'Final Details' }),
  ];

  const stepSubtitles = [
    t('auth.step.identitySubtitle', { defaultValue: 'Tell us a bit about yourself.' }),
    t('auth.step.contactSubtitle', { defaultValue: 'How can we reach you?' }),
    t('auth.step.addressSubtitle', { defaultValue: 'Where are you located?' }),
    userType === 'doctor'
      ? t('auth.step.doctorSubtitle', { defaultValue: 'Professional details.' })
      : t('auth.step.finalSubtitle', { defaultValue: 'Almost done.' }),
  ];

  const Wrapper = Platform.OS === 'ios' ? KeyboardAvoidingView : View;
  const wrapperProps = Platform.OS === 'ios' ? { behavior: 'padding' as const, className: 'flex-1' } : { className: 'flex-1' };

  if (registrationSuccess) {
    const successBody =
      userType === 'doctor' || userType === 'patient'
        ? t('auth.signUpSuccess.verifyEmail', {
            defaultValue: 'Account created. Please check your email to verify your account, then sign in.',
          })
        : t('auth.signUpSuccess.body', { defaultValue: 'Your account was created. You can now sign in.' });

    return (
      <Wrapper {...wrapperProps}>
        <ScrollView className="flex-1 bg-hc-bg" contentContainerStyle={{ paddingBottom: 40, flexGrow: 1, justifyContent: 'center' }}>
          <View className="px-5 py-10">
            <View className="items-center">
              <View className="h-20 w-20 items-center justify-center rounded-full bg-hc-success/10">
                <FontAwesome name="check" size={36} color="#10B981" />
              </View>
              <Text className="mt-6 text-2xl font-extrabold text-hc-text">
                {t('auth.signUpSuccess.title', { defaultValue: 'Account created' })}
              </Text>
              <Text className="mt-3 text-center text-base text-hc-muted leading-6">
                {successBody}
              </Text>
            </View>
            <View className="mt-8">
              <AuthButton
                title={t('auth.signIn', { defaultValue: 'Sign in' })}
                onPress={() => {
                  resetForm();
                  router.replace('/login');
                }}
              />
            </View>
          </View>
        </ScrollView>
      </Wrapper>
    );
  }

  return (
    <Wrapper {...wrapperProps}>
      <ScrollView className="flex-1 bg-hc-bg" contentContainerStyle={{ paddingBottom: 40 }}>
        {/* Hero */}
        <View className="relative overflow-hidden bg-hc-primary px-5 pb-8 pt-14">
          <View className="absolute -right-10 -top-10 h-40 w-40 rounded-full bg-white opacity-10" />
          <View className="absolute -bottom-6 -left-6 h-24 w-24 rounded-full bg-white opacity-10" />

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
              <FontAwesome name="user-plus" size={28} color="#fff" />
            </View>
            <Text className="mt-4 text-3xl font-extrabold text-white">
              {t('auth.signUp', { defaultValue: 'Sign up' })}
            </Text>

            <Pressable
              className="mt-3 rounded-2xl bg-white/15 px-4 py-2"
              onPress={() => router.push('/login')}
            >
              <Text className="text-xs font-extrabold text-white">
                {t('auth.alreadyHaveAccount', { defaultValue: 'Already have an account? Sign in' })}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Content */}
        <View className="-mt-4 px-5">
          <FormSection>
            <View className="items-center">
              <StepIndicator total={TOTAL_STEPS} current={step} />
              <Text className="mt-3 text-lg font-extrabold text-hc-text">{stepTitles[step]}</Text>
              <Text className="text-sm font-semibold text-hc-muted">{stepSubtitles[step]}</Text>
            </View>

            <View className="mt-6">
              {step === 0 && (
                <StepIdentity
                  userType={userType}
                  onChangeUserType={(t) => {
                    setUserType(t);
                    setErrors((e) => ({ ...e, profilePhoto: undefined }));
                  }}
                  profilePhoto={profilePhoto}
                  onChangeProfilePhoto={setProfilePhoto}
                  username={username}
                  onChangeUsername={setUsername}
                  cin={cin}
                  onChangeCin={setCin}
                  firstName={firstName}
                  onChangeFirstName={setFirstName}
                  firstNameAr={firstNameAr}
                  onChangeFirstNameAr={setFirstNameAr}
                  lastName={lastName}
                  onChangeLastName={setLastName}
                  lastNameAr={lastNameAr}
                  onChangeLastNameAr={setLastNameAr}
                  sex={sex}
                  onChangeSex={setSex}
                  birthDate={birthDate}
                  onChangeBirthDate={setBirthDate}
                  errors={errors}
                />
              )}

              {step === 1 && (
                <StepContact
                  email={email}
                  onChangeEmail={setEmail}
                  phoneNumber={phoneNumber}
                  onChangePhoneNumber={setPhoneNumber}
                  password={password}
                  onChangePassword={setPassword}
                  confirmPassword={confirmPassword}
                  onChangeConfirmPassword={setConfirmPassword}
                  errors={errors}
                />
              )}

              {step === 2 && (
                <StepAddress
                  streetAddress={streetAddress}
                  onChangeStreetAddress={setStreetAddress}
                  cityName={cityName}
                  onChangeCityName={setCityName}
                  stateName={stateName}
                  onChangeStateName={setStateName}
                  zipCode={zipCode}
                  onChangeZipCode={setZipCode}
                  countryName={countryName}
                  onChangeCountryName={setCountryName}
                  streetAddressAr={streetAddressAr}
                  onChangeStreetAddressAr={setStreetAddressAr}
                  cityNameAr={cityNameAr}
                  onChangeCityNameAr={setCityNameAr}
                  stateNameAr={stateNameAr}
                  onChangeStateNameAr={setStateNameAr}
                  countryNameAr={countryNameAr}
                  onChangeCountryNameAr={setCountryNameAr}
                  streetAddressFr={streetAddressFr}
                  onChangeStreetAddressFr={setStreetAddressFr}
                  cityNameFr={cityNameFr}
                  onChangeCityNameFr={setCityNameFr}
                  stateNameFr={stateNameFr}
                  onChangeStateNameFr={setStateNameFr}
                  countryNameFr={countryNameFr}
                  onChangeCountryNameFr={setCountryNameFr}
                  errors={errors}
                />
              )}

              {step === 3 && (
                <StepRoleDetails
                  userType={userType}
                  medicalLicense={medicalLicense}
                  onChangeMedicalLicense={setMedicalLicense}
                  clinicPhoneNumber={clinicPhoneNumber}
                  onChangeClinicPhoneNumber={setClinicPhoneNumber}
                  specialtyCode={specialtyCode}
                  onChangeSpecialtyCode={setSpecialtyCode}
                  experience={experience}
                  onChangeExperience={setExperience}
                  showClinicPhone={showClinicPhone}
                  onChangeShowClinicPhone={setShowClinicPhone}
                  bio={bio}
                  onChangeBio={setBio}
                  bioAr={bioAr}
                  onChangeBioAr={setBioAr}
                  errors={errors}
                />
              )}
            </View>

            <View className="mt-4">
              <ErrorBanner message={submitError} />
            </View>

            {/* Navigation buttons */}
            <View className="mt-6 flex-row items-center gap-3">
              {step > 0 ? (
                <Pressable
                  className="flex-1 rounded-2xl bg-hc-surface px-4 py-4"
                  onPress={onBack}
                  disabled={submitting}
                >
                  <Text className="text-center text-base font-extrabold text-hc-text">
                    {t('common.back', { defaultValue: 'Back' })}
                  </Text>
                </Pressable>
              ) : null}

              {step < TOTAL_STEPS - 1 ? (
                <Pressable
                  className="flex-1 rounded-2xl bg-hc-primary px-4 py-4"
                  onPress={onNext}
                  disabled={submitting}
                >
                  <Text className="text-center text-base font-extrabold text-white">
                    {t('common.next', { defaultValue: 'Next' })}
                  </Text>
                </Pressable>
              ) : (
                <View className="flex-1">
                  <AuthButton
                    title={submitting ? t('auth.signingUp', { defaultValue: 'Signing up...' }) : t('auth.createAccount', { defaultValue: 'Create account' })}
                    onPress={onSubmit}
                    disabled={submitting}
                    loading={submitting}
                    variant="primary"
                  />
                </View>
              )}
            </View>

            <View className="mt-5 items-center">
              <Pressable onPress={() => router.replace('/login')} disabled={submitting}>
                <Text className="text-sm font-semibold text-hc-primarySoft">
                  {t('auth.alreadyHaveAccount', { defaultValue: 'Already have an account? Sign in.' })}
                </Text>
              </Pressable>
            </View>
          </FormSection>
        </View>

        <View className="mt-6 items-center px-5">
          <LanguageSwitcher
            activeLanguage={i18n.language}
            onChange={(lang) => setAppLanguage(lang)}
          />
        </View>
      </ScrollView>
    </Wrapper>
  );
}

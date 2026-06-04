import React, { useState } from 'react';
import { View, Text, Pressable } from 'react-native';
import { useTranslation } from 'react-i18next';
import FontAwesome from '@expo/vector-icons/FontAwesome';

import { AuthInput } from '../../components';

interface StepAddressProps {
  streetAddress: string;
  onChangeStreetAddress: (v: string) => void;
  cityName: string;
  onChangeCityName: (v: string) => void;
  stateName: string;
  onChangeStateName: (v: string) => void;
  zipCode: string;
  onChangeZipCode: (v: string) => void;
  countryName: string;
  onChangeCountryName: (v: string) => void;
  streetAddressAr: string;
  onChangeStreetAddressAr: (v: string) => void;
  cityNameAr: string;
  onChangeCityNameAr: (v: string) => void;
  stateNameAr: string;
  onChangeStateNameAr: (v: string) => void;
  countryNameAr: string;
  onChangeCountryNameAr: (v: string) => void;
  streetAddressFr: string;
  onChangeStreetAddressFr: (v: string) => void;
  cityNameFr: string;
  onChangeCityNameFr: (v: string) => void;
  stateNameFr: string;
  onChangeStateNameFr: (v: string) => void;
  countryNameFr: string;
  onChangeCountryNameFr: (v: string) => void;
  errors: Record<string, string | undefined>;
}

export default function StepAddress({
  streetAddress,
  onChangeStreetAddress,
  cityName,
  onChangeCityName,
  stateName,
  onChangeStateName,
  zipCode,
  onChangeZipCode,
  countryName,
  onChangeCountryName,
  streetAddressAr,
  onChangeStreetAddressAr,
  cityNameAr,
  onChangeCityNameAr,
  stateNameAr,
  onChangeStateNameAr,
  countryNameAr,
  onChangeCountryNameAr,
  streetAddressFr,
  onChangeStreetAddressFr,
  cityNameFr,
  onChangeCityNameFr,
  stateNameFr,
  onChangeStateNameFr,
  countryNameFr,
  onChangeCountryNameFr,
  errors,
}: StepAddressProps) {
  const { t } = useTranslation();
  const [showLocalized, setShowLocalized] = useState(false);

  return (
    <View className="gap-4">
      <Text className="text-base font-extrabold text-hc-text">
        {t('auth.address', { defaultValue: 'Address' })}
      </Text>

      <AuthInput
        label={t('auth.streetAddress', { defaultValue: 'Street address' })}
        icon="home"
        value={streetAddress}
        onChangeText={onChangeStreetAddress}
        error={errors.streetAddress}
      />

      <View className="flex-row gap-3">
        <View className="flex-1">
          <AuthInput
            label={t('auth.cityName', { defaultValue: 'City' })}
            value={cityName}
            onChangeText={onChangeCityName}
            error={errors.cityName}
          />
        </View>
        <View className="flex-1">
          <AuthInput
            label={t('auth.stateName', { defaultValue: 'State' })}
            value={stateName}
            onChangeText={onChangeStateName}
            error={errors.stateName}
          />
        </View>
      </View>

      <View className="flex-row gap-3">
        <View className="flex-1">
          <AuthInput
            label={t('auth.zipCode', { defaultValue: 'Zip code' })}
            value={zipCode}
            onChangeText={onChangeZipCode}
            error={errors.zipCode}
            keyboardType="number-pad"
          />
        </View>
        <View className="flex-1">
          <AuthInput
            label={t('auth.countryName', { defaultValue: 'Country' })}
            value={countryName}
            onChangeText={onChangeCountryName}
            error={errors.countryName}
          />
        </View>
      </View>

      <Pressable
        className="mt-2 flex-row items-center gap-2 self-start rounded-xl bg-hc-surface px-3 py-2"
        onPress={() => setShowLocalized((v) => !v)}
      >
        <FontAwesome name={showLocalized ? 'chevron-up' : 'chevron-down'} size={12} color="#6B7280" />
        <Text className="text-sm font-semibold text-hc-muted">
          {showLocalized
            ? t('auth.hideLocalizedFields', { defaultValue: 'Hide Arabic / French fields' })
            : t('auth.showLocalizedFields', { defaultValue: 'Add Arabic / French address' })}
        </Text>
      </Pressable>

      {showLocalized ? (
        <View className="mt-2 gap-4">
          <Text className="text-sm font-extrabold text-hc-text">
            {t('auth.localizedFields.title', { defaultValue: 'Localized fields (recommended)' })}
          </Text>

          <AuthInput
            label={`${t('auth.streetAddress', { defaultValue: 'Street address' })} ${t('common.languageSuffix.arabic', { defaultValue: '(AR)' })}`}
            value={streetAddressAr}
            onChangeText={onChangeStreetAddressAr}
            placeholder={t('common.optional', { defaultValue: 'Optional' })}
          />

          <View className="flex-row gap-3">
            <View className="flex-1">
              <AuthInput
                label={`${t('auth.cityName', { defaultValue: 'City' })} ${t('common.languageSuffix.arabic', { defaultValue: '(AR)' })}`}
                value={cityNameAr}
                onChangeText={onChangeCityNameAr}
                placeholder={t('common.optional', { defaultValue: 'Optional' })}
              />
            </View>
            <View className="flex-1">
              <AuthInput
                label={`${t('auth.stateName', { defaultValue: 'State' })} ${t('common.languageSuffix.arabic', { defaultValue: '(AR)' })}`}
                value={stateNameAr}
                onChangeText={onChangeStateNameAr}
                placeholder={t('common.optional', { defaultValue: 'Optional' })}
              />
            </View>
          </View>

          <AuthInput
            label={`${t('auth.countryName', { defaultValue: 'Country' })} ${t('common.languageSuffix.arabic', { defaultValue: '(AR)' })}`}
            value={countryNameAr}
            onChangeText={onChangeCountryNameAr}
            placeholder={t('common.optional', { defaultValue: 'Optional' })}
          />

          <Text className="text-sm font-extrabold text-hc-text">
            {t('auth.frenchAddressFields', { defaultValue: 'French address (recommended)' })}
          </Text>

          <AuthInput
            label={`${t('auth.streetAddress', { defaultValue: 'Street address' })} ${t('common.languageSuffix.french', { defaultValue: '(FR)' })}`}
            value={streetAddressFr}
            onChangeText={onChangeStreetAddressFr}
            placeholder={t('common.optional', { defaultValue: 'Optional' })}
          />

          <View className="flex-row gap-3">
            <View className="flex-1">
              <AuthInput
                label={`${t('auth.cityName', { defaultValue: 'City' })} ${t('common.languageSuffix.french', { defaultValue: '(FR)' })}`}
                value={cityNameFr}
                onChangeText={onChangeCityNameFr}
                placeholder={t('common.optional', { defaultValue: 'Optional' })}
              />
            </View>
            <View className="flex-1">
              <AuthInput
                label={`${t('auth.stateName', { defaultValue: 'State' })} ${t('common.languageSuffix.french', { defaultValue: '(FR)' })}`}
                value={stateNameFr}
                onChangeText={onChangeStateNameFr}
                placeholder={t('common.optional', { defaultValue: 'Optional' })}
              />
            </View>
          </View>

          <AuthInput
            label={`${t('auth.countryName', { defaultValue: 'Country' })} ${t('common.languageSuffix.french', { defaultValue: '(FR)' })}`}
            value={countryNameFr}
            onChangeText={onChangeCountryNameFr}
            placeholder={t('common.optional', { defaultValue: 'Optional' })}
          />
        </View>
      ) : null}
    </View>
  );
}

import FontAwesome from '@expo/vector-icons/FontAwesome';
import { Link } from 'expo-router';
import React from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import type { Doctor } from '../types';

const getNextSlotLabels = (start: any, end: any, locale: string | undefined) => {
  if (!start) return null;
  const startDate = start instanceof Date ? start : new Date(start);
  if (Number.isNaN(startDate.getTime())) return null;
  const endDate = end ? (end instanceof Date ? end : new Date(end)) : null;

  try {
    const dateFmt = new Intl.DateTimeFormat(locale, {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
    const timeFmt = new Intl.DateTimeFormat(locale, { timeStyle: 'short' } as any);

    const dateLabel = dateFmt.format(startDate);
    let timeLabel = timeFmt.format(startDate);
    if (endDate && !Number.isNaN(endDate.getTime())) {
      timeLabel = `${timeLabel} – ${timeFmt.format(endDate)}`;
    }

    return { dateLabel, timeLabel };
  } catch {
    return {
      dateLabel: startDate.toLocaleDateString(locale),
      timeLabel: startDate.toLocaleTimeString(locale),
    };
  }
};

export default function DoctorCard({ doctor }: { doctor: Doctor }) {
  const { t, i18n } = useTranslation();

  const isArabic = (i18n?.language || '').toLowerCase().startsWith('ar');
  const isFrench = (i18n?.language || '').toLowerCase().startsWith('fr');

  const displayFirstName = isArabic ? doctor.firstNameAr : doctor.firstName;
  const displayLastName = isArabic ? doctor.lastNameAr : doctor.lastName;
  const doctorName = `${displayFirstName || ''} ${displayLastName || ''}`.trim();
  const doctorLabel = doctorName
    ? `${t('search.doctorCard.doctorPrefix', { defaultValue: 'Dr.' })} ${doctorName}`
    : t('search.doctorCard.doctorFallback', { defaultValue: 'Doctor' });

  const displaySpecialty = (doctor as any).localizedSpecialty || doctor.specialty || doctor.specialtyCode || '—';
  const displayLocation = isArabic ? doctor.locationAr : isFrench ? doctor.locationFr : doctor.location;
  const hasCoordinates = Number.isFinite(Number(doctor.latitude)) && Number.isFinite(Number(doctor.longitude));

  const feeValue = Number((doctor as any).consultationFee || (doctor as any).ConsultationFee || 0);
  const ratingValue = Number((doctor as any).ratingScore || doctor.rating || (doctor as any).doctorRating || 0);
  const ratingCount = Number(doctor.ratingCount || 0);

  const nextSlot = getNextSlotLabels(doctor.nextAvailableSlotStart as any, doctor.nextAvailableSlotEnd as any, i18n?.language);

  const doctorIdFinal = (doctor.doctorId || doctor.userId || doctor.id) as any;

  return (
    <View className="w-full max-w-[400px] overflow-hidden rounded-2xl border border-hc-border bg-white">
      <View className="bg-hc-surface px-4 py-3">
        <View className="flex-row items-center justify-between">
          <View className="flex-1 min-w-0 flex-row items-center gap-3">
            {doctor.profilePictureUrl ? (
              <Image
                source={{ uri: doctor.profilePictureUrl }}
                style={{ width: 52, height: 52, borderRadius: 16, backgroundColor: '#F3F4F6' }}
              />
            ) : (
              <View className="h-[52px] w-[52px] items-center justify-center rounded-2xl bg-white">
                <FontAwesome name="user-md" size={20} color="#312E81" />
              </View>
            )}

            <View className="flex-1 min-w-0">
              <Text className="text-base font-extrabold text-hc-text" numberOfLines={1}>
                {doctorLabel}
              </Text>
              <View className="mt-1 self-start rounded-full bg-hc-primarySoft px-3 py-1">
                <Text className="text-xs font-bold text-white" numberOfLines={1}>
                  {String(displaySpecialty)}
                </Text>
              </View>
            </View>
          </View>

          <View className="flex-row items-center gap-2 rounded-full bg-white px-3 py-2">
            <FontAwesome name="check-circle" size={14} color="#10B981" />
            <Text className="text-xs font-extrabold text-hc-muted">{t('search.doctorCard.verified', { defaultValue: 'Verified' })}</Text>
          </View>
        </View>
      </View>

      <View className="px-4 py-4">
        {nextSlot ? (
          <View className="mb-3 flex-row items-center justify-between rounded-xl bg-hc-infoBg px-3 py-3">
            <View className="flex-row items-center gap-2">
              <FontAwesome name="clock-o" size={16} color="#3B82F6" />
              <Text className="text-xs font-bold text-hc-text">{t('search.doctorCard.nextAvailable', { defaultValue: 'Next available' })}</Text>
            </View>
            <View className="items-end">
              <Text className="text-xs font-bold text-hc-text">{nextSlot.dateLabel}</Text>
              <Text className="text-xs font-semibold text-hc-muted">{nextSlot.timeLabel}</Text>
            </View>
          </View>
        ) : (
          <View className="mb-3 flex-row items-center justify-between rounded-xl bg-hc-surface px-3 py-3">
            <View className="flex-row items-center gap-2">
              <FontAwesome name="clock-o" size={16} color="#6B7280" />
              <Text className="text-xs font-bold text-hc-text">{t('search.doctorCard.availability', { defaultValue: 'Availability' })}</Text>
            </View>
            <Text className="text-xs font-semibold text-hc-muted">{t('search.doctorCard.notProvided', { defaultValue: 'Not provided' })}</Text>
          </View>
        )}

        <View className="mb-3 flex-row items-center justify-between rounded-xl bg-hc-surface px-3 py-3">
          <View className="flex-row items-center gap-2">
            <FontAwesome name="map-marker" size={16} color="#312E81" />
            <Text className="text-xs font-bold text-hc-text">{t('search.doctorCard.locationShort', { defaultValue: 'Location' })}</Text>
          </View>
          <Text className="text-xs font-semibold text-hc-muted" numberOfLines={1}>
            {hasCoordinates ? t('search.doctorCard.mapReady', { defaultValue: 'Map ready' }) : t('search.doctorCard.noCoords', { defaultValue: 'No coordinates' })}
          </Text>
        </View>

        <View className="gap-2">
          <View className="flex-row items-center gap-2">
            <FontAwesome name="map-marker" size={16} color="#312E81" />
            <Text className="flex-1 text-sm font-semibold text-hc-text" numberOfLines={2}>
              {displayLocation || t('search.doctorCard.locationNotSpecified', { defaultValue: 'Location not specified' })}
            </Text>
          </View>

          <View className="flex-row items-center justify-between">
            <View className="flex-row items-center gap-2">
              <FontAwesome name="star" size={16} color="#F59E0B" />
              <Text className="text-sm font-bold text-hc-text">
                {ratingValue > 0 ? ratingValue.toFixed(1) : t('search.doctorCard.rating.na', { defaultValue: 'N/A' })}
              </Text>
              <Text className="text-sm font-semibold text-hc-muted">
                ({ratingCount > 0 ? ratingCount : t('search.doctorCard.rating.noReviews', { defaultValue: 'No reviews' })})
              </Text>
            </View>

            {feeValue > 0 ? (
              <View className="flex-row items-center gap-2">
                <FontAwesome name="money" size={16} color="#10B981" />
                <Text className="text-sm font-bold text-hc-text">{feeValue} MAD</Text>
              </View>
            ) : null}
          </View>
        </View>

        {doctorIdFinal ? (
          <Link href={{ pathname: '/(tabs)/doctor-profile/[doctorId]', params: { doctorId: String(doctorIdFinal) } }} asChild>
            <Pressable className="mt-4 rounded-xl bg-hc-primary px-4 py-3">
              <Text className="text-center text-sm font-extrabold text-white">{t('search.doctorCard.viewProfile', { defaultValue: 'View profile' })}</Text>
            </Pressable>
          </Link>
        ) : null}
      </View>
    </View>
  );
}

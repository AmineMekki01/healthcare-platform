import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useTranslation } from 'react-i18next';

import { appointmentsService } from '@/features/appointments';
import { chatService } from '@/features/chat';
import { settingsService } from '@/features/settings';
import { useAuth } from '@/shared/auth';
import {
  MOROCCO_TZ,
  addDaysUtc,
  formatDateOnlyUtc,
  formatMoroccoDateOnly,
  formatMoroccoTimeShort,
  parseDateOnlyUtc,
} from '@/shared/time/moroccoTime';

import { searchService } from '../service';
import type { Doctor } from '../types';

const getNextSlotLabels = (start: any, end: any, locale: string | undefined) => {
  if (!start) return null;
  const startDate = start instanceof Date ? start : new Date(start);
  if (Number.isNaN(startDate.getTime())) return null;
  const endDate = end ? (end instanceof Date ? end : new Date(end)) : null;

  try {
    const dateFmt = new Intl.DateTimeFormat(locale, {
      timeZone: MOROCCO_TZ,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
    const timeFmt = new Intl.DateTimeFormat(locale, { timeZone: MOROCCO_TZ, timeStyle: 'short' } as any);

    const dateLabel = dateFmt.format(startDate);
    let timeLabel = timeFmt.format(startDate);
    if (endDate && !Number.isNaN(endDate.getTime())) {
      timeLabel = `${timeLabel} – ${timeFmt.format(endDate)}`;
    }

    return { dateLabel, timeLabel };
  } catch {
    return {
      dateLabel: String(startDate.toISOString().slice(0, 10)),
      timeLabel: formatMoroccoTimeShort(startDate, locale),
    };
  }
};

const showMessage = (title: string, message?: string) => {
  const g: any = globalThis as any;
  if (Platform.OS === 'web' && typeof g?.alert === 'function') {
    g.alert([title, message].filter(Boolean).join('\n'));
    return;
  }
  Alert.alert(title, message);
};

const confirmUnfollow = (params: { title: string; message?: string; cancelText: string; confirmText: string; onConfirm: () => void }) => {
  const g: any = globalThis as any;
  if (Platform.OS === 'web' && typeof g?.confirm === 'function') {
    const ok = g.confirm([params.title, params.message].filter(Boolean).join('\n\n'));
    if (ok) params.onConfirm();
    return;
  }

  Alert.alert(params.title, params.message, [
    { text: params.cancelText, style: 'cancel' },
    { text: params.confirmText, style: 'destructive', onPress: params.onConfirm },
  ]);
};

const asArray = <T,>(raw: any): T[] => (Array.isArray(raw) ? (raw as T[]) : []);

const normalizePhone = (raw: any) => {
  const s = String(raw || '').trim();
  if (!s) return '';
  return s.replace(/[\s\-()]/g, '');
};

const localizedLangName = (raw: any, lang: string) => {
  const v = String(raw || '').trim();
  const low = v.toLowerCase();
  if (lang.startsWith('ar')) {
    if (low === 'arabic') return 'العربية';
    if (low === 'french') return 'الفرنسية';
    if (low === 'english') return 'الإنجليزية';
    if (low === 'tamazight') return 'الأمازيغية';
  }
  if (lang.startsWith('fr')) {
    if (low === 'arabic') return 'Arabe';
    if (low === 'french') return 'Français';
    if (low === 'english') return 'Anglais';
    if (low === 'tamazight') return 'Amazigh';
  }
  return v;
};

const localizedProficiency = (raw: any, lang: string) => {
  const v = String(raw || '').trim();
  const low = v.toLowerCase();
  if (lang.startsWith('ar')) {
    if (low === 'basic') return 'مبتدئ';
    if (low === 'intermediate') return 'متوسط';
    if (low === 'fluent') return 'طليق';
    if (low === 'native') return 'اللغة الأم';
  }
  if (lang.startsWith('fr')) {
    if (low === 'basic') return 'Débutant';
    if (low === 'intermediate') return 'Intermédiaire';
    if (low === 'fluent') return 'Courant';
    if (low === 'native') return 'Langue maternelle';
  }
  return v;
};

const SectionCard = (props: { title: string; icon: React.ComponentProps<typeof FontAwesome>['name']; children: React.ReactNode }) => {
  return (
    <View className="mt-4 overflow-hidden rounded-3xl border border-hc-border bg-white">
      <View className="flex-row items-center gap-3 bg-hc-surface px-4 py-3">
        <View className="h-10 w-10 items-center justify-center rounded-2xl bg-white">
          <FontAwesome name={props.icon} size={16} color="#312E81" />
        </View>
        <Text className="text-base font-extrabold text-hc-text">{props.title}</Text>
      </View>
      <View className="px-4 py-4">{props.children}</View>
    </View>
  );
};

const FieldRow = ({ label, value, icon }: { label: string; value: string; icon?: React.ComponentProps<typeof FontAwesome>['name'] }) => {
  const isWeb = Platform.OS === 'web';
  return (
    <View className={isWeb ? 'flex-row items-start gap-3 py-2' : 'flex-row items-start justify-between gap-3 py-2'}>
      <View className={isWeb ? 'w-[140px] flex-row items-center gap-2' : 'flex-row items-center gap-2'}>
        {icon ? <FontAwesome name={icon} size={14} color="#6B7280" /> : null}
        <Text className="text-sm font-semibold text-hc-muted">{label}</Text>
      </View>
      <Text className={isWeb ? 'flex-1 text-sm font-extrabold text-hc-text' : 'flex-1 text-right text-sm font-extrabold text-hc-text'} numberOfLines={3}>
        {value}
      </Text>
    </View>
  );
};

const formatDateOnlyLocal = (dt: Date) => {
  const d = dt instanceof Date ? dt : new Date(dt);
  if (Number.isNaN(d.getTime())) return '';
  return formatMoroccoDateOnly(d);
};

const addDays = (d: Date, days: number) => {
  return addDaysUtc(d, days);
};

const formatPrettyDate = (dt: Date, locale: string | undefined) => {
  const d = dt instanceof Date ? dt : new Date(dt);
  if (Number.isNaN(d.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(locale || undefined, {
      timeZone: 'UTC',
      weekday: 'short',
      month: 'short',
      day: '2-digit',
    }).format(d);
  } catch {
    return d.toDateString();
  }
};

const weekdayNameEn = (dt: Date) => {
  const d = dt instanceof Date ? dt : new Date(dt);
  if (Number.isNaN(d.getTime())) return '';
  return (
    {
      0: 'Sunday',
      1: 'Monday',
      2: 'Tuesday',
      3: 'Wednesday',
      4: 'Thursday',
      5: 'Friday',
      6: 'Saturday',
    }[d.getUTCDay() as 0 | 1 | 2 | 3 | 4 | 5 | 6] || ''
  );
};

export default function DoctorProfileScreen() {
  const { doctorId } = useLocalSearchParams<{ doctorId?: string }>();
  const router = useRouter();
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();

  const [loading, setLoading] = React.useState(true);
  const [error, setError] = React.useState<string>('');
  const [doctor, setDoctor] = React.useState<Doctor | null>(null);
  const [booking, setBooking] = React.useState(false);
  const [messaging, setMessaging] = React.useState(false);

  const [followBusy, setFollowBusy] = React.useState(false);
  const [isFollowing, setIsFollowing] = React.useState<boolean | null>(null);

  const [bookingOpen, setBookingOpen] = React.useState(false);
  const [bookingDate, setBookingDate] = React.useState(() => formatDateOnlyLocal(new Date()));
  const [loadingSlots, setLoadingSlots] = React.useState(false);
  const [slotsError, setSlotsError] = React.useState('');
  const [slots, setSlots] = React.useState<{ startTime: string; endTime: string; label: string }[]>([]);
  const [selectedSlot, setSelectedSlot] = React.useState<{ startTime: string; endTime: string; label: string } | null>(null);
  const [bookingTitle, setBookingTitle] = React.useState('');
  const [bookingNotes, setBookingNotes] = React.useState('');
  const [bookingFor, setBookingFor] = React.useState<'self' | 'other'>('self');

  const [patientQuery, setPatientQuery] = React.useState('');
  const [searchingPatients, setSearchingPatients] = React.useState(false);
  const [patientSearchError, setPatientSearchError] = React.useState('');
  const [patientResults, setPatientResults] = React.useState<any[]>([]);
  const [selectedPatient, setSelectedPatient] = React.useState<any | null>(null);

  const load = React.useCallback(async () => {
    const id = String(doctorId || '').trim();
    if (!id) {
      setError(i18n.t('search.doctorProfile.errors.missingDoctorId', { defaultValue: 'Missing doctorId' }));
      setLoading(false);
      return;
    }

    setLoading(true);
    setError('');

    try {
      const data = await searchService.getDoctorById(id);
      setDoctor(data);
    } catch (e: any) {
      setError(String(e?.message || i18n.t('search.doctorProfile.errors.loadFailed', { defaultValue: 'Failed to load doctor' })));
      setDoctor(null);
    } finally {
      setLoading(false);
    }
  }, [doctorId, i18n]);

  React.useEffect(() => {
    load();
  }, [load]);

  const isArabic = (i18n?.language || '').toLowerCase().startsWith('ar');
  const isFrench = (i18n?.language || '').toLowerCase().startsWith('fr');

  const displayFirstName = isArabic ? doctor?.firstNameAr : doctor?.firstName;
  const displayLastName = isArabic ? doctor?.lastNameAr : doctor?.lastName;
  const doctorName = `${displayFirstName || ''} ${displayLastName || ''}`.trim();
  const doctorLabel = doctorName
    ? `${t('search.doctorCard.doctorPrefix', { defaultValue: 'Dr.' })} ${doctorName}`
    : t('search.doctorCard.doctorFallback', { defaultValue: 'Doctor' });

  const displaySpecialty = (doctor as any)?.localizedSpecialty || doctor?.specialty || doctor?.specialtyCode || '—';
  const displayLocation = isArabic ? doctor?.locationAr : isFrench ? doctor?.locationFr : doctor?.location;

  const feeValue = Number((doctor as any)?.consultationFee || (doctor as any)?.ConsultationFee || 0);
  const ratingValue = Number((doctor as any)?.ratingScore || doctor?.rating || (doctor as any)?.doctorRating || 0);
  const ratingCount = Number(doctor?.ratingCount || 0);

  const experienceNumber = (() => {
    const raw = doctor?.experience;
    if (raw == null) return null;
    if (typeof raw === 'number') return raw;
    const m = String(raw).match(/(\d+)/);
    return m ? Number(m[1]) : null;
  })();

  const distanceValue = typeof doctor?.distance === 'number' ? doctor?.distance : null;
  const feeLabel = feeValue > 0 ? `${feeValue} MAD` : '—';

  const nextSlot = doctor ? getNextSlotLabels(doctor.nextAvailableSlotStart as any, doctor.nextAvailableSlotEnd as any, i18n?.language) : null;

  const doctorIdFinal = String(doctor?.doctorId || doctor?.userId || doctor?.id || doctorId || '').trim();
  const currentUserId = String(user?.userId || '').trim();
  const currentUserType = String(user?.userType || '').trim();
  const canMessage = Boolean(currentUserId && doctorIdFinal && currentUserId !== doctorIdFinal);
  const canBook = Boolean(
    currentUserId &&
      doctorIdFinal &&
      currentUserId !== doctorIdFinal
  );
  const isDoctorPatientBooking = Boolean(currentUserType === 'doctor');

  const phone = normalizePhone((doctor as any)?.clinicPhoneNumber || (doctor as any)?.phoneNumber || (doctor as any)?.phone || '');
  const canCall = Boolean(phone);

  const street = String((doctor as any)?.streetAddress || (doctor as any)?.address || '').trim();
  const city = String((doctor as any)?.cityName || (doctor as any)?.city || '').trim();
  const state = String((doctor as any)?.stateName || '').trim();
  const country = String((doctor as any)?.countryName || '').trim();
  const addressLine = [street, city, state, country].filter(Boolean).join(', ');

  const bio = String((doctor as any)?.bio || (doctor as any)?.about || (doctor as any)?.description || '').trim();

  const acceptedInsurances = asArray<any>((doctor as any)?.acceptedInsurances);
  const languages = asArray<any>((doctor as any)?.languages);
  const hospitals = asArray<any>((doctor as any)?.hospitals);
  const certifications = asArray<any>((doctor as any)?.certifications);
  const awards = asArray<any>((doctor as any)?.awards);

  const providerDisplayName = (p: any) => {
    if (!p) return '';
    if (isArabic) return String(p.nameAr || p.name || p.code || '').trim();
    if (isFrench) return String(p.nameFr || p.name || p.code || '').trim();
    return String(p.name || p.code || '').trim();
  };

  const normalizeInsuranceCategory = (raw: string) => {
    const value = String(raw || '').trim().toLowerCase();
    if (value === 'amo' || value === 'base' || value === 'assurance_maladie_obligatoire') return 'amo';
    if (value === 'mutuelle' || value === 'mutuelles' || value === 'complementaire' || value === 'complementary') return 'mutuelle';
    return 'assurance';
  };

  const categoryLabel = (category: string) => {
    switch (normalizeInsuranceCategory(category)) {
      case 'amo':
        return t('search.doctorProfile.insuranceCategories.amo', { defaultValue: 'AMO base' });
      case 'mutuelle':
        return t('search.doctorProfile.insuranceCategories.mutuelle', { defaultValue: 'Mutuelles' });
      case 'assurance':
      default:
        return t('search.doctorProfile.insuranceCategories.assurance', { defaultValue: 'Assurances' });
    }
  };

  const groupedAcceptedInsurances = React.useMemo(() => {
    const categories = ['amo', 'mutuelle', 'assurance'] as const;
    return categories.map((category) => ({
      category,
      providers: acceptedInsurances
        .filter((p) => normalizeInsuranceCategory(String((p as any)?.category || 'assurance')) === category)
        .sort((a, b) => String(a?.name || '').localeCompare(String(b?.name || ''))),
    }));
  }, [acceptedInsurances]);

  const canFollow = Boolean(
    (currentUserType === 'patient' || currentUserType === 'doctor' || currentUserType === 'receptionist') &&
      currentUserId &&
      doctorIdFinal &&
      currentUserId !== doctorIdFinal
  );

  const loadFollowState = React.useCallback(async () => {
    if (!canFollow) {
      setIsFollowing(null);
      return;
    }

    try {
      const res = await settingsService.isFollowingDoctor({
        doctorId: doctorIdFinal,
        followerId: currentUserId,
        followerType: currentUserType,
      });
      setIsFollowing(Boolean((res as any)?.isFollowing));
    } catch {
      setIsFollowing(null);
    }
  }, [canFollow, currentUserId, currentUserType, doctorIdFinal]);

  React.useEffect(() => {
    loadFollowState();
  }, [loadFollowState]);

  const handleFollow = React.useCallback(async () => {
    if (!canFollow || followBusy || isFollowing === true) return;
    setFollowBusy(true);
    try {
      await settingsService.followDoctor(doctorIdFinal);
      setIsFollowing(true);
    } catch (e: any) {
      showMessage(
        i18n.t('search.doctorProfile.follow.title', { defaultValue: 'Follow' }),
        String(e?.message || i18n.t('search.doctorProfile.follow.failed', { defaultValue: 'Failed to follow' }))
      );
      await loadFollowState();
    } finally {
      setFollowBusy(false);
    }
  }, [canFollow, doctorIdFinal, followBusy, i18n, isFollowing, loadFollowState]);

  const handleUnfollow = React.useCallback(() => {
    if (!canFollow || followBusy || isFollowing !== true) return;

    confirmUnfollow({
      title: i18n.t('search.doctorProfile.unfollow.title', { defaultValue: 'Unfollow doctor' }),
      message: doctorLabel
        ? i18n.t('search.doctorProfile.unfollow.message', { defaultValue: 'Unfollow {{doctor}}?', doctor: doctorLabel })
        : i18n.t('search.doctorProfile.unfollow.messageFallback', { defaultValue: 'Unfollow this doctor?' }),
      cancelText: i18n.t('common.cancel', { defaultValue: 'Cancel' }),
      confirmText: i18n.t('search.doctorProfile.unfollow.confirm', { defaultValue: 'Unfollow' }),
      onConfirm: async () => {
        setFollowBusy(true);
        try {
          await settingsService.unfollowDoctor(doctorIdFinal);
          setIsFollowing(false);
        } catch (e: any) {
          showMessage(
            i18n.t('search.doctorProfile.unfollow.titleShort', { defaultValue: 'Unfollow' }),
            String(e?.message || i18n.t('search.doctorProfile.unfollow.failed', { defaultValue: 'Failed to unfollow' }))
          );
          await loadFollowState();
        } finally {
          setFollowBusy(false);
        }
      },
    });
  }, [canFollow, doctorIdFinal, doctorLabel, followBusy, i18n, isFollowing, loadFollowState]);

  const openMessage = React.useCallback(async () => {
    if (!canMessage) return;
    setMessaging(true);
    try {
      const created = await chatService.findOrCreateChat({
        selectedUserId: doctorIdFinal,
      });
      const chat = Array.isArray(created) ? created[0] : null;
      if (Platform.OS === 'web') {
        router.push('/messages' as any);
        return;
      }
      if (chat?.id) {
        router.push(`/messages/${chat.id}` as any);
        return;
      }
      router.push('/messages' as any);
    } catch (e: any) {
      showMessage(
        i18n.t('search.doctorProfile.message.title', { defaultValue: 'Message' }),
        String(e?.message || i18n.t('search.doctorProfile.message.failed', { defaultValue: 'Failed to open chat' }))
      );
    } finally {
      setMessaging(false);
    }
  }, [canMessage, doctorIdFinal, i18n, router]);

  const openCall = React.useCallback(async () => {
    if (!canCall) return;
    try {
      await Linking.openURL(`tel:${phone}`);
    } catch (e: any) {
      showMessage(
        i18n.t('search.doctorProfile.call.title', { defaultValue: 'Call' }),
        String(e?.message || i18n.t('search.doctorProfile.call.failed', { defaultValue: 'Unable to open phone dialer' }))
      );
    }
  }, [canCall, i18n, phone]);

  const loadSlotsForDate = React.useCallback(
    async (dateStr: string) => {
      if (!canBook) return;
      const day = String(dateStr || '').trim();
      if (!day) return;

      setLoadingSlots(true);
      setSlotsError('');
      setSlots([]);
      setSelectedSlot(null);

      try {
        let duration = 30;
        try {
          const d = parseDateOnlyUtc(day);
          const weekday = weekdayNameEn(d);
          const scheduleRes = await settingsService.getWeeklySchedule({ doctorId: doctorIdFinal, start: day, end: day });
          const weekly = Array.isArray((scheduleRes as any)?.weeklySchedule) ? (scheduleRes as any).weeklySchedule : [];
          const entry = weekly.find((e: any) => String(e?.weekday || '') === weekday);
          if (entry?.enabled && Number(entry?.slotDuration) > 0) {
            duration = Number(entry.slotDuration);
          }
        } catch {
        }

        const found = await appointmentsService.findAvailableSlots({
          doctorId: doctorIdFinal,
          startDate: day,
          endDate: day,
          duration,
          limit: 50,
        });

        const mapped = (Array.isArray(found) ? found : []).map((s) => {
          const start = new Date(s.startTime);
          const end = new Date(s.endTime);
          const startLabel = Number.isNaN(start.getTime())
            ? String(s.startTime)
            : formatMoroccoTimeShort(start, i18n.language || undefined);
          const endLabel = Number.isNaN(end.getTime())
            ? String(s.endTime)
            : formatMoroccoTimeShort(end, i18n.language || undefined);
          return { startTime: s.startTime, endTime: s.endTime, label: `${startLabel} - ${endLabel}` };
        });

        setSlots(mapped);
        if (mapped.length === 0) {
          setSlotsError(i18n.t('search.doctorProfile.booking.noSlots', { defaultValue: 'No available slots for this day.' }));
        }
      } catch (e: any) {
        setSlotsError(String(e?.message || i18n.t('search.doctorProfile.booking.loadSlotsFailed', { defaultValue: 'Failed to load slots' })));
      } finally {
        setLoadingSlots(false);
      }
    },
    [canBook, doctorIdFinal, i18n]
  );

  const openBooking = React.useCallback(() => {
    if (!canBook) return;
    const today = formatDateOnlyLocal(new Date());
    setBookingDate(today);
    setBookingTitle('');
    setBookingNotes('');
    setSelectedSlot(null);
    setBookingFor('self');
    setPatientQuery('');
    setPatientResults([]);
    setPatientSearchError('');
    setSelectedPatient(null);
    setBookingOpen(true);
    loadSlotsForDate(today);
  }, [canBook, loadSlotsForDate]);

  const closeBooking = React.useCallback(() => {
    setBookingOpen(false);
  }, []);

  const pickPrevDay = React.useCallback(() => {
    const current = parseDateOnlyUtc(bookingDate);
    const next = addDays(current, -1);
    const day = formatDateOnlyUtc(next);
    setBookingDate(day);
    loadSlotsForDate(day);
  }, [bookingDate, loadSlotsForDate]);

  const pickNextDay = React.useCallback(() => {
    const current = parseDateOnlyUtc(bookingDate);
    const next = addDays(current, 1);
    const day = formatDateOnlyUtc(next);
    setBookingDate(day);
    loadSlotsForDate(day);
  }, [bookingDate, loadSlotsForDate]);

  const handleSelectSlot = React.useCallback(
    (slot: { startTime: string; endTime: string; label: string }) => {
      setSelectedSlot(slot);
    },
    []
  );

  React.useEffect(() => {
    if (!bookingOpen || bookingFor !== 'other') return;
    const q = String(patientQuery || '').trim();
    if (q.length < 2) {
      setPatientResults([]);
      setPatientSearchError('');
      return;
    }
    if (!currentUserId || !currentUserType) return;

    const handle = setTimeout(async () => {
      setSearchingPatients(true);
      setPatientSearchError('');
      try {
        const users = await chatService.searchUsers({ name: q });
        const filtered = (Array.isArray(users) ? users : []).filter((u: any) => String(u?.userType || '').toLowerCase() === 'patient');
        setPatientResults(filtered);
      } catch (e: any) {
        setPatientSearchError(
          String(
            e?.message ||
              i18n.t('search.doctorProfile.bookingModal.patient.searchFailed', { defaultValue: 'Failed to search patients' })
          )
        );
      } finally {
        setSearchingPatients(false);
      }
    }, 350);

    return () => clearTimeout(handle);
  }, [bookingFor, bookingOpen, currentUserId, currentUserType, patientQuery]);

  const confirmBooking = React.useCallback(async () => {
    if (!canBook) return;
    const title = String(bookingTitle || '').trim();
    const patientIdFinal = bookingFor === 'self' ? currentUserId : String(selectedPatient?.userId || '').trim();
    const isDoctorPatientFinal = bookingFor === 'self' && currentUserType === 'doctor';
    if (!selectedSlot || !title || !patientIdFinal) {
      showMessage(
        i18n.t('search.doctorProfile.booking.title', { defaultValue: 'Booking' }),
        bookingFor === 'other'
          ? i18n.t('search.doctorProfile.booking.errors.missingFieldsOther', {
              defaultValue: 'Please select a patient, a slot, and enter a title.',
            })
          : i18n.t('search.doctorProfile.booking.errors.missingFieldsSelf', { defaultValue: 'Please select a slot and enter a title.' })
      );
      return;
    }

    const start = new Date(selectedSlot.startTime);
    const end = new Date(selectedSlot.endTime);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
      showMessage(
        i18n.t('search.doctorProfile.booking.title', { defaultValue: 'Booking' }),
        i18n.t('search.doctorProfile.booking.errors.invalidSlot', { defaultValue: 'Invalid slot' })
      );
      return;
    }

    setBooking(true);
    try {
      await appointmentsService.createReservation({
        appointmentStart: start.toISOString(),
        appointmentEnd: end.toISOString(),
        doctorId: doctorIdFinal,
        patientId: patientIdFinal,
        title,
        notes: String(bookingNotes || ''),
        isDoctorPatient: isDoctorPatientFinal,
      });
      closeBooking();
      showMessage(
        i18n.t('search.doctorProfile.booking.title', { defaultValue: 'Booking' }),
        i18n.t('search.doctorProfile.booking.success', {
          defaultValue: 'Appointment request created. You can track it in Appointments.',
        })
      );
      router.push('/appointments' as any);
    } catch (e: any) {
      showMessage(
        i18n.t('search.doctorProfile.booking.title', { defaultValue: 'Booking' }),
        String(e?.message || i18n.t('search.doctorProfile.booking.createFailed', { defaultValue: 'Failed to create appointment' }))
      );
    } finally {
      setBooking(false);
    }
  }, [bookingFor, bookingNotes, bookingTitle, canBook, closeBooking, currentUserId, currentUserType, doctorIdFinal, i18n, router, selectedPatient, selectedSlot]);

  const isWeb = Platform.OS === 'web';
  const isNarrow = !isWeb && width < 360;
  const todayBookingDate = formatDateOnlyLocal(new Date());
  const canGoToPreviousBookingDay = bookingDate > todayBookingDate;

  const containerClass = isWeb ? 'mx-auto w-full max-w-[860px] px-5 pt-10' : 'px-5 pt-10';
  const actionPadClass = isWeb ? 'px-4 py-3' : 'px-4 py-4';

  return (
    <View className="flex-1 bg-hc-bg">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: isWeb ? 36 : 64 }}>
        <View className={containerClass}>
          <View className="flex-row items-center justify-between">
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-hc-surface" onPress={() => router.back()}>
              <FontAwesome name="arrow-left" size={18} color="#1F2937" />
            </Pressable>
            <Text className="text-xl font-extrabold text-hc-text" numberOfLines={1}>
              {doctorLabel}
            </Text>
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-hc-surface" onPress={() => load()}>
              <FontAwesome name="refresh" size={18} color="#1F2937" />
            </Pressable>
          </View>

          {loading ? (
            <View className="mt-6 rounded-2xl border border-hc-border bg-white px-4 py-8">
              <ActivityIndicator />
              <Text className="mt-3 text-center font-semibold text-hc-muted">{t('search.doctorProfile.loading', { defaultValue: 'Loading…' })}</Text>
            </View>
          ) : null}

          {error ? (
            <View className="mt-6 rounded-2xl border border-hc-border bg-hc-errorBg px-4 py-4">
              <Text className="font-semibold text-hc-error">{error}</Text>
            </View>
          ) : null}

          {!loading && doctor ? (
            <>
              <View className="mt-6 overflow-hidden rounded-3xl border border-hc-border bg-white">
                <View className="bg-hc-primary px-4 pb-5 pt-4">
                  <View className="flex-row items-center">
                    <View className="flex-1 flex-row items-center gap-3 min-w-0">
                      {doctor.profilePictureUrl ? (
                        <Image
                          source={{ uri: doctor.profilePictureUrl }}
                          style={{ width: 72, height: 72, borderRadius: 24, backgroundColor: '#FFFFFF' }}
                        />
                      ) : (
                        <View className="h-[72px] w-[72px] items-center justify-center rounded-3xl bg-white">
                          <FontAwesome name="user-md" size={28} color="#312E81" />
                        </View>
                      )}

                      <View className="flex-1 min-w-0">
                        <Text className="text-lg font-extrabold text-white" numberOfLines={1}>
                          {doctorLabel}
                        </Text>
                        <Text className="mt-1 text-sm font-semibold text-white/90" numberOfLines={1}>
                          {String(displaySpecialty)}
                        </Text>
                      </View>
                    </View>

                    <View className="ml-3 flex-shrink-0 items-end">
                      <View className="flex-row items-center gap-2 rounded-full bg-white/10 px-3 py-2">
                        <FontAwesome name="star" size={14} color="#F59E0B" />
                        <Text className="text-sm font-extrabold text-white">
                          {ratingValue > 0 ? ratingValue.toFixed(1) : t('search.doctorCard.rating.na', { defaultValue: 'N/A' })}
                        </Text>
                      </View>
                      <Text className="mt-1 text-xs font-semibold text-white/80">
                        {ratingCount > 0
                          ? t('search.doctorProfile.rating.reviewsCount', { defaultValue: '{{count}} reviews', count: ratingCount })
                          : t('search.doctorProfile.rating.noReviews', { defaultValue: 'No reviews' })}
                      </Text>
                    </View>
                  </View>
                </View>

                <View className="px-4 py-4">
                  {nextSlot ? (
                    <View className="mb-4 flex-row items-center justify-between rounded-2xl bg-hc-infoBg px-4 py-3">
                      <View className="flex-row items-center gap-2">
                        <FontAwesome name="clock-o" size={16} color="#3B82F6" />
                        <Text className="text-sm font-extrabold text-hc-text">{t('search.doctorCard.nextAvailable', { defaultValue: 'Next available' })}</Text>
                      </View>
                      <View className="items-end">
                        <Text className="text-sm font-extrabold text-hc-text">{nextSlot.dateLabel}</Text>
                        <Text className="text-sm font-semibold text-hc-muted">{nextSlot.timeLabel}</Text>
                      </View>
                    </View>
                  ) : null}

                  <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingRight: 8 }}>
                    <View className="flex-row items-center gap-2">
                      {experienceNumber != null ? (
                        <View className="rounded-2xl border border-hc-border bg-hc-surface px-4 py-3">
                          <Text className="text-base font-extrabold text-hc-text">{experienceNumber}</Text>
                          <Text className="mt-1 text-xs font-semibold text-hc-muted">{t('search.doctorProfile.stats.years', { defaultValue: 'Years' })}</Text>
                        </View>
                      ) : null}
                      <View className="rounded-2xl border border-hc-border bg-hc-surface px-4 py-3">
                        <Text className="text-base font-extrabold text-hc-text">{feeLabel}</Text>
                        <Text className="mt-1 text-xs font-semibold text-hc-muted">{t('search.doctorProfile.stats.consultation', { defaultValue: 'Consultation' })}</Text>
                      </View>
                      {distanceValue != null ? (
                        <View className="rounded-2xl border border-hc-border bg-hc-surface px-4 py-3">
                          <Text className="text-base font-extrabold text-hc-text">{distanceValue.toFixed(1)} km</Text>
                          <Text className="mt-1 text-xs font-semibold text-hc-muted">{t('search.doctorProfile.stats.distance', { defaultValue: 'Distance' })}</Text>
                        </View>
                      ) : null}
                    </View>
                  </ScrollView>

                  {isNarrow ? (
                    <View className="mt-4 gap-3">
                      <Pressable
                        className={
                          messaging || !canMessage
                            ? `w-full rounded-2xl bg-hc-muted ${actionPadClass}`
                            : `w-full rounded-2xl bg-hc-primarySoft ${actionPadClass}`
                        }
                        onPress={openMessage}
                        disabled={!canMessage || messaging}
                      >
                        <View className="flex-row items-center justify-center gap-2">
                          <FontAwesome name="comments" size={16} color="#FFFFFF" />
                          <Text className="text-center text-sm font-extrabold text-white">
                            {messaging
                              ? t('search.doctorProfile.actions.opening', { defaultValue: 'Opening…' })
                              : t('search.doctorProfile.actions.message', { defaultValue: 'Message' })}
                          </Text>
                        </View>
                      </Pressable>

                      {canFollow ? (
                        <Pressable
                          className={
                            followBusy || isFollowing == null
                              ? `w-full rounded-2xl bg-hc-muted ${actionPadClass}`
                              : isFollowing
                                ? `w-full rounded-2xl bg-hc-error ${actionPadClass}`
                                : `w-full rounded-2xl bg-hc-primary ${actionPadClass}`
                          }
                          onPress={isFollowing ? handleUnfollow : handleFollow}
                          disabled={followBusy || isFollowing == null}
                        >
                          <View className="flex-row items-center justify-center gap-2">
                            <FontAwesome name={isFollowing ? 'user-times' : 'user-plus'} size={16} color="#FFFFFF" />
                            <Text className="text-center text-sm font-extrabold text-white">
                              {followBusy
                                ? t('search.doctorProfile.actions.working', { defaultValue: 'Working…' })
                                : isFollowing
                                  ? t('search.doctorProfile.actions.unfollow', { defaultValue: 'Unfollow' })
                                  : t('search.doctorProfile.actions.follow', { defaultValue: 'Follow' })}
                            </Text>
                          </View>
                        </Pressable>
                      ) : null}

                      <Pressable
                        className={
                          canCall ? `w-full rounded-2xl border border-hc-border bg-white ${actionPadClass}` : `w-full rounded-2xl border border-hc-border bg-hc-surface ${actionPadClass}`
                        }
                        onPress={openCall}
                        disabled={!canCall}
                      >
                        <View className="flex-row items-center justify-center gap-2">
                          <FontAwesome name="phone" size={16} color={canCall ? '#312E81' : '#6B7280'} />
                          <Text className={canCall ? 'text-sm font-extrabold text-hc-text' : 'text-sm font-extrabold text-hc-muted'}>
                            {t('search.doctorProfile.actions.call', { defaultValue: 'Call' })}
                          </Text>
                        </View>
                      </Pressable>
                    </View>
                  ) : (
                    <View className="mt-4 flex-row gap-3">
                      <Pressable
                        className={
                          messaging || !canMessage
                            ? `flex-1 rounded-2xl bg-hc-muted ${actionPadClass}`
                            : `flex-1 rounded-2xl bg-hc-primarySoft ${actionPadClass}`
                        }
                        onPress={openMessage}
                        disabled={!canMessage || messaging}
                      >
                        <View className="flex-row items-center justify-center gap-2">
                          <FontAwesome name="comments" size={16} color="#FFFFFF" />
                          <Text className="text-center text-sm font-extrabold text-white">
                            {messaging
                              ? t('search.doctorProfile.actions.opening', { defaultValue: 'Opening…' })
                              : t('search.doctorProfile.actions.message', { defaultValue: 'Message' })}
                          </Text>
                        </View>
                      </Pressable>

                      <Pressable
                        className={
                          canCall
                            ? `rounded-2xl border border-hc-border bg-white ${actionPadClass} ${isWeb ? 'min-w-[130px]' : ''}`
                            : `rounded-2xl border border-hc-border bg-hc-surface ${actionPadClass} ${isWeb ? 'min-w-[130px]' : ''}`
                        }
                        onPress={openCall}
                        disabled={!canCall}
                      >
                        <View className="flex-row items-center justify-center gap-2">
                          <FontAwesome name="phone" size={16} color={canCall ? '#312E81' : '#6B7280'} />
                          <Text className={canCall ? 'text-sm font-extrabold text-hc-text' : 'text-sm font-extrabold text-hc-muted'}>
                            {t('search.doctorProfile.actions.call', { defaultValue: 'Call' })}
                          </Text>
                        </View>
                      </Pressable>

                      {canFollow ? (
                        <Pressable
                          className={
                            followBusy || isFollowing == null
                              ? `rounded-2xl bg-hc-muted ${actionPadClass} ${isWeb ? 'min-w-[130px]' : ''}`
                              : isFollowing
                                ? `rounded-2xl bg-hc-error ${actionPadClass} ${isWeb ? 'min-w-[130px]' : ''}`
                                : `rounded-2xl bg-hc-primary ${actionPadClass} ${isWeb ? 'min-w-[130px]' : ''}`
                          }
                          onPress={isFollowing ? handleUnfollow : handleFollow}
                          disabled={followBusy || isFollowing == null}
                        >
                          <View className="flex-row items-center justify-center gap-2">
                            <FontAwesome name={isFollowing ? 'user-times' : 'user-plus'} size={16} color="#FFFFFF" />
                            <Text className="text-center text-sm font-extrabold text-white">
                              {followBusy
                                ? t('search.doctorProfile.actions.working', { defaultValue: 'Working…' })
                                : isFollowing
                                  ? t('search.doctorProfile.actions.unfollow', { defaultValue: 'Unfollow' })
                                  : t('search.doctorProfile.actions.follow', { defaultValue: 'Follow' })}
                            </Text>
                          </View>
                        </Pressable>
                      ) : null}
                    </View>
                  )}

                  <Pressable
                    className={booking || !canBook ? `mt-3 rounded-2xl bg-hc-muted ${actionPadClass}` : `mt-3 rounded-2xl bg-hc-primary ${actionPadClass}`}
                    onPress={openBooking}
                    disabled={!canBook || booking}
                  >
                    <Text className="text-center text-sm font-extrabold text-white">
                      {booking
                        ? t('search.doctorProfile.booking.booking', { defaultValue: 'Booking…' })
                        : t('search.doctorProfile.booking.bookAppointment', { defaultValue: 'Book appointment' })}
                    </Text>
                  </Pressable>
                </View>
              </View>

              {bio ? (
                <SectionCard title={t('search.doctorProfile.sections.about', { defaultValue: 'About' })} icon="info-circle">
                  <Text className="text-sm font-semibold text-hc-text">{bio}</Text>
                </SectionCard>
              ) : null}

              <SectionCard title={t('search.doctorProfile.sections.clinic', { defaultValue: 'Clinic' })} icon="hospital-o">
                {addressLine ? <FieldRow label={t('search.doctorProfile.fields.address', { defaultValue: 'Address' })} value={addressLine} icon="map-marker" /> : null}
                {phone ? <FieldRow label={t('search.doctorProfile.fields.phone', { defaultValue: 'Phone' })} value={phone} icon="phone" /> : null}
                {!addressLine && !phone ? (
                  <Text className="text-sm font-semibold text-hc-muted">{t('search.doctorProfile.clinic.empty', { defaultValue: 'No clinic details provided.' })}</Text>
                ) : null}
              </SectionCard>

              <SectionCard title={t('search.doctorProfile.sections.pricing', { defaultValue: 'Pricing' })} icon="money">
                <FieldRow label={t('search.doctorProfile.fields.consultationFee', { defaultValue: 'Consultation fee' })} value={feeLabel} icon="tag" />
                {feeValue > 0 ? (
                  <Text className="mt-2 text-xs font-semibold text-hc-muted">{t('search.doctorProfile.pricing.disclaimer', { defaultValue: 'Prices may vary depending on treatment.' })}</Text>
                ) : (
                  <Text className="mt-2 text-xs font-semibold text-hc-muted">{t('search.doctorProfile.pricing.noInfo', { defaultValue: 'No fee information provided.' })}</Text>
                )}
              </SectionCard>

              <SectionCard title={t('search.doctorProfile.sections.insurance', { defaultValue: 'Accepted insurance providers' })} icon="shield">
                {acceptedInsurances.length > 0 ? (
                  <>
                    <Text className="mb-3 text-xs font-semibold text-hc-muted">
                      {t('search.doctorProfile.insurance.helper', {
                        defaultValue: 'These are the insurance providers accepted by this doctor.',
                      })}
                    </Text>
                    {groupedAcceptedInsurances.map((group) => {
                      if (group.providers.length === 0) return null;
                      return (
                        <View key={group.category} className="mt-2">
                          <Text className="text-xs font-extrabold uppercase tracking-wide text-hc-muted">{categoryLabel(group.category)}</Text>
                          <View className="mt-2 flex-row flex-wrap gap-2">
                            {group.providers.map((p, idx) => {
                              const label =
                                providerDisplayName(p) ||
                                String(p?.code || '').trim() ||
                                t('search.doctorProfile.insurance.providerFallback', { defaultValue: 'Provider {{n}}', n: idx + 1 });
                              return (
                                <View key={String(p?.code || idx)} className="rounded-full bg-hc-surface px-4 py-2">
                                  <Text className="text-xs font-extrabold text-hc-text">{label}</Text>
                                </View>
                              );
                            })}
                          </View>
                        </View>
                      );
                    })}
                  </>
                ) : (
                  <Text className="text-sm font-semibold text-hc-muted">
                    {t('search.doctorProfile.insurance.empty', {
                      defaultValue: 'This doctor has not added accepted insurance providers yet.',
                    })}
                  </Text>
                )}
              </SectionCard>

              {languages.length > 0 ? (
                <SectionCard title={t('search.doctorProfile.sections.languages', { defaultValue: 'Languages' })} icon="language">
                  <View className="gap-2">
                    {languages.map((l, idx) => {
                      const name =
                        isArabic
                          ? String(l?.languageNameAr || localizedLangName(l?.languageName, i18n.language) || l?.languageName || '').trim()
                          : isFrench
                            ? String(localizedLangName(l?.languageName, i18n.language) || l?.languageName || '').trim()
                            : String(l?.languageName || '').trim();
                      const prof =
                        isArabic
                          ? String(l?.proficiencyLevelAr || localizedProficiency(l?.proficiencyLevel, i18n.language) || l?.proficiencyLevel || '').trim()
                          : isFrench
                            ? String(localizedProficiency(l?.proficiencyLevel, i18n.language) || l?.proficiencyLevel || '').trim()
                            : String(l?.proficiencyLevel || '').trim();

                      return (
                        <View key={idx} className="flex-row items-center justify-between rounded-2xl bg-hc-surface px-4 py-3">
                          <Text className="text-sm font-extrabold text-hc-text">{name || '—'}</Text>
                          <Text className="text-sm font-semibold text-hc-muted">{prof || '—'}</Text>
                        </View>
                      );
                    })}
                  </View>
                </SectionCard>
              ) : null}

              {hospitals.length > 0 ? (
                <SectionCard title={t('search.doctorProfile.sections.hospitals', { defaultValue: 'Hospitals' })} icon="building">
                  <View className="gap-3">
                    {hospitals.map((h, idx) => {
                      const name = isArabic ? String(h?.hospitalNameAr || h?.hospitalName || '').trim() : String(h?.hospitalName || '').trim();
                      const position = isArabic ? String(h?.positionAr || h?.position || '').trim() : String(h?.position || '').trim();
                      const desc = isArabic ? String(h?.descriptionAr || h?.description || '').trim() : String(h?.description || '').trim();
                      const dates = [h?.startDate, h?.endDate].filter(Boolean).join(' - ');

                      return (
                        <View key={idx} className="rounded-3xl border border-hc-border bg-hc-surface px-4 py-4">
                          <Text className="text-base font-extrabold text-hc-text">
                            {name || t('search.doctorProfile.hospitals.itemFallback', { defaultValue: 'Hospital {{n}}', n: idx + 1 })}
                          </Text>
                          {position ? <Text className="mt-1 text-sm font-semibold text-hc-muted">{position}</Text> : null}
                          {dates ? <Text className="mt-1 text-sm font-semibold text-hc-muted">{dates}</Text> : null}
                          {desc ? <Text className="mt-2 text-sm font-semibold text-hc-text">{desc}</Text> : null}
                        </View>
                      );
                    })}
                  </View>
                </SectionCard>
              ) : null}

              {certifications.length > 0 ? (
                <SectionCard title={t('search.doctorProfile.sections.certifications', { defaultValue: 'Certifications' })} icon="certificate">
                  <View className="gap-3">
                    {certifications.map((c, idx) => {
                      const name = isArabic ? String(c?.certificationNameAr || c?.certificationName || '').trim() : String(c?.certificationName || '').trim();
                      const issuedBy = isArabic ? String(c?.issuedByAr || c?.issuedBy || '').trim() : String(c?.issuedBy || '').trim();
                      const desc = isArabic ? String(c?.descriptionAr || c?.description || '').trim() : String(c?.description || '').trim();
                      const dates = [c?.issueDate, c?.expirationDate].filter(Boolean).join(' - ');

                      return (
                        <View key={idx} className="rounded-3xl border border-hc-border bg-hc-surface px-4 py-4">
                          <Text className="text-base font-extrabold text-hc-text">
                            {name || t('search.doctorProfile.certifications.itemFallback', { defaultValue: 'Certification {{n}}', n: idx + 1 })}
                          </Text>
                          {issuedBy ? (
                            <Text className="mt-1 text-sm font-semibold text-hc-muted">
                              {t('search.doctorProfile.certifications.issuedBy', { defaultValue: 'Issued by: {{name}}', name: issuedBy })}
                            </Text>
                          ) : null}
                          {dates ? <Text className="mt-1 text-sm font-semibold text-hc-muted">{dates}</Text> : null}
                          {desc ? <Text className="mt-2 text-sm font-semibold text-hc-text">{desc}</Text> : null}
                        </View>
                      );
                    })}
                  </View>
                </SectionCard>
              ) : null}

              {awards.length > 0 ? (
                <SectionCard title={t('search.doctorProfile.sections.awards', { defaultValue: 'Awards' })} icon="trophy">
                  <View className="gap-3">
                    {awards.map((a, idx) => {
                      const name = isArabic ? String(a?.awardNameAr || a?.awardName || '').trim() : String(a?.awardName || '').trim();
                      const org = isArabic ? String(a?.issuingOrganizationAr || a?.issuingOrganization || '').trim() : String(a?.issuingOrganization || '').trim();
                      const desc = isArabic ? String(a?.descriptionAr || a?.description || '').trim() : String(a?.description || '').trim();
                      const date = String(a?.dateAwarded || '').trim();
                      return (
                        <View key={idx} className="rounded-3xl border border-hc-border bg-hc-surface px-4 py-4">
                          <Text className="text-base font-extrabold text-hc-text">
                            {name || t('search.doctorProfile.awards.itemFallback', { defaultValue: 'Award {{n}}', n: idx + 1 })}
                          </Text>
                          {date ? <Text className="mt-1 text-sm font-semibold text-hc-muted">{date}</Text> : null}
                          {org ? (
                            <Text className="mt-1 text-sm font-semibold text-hc-muted">
                              {t('search.doctorProfile.awards.awardedBy', { defaultValue: 'Awarded by: {{name}}', name: org })}
                            </Text>
                          ) : null}
                          {desc ? <Text className="mt-2 text-sm font-semibold text-hc-text">{desc}</Text> : null}
                        </View>
                      );
                    })}
                  </View>
                </SectionCard>
              ) : null}
            </>
          ) : null}

          <Modal visible={bookingOpen} transparent animationType="fade" onRequestClose={closeBooking}>
            <View
              className="h-full bg-black/40 px-4"
              style={{ paddingTop: Math.max(insets.top, 12), paddingBottom: Math.max(insets.bottom, 12) }}
            >
              <View className={isWeb ? 'w-full max-h-[1040px] max-w-[1040px] m-auto h-full overflow-hidden rounded-3xl bg-white' : 'w-full max-h-[100%] flex-1 overflow-hidden rounded-3xl bg-white'}>
                <View
                  className="flex-row items-center justify-between border-b border-hc-border bg-hc-surface px-4 py-4"
                  style={{ paddingTop: 16 }}
                >
                  <View>
                    <Text className="text-base font-extrabold text-hc-text">{t('search.doctorProfile.bookingModal.title', { defaultValue: 'Select a time' })}</Text>
                    <Text className="mt-1 text-xs font-semibold text-hc-muted">{t('search.doctorProfile.bookingModal.subtitle', { defaultValue: 'Choose an available slot' })}</Text>
                  </View>
                  <Pressable className="h-10 w-10 items-center justify-center rounded-2xl bg-white" onPress={closeBooking}>
                    <FontAwesome name="close" size={16} color="#1F2937" />
                  </Pressable>
                </View>

                <ScrollView
                  className="flex-1"
                  contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 16, paddingBottom: 16 }}
                  showsVerticalScrollIndicator={false}
                  keyboardShouldPersistTaps="handled"
                >
                  <View className="flex-row items-center justify-between rounded-2xl border border-hc-border bg-white px-3 py-3">
                    <Pressable
                      className={canGoToPreviousBookingDay ? 'h-10 w-10 items-center justify-center rounded-2xl bg-hc-surface' : 'h-10 w-10 items-center justify-center rounded-2xl bg-hc-surface opacity-40'}
                      onPress={pickPrevDay}
                      disabled={!canGoToPreviousBookingDay}
                    >
                      <FontAwesome name="chevron-left" size={14} color="#312E81" />
                    </Pressable>
                    <View className="items-center">
                      <Text className="text-sm font-extrabold text-hc-text">
                        {formatPrettyDate(parseDateOnlyUtc(bookingDate), i18n.language || undefined)}
                      </Text>
                      <Text className="mt-1 text-xs font-semibold text-hc-muted">{bookingDate}</Text>
                    </View>
                    <Pressable className="h-10 w-10 items-center justify-center rounded-2xl bg-hc-surface" onPress={pickNextDay}>
                      <FontAwesome name="chevron-right" size={14} color="#312E81" />
                    </Pressable>
                  </View>

                  {loadingSlots ? (
                    <View className="mt-4 items-center justify-center rounded-2xl bg-hc-surface px-4 py-6">
                      <ActivityIndicator />
                      <Text className="mt-2 text-sm font-semibold text-hc-muted">{t('search.doctorProfile.bookingModal.loadingSlots', { defaultValue: 'Loading slots…' })}</Text>
                    </View>
                  ) : slotsError ? (
                    <View className="mt-4 rounded-2xl bg-hc-errorBg px-4 py-4">
                      <Text className="text-sm font-semibold text-hc-error">{slotsError}</Text>
                      <Pressable className="mt-3 self-start rounded-xl bg-white px-4 py-3" onPress={() => loadSlotsForDate(bookingDate)}>
                        <Text className="text-sm font-extrabold text-hc-text">{t('common.retry', { defaultValue: 'Retry' })}</Text>
                      </Pressable>
                    </View>
                  ) : (
                    <>
                      <View className="mt-4 overflow-hidden rounded-2xl border border-hc-border bg-white">
                        <View className="px-4 py-4">
                          <Text className="text-sm font-extrabold text-hc-text">{t('search.doctorProfile.bookingModal.bookingFor.title', { defaultValue: 'Booking for' })}</Text>
                          <View className="mt-3 flex-row gap-2">
                            <Pressable
                              className={
                                bookingFor === 'self'
                                  ? 'flex-1 rounded-2xl bg-hc-primary px-4 py-3'
                                  : 'flex-1 rounded-2xl border border-hc-border bg-hc-surface px-4 py-3'
                              }
                              onPress={() => {
                                setBookingFor('self');
                                setPatientQuery('');
                                setPatientResults([]);
                                setPatientSearchError('');
                                setSelectedPatient(null);
                              }}
                              disabled={booking}
                            >
                              <Text className={bookingFor === 'self' ? 'text-center text-sm font-extrabold text-white' : 'text-center text-sm font-extrabold text-hc-text'}>
                                {t('search.doctorProfile.bookingModal.bookingFor.self', { defaultValue: 'Myself' })}
                              </Text>
                            </Pressable>

                            <Pressable
                              className={
                                bookingFor === 'other'
                                  ? 'flex-1 rounded-2xl bg-hc-primary px-4 py-3'
                                  : 'flex-1 rounded-2xl border border-hc-border bg-hc-surface px-4 py-3'
                              }
                              onPress={() => setBookingFor('other')}
                              disabled={booking}
                            >
                              <Text className={bookingFor === 'other' ? 'text-center text-sm font-extrabold text-white' : 'text-center text-sm font-extrabold text-hc-text'}>
                                {t('search.doctorProfile.bookingModal.bookingFor.other', { defaultValue: 'Someone else' })}
                              </Text>
                            </Pressable>
                          </View>

                          {bookingFor === 'other' ? (
                            <View className="mt-4">
                              <Text className="text-xs font-semibold text-hc-muted">{t('search.doctorProfile.bookingModal.patient.selectHint', { defaultValue: 'Select an existing patient account.' })}</Text>

                              <View className="mt-3 rounded-2xl border border-hc-border bg-hc-surface px-4 py-3">
                                <TextInput
                                  className="text-sm font-semibold text-hc-text"
                                  placeholder={t('search.doctorProfile.bookingModal.patient.searchPlaceholder', { defaultValue: 'Search patient by name' })}
                                  value={patientQuery}
                                  onChangeText={setPatientQuery}
                                  autoCapitalize="none"
                                />
                              </View>

                              {searchingPatients ? (
                                <Text className="mt-2 text-xs font-semibold text-hc-muted">{t('common.searching', { defaultValue: 'Searching…' })}</Text>
                              ) : null}
                              {patientSearchError ? <Text className="mt-2 text-xs font-semibold text-hc-error">{patientSearchError}</Text> : null}

                              {selectedPatient ? (
                                <View className="mt-3 rounded-2xl bg-hc-infoBg px-4 py-3">
                                  <Text className="text-xs font-semibold text-hc-muted">{t('search.doctorProfile.bookingModal.patient.selected', { defaultValue: 'Selected patient' })}</Text>
                                  <Text className="mt-1 text-sm font-extrabold text-hc-text">
                                    {`${selectedPatient?.firstName || ''} ${selectedPatient?.lastName || ''}`.trim() || selectedPatient?.userId}
                                  </Text>
                                </View>
                              ) : null}

                              {patientResults.length > 0 ? (
                                <ScrollView style={{ maxHeight: 160 }} className="mt-3" contentContainerStyle={{ paddingBottom: 6 }}>
                                  <View className="gap-2">
                                    {patientResults.map((p: any) => {
                                      const id = String(p?.userId || '').trim();
                                      const label = `${p?.firstName || ''} ${p?.lastName || ''}`.trim() || id;
                                      const active = String(selectedPatient?.userId || '') === id;
                                      return (
                                        <Pressable
                                          key={id}
                                          className={
                                            active
                                              ? 'rounded-2xl bg-hc-primary px-4 py-3'
                                              : 'rounded-2xl border border-hc-border bg-white px-4 py-3'
                                          }
                                          onPress={() => setSelectedPatient(p)}
                                          disabled={!id || booking}
                                        >
                                          <Text className={active ? 'text-sm font-extrabold text-white' : 'text-sm font-extrabold text-hc-text'}>{label}</Text>
                                        </Pressable>
                                      );
                                    })}
                                  </View>
                                </ScrollView>
                              ) : null}
                            </View>
                          ) : null}
                        </View>
                      </View>

                      <View className="mt-4 overflow-hidden rounded-2xl border border-hc-border bg-white">
                        <View className="px-4 py-4">
                          <Text className="text-sm font-extrabold text-hc-text">{t('search.doctorProfile.bookingModal.details.title', { defaultValue: 'Appointment details' })}</Text>
                          <Text className="mt-1 text-xs font-semibold text-hc-muted">{t('search.doctorProfile.bookingModal.details.subtitle', { defaultValue: 'Title is required.' })}</Text>

                          <View className="mt-3 rounded-2xl border border-hc-border bg-hc-surface px-4 py-3">
                            <TextInput
                              className="text-sm font-semibold text-hc-text"
                              placeholder={t('search.doctorProfile.bookingModal.details.titlePlaceholder', { defaultValue: 'Title (e.g. Consultation)' })}
                              value={bookingTitle}
                              onChangeText={setBookingTitle}
                            />
                          </View>

                          <View className="mt-3 rounded-2xl border border-hc-border bg-hc-surface px-4 py-3">
                            <TextInput
                              className="text-sm font-semibold text-hc-text"
                              placeholder={t('search.doctorProfile.bookingModal.details.notesPlaceholder', { defaultValue: 'Notes (optional)' })}
                              value={bookingNotes}
                              onChangeText={setBookingNotes}
                              multiline
                            />
                          </View>

                          {selectedSlot ? (
                            <View className="mt-3 rounded-2xl bg-hc-infoBg px-4 py-3">
                              <Text className="text-xs font-semibold text-hc-muted">{t('search.doctorProfile.bookingModal.details.selectedSlot', { defaultValue: 'Selected slot' })}</Text>
                              <Text className="mt-1 text-sm font-extrabold text-hc-text">{selectedSlot.label}</Text>
                            </View>
                          ) : null}
                        </View>
                      </View>

                      <ScrollView style={{ maxHeight: isWeb ? 260 : 300 }} className="mt-4" contentContainerStyle={{ paddingBottom: 6 }}>
                        <View className="flex-row flex-wrap gap-2">
                          {slots.map((s) => {
                            const isSelected = selectedSlot?.startTime === s.startTime;
                            return (
                              <Pressable
                                key={s.startTime}
                                className={
                                  isSelected
                                    ? isWeb
                                      ? 'min-w-[150px] rounded-2xl bg-hc-primary px-4 py-3'
                                      : 'rounded-2xl bg-hc-primary px-4 py-3'
                                    : isWeb
                                      ? 'min-w-[150px] rounded-2xl border border-hc-border bg-hc-surface px-4 py-3'
                                      : 'rounded-2xl border border-hc-border bg-hc-surface px-4 py-3'
                                }
                                onPress={() => handleSelectSlot(s)}
                                disabled={booking}
                              >
                                <Text className={isSelected ? 'text-center text-sm font-extrabold text-white' : 'text-center text-sm font-extrabold text-hc-text'}>
                                  {s.label}
                                </Text>
                              </Pressable>
                            );
                          })}
                        </View>
                      </ScrollView>
                    </>
                  )}
                </ScrollView>

                <View className="border-t border-hc-border bg-white px-4 py-4">
                  <Pressable
                    className={
                      booking ||
                      !selectedSlot ||
                      !String(bookingTitle || '').trim() ||
                      (bookingFor === 'other' && !String(selectedPatient?.userId || '').trim())
                        ? 'rounded-2xl bg-hc-muted px-4 py-4'
                        : 'rounded-2xl bg-hc-primary px-4 py-4'
                    }
                    onPress={confirmBooking}
                    disabled={
                      booking ||
                      !selectedSlot ||
                      !String(bookingTitle || '').trim() ||
                      (bookingFor === 'other' && !String(selectedPatient?.userId || '').trim())
                    }
                  >
                    <Text className="text-center text-sm font-extrabold text-white">
                      {booking
                        ? t('search.doctorProfile.booking.booking', { defaultValue: 'Booking…' })
                        : t('search.doctorProfile.bookingModal.confirm', { defaultValue: 'Confirm booking' })}
                    </Text>
                  </Pressable>

                  <Text className="mt-4 text-xs font-semibold text-hc-muted">
                    {t('search.doctorProfile.bookingModal.disclaimer', { defaultValue: 'Appointments are subject to confirmation.' })}
                  </Text>
                </View>
              </View>
            </View>
          </Modal>

        </View>
      </ScrollView>
    </View>
  );
}

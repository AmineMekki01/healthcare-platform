import React from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, Share, Text, TextInput, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/shared/auth';
import {
  addDaysUtc,
  formatMoroccoDateMedium,
  formatMoroccoTimeShort,
  formatUtcWeekdayShort,
  isSameUtcDay,
  startOfWeekMorocco,
  toMoroccoWallClock,
} from '@/shared/time/moroccoTime';
import { appointmentsService, buildIcs, downloadOrShareIcs, getViewAsParam, useAppointmentsMode, type Reservation } from '@/features/appointments';

const CALENDAR_START_HOUR = 6;
const CALENDAR_END_HOUR = 20;
const CALENDAR_SLOT_HEIGHT = 56;
const CALENDAR_DAY_WIDTH = Platform.OS === 'web' ? 170 : 150;

const startOfWeek = (date: Date) => startOfWeekMorocco(date);

const addDays = (date: Date, days: number) => addDaysUtc(date, days);

const isSameDay = (a: Date, b: Date) => isSameUtcDay(a, b);

const formatWeekRange = (weekStart: Date, locale: string | undefined) => {
  const weekEnd = addDays(weekStart, 6);
  try {
    const fmt = new Intl.DateTimeFormat(locale || undefined, { timeZone: 'UTC', month: 'short', day: 'numeric', year: 'numeric' });
    return `${fmt.format(weekStart)} - ${fmt.format(weekEnd)}`;
  } catch {
    return `${weekStart.toISOString().slice(0, 10)} - ${weekEnd.toISOString().slice(0, 10)}`;
  }
};

const buildTimeSlots = () => {
  const slots: string[] = [];
  for (let hour = CALENDAR_START_HOUR; hour <= CALENDAR_END_HOUR; hour++) {
    slots.push(`${String(hour).padStart(2, '0')}:00`);
  }
  return slots;
};

const assignColumns = (items: Reservation[]) => {
  const toWallMs = (raw: string) => toMoroccoWallClock(new Date(raw)).getTime();
  const sorted = [...items].sort((a, b) => toWallMs(a.appointmentStart) - toWallMs(b.appointmentStart));
  const colEnds: number[] = [];
  const placements: Array<{ reservation: Reservation; col: number }> = [];
  for (const it of sorted) {
    const start = toWallMs(it.appointmentStart);
    const end = toWallMs(it.appointmentEnd);
    let col = -1;
    for (let i = 0; i < colEnds.length; i++) {
      if (colEnds[i] <= start) {
        col = i;
        break;
      }
    }
    if (col === -1) {
      col = colEnds.length;
      colEnds.push(end);
    } else {
      colEnds[col] = end;
    }
    placements.push({ reservation: it, col });
  }
  return { placements, maxCols: Math.max(colEnds.length, 1) };
};

const formatDate = (raw: string | null | undefined, locale: string | undefined) => {
  return formatMoroccoDateMedium(raw || '', locale);
};

const formatTime = (raw: string | null | undefined, locale: string | undefined) => {
  return formatMoroccoTimeShort(raw || '', locale);
};

const localizedName = (
  params: { firstName?: string | null; lastName?: string | null; firstNameAr?: string | null; lastNameAr?: string | null },
  isArabic: boolean
) => {
  const en = `${params.firstName || ''} ${params.lastName || ''}`.trim();
  const ar = `${params.firstNameAr || params.firstName || ''} ${params.lastNameAr || params.lastName || ''}`.trim();
  return (isArabic ? ar : en) || en || ar;
};

const normalizeSpecialtyKey = (raw: string) => {
  const s = String(raw || '').trim().toLowerCase();
  const compact = s.replace(/[^a-z0-9]+/g, '');
  if (!compact) return '';

  const map: Record<string, string> = {
    generalpractice: 'generalPractice',
    generalpractitioner: 'generalPractice',
    gp: 'generalPractice',
    ortho: 'orthopedics',
    orthopaedics: 'orthopedics',
  };

  return map[compact] || compact;
};

const categorizeReservations = (all: Reservation[]) => {
  const now = new Date();
  const canceled = all.filter((r) => Boolean(r.canceled));
  const active = all.filter((r) => !r.canceled && new Date(r.appointmentEnd) > now);
  const passed = all.filter((r) => !r.canceled && new Date(r.appointmentEnd) <= now);
  return { active, passed, canceled };
};

const StatusPill = ({ kind, label }: { kind: 'upcoming' | 'completed' | 'canceled'; label: string }) => {
  const cls =
    kind === 'canceled'
      ? 'rounded-full bg-hc-errorBg px-3 py-1'
      : kind === 'completed'
        ? 'rounded-full bg-hc-surface px-3 py-1'
        : 'rounded-full bg-hc-successBg px-3 py-1';
  const textCls =
    kind === 'canceled'
      ? 'text-xs font-extrabold text-hc-error'
      : kind === 'completed'
        ? 'text-xs font-extrabold text-hc-text'
        : 'text-xs font-extrabold text-hc-success';

  return (
    <View className={cls}>
      <Text className={textCls}>{label}</Text>
    </View>
  );
};

const AvatarCircle = () => {
  return (
    <View className="h-14 w-14 items-center justify-center rounded-full bg-white">
      <View className="h-14 w-14 items-center justify-center rounded-full border border-hc-border bg-hc-surface">
        <FontAwesome name="user" size={20} color="#6B7280" />
      </View>
    </View>
  );
};

const showMessage = (title: string, message?: string) => {
  const g: any = globalThis as any;
  if (Platform.OS === 'web' && typeof g?.alert === 'function') {
    g.alert([title, message].filter(Boolean).join('\n'));
    return;
  }
  Alert.alert(title, message);
};

export default function AppointmentsScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { user } = useAuth();
  const { activeMode, setActiveMode, canSwitch } = useAppointmentsMode(user);

  const isWeb = Platform.OS === 'web';

  const [loading, setLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [filterText, setFilterText] = React.useState('');
  const [tab, setTab] = React.useState<'upcoming' | 'completed' | 'canceled'>('upcoming');
  const [view, setView] = React.useState<'list' | 'calendar'>('list');
  const [weekStart, setWeekStart] = React.useState<Date>(() => startOfWeek(new Date()));
  const [calendarFilters, setCalendarFilters] = React.useState<{ showUpcoming: boolean; showCompleted: boolean; showCanceled: boolean }>(
    {
      showUpcoming: true,
      showCompleted: true,
      showCanceled: true,
    }
  );
  const [cancelOpen, setCancelOpen] = React.useState(false);
  const [cancelReason, setCancelReason] = React.useState('');
  const [cancelTarget, setCancelTarget] = React.useState<Reservation | null>(null);
  const [canceling, setCanceling] = React.useState(false);
  const [reservations, setReservations] = React.useState<{ active: Reservation[]; passed: Reservation[]; canceled: Reservation[] }>({
    active: [],
    passed: [],
    canceled: [],
  });

  const userId = user?.userId || '';
  const userType = user?.userType;
  const assignedDoctorId = userType === 'receptionist' && user?.assignedDoctorId ? String(user.assignedDoctorId) : '';

  const load = React.useCallback(async () => {
    if (!userId || !userType) return;

    const viewAs = getViewAsParam(userType, activeMode);
    if (userType === 'receptionist' && viewAs === 'receptionist' && !assignedDoctorId) {
      setError('');
      setReservations({ active: [], passed: [], canceled: [] });
      return;
    }

    setLoading(true);
    setError('');
    try {
      const data = await appointmentsService.fetchReservations({ userId, userType, viewAs });
      setReservations(categorizeReservations(data));
    } catch (e: any) {
      setError(String(e?.message || t('chatbot.errorGeneric')));
    } finally {
      setLoading(false);
    }
  }, [activeMode, assignedDoctorId, t, userId, userType]);

  React.useEffect(() => {
    load();
  }, [load]);

  const isArabic = String(i18n.language || '').toLowerCase().startsWith('ar');

  const isProviderMode =
    (userType === 'doctor' && activeMode === 'doctor') || (userType === 'receptionist' && activeMode === 'receptionist');

  const isCalendarEnabled = isProviderMode && isWeb;

  const current = tab === 'upcoming' ? reservations.active : tab === 'completed' ? reservations.passed : reservations.canceled;

  const dedupeReservations = React.useCallback((list: Reservation[]) => {
    const seen = new Set<string>();
    return list.filter((r) => {
      const k = `${String(r.appointmentId || '')}-${String(r.appointmentStart || '')}-${String(r.appointmentEnd || '')}-${r.canceled ? '1' : '0'}`;
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
  }, []);

  const filtered = React.useMemo(() => {
    const q = String(filterText || '').trim().toLowerCase();
    const base = !q
      ? current
      : current.filter((r) => {
      const doctor = localizedName(
        { firstName: r.doctorFirstName, lastName: r.doctorLastName, firstNameAr: r.doctorFirstNameAr, lastNameAr: r.doctorLastNameAr },
        isArabic
      );
      const patient = localizedName(
        { firstName: r.patientFirstName, lastName: r.patientLastName, firstNameAr: r.patientFirstNameAr, lastNameAr: r.patientLastNameAr },
        isArabic
      );

      const specialtyRaw = String(r.specialty || '');
      const specialtyLocalized = specialtyRaw
        ? t(`medical.specialties.${normalizeSpecialtyKey(specialtyRaw)}`, { defaultValue: specialtyRaw })
        : '';

      return (
        doctor.toLowerCase().includes(q) ||
        patient.toLowerCase().includes(q) ||
        specialtyRaw.toLowerCase().includes(q) ||
        specialtyLocalized.toLowerCase().includes(q) ||
        String(r.title || '').toLowerCase().includes(q)
      );
    });

    return dedupeReservations(base);
  }, [current, dedupeReservations, filterText, isArabic, t]);

  const isPatientView = userType === 'patient' || activeMode === 'patient';
  const isReceptionistView = userType === 'receptionist' && activeMode === 'receptionist';
  const mustBeAssigned = isReceptionistView && !assignedDoctorId;

  React.useEffect(() => {
    if (!isCalendarEnabled && view !== 'list') {
      setView('list');
    }
  }, [isCalendarEnabled, view]);

  const allReservations = React.useMemo(() => {
    return [...reservations.active, ...reservations.passed, ...reservations.canceled];
  }, [reservations.active, reservations.canceled, reservations.passed]);

  const filteredAll = React.useMemo(() => {
    const q = String(filterText || '').trim().toLowerCase();
    const base = !q
      ? allReservations
      : allReservations.filter((r) => {
      const doctor = localizedName(
        { firstName: r.doctorFirstName, lastName: r.doctorLastName, firstNameAr: r.doctorFirstNameAr, lastNameAr: r.doctorLastNameAr },
        isArabic
      );
      const patient = localizedName(
        { firstName: r.patientFirstName, lastName: r.patientLastName, firstNameAr: r.patientFirstNameAr, lastNameAr: r.patientLastNameAr },
        isArabic
      );

      const specialtyRaw = String(r.specialty || '');
      const specialtyLocalized = specialtyRaw
        ? t(`medical.specialties.${normalizeSpecialtyKey(specialtyRaw)}`, { defaultValue: specialtyRaw })
        : '';

      return (
        doctor.toLowerCase().includes(q) ||
        patient.toLowerCase().includes(q) ||
        specialtyRaw.toLowerCase().includes(q) ||
        specialtyLocalized.toLowerCase().includes(q) ||
        String(r.title || '').toLowerCase().includes(q)
      );
    });

    return dedupeReservations(base);
  }, [allReservations, dedupeReservations, filterText, isArabic, t]);

  const calendarFiltered = React.useMemo(() => {
    const now = Date.now();
    return filteredAll.filter((r) => {
      const isCanceled = Boolean((r as any)?.canceled);
      const end = new Date(r.appointmentEnd).getTime();
      const isCompleted = !isCanceled && end <= now;
      const isUpcoming = !isCanceled && end > now;

      if (isCanceled && !calendarFilters.showCanceled) return false;
      if (isCompleted && !calendarFilters.showCompleted) return false;
      if (isUpcoming && !calendarFilters.showUpcoming) return false;
      return true;
    });
  }, [calendarFilters.showCanceled, calendarFilters.showCompleted, calendarFilters.showUpcoming, filteredAll]);

  const weekDays = React.useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => addDays(weekStart, i));
  }, [weekStart]);

  const calendarItems = React.useMemo(() => {
    const end = addDays(weekStart, 7);
    return calendarFiltered.filter((r) => {
      const d = toMoroccoWallClock(new Date(r.appointmentStart));
      return d >= weekStart && d < end;
    });
  }, [calendarFiltered, weekStart]);

  const calendarByDay = React.useMemo(() => {
    return weekDays.map((day) => {
      const items = calendarItems.filter((r) => isSameDay(toMoroccoWallClock(new Date(r.appointmentStart)), day));
      const { placements, maxCols } = assignColumns(items);
      return { day, placements, maxCols };
    });
  }, [calendarItems, weekDays]);

  const openDetails = React.useCallback(
    (appointmentId: string) => {
      const id = String(appointmentId || '').trim();
      if (!id) return;
      router.push(`/appointments/${id}` as any);
    },
    [router]
  );

  const openWriteReport = React.useCallback(
    (appointmentId: string) => {
      const id = String(appointmentId || '').trim();
      if (!id) return;
      router.push(`/appointments/report/${id}` as any);
    },
    [router]
  );

  const shareAppointment = React.useCallback(
    async (name: string, date: string, time: string) => {
      const text = t('appointments.shareText', { name, date, time });
      try {
        if (Platform.OS === 'web') {
          const nav: any = (globalThis as any)?.navigator;
          if (nav?.share) {
            await nav.share({ title: t('appointments.title'), text });
            return;
          }
          showMessage(t('appointments.actions.share'));
          return;
        }

        await Share.share({ title: t('appointments.title'), message: text });
      } catch (e: any) {
        showMessage(t('appointments.actions.share'), String(e?.message || ''));
      }
    },
    [t]
  );

  const downloadIcs = React.useCallback(
    async (reservation: Reservation, name: string, date: string, time: string) => {
      try {
        const start = new Date(reservation.appointmentStart);
        const end = new Date(reservation.appointmentEnd);
        const content = buildIcs({
          uid: `${reservation.appointmentId}@healthcare`,
          start,
          end,
          summary: t('appointments.title'),
          description: t('appointments.shareText', { name, date, time }),
        });
        await downloadOrShareIcs({ content, filename: `appointment_${reservation.appointmentId}.ics` });
      } catch (e: any) {
        showMessage(t('appointments.actions.downloadIcs'), String(e?.message || ''));
      }
    },
    [t]
  );

  const beginCancel = React.useCallback(
    (reservation: Reservation) => {
      setCancelTarget(reservation);
      setCancelReason('');
      setCancelOpen(true);
    },
    [setCancelOpen]
  );

  const submitCancel = React.useCallback(async () => {
    if (!cancelTarget || !userType) return;
    if (!String(cancelReason || '').trim()) {
      showMessage(t('appointments.cancelModal.reasonRequired'));
      return;
    }

    setCanceling(true);
    try {
      await appointmentsService.cancelAppointment({
        appointment_id: cancelTarget.appointmentId,
        canceled_by: userType,
        cancellation_reason: cancelReason,
      });
      setCancelOpen(false);
      showMessage(t('appointments.cancelModal.success'));
      await load();
    } catch (e: any) {
      showMessage(t('appointments.cancelModal.error'), String(e?.message || ''));
    } finally {
      setCanceling(false);
    }
  }, [cancelReason, cancelTarget, load, t, userType]);

  const modeLabel = React.useMemo(() => {
    if (userType === 'doctor') {
      return activeMode === 'patient' ? t('appointments.modes.patient') : t('appointments.modes.doctor');
    }
    if (userType === 'receptionist') {
      return activeMode === 'patient' ? t('appointments.modes.patient') : t('appointments.modes.receptionist');
    }
    return t('appointments.modes.patient');
  }, [activeMode, t, userType]);

  const contentStyle = Platform.OS === 'web' ? ({ width: '100%', maxWidth: '85%', alignSelf: 'center' } as const) : undefined;
  const cardStyle =
    Platform.OS === 'web'
      ? ({ width: '100%', maxWidth: 400, alignSelf: 'center' } as const)
      : ({ width: '100%', alignSelf: 'center' } as const);
  const actionButtonsRowClass = Platform.OS === 'web' ? 'w-[45%] mt-4 flex-row gap-3' : 'w-[100%] mt-4 flex-col gap-3';

  return (
    <View className="flex-1 bg-hc-surface">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
        <View className="px-5 pt-10" style={contentStyle}>
          <Text className="text-2xl font-extrabold text-hc-text">{t('appointments.title')}</Text>

          <View className="mt-3 flex-row items-center justify-between">
            <View className="flex-1 pr-3">
              <Text className="text-base font-extrabold text-hc-text">{t('appointments.headerAs', { mode: modeLabel })}</Text>
              <Text className="mt-1 text-sm font-semibold text-hc-muted">{t('appointments.subtitle')}</Text>
            </View>

            <Pressable className="h-11 w-11 items-center justify-center rounded-2xl bg-white" onPress={load} disabled={loading}>
              <FontAwesome name="refresh" size={16} color="#1F2937" />
            </Pressable>
          </View>

          {canSwitch ? (
            <View className="mt-4 overflow-hidden rounded-3xl border border-hc-border bg-white p-2">
              <View className="flex-row rounded-2xl bg-hc-surface p-1">
                <Pressable
                  className={activeMode === 'patient' ? 'flex-1 rounded-2xl bg-hc-primary px-4 py-3' : 'flex-1 rounded-2xl bg-transparent px-4 py-3'}
                  onPress={() => setActiveMode('patient')}
                >
                  <Text className={activeMode === 'patient' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-hc-muted'}>
                    {t('appointments.modes.patient')}
                  </Text>
                </Pressable>
                <Pressable
                  className={activeMode !== 'patient' ? 'flex-1 rounded-2xl bg-hc-primary px-4 py-3' : 'flex-1 rounded-2xl bg-transparent px-4 py-3'}
                  onPress={() => {
                    if (userType === 'doctor' || userType === 'receptionist') {
                      setActiveMode(userType);
                    }
                  }}
                >
                  <Text className={activeMode !== 'patient' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-hc-muted'}>
                    {userType === 'doctor' ? t('appointments.modes.doctor') : t('appointments.modes.receptionist')}
                  </Text>
                </Pressable>
              </View>
            </View>
          ) : null}

          {mustBeAssigned ? (
            <View className="mt-4 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
              <Text className="font-extrabold text-amber-900">
                {t('appointments.receptionistMustBeAssigned')}
              </Text>
              <Pressable className="mt-3 rounded-2xl bg-hc-primary px-4 py-3" onPress={() => router.push('/(tabs)/receptionist-tools' as any)}>
                <Text className="text-center font-extrabold text-white">{t('receptionist.jobOffers.title')}</Text>
              </Pressable>
            </View>
          ) : null}

          {error ? (
            <View className="mt-4 rounded-2xl border border-hc-border bg-hc-errorBg px-4 py-3">
              <Text className="font-semibold text-hc-error">{error}</Text>
            </View>
          ) : null}

          <View className="mt-5 overflow-hidden rounded-3xl border border-hc-border bg-white">
            <View className="p-4">
              <View className="flex-row items-center gap-3 rounded-2xl border border-hc-border bg-hc-surface px-4 py-3">
                <FontAwesome name="search" size={14} color="#6B7280" />
                <TextInput
                  className="flex-1 text-base text-hc-text"
                  placeholder={t('appointments.searchPlaceholder')}
                  value={filterText}
                  onChangeText={setFilterText}
                />
              </View>
              {isCalendarEnabled ? (
                <View className="mt-3 flex-row gap-2">
                  <Pressable
                    className={view === 'list' ? 'flex-1 rounded-2xl bg-hc-primary px-3 py-3' : 'flex-1 rounded-2xl bg-hc-surface px-3 py-3'}
                    onPress={() => setView('list')}
                  >
                    <Text className={view === 'list' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-hc-text'}>
                      {t('appointments.view.list')}
                    </Text>
                  </Pressable>
                  <Pressable
                    className={view === 'calendar' ? 'flex-1 rounded-2xl bg-hc-primary px-3 py-3' : 'flex-1 rounded-2xl bg-hc-surface px-3 py-3'}
                    onPress={() => setView('calendar')}
                  >
                    <Text className={view === 'calendar' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-hc-text'}>
                      {t('appointments.view.calendar')}
                    </Text>
                  </Pressable>
                </View>
              ) : null}
              {view === 'list' || !isCalendarEnabled ? (
                <View className="mt-4 flex-row gap-2">
                  <Pressable
                    className={tab === 'upcoming' ? 'flex-1 rounded-2xl bg-hc-primary px-3 py-3' : 'flex-1 rounded-2xl bg-hc-surface px-3 py-3'}
                    onPress={() => setTab('upcoming')}
                  >
                    <Text className={tab === 'upcoming' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-hc-text'}>
                      {t('appointments.tabs.upcoming')}
                    </Text>
                  </Pressable>
                  <Pressable
                    className={tab === 'completed' ? 'flex-1 rounded-2xl bg-hc-primary px-3 py-3' : 'flex-1 rounded-2xl bg-hc-surface px-3 py-3'}
                    onPress={() => setTab('completed')}
                  >
                    <Text className={tab === 'completed' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-hc-text'}>
                      {t('appointments.tabs.completed')}
                    </Text>
                  </Pressable>
                  <Pressable
                    className={tab === 'canceled' ? 'flex-1 rounded-2xl bg-hc-primary px-3 py-3' : 'flex-1 rounded-2xl bg-hc-surface px-3 py-3'}
                    onPress={() => setTab('canceled')}
                  >
                    <Text className={tab === 'canceled' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-hc-text'}>
                      {t('appointments.tabs.canceled')}
                    </Text>
                  </Pressable>
                </View>
              ) : null}

              {loading ? <Text className="mt-4 text-center font-semibold text-hc-muted">{t('appointments.loading')}</Text> : null}

              {!loading && view === 'calendar' && isCalendarEnabled && calendarFiltered.length === 0 ? (
                <Text className="mt-4 text-center font-semibold text-hc-muted">{t('appointments.empty')}</Text>
              ) : null}

              {!loading && (view !== 'calendar' || !isCalendarEnabled) && filtered.length === 0 ? (
                <Text className="mt-4 text-center font-semibold text-hc-muted">{t('appointments.empty')}</Text>
              ) : null}

              {view === 'calendar' && isCalendarEnabled ? (
                <View className="mt-4 overflow-hidden rounded-3xl bg-hc-surface p-3">
                  <View className="mb-3 flex-row flex-wrap gap-2">
                    <Pressable
                      className={calendarFilters.showUpcoming ? 'rounded-2xl bg-hc-success px-3 py-2' : 'rounded-2xl bg-white px-3 py-2'}
                      onPress={() => setCalendarFilters((p) => ({ ...p, showUpcoming: !p.showUpcoming }))}
                    >
                      <Text className={calendarFilters.showUpcoming ? 'text-xs font-extrabold text-white' : 'text-xs font-extrabold text-hc-text'}>
                        {t('appointments.calendar.filters.upcoming')}
                      </Text>
                    </Pressable>
                    <Pressable
                      className={calendarFilters.showCompleted ? 'rounded-2xl bg-hc-muted px-3 py-2' : 'rounded-2xl bg-white px-3 py-2'}
                      onPress={() => setCalendarFilters((p) => ({ ...p, showCompleted: !p.showCompleted }))}
                    >
                      <Text className={calendarFilters.showCompleted ? 'text-xs font-extrabold text-white' : 'text-xs font-extrabold text-hc-text'}>
                        {t('appointments.calendar.filters.completed')}
                      </Text>
                    </Pressable>
                    <Pressable
                      className={calendarFilters.showCanceled ? 'rounded-2xl bg-hc-error px-3 py-2' : 'rounded-2xl bg-white px-3 py-2'}
                      onPress={() => setCalendarFilters((p) => ({ ...p, showCanceled: !p.showCanceled }))}
                    >
                      <Text className={calendarFilters.showCanceled ? 'text-xs font-extrabold text-white' : 'text-xs font-extrabold text-hc-text'}>
                        {t('appointments.calendar.filters.canceled')}
                      </Text>
                    </Pressable>
                  </View>

                  <View className="flex-row items-center justify-between">
                    <Pressable
                      className="h-10 w-10 items-center justify-center rounded-2xl bg-white"
                      onPress={() => setWeekStart((d) => addDays(d, -7))}
                    >
                      <FontAwesome name={isArabic ? 'chevron-right' : 'chevron-left'} size={16} color="#1F2937" />
                    </Pressable>

                    <View className="flex-1 px-3">
                      <Text className="text-center text-sm font-extrabold text-hc-text" numberOfLines={1}>
                        {formatWeekRange(weekStart, i18n.language)}
                      </Text>
                    </View>

                    <View className="flex-row items-center gap-2">
                      <Pressable className="rounded-2xl bg-white px-3 py-2" onPress={() => setWeekStart(startOfWeek(new Date()))}>
                        <Text className="text-sm font-extrabold text-hc-primary">{t('appointments.calendar.today')}</Text>
                      </Pressable>
                      <Pressable
                        className="h-10 w-10 items-center justify-center rounded-2xl bg-white"
                        onPress={() => setWeekStart((d) => addDays(d, 7))}
                      >
                        <FontAwesome name={isArabic ? 'chevron-left' : 'chevron-right'} size={16} color="#1F2937" />
                      </Pressable>
                    </View>
                  </View>

                  <View className="mt-3 overflow-hidden rounded-3xl border border-hc-border bg-white">
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View>
                        <View className="flex-row" style={{ height: 70 }}>
                          <View style={{ width: 64 }} />
                          {weekDays.map((d, idx) => {
                            const isToday = isSameDay(d, toMoroccoWallClock(new Date()));
                            const dayLabel = formatUtcWeekdayShort(d, i18n.language);
                            return (
                              <View
                                key={`${weekStart.toISOString()}-${idx}`}
                                className={isToday ? 'items-center justify-center bg-hc-surface' : 'items-center justify-center'}
                                style={{ width: CALENDAR_DAY_WIDTH, borderLeftWidth: 1, borderLeftColor: '#E5E7EB' }}
                              >
                                <Text className="text-sm font-bold text-hc-muted">{dayLabel}</Text>
                                <Text className="text-lg font-extrabold text-hc-text">{d.getUTCDate()}</Text>
                              </View>
                            );
                          })}
                        </View>

                        <View className="flex-row" style={{ height: (CALENDAR_END_HOUR - CALENDAR_START_HOUR + 1) * CALENDAR_SLOT_HEIGHT }}>
                          <View style={{ width: 64, borderRightWidth: 1, borderRightColor: '#E5E7EB', backgroundColor: '#F3F4F6' }}>
                            {buildTimeSlots().map((time) => (
                              <View
                                key={time}
                                style={{ height: CALENDAR_SLOT_HEIGHT, borderBottomWidth: 1, borderBottomColor: '#E5E7EB', paddingTop: 18 }}
                              >
                                <Text className="text-center text-xs font-bold text-hc-muted">{time}</Text>
                              </View>
                            ))}
                          </View>

                          {calendarByDay.map(({ day, placements, maxCols }, dayIndex) => {
                            return (
                              <View
                                key={`${weekStart.toISOString()}-${dayIndex}-col`}
                                style={{ width: CALENDAR_DAY_WIDTH, borderLeftWidth: 1, borderLeftColor: '#E5E7EB' }}
                              >
                                <View style={{ flex: 1, position: 'relative' }}>
                                  {buildTimeSlots().map((time) => (
                                    <View
                                      key={`${dayIndex}-${time}`}
                                      style={{ height: CALENDAR_SLOT_HEIGHT, borderBottomWidth: 1, borderBottomColor: '#E5E7EB' }}
                                    />
                                  ))}

                                  {placements.map(({ reservation, col }) => {
                                    const startInstant = new Date(reservation.appointmentStart);
                                    const endInstant = new Date(reservation.appointmentEnd);
                                    const start = toMoroccoWallClock(startInstant);
                                    const startMins = (start.getUTCHours() - CALENDAR_START_HOUR) * 60 + start.getUTCMinutes();
                                    const durationMins = Math.max(15, Math.round((endInstant.getTime() - startInstant.getTime()) / 60000));
                                    const top = Math.max(0, (startMins / 60) * CALENDAR_SLOT_HEIGHT);
                                    const height = Math.max((durationMins / 60) * CALENDAR_SLOT_HEIGHT, 50);
                                    const w = CALENDAR_DAY_WIDTH / maxCols;
                                    const left = col * w + 2;
                                    const width = Math.max(w - 6, 52);

                                    const isCanceled = Boolean((reservation as any)?.canceled);
                                    const isPast = endInstant.getTime() <= Date.now();
                                    const bg = isCanceled ? '#FEE2E2' : isPast ? '#E5E7EB' : '#DCFCE7';
                                    const border = isCanceled ? '#EF4444' : isPast ? '#9CA3AF' : '#10B981';

                                    const patient = localizedName(
                                      {
                                        firstName: reservation.patientFirstName,
                                        lastName: reservation.patientLastName,
                                        firstNameAr: reservation.patientFirstNameAr,
                                        lastNameAr: reservation.patientLastNameAr,
                                      },
                                      isArabic
                                    );
                                    const timeStart = formatTime(reservation.appointmentStart, i18n.language);
                                    const timeEnd = formatTime(reservation.appointmentEnd, i18n.language);

                                    return (
                                      <Pressable
                                        key={`${reservation.appointmentId}-${col}`}
                                        onPress={() => openDetails(reservation.appointmentId)}
                                        style={{
                                          position: 'absolute',
                                          top,
                                          left,
                                          width,
                                          height,
                                          backgroundColor: bg,
                                          borderWidth: 1,
                                          borderColor: border,
                                          borderLeftWidth: 4,
                                          borderLeftColor: border,
                                          borderRadius: 14,
                                          padding: 10,
                                          overflow: 'hidden',
                                        }}
                                      >
                                        <Text className="mt-1 text-xs font-extrabold text-hc-text" numberOfLines={2}>
                                          {patient || t('profile.unknown')}
                                        </Text>
                                      </Pressable>
                                    );
                                  })}
                                </View>
                              </View>
                            );
                          })}
                        </View>
                      </View>
                    </ScrollView>
                  </View>
                </View>
              ) : (
                <View key={tab} className="mt-4 flex-row flex-wrap gap-3 rounded-3xl bg-hc-surface p-3">
                  {filtered.map((r, idx) => {
                    const doctor = localizedName(
                      { firstName: r.doctorFirstName, lastName: r.doctorLastName, firstNameAr: r.doctorFirstNameAr, lastNameAr: r.doctorLastNameAr },
                      isArabic
                    );
                    const patient = localizedName(
                      { firstName: r.patientFirstName, lastName: r.patientLastName, firstNameAr: r.patientFirstNameAr, lastNameAr: r.patientLastNameAr },
                      isArabic
                    );

                    const primary = isPatientView ? doctor : patient;
                    const subtitle = isPatientView
                      ? r.specialty
                        ? t(`medical.specialties.${normalizeSpecialtyKey(String(r.specialty))}`, { defaultValue: String(r.specialty) })
                        : ''
                      : doctor;
                    const date = formatDate(r.appointmentStart, i18n.language);
                    const timeStart = formatTime(r.appointmentStart, i18n.language);
                    const timeEnd = formatTime(r.appointmentEnd, i18n.language);
                    const timeRange = timeEnd ? `${timeStart} - ${timeEnd}` : timeStart;

                    const kind: 'upcoming' | 'completed' | 'canceled' = r.canceled ? 'canceled' : tab === 'completed' ? 'completed' : 'upcoming';
                    const statusLabel = r.canceled
                      ? t('appointments.badges.canceled')
                      : tab === 'completed'
                        ? t('appointments.badges.completed')
                        : t('appointments.badges.upcoming');

                    const canCancel = tab === 'upcoming' && !r.canceled;
                    const canWriteReport = userType === 'doctor' && tab === 'completed' && !r.canceled && !Boolean(r.reportExists);

                    return (
                      <View
                        key={`${tab}-${r.appointmentId}-${String(r.appointmentStart || '')}-${String(r.appointmentEnd || '')}-${r.canceled ? '1' : '0'}-${idx}`}
                        className="mt-3 overflow-hidden rounded-3xl border border-hc-border bg-white shadow-sm"
                        style={cardStyle}
                      >
                        <View className="p-4">
                          <View className="flex-row items-start justify-between">
                            <View className="flex-row items-center gap-3">
                              <AvatarCircle />
                              <View className="flex-1 pr-2">
                                <Text className="text-base font-extrabold text-hc-text" numberOfLines={1}>
                                  {primary || t('profile.unknown')}
                                </Text>
                                {subtitle ? (
                                  <Text className="mt-1 text-sm font-semibold text-hc-muted" numberOfLines={1}>
                                    {subtitle}
                                  </Text>
                                ) : null}
                              </View>
                            </View>

                            <StatusPill kind={kind} label={statusLabel} />
                          </View>

                        <View className="mt-3 flex-row items-center gap-5">
                          <View className="flex-row items-center gap-2">
                            <FontAwesome name="calendar" size={14} color="#6B7280" />
                            <Text className="text-sm font-semibold text-hc-text">{date}</Text>
                          </View>
                          <View className="flex-row items-center gap-2">
                            <FontAwesome name="clock-o" size={14} color="#6B7280" />
                            <Text className="text-sm font-semibold text-hc-text">{timeRange}</Text>
                          </View>
                        </View>

                        <View className="mt-4 flex-row items-center justify-between">
                          <View className="flex-row gap-3">
                            <Pressable
                              className="h-10 w-10 items-center justify-center rounded-2xl bg-hc-surface"
                              onPress={() => downloadIcs(r, doctor, date, timeRange)}
                            >
                              <FontAwesome name="download" size={16} color="#312E81" />
                            </Pressable>
                            <Pressable
                              className="h-10 w-10 items-center justify-center rounded-2xl bg-hc-surface"
                              onPress={() => shareAppointment(doctor, date, timeRange)}
                            >
                              <FontAwesome name="share-alt" size={16} color="#312E81" />
                            </Pressable>
                          </View>
                        </View>

                        <View className={actionButtonsRowClass}>
                          <Pressable className="w-full rounded-2xl border border-hc-primary bg-white px-3 py-3" onPress={() => openDetails(r.appointmentId)}>
                            <Text className="text-center font-extrabold text-hc-primary">{t('appointments.actions.viewDetails')}</Text>
                          </Pressable>
                          {canCancel ? (
                            <Pressable className="w-full rounded-2xl bg-hc-error px-3 py-3" onPress={() => beginCancel(r)}>
                              <Text className="text-center font-extrabold text-white">{t('appointments.actions.cancel')}</Text>
                            </Pressable>
                          ) : null}
                          {canWriteReport ? (
                            <Pressable className="w-full rounded-2xl bg-hc-primary px-3 py-3" onPress={() => openWriteReport(r.appointmentId)}>
                              <Text className="text-center font-extrabold text-white">{t('appointments.actions.writeReport')}</Text>
                            </Pressable>
                          ) : null}
                        </View>
                      </View>
                    </View>
                  );
                  })}
                </View>
              )}
            </View>
          </View>
        </View>
      </ScrollView>

      <Modal visible={cancelOpen} transparent animationType="fade" onRequestClose={() => setCancelOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full rounded-3xl bg-white p-5" style={cardStyle}>
            <Text className="text-lg font-extrabold text-hc-text">{t('appointments.cancelModal.title')}</Text>
            <Text className="mt-4 text-sm font-semibold text-hc-muted">{t('appointments.cancelModal.reasonLabel')}</Text>
            <TextInput
              className="mt-2 min-h-24 rounded-2xl border border-hc-border bg-hc-surface px-4 py-3 text-base text-hc-text"
              placeholder={t('appointments.cancelModal.reasonPlaceholder')}
              value={cancelReason}
              onChangeText={setCancelReason}
              multiline
            />

            <View className="mt-4 flex-row gap-3">
              <Pressable className="flex-1 rounded-2xl border border-hc-border bg-white px-3 py-3" onPress={() => setCancelOpen(false)} disabled={canceling}>
                <Text className="text-center font-extrabold text-hc-text">{t('appointments.cancelModal.close')}</Text>
              </Pressable>
              <Pressable
                className={canceling ? 'flex-1 rounded-2xl bg-hc-muted px-3 py-3' : 'flex-1 rounded-2xl bg-hc-error px-3 py-3'}
                onPress={submitCancel}
                disabled={canceling}
              >
                <Text className="text-center font-extrabold text-white">{t('appointments.cancelModal.confirm')}</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

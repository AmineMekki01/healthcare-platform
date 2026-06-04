import React from 'react';
import { ActivityIndicator, Alert, Modal, Platform, Pressable, ScrollView, Share, Text, TextInput, View, type LayoutChangeEvent } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { chatService } from '@/features/chat';
import { useAuth } from '@/shared/auth';
import {
  addDaysUtc,
  formatMoroccoDateMedium,
  formatMoroccoTimeShort,
  formatUtcWeekdayShort,
  isSameUtcDay,
  moroccoWallClockToUtcIso,
  startOfWeekMorocco,
  toMoroccoWallClock,
} from '@/shared/time/moroccoTime';
import { appointmentsService, buildIcs, downloadOrShareIcs, type Reservation } from '@/features/appointments';
import { receptionistService } from '@/features/receptionist/api/service';

const CALENDAR_START_HOUR = 6;
const CALENDAR_END_HOUR = 20;
const CALENDAR_SLOT_HEIGHT = 56;
const CALENDAR_TIME_COLUMN_WIDTH = 64;
const CALENDAR_DAY_MIN_WIDTH = Platform.OS === 'web' ? 170 : 150;
const MIN_APPOINTMENT_MINUTES = 30;
const LONG_APPOINTMENT_WARNING_MINUTES = 60;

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

const parseClockTimeToMinutes = (value: string): number | null => {
  const m = /^(\d{2}):(\d{2})$/.exec(String(value || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  const mm = Number(m[2]);
  if (!Number.isFinite(h) || !Number.isFinite(mm)) return null;
  if (h < 0 || h > 23 || mm < 0 || mm > 59) return null;
  return h * 60 + mm;
};

const formatMinutesToClock = (total: number): string => {
  const clamped = Math.max(0, Math.min(total, 23 * 60 + 59));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

const buildHalfHourOptions = () => {
  const start = CALENDAR_START_HOUR * 60;
  const end = (CALENDAR_END_HOUR + 1) * 60;
  const options: string[] = [];
  for (let minutes = start; minutes <= end; minutes += MIN_APPOINTMENT_MINUTES) {
    options.push(formatMinutesToClock(minutes));
  }
  return options;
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

const AvatarCircle = ({ kind }: { kind?: 'upcoming' | 'completed' | 'canceled' }) => {
  const bg =
    kind === 'canceled'
      ? 'bg-hc-error/10'
      : kind === 'completed'
        ? 'bg-hc-surface'
        : 'bg-hc-primary/10';
  const iconColor =
    kind === 'canceled' ? '#EF4444' : kind === 'completed' ? '#6B7280' : '#312E81';
  return (
    <View className={`h-11 w-11 items-center justify-center rounded-full ${bg}`}>
      <FontAwesome name="user" size={18} color={iconColor} />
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

type CalendarCreatePatient = {
  patientId: string;
  patientCode?: string;
  firstName: string;
  lastName: string;
  sex?: string;
  userType?: string;
};

type CalendarCreateConflict = {
  appointmentId: string;
  appointmentStart: string;
  appointmentEnd: string;
};

const toIsoFromDateTime = (date: string, time: string) => {
  return moroccoWallClockToUtcIso(date, time);
};

export default function AppointmentsScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { user } = useAuth();
  const isWeb = Platform.OS === 'web';
  const [calendarViewportWidth, setCalendarViewportWidth] = React.useState(0);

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
  const defaultCreateTitle = t('appointments.defaults.consultationTitle', { defaultValue: 'Consultation' });
  const [createOpen, setCreateOpen] = React.useState(false);
  const [createDate, setCreateDate] = React.useState('');
  const [createStartTime, setCreateStartTime] = React.useState('');
  const [createEndTime, setCreateEndTime] = React.useState('');
  const [createType, setCreateType] = React.useState('consultation');
  const [createTitle, setCreateTitle] = React.useState(() => defaultCreateTitle);
  const [createNotes, setCreateNotes] = React.useState('');
  const [createPatientLookup, setCreatePatientLookup] = React.useState('');
  const [createPatientResults, setCreatePatientResults] = React.useState<CalendarCreatePatient[]>([]);
  const [selectedCreatePatient, setSelectedCreatePatient] = React.useState<CalendarCreatePatient | null>(null);
  const [searchingCreatePatients, setSearchingCreatePatients] = React.useState(false);
  const [creatingAppointment, setCreatingAppointment] = React.useState(false);
  const [checkingCreateConflicts, setCheckingCreateConflicts] = React.useState(false);
  const [createConflicts, setCreateConflicts] = React.useState<CalendarCreateConflict[]>([]);
  const [createError, setCreateError] = React.useState('');
  const [createTimePickerTarget, setCreateTimePickerTarget] = React.useState<'start' | 'end' | null>(null);

  const createTimeOptions = React.useMemo(() => buildHalfHourOptions(), []);
  const createStartTimeOptions = React.useMemo(() => createTimeOptions.slice(0, -1), [createTimeOptions]);
  const createEndTimeOptions = React.useMemo(() => {
    const startMins = parseClockTimeToMinutes(createStartTime);
    if (startMins == null) {
      return createTimeOptions.slice(1);
    }
    const minEnd = startMins + MIN_APPOINTMENT_MINUTES;
    return createTimeOptions.filter((time) => {
      const mins = parseClockTimeToMinutes(time);
      return mins != null && mins >= minEnd;
    });
  }, [createStartTime, createTimeOptions]);

  const createDurationMinutes = React.useMemo(() => {
    const startIso = toIsoFromDateTime(createDate, createStartTime);
    const endIso = toIsoFromDateTime(createDate, createEndTime);
    if (!startIso || !endIso) return 0;
    const startMs = new Date(startIso).getTime();
    const endMs = new Date(endIso).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) return 0;
    return Math.round((endMs - startMs) / 60000);
  }, [createDate, createEndTime, createStartTime]);

  const userId = user?.userId || '';
  const userType = user?.userType;
  const assignedDoctorId = userType === 'receptionist' && user?.assignedDoctorId ? String(user.assignedDoctorId) : '';

  const load = React.useCallback(async () => {
    if (!userId || !userType) return;

    if (userType === 'receptionist' && !assignedDoctorId) {
      setError('');
      setReservations({ active: [], passed: [], canceled: [] });
      return;
    }

    setLoading(true);
    setError('');
    try {
      const data = await appointmentsService.fetchReservations({ userId, userType });
      setReservations(categorizeReservations(data));
    } catch (e: any) {
      setError(String(e?.message || t('chatbot.errorGeneric')));
    } finally {
      setLoading(false);
    }
  }, [assignedDoctorId, t, userId, userType]);

  React.useEffect(() => {
    load();
  }, [load]);

  const isArabic = String(i18n.language || '').toLowerCase().startsWith('ar');

  const isProviderMode = userType === 'doctor' || userType === 'receptionist';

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

  const isPatientView = userType === 'patient';
  const isDoctorView = userType === 'doctor';
  const isReceptionistView = userType === 'receptionist';
  const mustBeAssigned = isReceptionistView && !assignedDoctorId;
  const activeDoctorIdForCreate = isReceptionistView ? String(assignedDoctorId || '').trim() : isDoctorView ? String(userId || '').trim() : '';
  const canCreateFromCalendar = Boolean(activeDoctorIdForCreate);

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

  const calendarDayWidth = React.useMemo(() => {
    const dayCount = Math.max(weekDays.length, 1);
    const availableDaysWidth = calendarViewportWidth - CALENDAR_TIME_COLUMN_WIDTH;
    if (availableDaysWidth <= 0) return CALENDAR_DAY_MIN_WIDTH;
    return Math.max(CALENDAR_DAY_MIN_WIDTH, availableDaysWidth / dayCount);
  }, [calendarViewportWidth, weekDays.length]);

  const calendarGridWidth = React.useMemo(() => {
    return CALENDAR_TIME_COLUMN_WIDTH + calendarDayWidth * weekDays.length;
  }, [calendarDayWidth, weekDays.length]);

  const handleCalendarLayout = React.useCallback((event: LayoutChangeEvent) => {
    const nextWidth = Math.max(0, Math.round(event.nativeEvent.layout.width));
    setCalendarViewportWidth((prev) => (prev === nextWidth ? prev : nextWidth));
  }, []);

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

  React.useEffect(() => {
    if (!createOpen) return;
    const startMins = parseClockTimeToMinutes(createStartTime);
    if (startMins == null) return;

    const endMins = parseClockTimeToMinutes(createEndTime);
    const minEnd = startMins + MIN_APPOINTMENT_MINUTES;
    if (endMins != null && endMins >= minEnd) return;

    const fallbackEnd = createEndTimeOptions[0] || '';
    if (fallbackEnd && fallbackEnd !== createEndTime) {
      setCreateEndTime(fallbackEnd);
    }
  }, [createEndTime, createEndTimeOptions, createOpen, createStartTime]);

  const validateCreateDateTime = React.useCallback(() => {
    const startIso = toIsoFromDateTime(createDate, createStartTime);
    const endIso = toIsoFromDateTime(createDate, createEndTime);

    if (!startIso || !endIso) {
      return {
        ok: false as const,
        message: t('receptionist.createAppointment.errors.invalidDateTime'),
      };
    }

    const startMs = new Date(startIso).getTime();
    const endMs = new Date(endIso).getTime();
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs)) {
      return {
        ok: false as const,
        message: t('receptionist.createAppointment.errors.invalidDateTime'),
      };
    }

    if (endMs <= startMs) {
      return {
        ok: false as const,
        message: t('receptionist.createAppointment.errors.endMustBeAfterStart'),
      };
    }

    const durationMinutes = Math.round((endMs - startMs) / 60000);
    if (durationMinutes < MIN_APPOINTMENT_MINUTES) {
      return {
        ok: false as const,
        message: t('receptionist.createAppointment.errors.minDuration', {
          defaultValue: 'Appointment must be at least 30 minutes.',
        }),
      };
    }

    return {
      ok: true as const,
      startIso,
      endIso,
      durationMinutes,
    };
  }, [createDate, createEndTime, createStartTime, t]);

  const confirmLongDuration = React.useCallback(
    async (durationMinutes: number) => {
      if (durationMinutes <= LONG_APPOINTMENT_WARNING_MINUTES) return true;

      const title = t('receptionist.createAppointment.longDuration.title', {
        defaultValue: 'Long appointment duration',
      });
      const message = t('receptionist.createAppointment.longDuration.message', {
        defaultValue: 'This appointment is {{minutes}} minutes. Please confirm this is intentional.',
        minutes: durationMinutes,
      });

      const g: any = globalThis as any;
      if (Platform.OS === 'web' && typeof g?.confirm === 'function') {
        return Boolean(g.confirm([title, message].filter(Boolean).join('\n\n')));
      }

      return new Promise<boolean>((resolve) => {
        Alert.alert(title, message, [
          {
            text: t('appointments.cancelModal.close'),
            style: 'cancel',
            onPress: () => resolve(false),
          },
          {
            text: t('receptionist.createAppointment.longDuration.confirm', {
              defaultValue: 'Proceed',
            }),
            onPress: () => resolve(true),
          },
        ]);
      });
    },
    [t]
  );

  const selectCreateStartTime = React.useCallback(
    (nextTime: string) => {
      const next = String(nextTime || '').trim();
      if (!next) return;

      setCreateStartTime(next);
      setCreateTimePickerTarget(null);
      setCreateError('');
      setCreateConflicts([]);

      const startMins = parseClockTimeToMinutes(next);
      const currentEndMins = parseClockTimeToMinutes(createEndTime);
      const minEnd = startMins == null ? null : startMins + MIN_APPOINTMENT_MINUTES;

      if (minEnd == null) return;
      if (currentEndMins != null && currentEndMins >= minEnd) return;

      const fallbackEnd = createTimeOptions.find((candidate) => {
        const candidateMins = parseClockTimeToMinutes(candidate);
        return candidateMins != null && candidateMins >= minEnd;
      });
      if (fallbackEnd) {
        setCreateEndTime(fallbackEnd);
      }
    },
    [createEndTime, createTimeOptions]
  );

  const selectCreateEndTime = React.useCallback((nextTime: string) => {
    const next = String(nextTime || '').trim();
    if (!next) return;
    setCreateEndTime(next);
    setCreateTimePickerTarget(null);
    setCreateError('');
    setCreateConflicts([]);
  }, []);

  const closeCreateModal = React.useCallback(() => {
    setCreateOpen(false);
    setCreateError('');
    setCreateConflicts([]);
    setCheckingCreateConflicts(false);
    setSearchingCreatePatients(false);
    setCreateTimePickerTarget(null);
  }, []);

  const pickCreatePatient = React.useCallback((patient: CalendarCreatePatient) => {
    const patientId = String(patient?.patientId || '').trim();
    if (!patientId) return;
    const patientCode = String(patient?.patientCode || '').trim();
    const firstName = String(patient?.firstName || '').trim();
    const lastName = String(patient?.lastName || '').trim();
    const sex = String(patient?.sex || '').trim();
    const userType = String(patient?.userType || '').trim();

    const normalizedPatient: CalendarCreatePatient = {
      patientId,
      firstName,
      lastName,
      sex: sex || undefined,
      userType: userType || undefined,
      patientCode: patientCode || undefined,
    };

    setSelectedCreatePatient(normalizedPatient);
    setCreatePatientResults([normalizedPatient]);
    setCreateError('');
  }, []);

  const searchCreatePatients = React.useCallback(async () => {
    const doctorId = String(activeDoctorIdForCreate || '').trim();
    if (!doctorId) return;

    const query = String(createPatientLookup || '').trim();

    setSelectedCreatePatient(null);
    setSearchingCreatePatients(true);
    setCreateError('');

    try {
      const users = await chatService.searchUsers({ name: query });
      const mapped = (Array.isArray(users) ? users : []).map((u: any) => ({
        patientId: String(u?.userId || '').trim(),
        firstName: String(u?.firstName || '').trim(),
        lastName: String(u?.lastName || '').trim(),
        sex: String(u?.sex || '').trim() || undefined,
        userType: String(u?.userType || '').trim().toLowerCase() || undefined,
        patientCode: String(u?.patientCode || '').trim() || undefined,
      }));

      const filtered = mapped.filter((p) => p.patientId);
      setCreatePatientResults(filtered);
      if (filtered.length === 1 && filtered[0].patientId) {
        pickCreatePatient(filtered[0]);
      }
    } catch (e: any) {
      setCreatePatientResults([]);
      setCreateError(String(e?.message || t('receptionist.createAppointment.errors.patientLookupFailed', { defaultValue: 'Failed to search patients' })));
    } finally {
      setSearchingCreatePatients(false);
    }
  }, [activeDoctorIdForCreate, createPatientLookup, pickCreatePatient, t]);

  const findLocalCreateConflicts = React.useCallback(
    (startIso: string, endIso: string): CalendarCreateConflict[] => {
      const doctorId = String(activeDoctorIdForCreate || '').trim();
      const startMs = new Date(startIso).getTime();
      const endMs = new Date(endIso).getTime();
      if (!doctorId || !Number.isFinite(startMs) || !Number.isFinite(endMs)) return [];

      return allReservations
        .filter((r) => {
          if (Boolean(r?.canceled)) return false;
          if (String(r?.doctorId || '').trim() !== doctorId) return false;

          const itemStart = new Date(r.appointmentStart).getTime();
          const itemEnd = new Date(r.appointmentEnd).getTime();
          if (!Number.isFinite(itemStart) || !Number.isFinite(itemEnd)) return false;

          return itemStart < endMs && itemEnd > startMs;
        })
        .map((r) => ({
          appointmentId: String(r.appointmentId || ''),
          appointmentStart: String(r.appointmentStart || ''),
          appointmentEnd: String(r.appointmentEnd || ''),
        }));
    },
    [activeDoctorIdForCreate, allReservations]
  );

  const checkCreateConflicts = React.useCallback(async () => {
    const doctorId = String(activeDoctorIdForCreate || '').trim();
    if (!doctorId) return;

    const validation = validateCreateDateTime();
    if (!validation.ok) {
      setCreateError(validation.message);
      return;
    }

    const { startIso, endIso } = validation;

    setCheckingCreateConflicts(true);
    setCreateError('');

    try {
      if (isReceptionistView) {
        const res = await receptionistService.checkAppointmentConflict({
          doctorId,
          startTime: startIso,
          endTime: endIso,
        });

        const conflicts = (Array.isArray(res?.conflicts) ? res.conflicts : []).map((c: any) => ({
          appointmentId: String(c?.appointmentId || ''),
          appointmentStart: String(c?.appointmentStart || ''),
          appointmentEnd: String(c?.appointmentEnd || ''),
        }));
        setCreateConflicts(conflicts);
        if (res?.hasConflict) {
          setCreateError(t('receptionist.createAppointment.errors.conflict'));
        }
        return;
      }

      const conflicts = findLocalCreateConflicts(startIso, endIso);
      setCreateConflicts(conflicts);
      if (conflicts.length > 0) {
        setCreateError(
          t('receptionist.createAppointment.errors.conflict', {
            defaultValue: 'Selected slot conflicts with existing appointments',
          })
        );
      }
    } catch (e: any) {
      setCreateConflicts([]);
      setCreateError(String(e?.message || t('receptionist.createAppointment.errors.checkConflictsFailed')));
    } finally {
      setCheckingCreateConflicts(false);
    }
  }, [activeDoctorIdForCreate, findLocalCreateConflicts, isReceptionistView, t, validateCreateDateTime]);

  React.useEffect(() => {
    if (!createOpen) return;
    setCreateError('');
    setCreateConflicts([]);

    const hasDate = String(createDate || '').trim().length > 0;
    const hasStart = String(createStartTime || '').trim().length > 0;
    const hasEnd = String(createEndTime || '').trim().length > 0;
    if (!hasDate || !hasStart || !hasEnd) return;

    const timer = setTimeout(() => {
      checkCreateConflicts();
    }, 400);
    return () => clearTimeout(timer);
  }, [createDate, createEndTime, createOpen, createStartTime, checkCreateConflicts]);

  const submitCreateAppointment = React.useCallback(async () => {
    const doctorId = String(activeDoctorIdForCreate || '').trim();
    const patientId = String(selectedCreatePatient?.patientId || '').trim();

    if (!doctorId) return;
    if (!patientId) {
      setCreateError(t('receptionist.createAppointment.placeholders.patientCode', { defaultValue: 'Select a patient first' }));
      return;
    }

    const validation = validateCreateDateTime();
    if (!validation.ok) {
      setCreateError(validation.message);
      return;
    }

    const { startIso, endIso, durationMinutes } = validation;
    const proceed = await confirmLongDuration(durationMinutes);
    if (!proceed) {
      return;
    }

    setCreatingAppointment(true);
    setCreateError('');

    try {
      if (isReceptionistView) {
        const conflictRes = await receptionistService.checkAppointmentConflict({
          doctorId,
          startTime: startIso,
          endTime: endIso,
        });

        const conflicts = (Array.isArray(conflictRes?.conflicts) ? conflictRes.conflicts : []).map((c: any) => ({
          appointmentId: String(c?.appointmentId || ''),
          appointmentStart: String(c?.appointmentStart || ''),
          appointmentEnd: String(c?.appointmentEnd || ''),
        }));
        setCreateConflicts(conflicts);

        if (conflictRes?.hasConflict) {
          setCreateError(t('receptionist.createAppointment.errors.conflict'));
          return;
        }

        await receptionistService.createAppointment({
          patientId,
          patientCode: String(selectedCreatePatient?.patientCode || '').trim() || undefined,
          doctorId,
          appointmentStart: startIso,
          appointmentEnd: endIso,
          appointmentType: String(createType || 'consultation').trim() || 'consultation',
          title: String(createTitle || defaultCreateTitle).trim() || defaultCreateTitle,
          notes: String(createNotes || '').trim() || undefined,
        });
      } else {
        const conflicts = findLocalCreateConflicts(startIso, endIso);
        setCreateConflicts(conflicts);
        if (conflicts.length > 0) {
          setCreateError(t('receptionist.createAppointment.errors.conflict', { defaultValue: 'Selected slot conflicts with existing appointments' }));
          return;
        }

        await appointmentsService.createReservation({
          appointmentStart: startIso,
          appointmentEnd: endIso,
          doctorId,
          patientId,
          title: String(createTitle || defaultCreateTitle).trim() || defaultCreateTitle,
          notes: String(createNotes || '').trim(),
        });
      }

      setCreateOpen(false);
      setCreateError('');
      setCreateConflicts([]);
      setCreatePatientResults([]);
      showMessage(
        t('receptionist.createAppointment.actions.create', { defaultValue: 'Create appointment' }),
        t('receptionist.createAppointment.success', { defaultValue: 'Appointment created successfully' })
      );
      await load();
    } catch (e: any) {
      setCreateError(String(e?.message || t('receptionist.createAppointment.errors.createFailed')));
    } finally {
      setCreatingAppointment(false);
    }
  }, [
    activeDoctorIdForCreate,
    createNotes,
    createTitle,
    createType,
    confirmLongDuration,
    defaultCreateTitle,
    findLocalCreateConflicts,
    isReceptionistView,
    load,
    selectedCreatePatient?.patientCode,
    selectedCreatePatient?.patientId,
    t,
    validateCreateDateTime,
  ]);

  const openCreateFromCalendar = React.useCallback(
    (day: Date, startHour: number) => {
      if (!canCreateFromCalendar) return;

      const yyyy = String(day.getUTCFullYear());
      const mm = String(day.getUTCMonth() + 1).padStart(2, '0');
      const dd = String(day.getUTCDate()).padStart(2, '0');

      const safeStartHour = Math.max(CALENDAR_START_HOUR, Math.min(startHour, CALENDAR_END_HOUR));
      const safeEndHour = Math.min(safeStartHour + 1, 23);

      setCreateDate(`${yyyy}-${mm}-${dd}`);
      setCreateStartTime(`${String(safeStartHour).padStart(2, '0')}:00`);
      setCreateEndTime(`${String(safeEndHour).padStart(2, '0')}:00`);
      setCreateType('consultation');
      setCreateTitle(defaultCreateTitle);
      setCreateError('');
      setCreateConflicts([]);
      setCreateTimePickerTarget(null);
      setCreateOpen(true);
    },
    [canCreateFromCalendar, defaultCreateTitle]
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
    if (userType === 'doctor') return t('appointments.modes.doctor');
    if (userType === 'receptionist') return t('appointments.modes.receptionist');
    return t('appointments.modes.patient');
  }, [t, userType]);

  const canSubmitCreateAppointment = React.useMemo(() => {
    if (!canCreateFromCalendar) return false;
    if (!String(selectedCreatePatient?.patientId || '').trim()) return false;
    if (!String(createDate || '').trim()) return false;
    if (!String(createStartTime || '').trim()) return false;
    if (!String(createEndTime || '').trim()) return false;
    if (createDurationMinutes < MIN_APPOINTMENT_MINUTES) return false;
    return !creatingAppointment;
  }, [canCreateFromCalendar, createDate, createDurationMinutes, createEndTime, createStartTime, creatingAppointment, selectedCreatePatient?.patientId]);

  const contentStyle = Platform.OS === 'web' ? ({ width: '100%', maxWidth: '85%', alignSelf: 'center' } as const) : undefined;
  const cardStyle =
    Platform.OS === 'web'
      ? ({ width: '100%', maxWidth: 400, alignSelf: 'center' } as const)
      : ({ width: '100%', alignSelf: 'center' } as const);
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

                  {canCreateFromCalendar ? (
                    <Text className="mb-3 text-xs font-semibold text-hc-muted">
                      {t('appointments.calendar.tapEmptySlotToCreate', {
                        defaultValue: 'Click an empty slot to prefill a new appointment.',
                      })}
                    </Text>
                  ) : null}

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

                  <View className="mt-3 overflow-hidden rounded-3xl border border-hc-border bg-white" onLayout={handleCalendarLayout}>
                    <ScrollView horizontal showsHorizontalScrollIndicator={false}>
                      <View style={{ width: calendarGridWidth }}>
                        <View className="flex-row" style={{ height: 70 }}>
                          <View style={{ width: CALENDAR_TIME_COLUMN_WIDTH }} />
                          {weekDays.map((d, idx) => {
                            const isToday = isSameDay(d, toMoroccoWallClock(new Date()));
                            const dayLabel = formatUtcWeekdayShort(d, i18n.language);
                            return (
                              <View
                                key={`${weekStart.toISOString()}-${idx}`}
                                className={isToday ? 'items-center justify-center bg-hc-surface' : 'items-center justify-center'}
                                style={{ width: calendarDayWidth, borderLeftWidth: 1, borderLeftColor: '#E5E7EB' }}
                              >
                                <Text className="text-sm font-bold text-hc-muted">{dayLabel}</Text>
                                <Text className="text-lg font-extrabold text-hc-text">{d.getUTCDate()}</Text>
                              </View>
                            );
                          })}
                        </View>

                        <View className="flex-row" style={{ height: (CALENDAR_END_HOUR - CALENDAR_START_HOUR + 1) * CALENDAR_SLOT_HEIGHT }}>
                          <View style={{ width: CALENDAR_TIME_COLUMN_WIDTH, borderRightWidth: 1, borderRightColor: '#E5E7EB', backgroundColor: '#F3F4F6' }}>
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
                                style={{ width: calendarDayWidth, borderLeftWidth: 1, borderLeftColor: '#E5E7EB' }}
                              >
                                <View style={{ flex: 1, position: 'relative' }}>
                                  {buildTimeSlots().map((time, slotIndex) => (
                                    <Pressable
                                      key={`${dayIndex}-${time}`}
                                      onPress={() => openCreateFromCalendar(day, CALENDAR_START_HOUR + slotIndex)}
                                      disabled={!canCreateFromCalendar}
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
                                    const w = calendarDayWidth / maxCols;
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
                <View key={tab} className="mt-4 flex-row flex-wrap gap-3">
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
                    const timeRange = timeEnd ? `${timeStart} – ${timeEnd}` : timeStart;

                    const kind: 'upcoming' | 'completed' | 'canceled' = r.canceled ? 'canceled' : tab === 'completed' ? 'completed' : 'upcoming';
                    const statusLabel = r.canceled
                      ? t('appointments.badges.canceled')
                      : tab === 'completed'
                        ? t('appointments.badges.completed')
                        : t('appointments.badges.upcoming');

                    const canCancel = tab === 'upcoming' && !r.canceled;
                    const canWriteReport = userType === 'doctor' && tab === 'completed' && !r.canceled && !Boolean(r.reportExists);

                    const statusBarColor =
                      kind === 'canceled' ? '#EF4444' : kind === 'completed' ? '#9CA3AF' : '#22C1C3';

                    return (
                      <View
                        key={`${tab}-${r.appointmentId}-${String(r.appointmentStart || '')}-${String(r.appointmentEnd || '')}-${r.canceled ? '1' : '0'}-${idx}`}
                        className="overflow-hidden rounded-3xl border border-hc-border bg-white shadow-sm"
                        style={cardStyle}
                      >
                        <View style={{ height: 4, backgroundColor: statusBarColor }} />
                        <View className="p-4">
                          {/* Title + status */}
                          <View className="flex-row items-start justify-between gap-2">
                            <Text className="flex-1 text-lg font-extrabold text-hc-text" numberOfLines={1}>
                              {r.title || defaultCreateTitle}
                            </Text>
                            <View className="flex-row items-center gap-2">
                              {r.reportExists ? (
                                <View className="flex-row items-center gap-1 rounded-full bg-hc-primary/10 px-2 py-0.5">
                                  <FontAwesome name="file-text" size={10} color="#312E81" />
                                  <Text className="text-[10px] font-extrabold text-hc-primary">
                                    {t('appointments.report.exists', { defaultValue: 'Report' })}
                                  </Text>
                                </View>
                              ) : null}
                              <StatusPill kind={kind} label={statusLabel} />
                            </View>
                          </View>

                          {/* Person */}
                          <View className="mt-2 flex-row items-center gap-3">
                            <AvatarCircle kind={kind} />
                            <View className="flex-1">
                              <Text className="text-sm font-extrabold text-hc-text" numberOfLines={1}>
                                {primary || t('profile.unknown')}
                              </Text>
                              {subtitle ? (
                                <Text className="text-xs font-semibold text-hc-muted" numberOfLines={1}>
                                  {subtitle}
                                </Text>
                              ) : null}
                            </View>
                          </View>

                          {/* Date / time */}
                          <View className="mt-3 flex-row items-center gap-3">
                            <View className="flex-row items-center gap-1.5 rounded-xl bg-hc-surface px-2.5 py-1">
                              <FontAwesome name="calendar" size={12} color="#9CA3AF" />
                              <Text className="text-xs font-semibold text-hc-muted">{date}</Text>
                            </View>
                            <View className="flex-row items-center gap-1.5 rounded-xl bg-hc-surface px-2.5 py-1">
                              <FontAwesome name="clock-o" size={12} color="#9CA3AF" />
                              <Text className="text-xs font-semibold text-hc-muted">{timeRange}</Text>
                            </View>
                          </View>

                          {/* Actions */}
                          <View className="mt-3 flex-row items-center gap-2">
                            <Pressable
                              className="flex-1 rounded-2xl bg-hc-primary px-3 py-2.5"
                              onPress={() => openDetails(r.appointmentId)}
                            >
                              <Text className="text-center text-sm font-extrabold text-white">
                                {t('appointments.actions.viewDetails')}
                              </Text>
                            </Pressable>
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
                            {canCancel ? (
                              <Pressable
                                className="h-10 w-10 items-center justify-center rounded-2xl bg-hc-error"
                                onPress={() => beginCancel(r)}
                              >
                                <FontAwesome name="times" size={16} color="white" />
                              </Pressable>
                            ) : null}
                            {r.reportExists ? (
                              <Pressable
                                className="h-10 w-10 items-center justify-center rounded-2xl bg-hc-primary"
                                onPress={() => {
                                  const rid = String((r as any)?.reportId || '').trim();
                                  if (rid) router.push(`/reports/${rid}` as any);
                                }}
                              >
                                <FontAwesome name="file-text" size={16} color="white" />
                              </Pressable>
                            ) : canWriteReport ? (
                              <Pressable
                                className="h-10 w-10 items-center justify-center rounded-2xl bg-hc-success"
                                onPress={() => openWriteReport(r.appointmentId)}
                              >
                                <FontAwesome name="pencil" size={16} color="white" />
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

      <Modal visible={createOpen} transparent animationType="fade" onRequestClose={closeCreateModal}>
        <View className="flex-1 items-center justify-center bg-black/40 px-6">
          <View className="w-full rounded-3xl bg-white p-5" style={[cardStyle, { maxHeight: isWeb ? 760 : 680 }] as any}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Text className="text-lg font-extrabold text-hc-text">{t('receptionist.createAppointment.title')}</Text>

              {createError ? (
                <View className="mt-3 rounded-2xl border border-hc-border bg-hc-errorBg px-4 py-3">
                  <Text className="font-semibold text-hc-error">{createError}</Text>
                </View>
              ) : null}

              <View className="mt-4 rounded-2xl border border-hc-border bg-hc-surface p-4">
                <Text className="text-sm font-extrabold text-hc-text">{t('receptionist.createAppointment.sections.patient')}</Text>

                <Text className="mt-3 text-xs font-bold text-hc-muted">
                  {t('receptionist.createAppointment.fields.patientSearch', { defaultValue: 'User search (name or code)' })}
                </Text>
                <TextInput
                  className="mt-2 rounded-xl border border-hc-border bg-white px-4 py-3 text-hc-text"
                  value={createPatientLookup}
                  onChangeText={setCreatePatientLookup}
                  autoCapitalize="none"
                  autoCorrect={false}
                  placeholder={t('receptionist.createAppointment.placeholders.patientSearch', { defaultValue: 'Type name/code or leave empty for all users' })}
                />

                <Pressable
                  className="mt-3 rounded-2xl bg-hc-primary px-4 py-3"
                  onPress={searchCreatePatients}
                  disabled={searchingCreatePatients}
                >
                  {searchingCreatePatients ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text className="text-center font-extrabold text-white">
                      {t('receptionist.createAppointment.actions.searchPatients', { defaultValue: 'Search users' })}
                    </Text>
                  )}
                </Pressable>

                {createPatientResults.length > 0 ? (
                  <View className="mt-3 rounded-xl border border-hc-border bg-white">
                    {createPatientResults.map((p) => {
                      const patientKey = String(p.patientId || '');
                      const isSelected = patientKey === String(selectedCreatePatient?.patientId || '').trim();
                      const fullName = `${String(p.firstName || '').trim()} ${String(p.lastName || '').trim()}`.trim();
                      const sexLabel = String(p.sex || '').trim() || '—';
                      const userTypeLabel = String(p.userType || '').trim() || '—';
                      const patientCodeLabel = String(p.patientCode || '').trim();

                      return (
                        <Pressable
                          key={patientKey}
                          className={isSelected ? 'border-b border-hc-border bg-hc-infoBg px-3 py-3' : 'border-b border-hc-border px-3 py-3'}
                          onPress={() => pickCreatePatient(p)}
                        >
                          <Text className="text-sm font-extrabold text-hc-text" numberOfLines={1}>
                            {fullName || t('receptionist.patients.patientFallback')}
                          </Text>
                          <Text className="mt-1 text-xs font-semibold text-hc-muted" numberOfLines={1}>
                            {`${sexLabel} • ${userTypeLabel}`}
                          </Text>
                          <Text className="mt-1 text-[11px] font-bold text-hc-muted" numberOfLines={1}>
                            {patientCodeLabel || '—'}
                          </Text>
                        </Pressable>
                      );
                    })}
                  </View>
                ) : null}

                {selectedCreatePatient ? (
                  <View className="mt-3 rounded-xl border border-hc-border bg-white px-3 py-3">
                    <Text className="text-xs font-bold text-hc-primary">{t('receptionist.createAppointment.selectedPatient', { defaultValue: 'Selected user' })}</Text>
                    <Text className="mt-1 text-sm font-extrabold text-hc-text" numberOfLines={1}>
                      {`${String(selectedCreatePatient.firstName || '').trim()} ${String(selectedCreatePatient.lastName || '').trim()}`.trim()}
                    </Text>
                    <Text className="mt-1 text-xs font-semibold text-hc-muted" numberOfLines={1}>
                      {`${String(selectedCreatePatient.sex || '').trim() || '—'} • ${String(selectedCreatePatient.userType || '').trim() || '—'}`}
                    </Text>
                    <Text className="mt-1 text-[11px] font-bold text-hc-muted" numberOfLines={1}>
                      {String(selectedCreatePatient.patientCode || '').trim() || '—'}
                    </Text>
                  </View>
                ) : null}
              </View>

              <View className="mt-4 rounded-2xl border border-hc-border bg-hc-surface p-4">
                <Text className="text-sm font-extrabold text-hc-text">{t('receptionist.createAppointment.sections.time')}</Text>

                <Text className="mt-3 text-xs font-bold text-hc-muted">{t('receptionist.createAppointment.fields.date')}</Text>
                <TextInput
                  className="mt-2 rounded-xl border border-hc-border bg-white px-4 py-3 text-hc-text"
                  value={createDate}
                  onChangeText={setCreateDate}
                  autoCapitalize="none"
                  placeholder={t('receptionist.createAppointment.placeholders.date')}
                />

                <View className="mt-3 flex-row gap-3">
                  <View className="flex-1">
                    <Text className="text-xs font-bold text-hc-muted">{t('receptionist.createAppointment.fields.startTime')}</Text>
                    <Pressable
                      className="mt-2 flex-row items-center justify-between rounded-xl border border-hc-border bg-white px-4 py-3"
                      onPress={() => setCreateTimePickerTarget((prev) => (prev === 'start' ? null : 'start'))}
                    >
                      <Text className="text-sm font-semibold text-hc-text">
                        {createStartTime || t('receptionist.createAppointment.placeholders.startTime')}
                      </Text>
                      <FontAwesome name={createTimePickerTarget === 'start' ? 'chevron-up' : 'chevron-down'} size={14} color="#6B7280" />
                    </Pressable>
                    {createTimePickerTarget === 'start' ? (
                      <View className="mt-2 max-h-40 rounded-xl border border-hc-border bg-white">
                        <ScrollView nestedScrollEnabled>
                          {createStartTimeOptions.map((time) => {
                            const selected = time === createStartTime;
                            return (
                              <Pressable
                                key={`create-start-${time}`}
                                className={selected ? 'border-b border-hc-border bg-hc-infoBg px-4 py-3' : 'border-b border-hc-border px-4 py-3'}
                                onPress={() => selectCreateStartTime(time)}
                              >
                                <Text className={selected ? 'text-sm font-extrabold text-hc-primary' : 'text-sm font-semibold text-hc-text'}>{time}</Text>
                              </Pressable>
                            );
                          })}
                        </ScrollView>
                      </View>
                    ) : null}
                  </View>
                  <View className="flex-1">
                    <Text className="text-xs font-bold text-hc-muted">{t('receptionist.createAppointment.fields.endTime')}</Text>
                    <Pressable
                      className="mt-2 flex-row items-center justify-between rounded-xl border border-hc-border bg-white px-4 py-3"
                      onPress={() => setCreateTimePickerTarget((prev) => (prev === 'end' ? null : 'end'))}
                    >
                      <Text className="text-sm font-semibold text-hc-text">
                        {createEndTime || t('receptionist.createAppointment.placeholders.endTime')}
                      </Text>
                      <FontAwesome name={createTimePickerTarget === 'end' ? 'chevron-up' : 'chevron-down'} size={14} color="#6B7280" />
                    </Pressable>
                    {createTimePickerTarget === 'end' ? (
                      <View className="mt-2 max-h-40 rounded-xl border border-hc-border bg-white">
                        <ScrollView nestedScrollEnabled>
                          {createEndTimeOptions.map((time) => {
                            const selected = time === createEndTime;
                            return (
                              <Pressable
                                key={`create-end-${time}`}
                                className={selected ? 'border-b border-hc-border bg-hc-infoBg px-4 py-3' : 'border-b border-hc-border px-4 py-3'}
                                onPress={() => selectCreateEndTime(time)}
                              >
                                <Text className={selected ? 'text-sm font-extrabold text-hc-primary' : 'text-sm font-semibold text-hc-text'}>{time}</Text>
                              </Pressable>
                            );
                          })}
                        </ScrollView>
                      </View>
                    ) : null}
                  </View>
                </View>

                <Text className="mt-2 text-[11px] font-semibold text-hc-muted">
                  {t('receptionist.createAppointment.minDurationHint', { defaultValue: 'Minimum duration is 30 minutes.' })}
                </Text>

                {createDurationMinutes > LONG_APPOINTMENT_WARNING_MINUTES ? (
                  <View className="mt-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3">
                    <Text className="text-xs font-bold text-amber-900">
                      {t('receptionist.createAppointment.longDuration.inline', {
                        defaultValue: 'This appointment is {{minutes}} minutes. Please make sure this is intentional.',
                        minutes: createDurationMinutes,
                      })}
                    </Text>
                  </View>
                ) : null}

                <Text className="mt-3 text-xs font-bold text-hc-muted">{t('receptionist.createAppointment.fields.type')}</Text>
                <TextInput
                  className="mt-2 rounded-xl border border-hc-border bg-white px-4 py-3 text-hc-text"
                  value={createType}
                  onChangeText={setCreateType}
                  autoCapitalize="none"
                />

                <Text className="mt-3 text-xs font-bold text-hc-muted">{t('receptionist.createAppointment.fields.title')}</Text>
                <TextInput
                  className="mt-2 rounded-xl border border-hc-border bg-white px-4 py-3 text-hc-text"
                  value={createTitle}
                  onChangeText={setCreateTitle}
                />

                <Text className="mt-3 text-xs font-bold text-hc-muted">{t('receptionist.createAppointment.fields.notes')}</Text>
                <TextInput
                  className="mt-2 min-h-20 rounded-xl border border-hc-border bg-white px-4 py-3 text-hc-text"
                  value={createNotes}
                  onChangeText={setCreateNotes}
                  multiline
                />

                {createConflicts.length > 0 ? (
                  <View className="mt-4 rounded-2xl border border-hc-border bg-hc-errorBg px-4 py-3">
                    <Text className="text-sm font-extrabold text-hc-error">{t('receptionist.createAppointment.conflictsTitle')}</Text>
                    {createConflicts.slice(0, 3).map((c, idx) => {
                      const conflictAppt = allReservations.find((r) => String(r.appointmentId) === String(c.appointmentId));
                      const conflictPatient = conflictAppt
                        ? localizedName(
                            { firstName: conflictAppt.patientFirstName, lastName: conflictAppt.patientLastName, firstNameAr: conflictAppt.patientFirstNameAr, lastNameAr: conflictAppt.patientLastNameAr },
                            isArabic
                          )
                        : '';
                      const cDate = formatDate(c.appointmentStart, i18n.language);
                      const cStart = formatTime(c.appointmentStart, i18n.language);
                      const cEnd = formatTime(c.appointmentEnd, i18n.language);
                      const cTimeRange = cEnd ? `${cStart} – ${cEnd}` : cStart;
                      return (
                        <View key={`${c.appointmentId}-${idx}`} className="mt-2 rounded-xl bg-white px-3 py-2">
                          <View className="flex-row items-center justify-between">
                            <Text className="text-xs font-extrabold text-hc-text" numberOfLines={1}>
                              {conflictPatient || t('profile.unknown')}
                            </Text>
                            <Text className="text-[10px] font-semibold text-hc-muted">{cDate}</Text>
                          </View>
                          <Text className="mt-1 text-[11px] font-semibold text-hc-error">
                            {t('appointments.conflict.time', { defaultValue: 'Blocked: {{time}}', time: cTimeRange })}
                          </Text>
                        </View>
                      );
                    })}
                  </View>
                ) : null}
              </View>

              <View className="mt-4 flex-row gap-3">
                <Pressable
                  className="flex-1 rounded-2xl border border-hc-border bg-white px-3 py-3"
                  onPress={closeCreateModal}
                  disabled={creatingAppointment}
                >
                  <Text className="text-center font-extrabold text-hc-text">{t('appointments.cancelModal.close')}</Text>
                </Pressable>
                <Pressable
                  className={canSubmitCreateAppointment ? 'flex-1 rounded-2xl bg-hc-primary px-3 py-3' : 'flex-1 rounded-2xl bg-hc-muted px-3 py-3'}
                  onPress={submitCreateAppointment}
                  disabled={!canSubmitCreateAppointment}
                >
                  {creatingAppointment ? (
                    <ActivityIndicator color="#FFFFFF" />
                  ) : (
                    <Text className="text-center font-extrabold text-white">{t('receptionist.createAppointment.actions.create')}</Text>
                  )}
                </Pressable>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>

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

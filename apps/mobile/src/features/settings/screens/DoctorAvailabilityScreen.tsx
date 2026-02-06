import React from 'react';
import { Alert, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import FontAwesome from '@expo/vector-icons/FontAwesome';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { useAuth } from '@/shared/auth';
import { CalendarEvent, settingsService, WeeklyScheduleEntry } from '@/features/settings';

const confirmDestructive = (params: {
  title: string;
  message?: string;
  cancelText: string;
  confirmText: string;
  onConfirm: () => void;
}) => {
  if (Platform.OS === 'web') {
    const confirmFn = (globalThis as any)?.confirm as ((msg: string) => boolean) | undefined;
    const msg = params.message ? `${params.title}\n\n${params.message}` : params.title;
    const ok = typeof confirmFn === 'function' ? confirmFn(msg) : false;
    if (ok) params.onConfirm();
    return;
  }
  Alert.alert(params.title, params.message, [
    { text: params.cancelText, style: 'cancel' },
    { text: params.confirmText, style: 'destructive', onPress: params.onConfirm },
  ]);
};

const pad2 = (n: number) => String(n).padStart(2, '0');

const toIntOrFallback = (raw: string, fallback: number) => {
  const s = String(raw || '').trim();
  if (!s) return fallback;
  const n = parseInt(s, 10);
  if (Number.isNaN(n)) return fallback;
  return n;
};

const formatDateOnlyLocal = (dt: Date) => {
  const d = dt instanceof Date ? dt : new Date(dt);
  if (Number.isNaN(d.getTime())) return '';
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
};

const parseDateOnlyLocal = (dateStr: string) => {
  const raw = String(dateStr || '').trim();
  if (!raw) return null;
  const parts = raw.split('-').map((p) => parseInt(p, 10));
  if (parts.length !== 3 || parts.some((n) => Number.isNaN(n))) return null;
  const [y, m, d] = parts;
  if (!y || !m || !d) return null;
  return new Date(y, m - 1, d);
};

const buildLocalDateTimeISO = (dateStr: string, timeStr: string) => {
  const d = parseDateOnlyLocal(dateStr);
  const tm = String(timeStr || '').trim();
  if (!d || !tm) return null;
  const [hStr, mStr] = tm.split(':');
  const h = Number(hStr);
  const m = Number(mStr);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  const dt = new Date(d);
  dt.setHours(h, m, 0, 0);
  return dt.toISOString();
};

const formatLocalizedDate = (date: Date, locale: string | undefined) => {
  const dt = date instanceof Date ? date : new Date(date);
  if (Number.isNaN(dt.getTime())) return '';
  try {
    return new Intl.DateTimeFormat(locale || undefined, { dateStyle: 'medium' }).format(dt);
  } catch {
    return dt.toLocaleDateString(locale || undefined);
  }
};

const getWeeksInMonth = (year: number, month: number, locale: string | undefined) => {
  const weeks: { label: string; start: Date; end: Date }[] = [];
  const firstDay = new Date(year, month, 1);
  let start = new Date(firstDay);
  while (start.getMonth() === month) {
    const end = new Date(start);
    end.setDate(start.getDate() + 6 - start.getDay());
    weeks.push({
      label: `${formatLocalizedDate(start, locale)} - ${formatLocalizedDate(end, locale)}`,
      start: new Date(start),
      end: new Date(end),
    });
    start.setDate(start.getDate() + 7 - start.getDay());
  }
  return weeks;
};

const formatMonthLabel = (year: number, month: number, locale: string | undefined) => {
  const dt = new Date(year, month, 1);
  try {
    return new Intl.DateTimeFormat(locale || undefined, { month: 'long', year: 'numeric' }).format(dt);
  } catch {
    return `${dt.getMonth() + 1}/${dt.getFullYear()}`;
  }
};

const defaultSchedule = (): WeeklyScheduleEntry[] => {
  const weekdays = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  return weekdays.map((weekday) => ({
    weekday,
    enabled: weekday !== 'Saturday' && weekday !== 'Sunday',
    start: '09:00',
    end: '17:00',
    slotDuration: 30,
    blocks: weekday !== 'Saturday' && weekday !== 'Sunday' ? [{ start: '09:00', end: '17:00' }] : [],
  }));
};

const normalizeSchedule = (raw: WeeklyScheduleEntry[] | undefined | null) => {
  const map = new Map<string, WeeklyScheduleEntry>();
  (Array.isArray(raw) ? raw : []).forEach((entry) => {
    const blocks = Array.isArray(entry.blocks) && entry.blocks.length > 0 ? entry.blocks : entry.start && entry.end ? [{ start: entry.start, end: entry.end }] : [];
    map.set(entry.weekday, {
      weekday: entry.weekday,
      enabled: Boolean(entry.enabled),
      start: entry.start || blocks[0]?.start || '09:00',
      end: entry.end || blocks[blocks.length - 1]?.end || '17:00',
      slotDuration: Number(entry.slotDuration || 30),
      blocks,
    });
  });
  return defaultSchedule().map((d) => map.get(d.weekday) || d);
};

const getDayLabelKey = (weekday: string) => {
  if (weekday === 'Monday') return 'settings.availability.days.monday';
  if (weekday === 'Tuesday') return 'settings.availability.days.tuesday';
  if (weekday === 'Wednesday') return 'settings.availability.days.wednesday';
  if (weekday === 'Thursday') return 'settings.availability.days.thursday';
  if (weekday === 'Friday') return 'settings.availability.days.friday';
  if (weekday === 'Saturday') return 'settings.availability.days.saturday';
  if (weekday === 'Sunday') return 'settings.availability.days.sunday';
  return weekday;
};

export default function DoctorAvailabilityScreen() {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const { user } = useAuth();

  const isDoctor = user?.userType === 'doctor';

  const doctorId = user?.userId || '';
  const today = new Date();
  const locale = i18n.language || undefined;

  const [loading, setLoading] = React.useState(true);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState('');
  const [success, setSuccess] = React.useState('');

  const [selectedMonth, setSelectedMonth] = React.useState(today.getMonth());
  const [selectedYear, setSelectedYear] = React.useState(today.getFullYear());
  const [weeks, setWeeks] = React.useState(() => getWeeksInMonth(today.getFullYear(), today.getMonth(), locale));
  const [weekIdx, setWeekIdx] = React.useState(0);
  const [weekPickerOpen, setWeekPickerOpen] = React.useState(false);

  const [weeklySchedule, setWeeklySchedule] = React.useState<WeeklyScheduleEntry[]>(defaultSchedule());
  const [vacations, setVacations] = React.useState<CalendarEvent[]>([]);

  const [vacationOpen, setVacationOpen] = React.useState(false);
  const [vacationSaving, setVacationSaving] = React.useState(false);
  const [vacationForm, setVacationForm] = React.useState({
    title: '',
    startDate: formatDateOnlyLocal(today),
    endDate: formatDateOnlyLocal(today),
    startTime: '09:00',
    endTime: '13:00',
    allDay: false,
  });

  const selectedRange = weeks[weekIdx];
  const startDate = selectedRange ? formatDateOnlyLocal(selectedRange.start) : '';
  const endDate = selectedRange ? formatDateOnlyLocal(selectedRange.end) : '';

  const monthLabel = formatMonthLabel(selectedYear, selectedMonth, locale);

  React.useEffect(() => {
    setWeeks(getWeeksInMonth(selectedYear, selectedMonth, locale));
    setWeekIdx(0);
  }, [selectedMonth, selectedYear, locale]);

  const load = React.useCallback(async () => {
    if (!doctorId || !isDoctor || !startDate || !endDate) return;
    setLoading(true);
    setError('');
    try {
      const [scheduleRes, events] = await Promise.all([
        settingsService.getWeeklySchedule({ doctorId, start: startDate, end: endDate }),
        settingsService.getCalendarEvents({ doctorId, startDate, endDate }),
      ]);

      const normalized = normalizeSchedule(scheduleRes?.weeklySchedule);
      setWeeklySchedule(normalized);

      const evts = Array.isArray(events) ? events : [];
      setVacations(evts.filter((evt) => evt?.eventType === 'blocked' && evt?.blocksAppointments));
    } catch (e: any) {
      setError(String(e?.message || t('settings.availability.errors.loadFailed')));
    } finally {
      setLoading(false);
    }
  }, [doctorId, endDate, isDoctor, startDate, t]);

  React.useEffect(() => {
    load();
  }, [load]);

  const updateDay = React.useCallback((weekday: string, patch: Partial<WeeklyScheduleEntry>) => {
    setWeeklySchedule((prev) => prev.map((d) => (d.weekday === weekday ? { ...d, ...patch } : d)));
  }, []);

  const updateBlock = React.useCallback((weekday: string, blockIdx: number, field: 'start' | 'end', value: string) => {
    setWeeklySchedule((prev) =>
      prev.map((d) => {
        if (d.weekday !== weekday) return d;
        const blocks = Array.isArray(d.blocks) ? d.blocks.slice() : [];
        const current = blocks[blockIdx] || { start: '09:00', end: '17:00' };
        blocks[blockIdx] = { ...current, [field]: value };
        return { ...d, blocks, start: blocks[0]?.start || d.start, end: blocks[blocks.length - 1]?.end || d.end };
      })
    );
  }, []);

  const addBlock = React.useCallback((weekday: string) => {
    setWeeklySchedule((prev) =>
      prev.map((d) => {
        if (d.weekday !== weekday) return d;
        const blocks = Array.isArray(d.blocks) ? d.blocks.slice() : [];
        blocks.push({ start: d.start || '09:00', end: d.end || '17:00' });
        return { ...d, enabled: true, blocks };
      })
    );
  }, []);

  const removeBlock = React.useCallback((weekday: string, blockIdx: number) => {
    setWeeklySchedule((prev) =>
      prev.map((d) => {
        if (d.weekday !== weekday) return d;
        const blocks = (Array.isArray(d.blocks) ? d.blocks : []).filter((_, i) => i !== blockIdx);
        return {
          ...d,
          blocks,
          enabled: blocks.length > 0 ? d.enabled : false,
          start: blocks[0]?.start || '09:00',
          end: blocks[blocks.length - 1]?.end || '17:00',
        };
      })
    );
  }, []);

  const handleSaveSchedule = React.useCallback(async () => {
    if (!doctorId || !isDoctor || !startDate || !endDate) return;
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      await settingsService.saveDoctorAvailability({ doctorId, start: startDate, end: endDate, weeklySchedule });
      setSuccess(t('settings.availability.success.scheduleSaved'));
      setTimeout(() => setSuccess(''), 3000);
    } catch (e: any) {
      setError(String(e?.message || t('settings.availability.errors.saveFailed')));
    } finally {
      setSaving(false);
    }
  }, [doctorId, endDate, isDoctor, startDate, t, weeklySchedule]);

  const handleClearSchedule = React.useCallback(() => {
    confirmDestructive({
      title: t('settings.availability.confirmClear.title'),
      message: t('settings.availability.confirmClear.message'),
      cancelText: t('settings.availability.buttons.cancel'),
      confirmText: t('settings.availability.buttons.clear'),
      onConfirm: async () => {
        if (!doctorId) return;
        setSaving(true);
        setError('');
        setSuccess('');
        try {
          await settingsService.clearDoctorAvailability(doctorId);
          setWeeklySchedule(defaultSchedule());
          setSuccess(t('settings.availability.success.schedulesCleared'));
          setTimeout(() => setSuccess(''), 3000);
        } catch (e: any) {
          setError(String(e?.message || t('settings.availability.errors.clearFailed')));
        } finally {
          setSaving(false);
        }
      },
    });
  }, [doctorId, t]);

  const handleAddVacation = React.useCallback(() => {
    setVacationForm({
      title: '',
      startDate: startDate || formatDateOnlyLocal(today),
      endDate: endDate || formatDateOnlyLocal(today),
      startTime: '09:00',
      endTime: '13:00',
      allDay: false,
    });
    setVacationOpen(true);
  }, [endDate, startDate, today]);

  const handleSaveVacation = React.useCallback(async () => {
    if (!doctorId || !isDoctor) return;
    setVacationSaving(true);
    setError('');
    setSuccess('');

    try {
      const title = String(vacationForm.title || '').trim();
      const start = String(vacationForm.startDate || '').trim();
      const end = String(vacationForm.endDate || '').trim();

      if (!title || !start || !end) {
        throw new Error(t('settings.availability.errors.invalidVacation'));
      }

      const startTimeIso = vacationForm.allDay ? buildLocalDateTimeISO(start, '00:00') : buildLocalDateTimeISO(start, vacationForm.startTime);
      const endTimeIso = vacationForm.allDay ? buildLocalDateTimeISO(end, '23:59') : buildLocalDateTimeISO(end, vacationForm.endTime);

      if (!startTimeIso || !endTimeIso) {
        throw new Error(t('settings.availability.errors.invalidVacation'));
      }

      await settingsService.createCalendarEvent({
        doctorId,
        input: {
          title,
          description: null,
          eventType: 'blocked',
          startTime: startTimeIso,
          endTime: endTimeIso,
          allDay: vacationForm.allDay,
          blocksAppointments: true,
          color: '#EF4444',
        },
      });

      setVacationOpen(false);
      setSuccess(t('settings.availability.success.vacationCreated'));
      setTimeout(() => setSuccess(''), 3000);
      await load();
    } catch (e: any) {
      setError(String(e?.message || t('settings.availability.errors.vacationFailed')));
    } finally {
      setVacationSaving(false);
    }
  }, [doctorId, isDoctor, load, t, vacationForm]);

  const handleDeleteVacation = React.useCallback(
    (evt: CalendarEvent) => {
      confirmDestructive({
        title: t('settings.availability.confirmDeleteVacation.title'),
        message: t('settings.availability.confirmDeleteVacation.message'),
        cancelText: t('settings.availability.buttons.cancel'),
        confirmText: t('settings.availability.buttons.delete'),
        onConfirm: async () => {
          try {
            await settingsService.deleteCalendarEvent({ doctorId, eventId: evt.eventId });
            setVacations((prev) => prev.filter((x) => x.eventId !== evt.eventId));
            setSuccess(t('settings.availability.success.vacationDeleted'));
            setTimeout(() => setSuccess(''), 3000);
          } catch (e: any) {
            setError(String(e?.message || t('settings.availability.errors.vacationFailed')));
          }
        },
      });
    },
    [doctorId, t]
  );

  return (
    <View className="flex-1 bg-hc-bg">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
        <View className="px-5 pt-10">
          <View className="flex-row items-center justify-between">
            <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-hc-surface" onPress={() => router.back()}>
              <FontAwesome name="arrow-left" size={18} color="#1F2937" />
            </Pressable>
            <Text className="text-xl font-extrabold text-hc-text">{t('settings.availability.title')}</Text>
            <View className="h-10 w-10" />
          </View>

          {!isDoctor ? (
            <View className="mt-6 rounded-2xl border border-hc-border bg-white px-4 py-6">
              <Text className="text-center font-semibold text-hc-muted">{t('chatbot.errorGeneric')}</Text>
            </View>
          ) : (
            <>
              <Text className="mt-3 text-base text-hc-muted">{t('settings.availability.subtitle')}</Text>

              {error ? (
                <View className="mt-4 rounded-2xl border border-hc-border bg-hc-errorBg px-4 py-3">
                  <Text className="font-semibold text-hc-error">{error}</Text>
                </View>
              ) : null}

              {success ? (
                <View className="mt-4 rounded-2xl border border-hc-border bg-hc-successBg px-4 py-3">
                  <Text className="font-semibold text-hc-success">{success}</Text>
                </View>
              ) : null}

              <View className="mt-6 rounded-2xl border border-hc-border bg-white p-4">
                <View className="flex-row items-center justify-between">
                  <Text className="text-base font-extrabold text-hc-text">{t('settings.availability.weekRange')}</Text>
                  <Pressable className="rounded-xl bg-hc-surface px-4 py-2" onPress={() => setWeekPickerOpen(true)}>
                    <Text className="font-bold text-hc-text">{selectedRange?.label || '-'}</Text>
                  </Pressable>
                </View>

                <View className="mt-3 rounded-xl bg-hc-bg px-4 py-3">
                  <Text className="text-center font-semibold text-hc-muted">{monthLabel}</Text>
                </View>

                <View className="mt-4 flex-row gap-3">
                  <Pressable
                    className="flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-hc-surface px-4 py-3"
                    onPress={() =>
                      setSelectedMonth((m) => {
                        if (m === 0) {
                          setSelectedYear((y) => y - 1);
                          return 11;
                        }
                        return m - 1;
                      })
                    }
                  >
                    <FontAwesome name="chevron-left" size={14} color="#6B7280" />
                    <Text className="font-bold text-hc-text">{t('settings.availability.month')}</Text>
                  </Pressable>
                  <Pressable
                    className="flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-hc-surface px-4 py-3"
                    onPress={() =>
                      setSelectedMonth((m) => {
                        if (m === 11) {
                          setSelectedYear((y) => y + 1);
                          return 0;
                        }
                        return m + 1;
                      })
                    }
                  >
                    <Text className="font-bold text-hc-text">{t('settings.availability.month')}</Text>
                    <FontAwesome name="chevron-right" size={14} color="#6B7280" />
                  </Pressable>
                </View>

                <View className="mt-3 flex-row gap-3">
                  <Pressable
                    className="flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-hc-surface px-4 py-3"
                    onPress={() => setSelectedYear((y) => y - 1)}
                  >
                    <FontAwesome name="minus" size={14} color="#6B7280" />
                    <Text className="font-bold text-hc-text">{t('settings.availability.year')} {selectedYear}</Text>
                  </Pressable>
                  <Pressable
                    className="flex-1 flex-row items-center justify-center gap-2 rounded-xl bg-hc-surface px-4 py-3"
                    onPress={() => setSelectedYear((y) => y + 1)}
                  >
                    <Text className="font-bold text-hc-text">{t('settings.availability.year')} {selectedYear}</Text>
                    <FontAwesome name="plus" size={14} color="#6B7280" />
                  </Pressable>
                </View>
              </View>

              {loading ? (
                <View className="mt-6 rounded-2xl border border-hc-border bg-white px-4 py-6">
                  <Text className="text-center font-semibold text-hc-muted">{t('profile.loading')}</Text>
                </View>
              ) : (
                <>
                  <View className="mt-5 rounded-2xl border border-hc-border bg-white p-4">
                    <View className="flex-row items-center justify-between">
                      <Text className="text-base font-extrabold text-hc-text">{t('settings.availability.scheduleTitle')}</Text>
                      <Pressable className="rounded-xl bg-hc-error px-4 py-2" onPress={handleClearSchedule} disabled={saving}>
                        <Text className="font-bold text-white">{t('settings.availability.buttons.clear')}</Text>
                      </Pressable>
                    </View>

                    {weeklySchedule.map((day) => {
                      const enabled = Boolean(day.enabled);
                      return (
                        <View key={day.weekday} className="mt-4 rounded-2xl border border-hc-border bg-hc-bg p-4">
                          <View className="flex-row items-center justify-between">
                            <Text className="text-base font-extrabold text-hc-text">{t(getDayLabelKey(day.weekday))}</Text>
                            <Pressable
                              className={enabled ? 'rounded-xl bg-hc-primary px-4 py-2' : 'rounded-xl bg-hc-surface px-4 py-2'}
                              onPress={() => {
                                const nextEnabled = !enabled;
                                updateDay(day.weekday, {
                                  enabled: nextEnabled,
                                  blocks: nextEnabled && (!day.blocks || day.blocks.length === 0) ? [{ start: day.start || '09:00', end: day.end || '17:00' }] : nextEnabled ? day.blocks : [],
                                });
                              }}
                            >
                              <Text className={enabled ? 'font-bold text-white' : 'font-bold text-hc-text'}>
                                {enabled ? t('settings.availability.buttons.enabled') : t('settings.availability.buttons.disabled')}
                              </Text>
                            </Pressable>
                          </View>

                          {enabled ? (
                            <>
                              <Text className="mt-3 text-xs font-bold text-hc-muted">{t('settings.availability.slotDuration')}</Text>
                              <TextInput
                                className="mt-2 rounded-xl border border-hc-border bg-white px-4 py-3 text-base text-hc-text"
                                keyboardType="numeric"
                                value={String(day.slotDuration || 30)}
                                onChangeText={(v) => updateDay(day.weekday, { slotDuration: toIntOrFallback(v, 30) })}
                              />

                              <Text className="mt-3 text-xs font-bold text-hc-muted">{t('settings.availability.blocksTitle')}</Text>

                              {(Array.isArray(day.blocks) ? day.blocks : []).map((b, idx) => (
                                <View key={`${day.weekday}-${idx}`} className="mt-2 flex-row items-center gap-3">
                                  <TextInput
                                    className="flex-1 rounded-xl border border-hc-border bg-white px-4 py-3 text-base text-hc-text"
                                    value={String(b.start || '')}
                                    onChangeText={(v) => updateBlock(day.weekday, idx, 'start', v)}
                                    placeholder={t('common.placeholders.timeStart')}
                                  />
                                  <TextInput
                                    className="flex-1 rounded-xl border border-hc-border bg-white px-4 py-3 text-base text-hc-text"
                                    value={String(b.end || '')}
                                    onChangeText={(v) => updateBlock(day.weekday, idx, 'end', v)}
                                    placeholder={t('common.placeholders.timeEnd')}
                                  />
                                  <Pressable className="h-[48px] w-[48px] items-center justify-center rounded-xl bg-hc-error" onPress={() => removeBlock(day.weekday, idx)}>
                                    <FontAwesome name="trash" size={16} color="#ffffff" />
                                  </Pressable>
                                </View>
                              ))}

                              <Pressable className="mt-3 flex-row items-center justify-center gap-2 rounded-xl bg-hc-primary px-4 py-3" onPress={() => addBlock(day.weekday)}>
                                <FontAwesome name="plus" size={14} color="#ffffff" />
                                <Text className="font-bold text-white">{t('settings.availability.buttons.addBlock')}</Text>
                              </Pressable>
                            </>
                          ) : (
                            <Text className="mt-3 text-sm font-semibold text-hc-muted">{t('settings.availability.disabledHint')}</Text>
                          )}
                        </View>
                      );
                    })}

                    <Pressable
                      className={saving ? 'mt-5 rounded-xl bg-hc-surface px-4 py-4' : 'mt-5 rounded-xl bg-hc-primary px-4 py-4'}
                      onPress={handleSaveSchedule}
                      disabled={saving}
                    >
                      <Text className={saving ? 'text-center font-bold text-hc-text' : 'text-center font-bold text-white'}>
                        {saving ? t('profile.saving') : t('settings.availability.buttons.save')}
                      </Text>
                    </Pressable>
                  </View>

                  <View className="mt-5 rounded-2xl border border-hc-border bg-white p-4">
                    <View className="flex-row items-center justify-between">
                      <Text className="text-base font-extrabold text-hc-text">{t('settings.availability.vacationsTitle')}</Text>
                      <Pressable className="rounded-xl bg-hc-primary px-4 py-2" onPress={handleAddVacation}>
                        <Text className="font-bold text-white">{t('settings.availability.buttons.addVacation')}</Text>
                      </Pressable>
                    </View>

                    {vacations.length === 0 ? (
                      <Text className="mt-3 text-sm font-semibold text-hc-muted">{t('settings.availability.noVacations')}</Text>
                    ) : null}

                    {vacations.map((evt) => (
                      <View key={evt.eventId} className="mt-3 rounded-2xl border border-hc-border bg-hc-bg p-4">
                        <View className="flex-row items-start justify-between gap-3">
                          <View className="flex-1">
                            <Text className="text-base font-extrabold text-hc-text">{evt.title || '-'}</Text>
                            <Text className="mt-1 text-sm font-semibold text-hc-muted">
                              {String(evt.startTime || '').slice(0, 16)} → {String(evt.endTime || '').slice(0, 16)}
                            </Text>
                          </View>
                          <Pressable className="h-10 w-10 items-center justify-center rounded-xl bg-hc-error" onPress={() => handleDeleteVacation(evt)}>
                            <FontAwesome name="trash" size={16} color="#ffffff" />
                          </Pressable>
                        </View>
                      </View>
                    ))}
                  </View>
                </>
              )}
            </>
          )}
        </View>
      </ScrollView>

      <Modal visible={weekPickerOpen} transparent animationType="fade" onRequestClose={() => setWeekPickerOpen(false)}>
        <View className="flex-1 items-center justify-center bg-black/40 px-5">
          <View className="w-full max-w-[520px] rounded-2xl bg-white p-5">
            <View className="flex-row items-center justify-between">
              <Text className="text-base font-extrabold text-hc-text">{t('settings.availability.selectWeek')}</Text>
              <Pressable className="h-9 w-9 items-center justify-center rounded-xl bg-hc-surface" onPress={() => setWeekPickerOpen(false)}>
                <FontAwesome name="close" size={16} color="#6B7280" />
              </Pressable>
            </View>
            <ScrollView className="mt-4" style={{ maxHeight: 420 }}>
              {weeks.map((w, idx) => {
                const selected = idx === weekIdx;
                return (
                  <Pressable
                    key={w.label}
                    className={
                      selected
                        ? 'mt-2 rounded-xl border border-hc-primary bg-hc-surface px-4 py-3'
                        : 'mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3'
                    }
                    onPress={() => {
                      setWeekIdx(idx);
                      setWeekPickerOpen(false);
                    }}
                  >
                    <Text className="font-semibold text-hc-text">{w.label}</Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <Modal visible={vacationOpen} transparent animationType="slide" onRequestClose={() => setVacationOpen(false)}>
        <View className="flex-1 items-center justify-end bg-black/40">
          <View className="w-full rounded-t-3xl bg-white p-5">
            <View className="flex-row items-center justify-between">
              <Text className="text-lg font-extrabold text-hc-text">{t('settings.availability.addVacationTitle')}</Text>
              <Pressable onPress={() => setVacationOpen(false)}>
                <FontAwesome name="times" size={18} color="#6B7280" />
              </Pressable>
            </View>

            <Text className="mt-4 text-xs font-bold text-hc-muted">{t('settings.availability.vacationFields.title')}</Text>
            <TextInput
              className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
              value={vacationForm.title}
              onChangeText={(v) => setVacationForm((p) => ({ ...p, title: v }))}
              placeholder={t('settings.availability.vacationFields.title')}
            />

            <View className="mt-4 flex-row gap-3">
              <View className="flex-1">
                <Text className="text-xs font-bold text-hc-muted">{t('settings.availability.vacationFields.startDate')}</Text>
                <TextInput
                  className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                  value={vacationForm.startDate}
                  onChangeText={(v) => setVacationForm((p) => ({ ...p, startDate: v }))}
                  placeholder={t('common.placeholders.dateYmd')}
                />
              </View>
              <View className="flex-1">
                <Text className="text-xs font-bold text-hc-muted">{t('settings.availability.vacationFields.endDate')}</Text>
                <TextInput
                  className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                  value={vacationForm.endDate}
                  onChangeText={(v) => setVacationForm((p) => ({ ...p, endDate: v }))}
                  placeholder={t('common.placeholders.dateYmd')}
                />
              </View>
            </View>

            <View className="mt-4 flex-row gap-3">
              <View className="flex-1">
                <Text className="text-xs font-bold text-hc-muted">{t('settings.availability.vacationFields.startTime')}</Text>
                <TextInput
                  className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                  value={vacationForm.startTime}
                  onChangeText={(v) => setVacationForm((p) => ({ ...p, startTime: v }))}
                  placeholder={t('common.placeholders.timeStart')}
                />
              </View>
              <View className="flex-1">
                <Text className="text-xs font-bold text-hc-muted">{t('settings.availability.vacationFields.endTime')}</Text>
                <TextInput
                  className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                  value={vacationForm.endTime}
                  onChangeText={(v) => setVacationForm((p) => ({ ...p, endTime: v }))}
                  placeholder={t('common.placeholders.timeEndShort')}
                />
              </View>
            </View>

            <Pressable
              className={
                vacationForm.allDay
                  ? 'mt-4 flex-row items-center justify-between rounded-xl border border-hc-primary bg-hc-surface px-4 py-3'
                  : 'mt-4 flex-row items-center justify-between rounded-xl border border-hc-border bg-hc-bg px-4 py-3'
              }
              onPress={() => setVacationForm((p) => ({ ...p, allDay: !p.allDay }))}
            >
              <Text className="font-semibold text-hc-text">{t('settings.availability.vacationFields.allDay')}</Text>
              <View
                className={
                  vacationForm.allDay
                    ? 'h-6 w-6 items-center justify-center rounded-lg bg-hc-primary'
                    : 'h-6 w-6 items-center justify-center rounded-lg border border-hc-border bg-white'
                }
              >
                {vacationForm.allDay ? <FontAwesome name="check" size={14} color="#ffffff" /> : null}
              </View>
            </Pressable>

            <Pressable
              className={
                vacationSaving ? 'mt-6 rounded-xl bg-hc-surface px-4 py-4' : 'mt-6 rounded-xl bg-hc-primary px-4 py-4'
              }
              onPress={handleSaveVacation}
              disabled={vacationSaving}
            >
              <Text className={vacationSaving ? 'text-center text-base font-bold text-hc-text' : 'text-center text-base font-bold text-white'}>
                {vacationSaving ? t('profile.saving') : t('settings.availability.buttons.saveVacation')}
              </Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </View>
  );
}

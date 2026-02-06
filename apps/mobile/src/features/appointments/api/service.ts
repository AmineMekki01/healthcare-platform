import { apiFetchAuth } from '@/lib/apiClient';
import { i18n } from '@/lib/i18n';
import type { UserType } from '@/shared/auth';

import type { CancelAppointmentInput, CreateReservationInput, ReferralDoctor, Reservation } from '../types';

const qs = (params: Record<string, string | number | boolean | null | undefined>) => {
  const usp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === null || v === undefined) return;
    usp.set(k, String(v));
  });
  const s = usp.toString();
  return s ? `?${s}` : '';
};

export type AvailableSlot = {
  startTime: string;
  endTime: string;
  available?: boolean;
};

export const appointmentsService = {
  async fetchReservations(params: {
    userId: string;
    userType: UserType;
    viewAs?: 'patient' | 'doctor' | 'receptionist';
    timezone?: string;
  }): Promise<Reservation[]> {
    const data = (await apiFetchAuth(
      `/api/v1/reservations${qs({
        userId: params.userId,
        userType: params.userType,
        viewAs: params.viewAs,
      })}`
    )) as any;
    return (Array.isArray(data) ? data : []) as Reservation[];
  },

  async getAppointmentById(appointmentId: string): Promise<Reservation> {
    const id = String(appointmentId || '').trim();
    if (!id) {
      throw new Error(i18n.t('appointments.errors.appointmentIdRequired', { defaultValue: 'appointmentId is required' }));
    }
    const data = (await apiFetchAuth(`/api/v1/appointments/${encodeURIComponent(id)}`)) as any;
    return data as Reservation;
  },

  async searchDoctorsForReferral(params: { q: string; specialty?: string; limit?: number }): Promise<ReferralDoctor[]> {
    const q = String(params?.q || '').trim();
    const specialty = String(params?.specialty || '').trim();
    const limit = typeof params?.limit === 'number' ? params.limit : 10;
    if (!q) return [];

    const data = (await apiFetchAuth(
      `/api/v1/doctors-referral-search${qs({
        q,
        specialty: specialty || undefined,
        limit,
      })}`
    )) as any;

    return (Array.isArray(data) ? data : []) as ReferralDoctor[];
  },

  async findAvailableSlots(params: {
    doctorId: string;
    startDate: string;
    endDate: string;
    duration?: number;
    limit?: number;
  }): Promise<AvailableSlot[]> {
    const doctorId = String(params?.doctorId || '').trim();
    const startDate = String(params?.startDate || '').trim();
    const endDate = String(params?.endDate || '').trim();
    const duration = typeof params?.duration === 'number' ? params.duration : 30;
    const limit = typeof params?.limit === 'number' ? params.limit : 50;

    if (!doctorId || !startDate || !endDate) {
      return [];
    }

    const data = (await apiFetchAuth(
      `/api/v1/doctors/${encodeURIComponent(doctorId)}/availability/slots${qs({
        startDate,
        endDate,
        duration,
        limit,
      })}`
    )) as any;

    const rawSlots = Array.isArray(data?.slots) ? data.slots : Array.isArray(data) ? data : [];

    return (rawSlots as any[])
      .map((s) => {
        const startTime = String(s?.startTime || s?.start_time || s?.availabilityStart || s?.availability_start || '').trim();
        const endTime = String(s?.endTime || s?.end_time || s?.availabilityEnd || s?.availability_end || '').trim();
        if (!startTime || !endTime) return null;
        return {
          startTime,
          endTime,
          available: typeof s?.available === 'boolean' ? s.available : true,
        } as AvailableSlot;
      })
      .filter(Boolean) as AvailableSlot[];
  },

  async createReservation(input: CreateReservationInput): Promise<any> {
    return apiFetchAuth('/api/v1/reservations', {
      method: 'POST',
      body: JSON.stringify({
        appointmentStart: input.appointmentStart,
        appointmentEnd: input.appointmentEnd,
        doctorId: input.doctorId,
        patientId: input.patientId,
        title: input.title ?? i18n.t('appointments.defaults.consultationTitle', { defaultValue: 'Consultation' }),
        notes: input.notes ?? '',
        isDoctorPatient: Boolean(input.isDoctorPatient),
      }),
    });
  },

  async cancelAppointment(input: CancelAppointmentInput): Promise<any> {
    return apiFetchAuth('/api/v1/cancel-appointment', {
      method: 'POST',
      body: JSON.stringify({
        appointment_id: input.appointment_id,
        canceled_by: input.canceled_by,
        cancellation_reason: input.cancellation_reason || '',
      }),
    });
  },

  async getAppointmentStats(params: { user_id: string; user_type: UserType }): Promise<any> {
    return apiFetchAuth(`/api/v1/appointments/stats${qs({ user_id: params.user_id, user_type: params.user_type })}`);
  },
};

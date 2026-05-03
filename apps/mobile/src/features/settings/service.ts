import { apiFetchAuth } from '@/lib/apiClient';
import type { UserType } from '@/shared/auth';

const qs = (params: Record<string, string | number | boolean | null | undefined>) => {
  const usp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === null || v === undefined) return;
    usp.set(k, String(v));
  });
  const s = usp.toString();
  return s ? `?${s}` : '';
};

export type UserHealthProfile = {
  profileId: string;
  userId: string;
  userType: string;
  bloodGroup: string | null;
  heightCm: number | null;
  weightKg: number | null;
  allergies: string[];
  chronicConditions: string[];
  currentMedications: string[];
  insuranceCodes?: string[];
  emergencyContactName: string | null;
  emergencyContactPhone: string | null;
  emergencyContactRelationship: string | null;
  smokingStatus: string | null;
  alcoholConsumption: string | null;
  exerciseFrequency: string | null;
  dietaryRestrictions: string[];
  familyHistory: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type UpdateHealthProfileInput = {
  bloodGroup?: string | null;
  heightCm?: number | null;
  weightKg?: number | null;
  allergies?: string[] | null;
  chronicConditions?: string[] | null;
  currentMedications?: string[] | null;
  insuranceCodes?: string[] | null;
  emergencyContactName?: string | null;
  emergencyContactPhone?: string | null;
  emergencyContactRelationship?: string | null;
  smokingStatus?: string | null;
  alcoholConsumption?: string | null;
  exerciseFrequency?: string | null;
  dietaryRestrictions?: string[] | null;
  familyHistory?: string | null;
  notes?: string | null;
};

export type UserVaccination = {
  vaccinationId: string;
  userId: string;
  userType: string;
  vaccineName: string;
  vaccineType: string | null;
  dateAdministered: string | null;
  nextDoseDate: string | null;
  administeredBy: string | null;
  location: string | null;
  batchNumber: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
};

export type CreateVaccinationInput = {
  vaccineName: string;
  vaccineType?: string | null;
  dateAdministered?: string | null;
  nextDoseDate?: string | null;
  administeredBy?: string | null;
  location?: string | null;
  batchNumber?: string | null;
  notes?: string | null;
};

export type UpdateVaccinationInput = {
  vaccineName?: string | null;
  vaccineType?: string | null;
  dateAdministered?: string | null;
  nextDoseDate?: string | null;
  administeredBy?: string | null;
  location?: string | null;
  batchNumber?: string | null;
  notes?: string | null;
};

export type FollowedDoctor = {
  doctorId: string;
  firstName: string;
  firstNameAr?: string;
  lastName: string;
  lastNameAr?: string;
  specialtyCode?: string;
  specialty?: string;
};

export type InsuranceProvider = {
  providerId: string;
  code: string;
  name: string;
  nameAr: string;
  nameFr: string;
  category: 'amo' | 'mutuelle' | 'assurance' | string;
};

export type CreateInsuranceProviderInput = {
  code: string;
  name: string;
  nameAr?: string;
  nameFr?: string;
  category?: 'amo' | 'mutuelle' | 'assurance' | string;
};

export type DoctorHospital = {
  id?: string;
  hospitalName: string;
  hospitalNameAr?: string;
  hospitalNameFr?: string;
  position: string;
  positionAr?: string;
  positionFr?: string;
  startDate?: string | null;
  endDate?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  descriptionFr?: string | null;
};

export type DoctorOrganization = {
  id?: string;
  organizationName: string;
  organizationNameAr?: string;
  organizationNameFr?: string;
  role: string;
  roleAr?: string;
  roleFr?: string;
  startDate?: string | null;
  endDate?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  descriptionFr?: string | null;
};

export type DoctorAward = {
  id?: string;
  awardName: string;
  awardNameAr?: string;
  awardNameFr?: string;
  dateAwarded?: string | null;
  issuingOrganization: string;
  issuingOrganizationAr?: string;
  issuingOrganizationFr?: string;
  description?: string | null;
  descriptionAr?: string | null;
  descriptionFr?: string | null;
};

export type DoctorCertification = {
  id?: string;
  certificationName: string;
  certificationNameAr?: string;
  certificationNameFr?: string;
  issuedBy: string;
  issuedByAr?: string;
  issuedByFr?: string;
  issueDate?: string | null;
  expirationDate?: string | null;
  description?: string | null;
  descriptionAr?: string | null;
  descriptionFr?: string | null;
};

export type DoctorLanguage = {
  id?: string;
  languageName: string;
  languageNameAr?: string;
  languageNameFr?: string;
  proficiencyLevel: string;
  proficiencyLevelAr?: string;
  proficiencyLevelFr?: string;
};

export type DoctorAdditionalInfo = {
  consultationFee: number;
  acceptedInsuranceCodes: string[];
  acceptedInsurances?: InsuranceProvider[];
  hospitals: DoctorHospital[];
  organizations: DoctorOrganization[];
  awards: DoctorAward[];
  certifications: DoctorCertification[];
  languages: DoctorLanguage[];
};

export type WeeklyScheduleBlock = { start: string; end: string };
export type WeeklyScheduleEntry = {
  weekday: string;
  enabled: boolean;
  start: string;
  end: string;
  slotDuration: number;
  blocks: WeeklyScheduleBlock[];
};

export type CalendarEvent = {
  eventId: string;
  doctorId: string;
  title: string;
  description?: string | null;
  eventType: string;
  startTime: string;
  endTime: string;
  allDay: boolean;
  blocksAppointments: boolean;
  recurringPattern?: any;
  parentEventId?: string | null;
  color: string;
  createdAt: string;
  updatedAt: string;
};

export type CreateCalendarEventInput = {
  title: string;
  description?: string | null;
  eventType: string;
  startTime: string;
  endTime: string;
  allDay?: boolean;
  blocksAppointments?: boolean;
  recurringPattern?: any;
  color?: string;
};

export type UpdateCalendarEventInput = {
  title?: string | null;
  description?: string | null;
  eventType?: string | null;
  startTime?: string | null;
  endTime?: string | null;
  allDay?: boolean | null;
  blocksAppointments?: boolean | null;
  recurringPattern?: any;
  color?: string | null;
};

export const settingsService = {
  async getHealthProfile(params: { userId: string; userType: UserType }): Promise<UserHealthProfile> {
    return (await apiFetchAuth(`/api/v1/user/${encodeURIComponent(params.userId)}/health-profile${qs({ userType: params.userType })}`)) as any;
  },

  async updateHealthProfile(params: { userId: string; userType: UserType; input: UpdateHealthProfileInput }): Promise<UserHealthProfile> {
    return (await apiFetchAuth(`/api/v1/user/${encodeURIComponent(params.userId)}/health-profile${qs({ userType: params.userType })}`, {
      method: 'PUT',
      body: JSON.stringify(params.input),
    })) as any;
  },

  async getVaccinations(params: { userId: string; userType: UserType }): Promise<UserVaccination[]> {
    const data = (await apiFetchAuth(`/api/v1/user/${encodeURIComponent(params.userId)}/vaccinations${qs({ userType: params.userType })}`)) as any;
    return (Array.isArray(data) ? data : []) as UserVaccination[];
  },

  async createVaccination(params: { userId: string; userType: UserType; input: CreateVaccinationInput }): Promise<UserVaccination> {
    return (await apiFetchAuth(`/api/v1/user/${encodeURIComponent(params.userId)}/vaccinations${qs({ userType: params.userType })}`, {
      method: 'POST',
      body: JSON.stringify(params.input),
    })) as any;
  },

  async updateVaccination(params: {
    userId: string;
    userType: UserType;
    vaccinationId: string;
    input: UpdateVaccinationInput;
  }): Promise<UserVaccination> {
    return (await apiFetchAuth(
      `/api/v1/user/${encodeURIComponent(params.userId)}/vaccinations/${encodeURIComponent(params.vaccinationId)}${qs({ userType: params.userType })}`,
      {
        method: 'PUT',
        body: JSON.stringify(params.input),
      }
    )) as any;
  },

  async deleteVaccination(params: { userId: string; userType: UserType; vaccinationId: string }): Promise<any> {
    return apiFetchAuth(
      `/api/v1/user/${encodeURIComponent(params.userId)}/vaccinations/${encodeURIComponent(params.vaccinationId)}${qs({ userType: params.userType })}`,
      {
        method: 'DELETE',
      }
    );
  },

  async getFollowedDoctors(userId: string): Promise<FollowedDoctor[]> {
    const data = (await apiFetchAuth(`/api/v1/user-followings/${encodeURIComponent(userId)}`)) as any;
    return (data?.followingUsers || []) as FollowedDoctor[];
  },

  async followDoctor(doctorId: string): Promise<any> {
    return apiFetchAuth(`/api/v1/follow-doctor/${encodeURIComponent(doctorId)}`, { method: 'POST' });
  },

  async unfollowDoctor(doctorId: string): Promise<any> {
    return apiFetchAuth(`/api/v1/unfollow-doctor/${encodeURIComponent(doctorId)}`, { method: 'DELETE' });
  },

  async isFollowingDoctor(params: { doctorId: string; followerId: string; followerType: string }): Promise<{ isFollowing: boolean }> {
    const doctorId = String(params?.doctorId || '').trim();
    const followerId = String(params?.followerId || '').trim();
    const followerType = String(params?.followerType || '').trim();
    if (!doctorId || !followerId || !followerType) {
      throw new Error('doctorId, followerId, and followerType are required');
    }

    return (await apiFetchAuth(
      `/api/v1/is-following/${encodeURIComponent(doctorId)}${qs({
        followerId,
        followerType,
      })}`
    )) as any;
  },

  async getDoctorFollowerCount(doctorId: string): Promise<number> {
    const id = String(doctorId || '').trim();
    if (!id) throw new Error('doctorId is required');
    const data = (await apiFetchAuth(`/api/v1/doctor-follow-count/${encodeURIComponent(id)}`)) as any;
    return Number(data?.followerCount || 0);
  },

  async getInsuranceProviders(): Promise<InsuranceProvider[]> {
    const data = (await apiFetchAuth('/api/v1/insurance-providers')) as any;
    return (Array.isArray(data) ? data : []) as InsuranceProvider[];
  },

  async createInsuranceProvider(input: CreateInsuranceProviderInput): Promise<InsuranceProvider> {
    return (await apiFetchAuth('/api/v1/insurance-providers', {
      method: 'POST',
      body: JSON.stringify(input),
    })) as any;
  },

  async getDoctorAdditionalInfo(doctorId: string): Promise<DoctorAdditionalInfo> {
    return (await apiFetchAuth(`/api/v1/doctor/additional-info/${encodeURIComponent(doctorId)}`)) as any;
  },

  async updateDoctorAdditionalInfo(params: { doctorId: string; input: DoctorAdditionalInfo }): Promise<any> {
    return apiFetchAuth(`/api/v1/doctor/additional-info/${encodeURIComponent(params.doctorId)}`, {
      method: 'PUT',
      body: JSON.stringify(params.input),
    });
  },

  async getWeeklySchedule(params: { doctorId: string; start: string; end: string }): Promise<{ weeklySchedule: WeeklyScheduleEntry[] }> {
    return (await apiFetchAuth(
      `/api/v1/doctors/${encodeURIComponent(params.doctorId)}/weekly_schedule${qs({ start: params.start, end: params.end })}`
    )) as any;
  },

  async saveDoctorAvailability(params: { doctorId: string; start: string; end: string; weeklySchedule: WeeklyScheduleEntry[] }): Promise<any> {
    return apiFetchAuth(`/api/v1/doctors/availabilities/${encodeURIComponent(params.doctorId)}${qs({ start: params.start, end: params.end })}`, {
      method: 'POST',
      body: JSON.stringify(params.weeklySchedule),
    });
  },

  async clearDoctorAvailability(doctorId: string): Promise<any> {
    return apiFetchAuth(`/api/v1/doctors/availabilities/${encodeURIComponent(doctorId)}`, { method: 'DELETE' });
  },

  async getCalendarEvents(params: { doctorId: string; startDate: string; endDate: string }): Promise<CalendarEvent[]> {
    const data = (await apiFetchAuth(
      `/api/v1/doctors/${encodeURIComponent(params.doctorId)}/calendar/events${qs({ startDate: params.startDate, endDate: params.endDate })}`
    )) as any;
    return (data?.events || []) as CalendarEvent[];
  },

  async createCalendarEvent(params: { doctorId: string; input: CreateCalendarEventInput }): Promise<CalendarEvent> {
    return (await apiFetchAuth(`/api/v1/doctors/${encodeURIComponent(params.doctorId)}/calendar/events`, {
      method: 'POST',
      body: JSON.stringify(params.input),
    })) as any;
  },

  async updateCalendarEvent(params: { doctorId: string; eventId: string; input: UpdateCalendarEventInput }): Promise<any> {
    return apiFetchAuth(`/api/v1/doctors/${encodeURIComponent(params.doctorId)}/calendar/events/${encodeURIComponent(params.eventId)}`, {
      method: 'PUT',
      body: JSON.stringify(params.input),
    });
  },

  async deleteCalendarEvent(params: { doctorId: string; eventId: string; deleteAll?: boolean }): Promise<any> {
    return apiFetchAuth(
      `/api/v1/doctors/${encodeURIComponent(params.doctorId)}/calendar/events/${encodeURIComponent(params.eventId)}${qs({ deleteAll: params.deleteAll ? 'true' : undefined })}`,
      {
        method: 'DELETE',
      }
    );
  },
};

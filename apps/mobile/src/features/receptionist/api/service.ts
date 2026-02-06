import { apiFetchAuth } from '@/lib/apiClient';
import { i18n } from '@/lib/i18n';

import type {
  AppointmentConflict,
  AppointmentStats,
  CreateAppointmentInput,
  CreatePatientInput,
  PatientAppointmentDetail,
  PatientDetailedInfo,
  PatientSearchResult,
  PatientStats,
  ReceptionistAssignmentStatus,
  ReceptionistHiringProposal,
} from '../types';

const qs = (params: Record<string, string | number | boolean | null | undefined>) => {
  const usp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === null || v === undefined) return;
    usp.set(k, String(v));
  });
  const s = usp.toString();
  return s ? `?${s}` : '';
};

export const receptionistService = {
  async getAssignmentStatus(receptionistId: string): Promise<ReceptionistAssignmentStatus | null> {
    const id = String(receptionistId || '').trim();
    if (!id) throw new Error(i18n.t('receptionist.errors.receptionistIdRequired', { defaultValue: 'receptionistId is required' }));
    const data = (await apiFetchAuth(`/api/v1/receptionist/${encodeURIComponent(id)}/assignment-status`)) as any;
    const status = (data?.status || data) as any;
    return status ? (status as ReceptionistAssignmentStatus) : null;
  },

  async listHiringProposals(receptionistId: string): Promise<ReceptionistHiringProposal[]> {
    const id = String(receptionistId || '').trim();
    if (!id) throw new Error(i18n.t('receptionist.errors.receptionistIdRequired', { defaultValue: 'receptionistId is required' }));
    const data = (await apiFetchAuth(`/api/v1/receptionist/${encodeURIComponent(id)}/hiring-proposals`)) as any;
    const proposals = Array.isArray(data?.proposals) ? data.proposals : Array.isArray(data) ? data : [];
    return proposals as ReceptionistHiringProposal[];
  },

  async respondToProposal(params: {
    receptionistId: string;
    proposalId: string;
    action: 'accept' | 'reject';
    message?: string | null;
  }): Promise<ReceptionistHiringProposal> {
    const receptionistId = String(params?.receptionistId || '').trim();
    const proposalId = String(params?.proposalId || '').trim();
    if (!receptionistId) throw new Error(i18n.t('receptionist.errors.receptionistIdRequired', { defaultValue: 'receptionistId is required' }));
    if (!proposalId) throw new Error(i18n.t('receptionist.errors.proposalIdRequired', { defaultValue: 'proposalId is required' }));

    const data = (await apiFetchAuth(`/api/v1/receptionist/${encodeURIComponent(receptionistId)}/hiring-proposals/${encodeURIComponent(proposalId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ action: params.action, message: params?.message ?? null }),
    })) as any;

    return (data?.proposal || data) as ReceptionistHiringProposal;
  },

  async searchPatients(params: {
    searchQuery?: string;
    status?: string;
    page?: number;
    pageSize?: number;
    doctorId?: string | null;
  }): Promise<{ patients: PatientSearchResult[]; totalCount: number; limit: number; offset: number }> {
    const pageSize = typeof params?.pageSize === 'number' ? params.pageSize : 12;
    const page = typeof params?.page === 'number' ? params.page : 1;
    const offset = Math.max(0, (page - 1) * pageSize);

    const data = (await apiFetchAuth(
      `/api/v1/receptionist/patients/search${qs({
        doctor_id: params?.doctorId ? String(params.doctorId).trim() : undefined,
        search_query: params?.searchQuery ? String(params.searchQuery).trim() : undefined,
        status: params?.status ? String(params.status).trim() : undefined,
        limit: pageSize,
        offset,
      })}`
    )) as any;

    const patients = Array.isArray(data?.patients) ? data.patients : [];
    const totalCount = typeof data?.total_count === 'number' ? data.total_count : typeof data?.totalCount === 'number' ? data.totalCount : 0;

    return {
      patients: patients as PatientSearchResult[],
      totalCount,
      limit: typeof data?.limit === 'number' ? data.limit : pageSize,
      offset: typeof data?.offset === 'number' ? data.offset : offset,
    };
  },

  async getPatientDetails(params: { patientId: string; doctorId?: string | null }): Promise<{ patient: PatientDetailedInfo; appointments: PatientAppointmentDetail[] }> {
    const patientId = String(params?.patientId || '').trim();
    if (!patientId) throw new Error(i18n.t('receptionist.errors.patientIdRequired', { defaultValue: 'patientId is required' }));

    const data = (await apiFetchAuth(
      `/api/v1/receptionist/patients/${encodeURIComponent(patientId)}${qs({
        doctor_id: params?.doctorId ? String(params.doctorId).trim() : undefined,
      })}`
    )) as any;

    return {
      patient: (data?.patient || data) as PatientDetailedInfo,
      appointments: (Array.isArray(data?.appointments) ? data.appointments : []) as PatientAppointmentDetail[],
    };
  },

  async getAppointmentStats(params: { doctorId: string }): Promise<AppointmentStats> {
    const doctorId = String(params?.doctorId || '').trim();
    if (!doctorId) throw new Error(i18n.t('receptionist.errors.doctorIdRequired', { defaultValue: 'doctorId is required' }));
    const data = (await apiFetchAuth(`/api/v1/receptionist/stats/appointments${qs({ doctor_id: doctorId })}`)) as any;
    return (data?.stats || data) as AppointmentStats;
  },

  async getPatientStats(params: { doctorId: string }): Promise<PatientStats> {
    const doctorId = String(params?.doctorId || '').trim();
    if (!doctorId) throw new Error(i18n.t('receptionist.errors.doctorIdRequired', { defaultValue: 'doctorId is required' }));
    const data = (await apiFetchAuth(`/api/v1/receptionist/stats/patients${qs({ doctor_id: doctorId })}`)) as any;
    return (data?.stats || data) as PatientStats;
  },

  async createPatient(input: CreatePatientInput): Promise<PatientDetailedInfo> {
    const data = (await apiFetchAuth('/api/v1/receptionist/patients', {
      method: 'POST',
      body: JSON.stringify(input),
    })) as any;

    return (data?.patient || data) as PatientDetailedInfo;
  },

  async createAppointment(input: CreateAppointmentInput): Promise<PatientAppointmentDetail> {
    const data = (await apiFetchAuth('/api/v1/receptionist/appointments', {
      method: 'POST',
      body: JSON.stringify(input),
    })) as any;

    return (data?.appointment || data) as PatientAppointmentDetail;
  },

  async checkAppointmentConflict(params: { doctorId: string; startTime: string; endTime: string }): Promise<{ conflicts: AppointmentConflict[]; hasConflict: boolean }> {
    const doctorId = String(params?.doctorId || '').trim();
    const startTime = String(params?.startTime || '').trim();
    const endTime = String(params?.endTime || '').trim();
    if (!doctorId || !startTime || !endTime) {
      throw new Error(i18n.t('receptionist.errors.conflictParamsRequired', { defaultValue: 'doctorId, startTime, and endTime are required' }));
    }

    const data = (await apiFetchAuth(
      `/api/v1/receptionist/appointments/conflicts${qs({
        doctorId,
        startTime,
        endTime,
      })}`
    )) as any;

    return {
      conflicts: (Array.isArray(data?.conflicts) ? data.conflicts : []) as AppointmentConflict[],
      hasConflict: Boolean(data?.hasConflict) || (Array.isArray(data?.conflicts) && data.conflicts.length > 0),
    };
  },
};

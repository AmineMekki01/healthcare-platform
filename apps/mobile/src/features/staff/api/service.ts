import { apiFetchAuth } from '@/lib/apiClient';
import { i18n } from '@/lib/i18n';

import type { EmploymentHistoryItem, ReceptionistProfile, ReceptionistStaff } from '../types';

const qs = (params: Record<string, string | number | boolean | null | undefined>) => {
  const usp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === null || v === undefined) return;
    usp.set(k, String(v));
  });
  const s = usp.toString();
  return s ? `?${s}` : '';
};

export const staffService = {
  async getReceptionistProfile(receptionistId: string): Promise<ReceptionistProfile> {
    const id = String(receptionistId || '').trim();
    if (!id) throw new Error(i18n.t('staff.errors.receptionistIdRequired', { defaultValue: 'receptionistId is required' }));

    const data = (await apiFetchAuth(`/api/v1/receptionist/${encodeURIComponent(id)}`)) as any;
    const receptionist = (data?.receptionist || data) as any;
    return receptionist as ReceptionistProfile;
  },

  async withdrawHiringProposal(proposalId: string): Promise<any> {
    const id = String(proposalId || '').trim();
    if (!id) throw new Error(i18n.t('staff.errors.proposalIdRequired', { defaultValue: 'proposalId is required' }));

    return apiFetchAuth(`/api/v1/doctor/hiring-proposals/${encodeURIComponent(id)}/withdraw`, {
      method: 'PATCH',
    });
  },

  async getDoctorStaff(doctorId: string): Promise<ReceptionistStaff[]> {
    const id = String(doctorId || '').trim();
    if (!id) throw new Error(i18n.t('staff.errors.doctorIdRequired', { defaultValue: 'doctorId is required' }));

    const data = (await apiFetchAuth(`/api/v1/doctor/staff/${encodeURIComponent(id)}`)) as any;
    const staff = Array.isArray(data?.staff) ? data.staff : Array.isArray(data) ? data : [];
    return staff as ReceptionistStaff[];
  },

  async getDoctorStaffHistory(doctorId: string): Promise<EmploymentHistoryItem[]> {
    const id = String(doctorId || '').trim();
    if (!id) throw new Error(i18n.t('staff.errors.doctorIdRequired', { defaultValue: 'doctorId is required' }));

    const data = (await apiFetchAuth(`/api/v1/doctor/staff/${encodeURIComponent(id)}/history`)) as any;
    const history = Array.isArray(data?.history) ? data.history : Array.isArray(data) ? data : [];
    return history as EmploymentHistoryItem[];
  },

  async getTalentPool(): Promise<ReceptionistStaff[]> {
    const data = (await apiFetchAuth('/api/v1/receptionist/talent-pool')) as any;
    const pool = Array.isArray(data?.talent_pool) ? data.talent_pool : Array.isArray(data) ? data : [];
    return pool as ReceptionistStaff[];
  },

  async getDoctorHiringProposals(): Promise<any[]> {
    const data = (await apiFetchAuth('/api/v1/doctor/hiring-proposals')) as any;
    const proposals = Array.isArray(data?.proposals) ? data.proposals : Array.isArray(data) ? data : [];
    return proposals as any[];
  },

  async hireReceptionist(params: { receptionistId: string; message?: string | null }): Promise<any> {
    const receptionistId = String(params?.receptionistId || '').trim();
    if (!receptionistId) throw new Error(i18n.t('staff.errors.receptionistIdRequired', { defaultValue: 'receptionistId is required' }));

    return apiFetchAuth('/api/v1/doctor/hire-receptionist', {
      method: 'POST',
      body: JSON.stringify({ receptionistId, message: params?.message ?? null }),
    });
  },

  async dismissReceptionist(receptionistId: string, reason: string): Promise<any> {
    const id = String(receptionistId || '').trim();
    const r = String(reason || '').trim();
    if (!id) throw new Error(i18n.t('staff.errors.receptionistIdRequired', { defaultValue: 'receptionistId is required' }));
    if (!r) throw new Error(i18n.t('staff.errors.dismissalReasonRequired', { defaultValue: 'Dismissal reason is required' }));

    return apiFetchAuth(`/api/v1/doctor/dismiss-receptionist/${encodeURIComponent(id)}`, {
      method: 'POST',
      body: JSON.stringify({ reason: r }),
    });
  },

  async searchStaff(params: { q: string; limit?: number }): Promise<ReceptionistStaff[]> {
    const q = String(params?.q || '').trim();
    const limit = typeof params?.limit === 'number' ? params.limit : 20;
    if (!q) return [];

    const data = (await apiFetchAuth(`/api/v1/staff/search${qs({ q, limit })}`)) as any;
    const results = Array.isArray(data?.results) ? data.results : Array.isArray(data) ? data : [];
    return results as ReceptionistStaff[];
  },
};

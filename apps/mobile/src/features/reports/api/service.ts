import { apiFetchAuth } from '@/lib/apiClient';

import type { CreateMedicalReportInput, FetchReportsFilters, MedicalReport } from '../types';

const qs = (params: Record<string, string | number | boolean | null | undefined>) => {
  const usp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === null || v === undefined) return;
    usp.set(k, String(v));
  });
  const s = usp.toString();
  return s ? `?${s}` : '';
};

export const reportsService = {
  async fetchReports(doctorId: string, filters: FetchReportsFilters = {}): Promise<MedicalReport[]> {
    const id = String(doctorId || '').trim();
    if (!id) throw new Error('doctorId is required');

    const data = (await apiFetchAuth(`/api/v1/reports/${encodeURIComponent(id)}${qs(filters)}`)) as any;
    return (Array.isArray(data) ? data : []) as MedicalReport[];
  },

  async fetchReportById(reportId: string): Promise<MedicalReport> {
    const id = String(reportId || '').trim();
    if (!id) throw new Error('reportId is required');

    const data = (await apiFetchAuth(`/api/v1/doctor-report/${encodeURIComponent(id)}`)) as any;
    return data as MedicalReport;
  },

  async createReport(input: CreateMedicalReportInput): Promise<any> {
    if (!input?.appointmentId || !input?.doctorId || !input?.patientId) {
      throw new Error('Missing required fields');
    }

    const body = {
      appointmentId: input.appointmentId,
      doctorId: input.doctorId,
      patientId: input.patientId,

      patientFirstName: input.patientFirstName,
      patientLastName: input.patientLastName,
      doctorFirstName: input.doctorFirstName,
      doctorLastName: input.doctorLastName,

      reportContent: input.reportContent,
      diagnosisMade: Boolean(input.diagnosisMade),
      diagnosisName: input.diagnosisName || undefined,
      diagnosisDetails: input.diagnosisDetails || undefined,

      medications: Array.isArray(input.medications) ? input.medications : [],

      referralNeeded: Boolean(input.referralNeeded),
      referralSpecialty: input.referralSpecialty || undefined,
      referralDoctorId: input.referralDoctorId || undefined,
      referralDoctorName: input.referralDoctorName || '',
      referralMessage: input.referralMessage || '',
    };

    return apiFetchAuth('/api/v1/reports', {
      method: 'POST',
      body: JSON.stringify(body),
    });
  },
};

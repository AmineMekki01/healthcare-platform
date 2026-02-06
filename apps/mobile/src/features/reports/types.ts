export type ReportMedication = {
  medicationName: string;
  dosage: string;
  frequency: string;
  duration: string;
  instructions?: string | null;
};

export type MedicalReport = {
  reportId: string;
  patientId: string;
  doctorId: string;
  appointmentId: string;
  patientFirstName: string;
  patientFirstNameAr: string;
  patientLastName: string;
  patientLastNameAr: string;
  doctorFirstName: string;
  doctorFirstNameAr: string;
  doctorLastName: string;
  doctorLastNameAr: string;
  reportContent?: string | null;
  diagnosisMade: boolean;
  diagnosisName?: string | null;
  diagnosisDetails?: string | null;
  medications?: ReportMedication[];
  referralNeeded: boolean;
  referralSpecialty?: string | null;
  referralDoctorId?: string | null;
  referralDoctorName?: string | null;
  referralDoctorFirstName?: string | null;
  referralDoctorFirstNameAr?: string | null;
  referralDoctorLastName?: string | null;
  referralDoctorLastNameAr?: string | null;
  referralMessage?: string | null;
  createdAt?: string;
};

export type CreateMedicalReportInput = {
  appointmentId: string;
  doctorId: string;
  patientId: string;

  patientFirstName: string;
  patientLastName: string;
  doctorFirstName: string;
  doctorLastName: string;

  reportContent: string;
  diagnosisMade: boolean;
  diagnosisName?: string;
  diagnosisDetails?: string;

  medications?: ReportMedication[];

  referralNeeded: boolean;
  referralSpecialty?: string;
  referralDoctorId?: string;
  referralDoctorName?: string;
  referralMessage?: string;
};

export type FetchReportsFilters = {
  year?: string;
  month?: string;
  day?: string;
  patientName?: string;
  diagnosisName?: string;
  referralDoctor?: string;
};

export type RecordItem = {
  folder_id: string;
  name: string;
  created_at?: string;
  updated_at?: string;
  file_type: 'folder' | 'file' | string;
  size?: number;
  extension?: string | null;
  folder_type?: string;
  category?: string | null;
  body_part?: string | null;
  study_date?: string | null;
  doctor_name?: string | null;
  parent_id?: string | null;
  path?: string;
  shared_by_id?: string | null;
  shared_by_name?: string;
  shared_by_type?: string;
  shared_with_id?: string;
  shared_with_name?: string;
  shared_with_type?: string;
  patient_id?: string | null;
  owner_user_id?: string | null;
  study_id?: string | null;
  is_study_report?: boolean;
  folder_name?: string | null;
};

export type DownloadUrlResponse = {
  url: string;
  filename: string;
};

export type DownloadBlobResponse = {
  blob: Blob;
  filename: string;
};

export type DownloadBinaryResponse = {
  bytes: ArrayBuffer;
  filename: string;
};

export type RecordHistoryEntry = {
  id: string;
  item_id: string;
  action_type: 'upload' | 'share' | 'rename' | 'move' | 'delete' | string;
  performed_by_id: string;
  performed_by_type: string;
  performed_by_name?: string;
  old_value?: string | null;
  new_value?: string | null;
  shared_with_id?: string | null;
  shared_with_type?: string | null;
  shared_with_name?: string | null;
  created_at?: string;
};

export type ShareDoctor = {
  doctorId: string;
  firstName: string;
  lastName: string;
  specialtyCode?: string;
  specialty?: string;
};

export type EligibleUser = {
  id: string;
  name: string;
  nameAr?: string;
  email?: string;
  role?: string;
};

export type ClinicalCategory = {
  value: string;
  label: string;
};

export type MedicalRecordConsent = {
  doctorId: string;
  doctor: string;
  email?: string;
  requestedAt?: any;
  grantedAt?: any;
  revokedAt?: any;
  deniedAt?: any;
  requestedBy?: 'patient' | 'doctor';
  status?: 'pending' | 'granted' | 'denied' | 'revoked';
};

export type ConsentRequest = {
  patientId: string;
  patient: string;
  email?: string;
  requestedAt?: any;
  grantedAt?: any;
  revokedAt?: any;
  deniedAt?: any;
  requestedBy?: 'patient' | 'doctor';
  status?: 'pending' | 'granted' | 'denied' | 'revoked';
};

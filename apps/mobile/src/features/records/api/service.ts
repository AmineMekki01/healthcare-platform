import { apiFetchAuth, refreshAccessToken } from '@/lib/apiClient';
import { getApiBaseUrl } from '@/lib/config';
import { tokenStorage } from '@/shared/auth/tokenStorage';

import type {
  ClinicalCategory,
  DownloadBinaryResponse,
  DownloadBlobResponse,
  DownloadUrlResponse,
  ConsentRequest,
  EligibleUser,
  MedicalRecordConsent,
  RecordHistoryEntry,
  RecordItem,
  ShareDoctor,
} from '../types';

const joinUrl = (base: string, path: string) => {
  if (path.startsWith('http://') || path.startsWith('https://')) return path;
  const b = base.endsWith('/') ? base.slice(0, -1) : base;
  const p = path.startsWith('/') ? path : `/${path}`;
  return `${b}${p}`;
};

const fetchWithAuth = async (path: string, init: RequestInit): Promise<Response> => {
  let accessToken = await tokenStorage.getAccessToken();
  if (!accessToken) {
    accessToken = await refreshAccessToken();
  }

  const headers = new Headers(init.headers || undefined);
  if (accessToken) headers.set('Authorization', `Bearer ${accessToken}`);

  return fetch(joinUrl(getApiBaseUrl(), path), {
    ...init,
    headers: {
      ...(Object.fromEntries(headers.entries()) as any),
    },
  });
};

const qs = (params: Record<string, string | number | boolean | null | undefined>) => {
  const usp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === null || v === undefined) return;
    usp.set(k, String(v));
  });
  const s = usp.toString();
  return s ? `?${s}` : '';
};

const toUploadableFile = (file: any) => {
  if (!file) return null;

  if (typeof File !== 'undefined' && file instanceof File) {
    return file;
  }

  if (typeof File !== 'undefined' && file?.file instanceof File) {
    return file.file;
  }

  const uri = file?.uri;
  if (!uri) return null;

  const name = file?.name || uri.split('/').pop() || 'upload';
  const type = file?.mimeType || file?.type || 'application/octet-stream';

  return { uri, name, type };
};

const getFileExt = (filename: string | undefined | null): string => {
  if (!filename) return '';
  const idx = filename.lastIndexOf('.');
  if (idx === -1) return '';
  return filename.slice(idx + 1);
};

export const recordsService = {
  async fetchFolders(params: { parentId?: string | null; sharedWithMe?: boolean }): Promise<RecordItem[]> {
    const data = (await apiFetchAuth(
      `/api/v1/records/folders${qs({ parent_id: params.parentId || undefined, shared_with_me: params.sharedWithMe ? 'true' : undefined })}`
    )) as any;
    return (Array.isArray(data) ? data : []) as RecordItem[];
  },

  async fetchBreadcrumbs(folderId: string): Promise<RecordItem[]> {
    return (await apiFetchAuth(`/api/v1/records/folders/${encodeURIComponent(folderId)}/breadcrumbs`)) as any;
  },

  async createFolder(params: { name: string; parentId?: string | null }): Promise<RecordItem> {
    return (await apiFetchAuth('/api/v1/records/create-folder', {
      method: 'POST',
      body: JSON.stringify({
        name: params.name,
        file_type: 'folder',
        parent_id: params.parentId ?? null,
      }),
    })) as any;
  },

  async renameItem(params: { id: string; name: string }): Promise<any> {
    return apiFetchAuth('/api/v1/records/rename-item', {
      method: 'PATCH',
      body: JSON.stringify({ id: params.id, name: params.name }),
    });
  },

  async deleteItem(folderId: string): Promise<any> {
    return apiFetchAuth(`/api/v1/records/delete-files/${encodeURIComponent(folderId)}`, {
      method: 'DELETE',
      body: JSON.stringify({ folderId }),
    });
  },

  async uploadFile(params: { file: any; parentFolderId?: string | null }): Promise<any> {
    const formData = new FormData();
    const uploadable = toUploadableFile(params.file);
    if (!uploadable) {
      throw new Error('Invalid file');
    }

    const name = (uploadable as any)?.name || params.file?.name;
    const ext = getFileExt(name);

    formData.append('file', uploadable as any);
    formData.append('file_type', 'file');
    formData.append('file_ext', ext);
    formData.append('folder_type', 'PERSONAL');
    if (params.parentFolderId) {
      formData.append('parentFolderId', params.parentFolderId);
    }

    return apiFetchAuth('/api/v1/records/upload-file', {
      method: 'POST',
      body: formData as any,
    });
  },

  async fetchSharedWithMe(): Promise<RecordItem[]> {
    const data = (await apiFetchAuth('/api/v1/records/share/shared-with-me')) as any;
    return (data?.items || data || []) as RecordItem[];
  },

  async fetchSharedByMe(): Promise<RecordItem[]> {
    const data = (await apiFetchAuth('/api/v1/records/share/shared-by-me')) as any;
    return (data?.items || data || []) as RecordItem[];
  },

  async listDoctors(): Promise<ShareDoctor[]> {
    const data = (await apiFetchAuth('/api/v1/records/share/doctors')) as any;
    return (Array.isArray(data) ? data : []) as ShareDoctor[];
  },

  async shareItems(params: { itemIds: string[]; sharedWithId: string }): Promise<any> {
    return apiFetchAuth('/api/v1/records/share/items', {
      method: 'POST',
      body: JSON.stringify({ item_ids: params.itemIds, shared_with_id: params.sharedWithId }),
    });
  },

  async getItemHistory(itemId: string): Promise<RecordHistoryEntry[]> {
    return (await apiFetchAuth(`/api/v1/records/items/${encodeURIComponent(itemId)}/history`)) as any;
  },

  async getClinicalCategories(userType: string): Promise<ClinicalCategory[]> {
    const data = (await apiFetchAuth(`/api/v1/records/medical-records/categories${qs({ user_type: userType })}`)) as any;
    return (data?.categories || []) as ClinicalCategory[];
  },

  async getEligiblePatients(): Promise<EligibleUser[]> {
    const data = (await apiFetchAuth(`/api/v1/records/medical-records/all-users${qs({ limit: 100, offset: 0 })}`)) as any;
    return (Array.isArray(data) ? data : []) as EligibleUser[];
  },

  async uploadClinicalDocument(params: {
    files: any[];
    reportFile?: any | null;
    patientId: string;
    category: string;
    folderName: string;
    bodyPart?: string | null;
    studyDate?: string | null;
  }): Promise<any> {
    const formData = new FormData();
    
    if (!params.files || params.files.length === 0) {
      throw new Error('No files selected');
    }

    for (const f of params.files) {
      const uploadable = toUploadableFile(f);
      if (!uploadable) throw new Error('Invalid file');
      formData.append('file', uploadable as any);
    }

    if (params.reportFile) {
      const uploadableReport = toUploadableFile(params.reportFile);
      if (!uploadableReport) throw new Error('Invalid report file');
      formData.append('report_file', uploadableReport as any);
    }

    formData.append('patient_id', params.patientId);
    formData.append('category', params.category);
    formData.append('folder_name', params.folderName);
    if (params.bodyPart) formData.append('body_part', params.bodyPart);
    if (params.studyDate) formData.append('study_date', params.studyDate);

    return apiFetchAuth('/api/v1/records/medical-records/upload-clinical', {
      method: 'POST',
      body: formData as any,
    });
  },

  async getMedicalRecordsByCategory(params: {
    userId: string;
    userType: string;
    category?: string | null;
    patientId?: string | null;
  }): Promise<RecordItem[]> {
    const data = (await apiFetchAuth(
      `/api/v1/records/medical-records/by-category${qs({
        user_id: params.userId,
        user_type: params.userType,
        category: params.category || undefined,
        patient_id: params.patientId || undefined,
      })}`
    )) as any;
    return (Array.isArray(data) ? data : []) as RecordItem[];
  },

  async getEligibleDoctorsForConsent(): Promise<EligibleUser[]> {
    const data = (await apiFetchAuth(`/api/v1/records/medical-records/consent/eligible-doctors${qs({ limit: 100, offset: 0 })}`)) as any;
    return (Array.isArray(data) ? data : []) as EligibleUser[];
  },

  async getMyMedicalRecordConsents(): Promise<MedicalRecordConsent[]> {
    const data = (await apiFetchAuth('/api/v1/records/medical-records/consent/my')) as any;
    return (Array.isArray(data) ? data : []) as MedicalRecordConsent[];
  },

  async grantMedicalRecordConsent(doctorId: string): Promise<any> {
    return apiFetchAuth('/api/v1/records/medical-records/consent/grant', {
      method: 'POST',
      body: JSON.stringify({ doctor_id: doctorId }),
    });
  },

  async revokeMedicalRecordConsent(doctorId: string): Promise<any> {
    return apiFetchAuth('/api/v1/records/medical-records/consent/revoke', {
      method: 'POST',
      body: JSON.stringify({ doctor_id: doctorId }),
    });
  },

  async requestMedicalRecordConsent(patientId: string): Promise<any> {
    return apiFetchAuth('/api/v1/records/medical-records/consent/request', {
      method: 'POST',
      body: JSON.stringify({ patient_id: patientId }),
    });
  },

  async respondToMedicalRecordConsentRequest(doctorId: string, action: 'approve' | 'deny'): Promise<any> {
    return apiFetchAuth('/api/v1/records/medical-records/consent/respond', {
      method: 'POST',
      body: JSON.stringify({ doctor_id: doctorId, action }),
    });
  },

  async getMyMedicalRecordConsentRequests(): Promise<ConsentRequest[]> {
    const data = (await apiFetchAuth('/api/v1/records/medical-records/consent/my-requests')) as any;
    return (Array.isArray(data) ? data : []) as ConsentRequest[];
  },

  async getDownloadUrl(fileId: string): Promise<DownloadUrlResponse> {
    return (await apiFetchAuth(`/api/v1/records/download-url/${encodeURIComponent(fileId)}`)) as any;
  },

  async downloadDicomPreviewBinary(fileId: string, params?: { brightness?: number; contrast?: number; frame?: number }): Promise<DownloadBinaryResponse> {
    const res = await fetchWithAuth(
      `/api/v1/records/preview-file/${encodeURIComponent(fileId)}${qs({
        brightness: params?.brightness,
        contrast: params?.contrast,
        frame: params?.frame,
      })}`,
      { method: 'GET' }
    );

    if (!res.ok) {
      let msg = `Request failed (${res.status})`;
      try {
        const data = await res.json();
        msg = (data && (data.error || data.message)) || msg;
      } catch {
      }
      throw new Error(msg);
    }

    const bytes =
      typeof (res as any).arrayBuffer === 'function' ? await (res as any).arrayBuffer() : await (await res.blob()).arrayBuffer();

    const disp = res.headers.get('content-disposition') || '';
    const m = disp.match(/filename="?([^";]+)"?/i);
    const filename = m?.[1] || 'dicom-preview.png';

    return { bytes, filename };
  },

  async downloadFileBinary(fileId: string): Promise<DownloadBinaryResponse> {
    const res = await fetchWithAuth(`/api/v1/records/download-file/${encodeURIComponent(fileId)}`, {
      method: 'GET',
    });

    if (!res.ok) {
      let msg = `Request failed (${res.status})`;
      try {
        const data = await res.json();
        msg = (data && (data.error || data.message)) || msg;
      } catch {
      }
      throw new Error(msg);
    }

    const bytes =
      typeof (res as any).arrayBuffer === 'function' ? await (res as any).arrayBuffer() : await (await res.blob()).arrayBuffer();

    const disp = res.headers.get('content-disposition') || '';
    const m = disp.match(/filename="?([^";]+)"?/i);
    const filename = m?.[1] || 'download';

    return { bytes, filename };
  },

  async downloadMultipleFiles(params: { fileIds: string[]; folderName?: string | null }): Promise<DownloadBlobResponse> {
    if (typeof Blob === 'undefined') {
      throw new Error('Blob downloads are not supported on this platform');
    }

    const res = await fetchWithAuth('/api/v1/records/download-multiple-files', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ file_ids: params.fileIds, folder_name: params.folderName || undefined }),
    });

    if (!res.ok) {
      let msg = `Request failed (${res.status})`;
      try {
        const data = await res.json();
        msg = (data && (data.error || data.message)) || msg;
      } catch {
      }
      throw new Error(msg);
    }

    const blob = await res.blob();

    const disp = res.headers.get('content-disposition') || '';
    const m = disp.match(/filename="?([^";]+)"?/i);
    const filename = m?.[1] || params.folderName || 'download.zip';

    return { blob, filename };
  },

  async downloadMultipleFilesBinary(params: { fileIds: string[]; folderName?: string | null }): Promise<DownloadBinaryResponse> {
    const res = await fetchWithAuth('/api/v1/records/download-multiple-files', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ file_ids: params.fileIds, folder_name: params.folderName || undefined }),
    });

    if (!res.ok) {
      let msg = `Request failed (${res.status})`;
      try {
        const data = await res.json();
        msg = (data && (data.error || data.message)) || msg;
      } catch {
      }
      throw new Error(msg);
    }

    const bytes =
      typeof (res as any).arrayBuffer === 'function' ? await (res as any).arrayBuffer() : await (await res.blob()).arrayBuffer();

    const disp = res.headers.get('content-disposition') || '';
    const m = disp.match(/filename="?([^";]+)"?/i);
    const filename = m?.[1] || params.folderName || 'download.zip';

    return { bytes, filename };
  },

  formatFileSize(bytes?: number): string {
    if (!bytes || bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return `${parseFloat(((bytes as number) / Math.pow(k, i)).toFixed(2))} ${sizes[i]}`;
  },
};

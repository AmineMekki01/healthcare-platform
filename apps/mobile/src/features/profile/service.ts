import { apiFetchAuth } from '@/lib/apiClient';
import type { UserType } from '@/shared/auth';

export type StandardUserProfile = {
  id: string;
  userType: UserType | string;
  firstName: string;
  firstNameAr?: string;
  lastName: string;
  lastNameAr?: string;
  email: string;
  phoneNumber: string;
  bio: string;
  bioAr?: string;
  bioFr?: string;
  streetAddress: string;
  streetAddressAr?: string;
  streetAddressFr?: string;
  cityName: string;
  cityNameAr?: string;
  cityNameFr?: string;
  stateName: string;
  stateNameAr?: string;
  stateNameFr?: string;
  zipCode: string;
  countryName: string;
  countryNameAr?: string;
  countryNameFr?: string;
  birthDate: string;
  sex: string;
  age: number;
  profilePictureUrl: string;
  isActive: boolean;
  emailVerified: boolean;
  createdAt: string;
  updatedAt: string;
  doctorInfo?: {
    specialtyCode: string;
    specialty: string;
    experience: string;
    medicalLicense: string;
    clinicPhoneNumber: string;
    showClinicPhone: boolean;
    ratingScore?: number | null;
    ratingCount: number;
    latitude: number;
    longitude: number;
    location: string;
  };
  patientInfo?: {
    location: string;
  };
  receptionistInfo?: {
    assignedDoctorId?: string | null;
  };
};

export type ProfileUpdateInput = {
  firstName?: string;
  firstNameAr?: string;
  lastName?: string;
  lastNameAr?: string;
  email?: string;
  phoneNumber?: string;
  clinicPhoneNumber?: string;
  showClinicPhone?: boolean;
  streetAddress?: string;
  streetAddressAr?: string;
  streetAddressFr?: string;
  cityName?: string;
  cityNameAr?: string;
  cityNameFr?: string;
  stateName?: string;
  stateNameAr?: string;
  stateNameFr?: string;
  zipCode?: string;
  countryName?: string;
  countryNameAr?: string;
  countryNameFr?: string;
  bio?: string;
  bioAr?: string;
  bioFr?: string;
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

const qs = (params: Record<string, string | number | boolean | null | undefined>) => {
  const usp = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v === null || v === undefined) return;
    usp.set(k, String(v));
  });
  const s = usp.toString();
  return s ? `?${s}` : '';
};

export const profileService = {
  async getMyProfile(params: { userId: string; userType: UserType }): Promise<StandardUserProfile> {
    return (await apiFetchAuth(`/api/v1/user/${encodeURIComponent(params.userId)}${qs({ userType: params.userType })}`)) as any;
  },

  async updateMyProfile(params: {
    userId: string;
    userType: UserType;
    input: ProfileUpdateInput;
    profilePhoto?: any;
  }): Promise<StandardUserProfile> {
    const formData = new FormData();

    const appendIfDefined = (key: string, value: any) => {
      if (value === undefined || value === null) return;
      formData.append(key, String(value));
    };

    appendIfDefined('firstName', params.input.firstName);
    appendIfDefined('firstNameAr', params.input.firstNameAr);
    appendIfDefined('lastName', params.input.lastName);
    appendIfDefined('lastNameAr', params.input.lastNameAr);
    appendIfDefined('email', params.input.email);
    appendIfDefined('phoneNumber', params.input.phoneNumber);

    appendIfDefined('clinicPhoneNumber', params.input.clinicPhoneNumber);
    if (params.input.showClinicPhone !== undefined) {
      formData.append('showClinicPhone', String(params.input.showClinicPhone));
    }

    appendIfDefined('bio', params.input.bio);
    appendIfDefined('bioAr', params.input.bioAr);
    appendIfDefined('bioFr', params.input.bioFr);

    appendIfDefined('streetAddress', params.input.streetAddress);
    appendIfDefined('streetAddressAr', params.input.streetAddressAr);
    appendIfDefined('streetAddressFr', params.input.streetAddressFr);

    appendIfDefined('cityName', params.input.cityName);
    appendIfDefined('cityNameAr', params.input.cityNameAr);
    appendIfDefined('cityNameFr', params.input.cityNameFr);

    appendIfDefined('stateName', params.input.stateName);
    appendIfDefined('stateNameAr', params.input.stateNameAr);
    appendIfDefined('stateNameFr', params.input.stateNameFr);

    appendIfDefined('zipCode', params.input.zipCode);

    appendIfDefined('countryName', params.input.countryName);
    appendIfDefined('countryNameAr', params.input.countryNameAr);
    appendIfDefined('countryNameFr', params.input.countryNameFr);

    if (params.profilePhoto) {
      const uploadable = toUploadableFile(params.profilePhoto);
      if (!uploadable) {
        throw new Error('Invalid profile photo');
      }
      formData.append('profilePhoto', uploadable as any);
    }

    return (await apiFetchAuth(`/api/v1/user/${encodeURIComponent(params.userId)}${qs({ userType: params.userType })}`, {
      method: 'PUT',
      body: formData as any,
    })) as any;
  },
};

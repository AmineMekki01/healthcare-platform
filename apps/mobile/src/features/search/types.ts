export type InsuranceProvider = {
  providerId: string;
  code: string;
  name: string;
  nameAr: string;
  nameFr: string;
  category: 'amo' | 'mutuelle' | 'assurance' | string;
};

export type UserLocation = {
  latitude: number;
  longitude: number;
  accuracy?: number;
};

export type DoctorSearchParams = {
  query?: string;
  specialty?: string;
  location?: string;
  latitude?: number;
  longitude?: number;
  minRating?: number;
  maxDistance?: number | null;
  availableToday?: boolean;
  sort?: string;
  minFee?: number;
  maxFee?: number;
  insurance?: string;
};

export type Doctor = {
  id?: string;
  doctorId?: string;
  userId?: string;

  username?: string;

  firstName?: string;
  firstNameAr?: string;
  lastName?: string;
  lastNameAr?: string;
  fullName?: string;

  specialtyCode?: string;
  specialty?: string;
  localizedSpecialty?: string;

  experience?: string | number;

  ratingScore?: number | null;
  rating?: number;
  ratingCount?: number;

  location?: string;
  locationAr?: string;
  locationFr?: string;
  localizedLocation?: string;

  latitude?: number | null;
  longitude?: number | null;

  profilePictureUrl?: string;
  profilePicture?: string;

  distance?: number | null;

  nextAvailableSlotStart?: string | null;
  nextAvailableSlotEnd?: string | null;

  consultationFee?: number;

  [key: string]: any;
};

export type SymptomAnalysisResult = {
  analysis: string;
  recommendedSpecialty: string;
  urgency: string;
  symptoms: string[];
  doctors: Doctor[];
  suggestions: string[];
};

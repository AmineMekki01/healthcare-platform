import { Platform } from 'react-native';
import * as Location from 'expo-location';
import { apiFetch, apiFetchAuth } from '@/lib/apiClient';

import { i18n } from '@/lib/i18n';

import { getLocalizedSpecialty, translateSearchParams } from './utils/translationMaps';
import type { Doctor, DoctorSearchParams, InsuranceProvider, SymptomAnalysisResult, UserLocation } from './types';

const qs = (params: Record<string, any>) => {
  const usp = new URLSearchParams();

  Object.entries(params).forEach(([k, v]) => {
    if (v === null || v === undefined) return;

    if (Array.isArray(v)) {
      v.forEach((item) => {
        if (item === null || item === undefined) return;
        usp.append(k, String(item));
      });
      return;
    }

    usp.set(k, String(v));
  });

  const s = usp.toString();
  return s ? `?${s}` : '';
};

class SearchService {
  async getInsuranceProviders(): Promise<InsuranceProvider[]> {
    try {
      // TODO: i should go back and verify this 
      const data = (await apiFetchAuth('/api/v1/insurance-providers')) as any;
      return Array.isArray(data) ? (data as InsuranceProvider[]) : [];
    } catch {
      return [];
    }
  }

  async searchDoctors(params: DoctorSearchParams = {}, currentLanguage = 'en'): Promise<Doctor[]> {
    const translatedParams = translateSearchParams(params as any, currentLanguage) as DoctorSearchParams;
    const searchParams = this.buildSearchParams(translatedParams);

    const data = (await apiFetch(`/api/v1/doctors${qs(searchParams)}`)) as any;
    const doctors = Array.isArray(data) ? data : [];

    const normalized = doctors.map((d: any) => this.normalizeDoctorData(d));
    const localized = normalized.map((d: Doctor) => this.localizeDoctorData(d, currentLanguage));

    if (params.sort === 'availability') {
      return localized.sort((a, b) => {
        const aStart = a.nextAvailableSlotStart ? new Date(a.nextAvailableSlotStart).getTime() : Number.POSITIVE_INFINITY;
        const bStart = b.nextAvailableSlotStart ? new Date(b.nextAvailableSlotStart).getTime() : Number.POSITIVE_INFINITY;
        return aStart - bStart;
      });
    }

    return this.sortDoctorsByRelevance(localized, params);
  }

  async analyzeSymptoms(userQuery: string, location: UserLocation | null = null): Promise<SymptomAnalysisResult> {
    if (!userQuery?.trim()) {
      throw new Error(i18n.t('search.ai.errors.symptomsRequired', { defaultValue: 'Please describe your symptoms' }));
    }

    const payload: any = {
      userQuery: userQuery.trim(),
      ...(location
        ? {
            latitude: location.latitude,
            longitude: location.longitude,
          }
        : {}),
    };

    const data = (await apiFetch('/api/v1/search/analyze-symptoms', {
      method: 'POST',
      body: JSON.stringify(payload),
    })) as any;

    return this.processSymptomAnalysis(data);
  }

  async getDoctorById(doctorId: string): Promise<Doctor> {
    const id = String(doctorId || '').trim();
    if (!id) {
      throw new Error(i18n.t('search.doctorProfile.errors.doctorIdRequired', { defaultValue: 'Doctor ID is required' }));
    }

    const data = (await apiFetch(`/api/v1/doctors/${encodeURIComponent(id)}`)) as any;
    return this.normalizeDoctorData(data);
  }

  async getNearbyDoctors(location: UserLocation, radius = 50, currentLanguage = 'en'): Promise<Doctor[]> {
    if (!location?.latitude || !location?.longitude) {
      throw new Error(i18n.t('search.errors.locationRequired', { defaultValue: 'Location is required' }));
    }

    const doctors = await this.searchDoctors({ latitude: location.latitude, longitude: location.longitude }, currentLanguage);
    return doctors.filter((d) => !d.distance || d.distance <= radius);
  }

  buildSearchParams(params: DoctorSearchParams): Record<string, any> {
    const searchParams: Record<string, any> = {};

    if (params.query?.trim()) {
      searchParams.query = params.query.trim();
    }

    if (params.specialty?.trim()) {
      searchParams.specialty = params.specialty.trim();
    }

    if (params.location?.trim()) {
      searchParams.location = params.location.trim();
    }

    if (params.latitude && params.longitude) {
      searchParams.latitude = params.latitude;
      searchParams.longitude = params.longitude;
    }

    if (params.minRating) {
      searchParams.minRating = params.minRating;
    }

    if (params.maxDistance) {
      searchParams.maxDistance = params.maxDistance;
    }

    if (params.availableToday) {
      searchParams.availableToday = params.availableToday;
    }

    if (params.sort?.trim()) {
      searchParams.sort = params.sort.trim();
    }

    if (params.minFee !== undefined && params.minFee !== null && String(params.minFee).trim() !== '') {
      searchParams.minFee = params.minFee;
    }

    if (params.maxFee !== undefined && params.maxFee !== null && String(params.maxFee).trim() !== '') {
      searchParams.maxFee = params.maxFee;
    }

    if (params.insurance?.trim()) {
      searchParams.insurance = params.insurance.trim();
    }

    return searchParams;
  }

  normalizeDoctorData(doctor: any): Doctor {
    const nextAvailableSlotStart = doctor?.nextAvailableSlotStart || doctor?.NextAvailableSlotStart || null;
    const nextAvailableSlotEnd = doctor?.nextAvailableSlotEnd || doctor?.NextAvailableSlotEnd || null;

    const doctorId = doctor?.doctorId || doctor?.DoctorId || doctor?.DoctorID || doctor?.UserId || doctor?.userId || doctor?.id;

    const firstName = doctor?.firstName || doctor?.FirstName || doctor?.first_name || '';
    const lastName = doctor?.lastName || doctor?.LastName || doctor?.last_name || '';

    const specialtyCode = doctor?.specialtyCode || doctor?.specialty_code || doctor?.SpecialtyCode || '';
    const specialty = doctor?.specialty || doctor?.Specialty || specialtyCode || '';

    const latitudeRaw = doctor?.latitude ?? doctor?.Latitude ?? doctor?.lat ?? doctor?.Lat ?? null;
    const longitudeRaw = doctor?.longitude ?? doctor?.Longitude ?? doctor?.lng ?? doctor?.Lng ?? null;
    const latitude = latitudeRaw === null || latitudeRaw === undefined || latitudeRaw === '' ? null : Number(latitudeRaw);
    const longitude = longitudeRaw === null || longitudeRaw === undefined || longitudeRaw === '' ? null : Number(longitudeRaw);

    const ratingScore = doctor?.ratingScore ?? doctor?.RatingScore ?? null;
    const rating = typeof ratingScore === 'number' ? ratingScore : Number(ratingScore || 0);

    return {
      id: doctorId,
      doctorId,
      userId: doctorId,

      username: doctor?.username || doctor?.Username || '',

      firstName,
      firstNameAr: doctor?.firstNameAr || doctor?.FirstNameAr || doctor?.first_name_ar || '',
      lastName,
      lastNameAr: doctor?.lastNameAr || doctor?.LastNameAr || doctor?.last_name_ar || '',
      fullName: `Dr. ${firstName} ${lastName}`.trim(),

      specialtyCode,
      specialty,
      experience: doctor?.experience || doctor?.Experience || doctor?.years_experience || 0,

      ratingScore,
      rating,
      ratingCount: doctor?.ratingCount || doctor?.RatingCount || doctor?.number_of_raters || 0,

      location: doctor?.location || doctor?.Location || '',
      locationAr: doctor?.locationAr || doctor?.LocationAr || doctor?.location_ar || '',
      locationFr: doctor?.locationFr || doctor?.LocationFr || doctor?.location_fr || '',
      latitude: Number.isFinite(latitude as number) ? (latitude as number) : null,
      longitude: Number.isFinite(longitude as number) ? (longitude as number) : null,

      profilePictureUrl: doctor?.profilePictureUrl || doctor?.ProfilePictureUrl || doctor?.profile_photo_url || '',
      profilePicture: doctor?.profilePicture || doctor?.imageUrl || '',

      distance: doctor?.distance ?? doctor?.DoctorDistance ?? doctor?.doctorDistance ?? null,

      nextAvailableSlotStart,
      nextAvailableSlotEnd,

      consultationFee: doctor?.consultationFee ?? doctor?.ConsultationFee ?? undefined,

      ...(doctor || {}),
    };
  }

  localizeDoctorData(doctor: Doctor, language = 'en'): Doctor {
    if (language === 'en') return doctor;

    return {
      ...doctor,
      specialty: getLocalizedSpecialty(String(doctor.specialty || doctor.specialtyCode || ''), language),
      localizedSpecialty: getLocalizedSpecialty(String(doctor.specialty || doctor.specialtyCode || ''), language),
    };
  }

  sortDoctorsByRelevance(doctors: Doctor[], params: DoctorSearchParams = {}): Doctor[] {
    if (!Array.isArray(doctors)) return [];

    return doctors.sort((a, b) => {
      let scoreA = 0;
      let scoreB = 0;

      scoreA += (a.rating || 0) * 0.4;
      scoreB += (b.rating || 0) * 0.4;

      const expA = typeof a.experience === 'number' ? a.experience : Number(a.experience || 0);
      const expB = typeof b.experience === 'number' ? b.experience : Number(b.experience || 0);

      scoreA += Math.min(expA / 20, 1) * 0.3;
      scoreB += Math.min(expB / 20, 1) * 0.3;

      if (params.specialty && String(a.specialty || '').toLowerCase().includes(String(params.specialty).toLowerCase())) {
        scoreA += 0.2;
      }
      if (params.specialty && String(b.specialty || '').toLowerCase().includes(String(params.specialty).toLowerCase())) {
        scoreB += 0.2;
      }

      if (a.distance && b.distance) {
        scoreA += (1 - Math.min(a.distance / 100, 1)) * 0.1;
        scoreB += (1 - Math.min(b.distance / 100, 1)) * 0.1;
      }

      return scoreB - scoreA;
    });
  }

  processSymptomAnalysis(data: any): SymptomAnalysisResult {
    return {
      analysis: data?.analysis || '',
      recommendedSpecialty: data?.recommendedSpecialty || data?.recommended_specialty || '',
      urgency: data?.urgency || 'normal',
      symptoms: data?.symptoms || [],
      doctors: this.normalizeSearchResults(data?.doctors || data?.recommendedDoctors || []),
      suggestions: data?.suggestions || [],
    };
  }

  normalizeSearchResults(data: any): Doctor[] {
    if (Array.isArray(data)) {
      return data.map((doctor) => this.normalizeDoctorData(doctor));
    }
    if (data == null) {
      return [];
    }
    return [this.normalizeDoctorData(data)];
  }

  filterDoctors(doctors: Doctor[], filters: any = {}): Doctor[] {
    if (!Array.isArray(doctors)) return [];

    const { query = '', specialty = '', location = '', minRating = 0, maxDistance = null } = filters;

    return doctors.filter((doctor) => {
      const nameMatch =
        !query ||
        String(doctor.firstName || '')
          .toLowerCase()
          .includes(String(query).toLowerCase()) ||
        String(doctor.lastName || '')
          .toLowerCase()
          .includes(String(query).toLowerCase()) ||
        String(doctor.fullName || '')
          .toLowerCase()
          .includes(String(query).toLowerCase());

      const specialtyMatch =
        !specialty ||
        String(doctor.specialty || '')
          .toLowerCase()
          .includes(String(specialty).toLowerCase());

      const locationMatch =
        !location ||
        String(doctor.location || '')
          .toLowerCase()
          .includes(String(location).toLowerCase());

      const ratingMatch = !minRating || (doctor.rating || 0) >= minRating;

      const distanceMatch = !maxDistance || !doctor.distance || doctor.distance <= maxDistance;

      return nameMatch && specialtyMatch && locationMatch && ratingMatch && distanceMatch;
    });
  }

  getPopularSpecialties(): string[] {
    return [
      'Cardiology',
      'Dermatology',
      'Pediatrics',
      'Orthopedics',
      'Neurology',
      'Psychiatry',
      'Internal Medicine',
      'Surgery',
      'Family Medicine',
      'Gastroenterology',
      'Endocrinology',
      'Pulmonology',
    ];
  }

  getSearchSuggestions() {
    return [
      {
        id: 1,
        title: 'General Health Checkup',
        specialty: 'Internal Medicine',
        description: 'Regular health monitoring and preventive care',
        keywords: ['checkup', 'physical', 'routine', 'preventive'],
      },
      {
        id: 2,
        title: 'Heart Problems',
        specialty: 'Cardiology',
        description: 'Chest pain, irregular heartbeat, blood pressure issues',
        keywords: ['chest pain', 'heart', 'palpitations', 'blood pressure'],
      },
      {
        id: 3,
        title: 'Skin Issues',
        specialty: 'Dermatology',
        description: 'Rashes, acne, moles, skin conditions',
        keywords: ['rash', 'acne', 'skin', 'mole', 'eczema'],
      },
      {
        id: 4,
        title: 'Mental Health',
        specialty: 'Psychiatry',
        description: 'Anxiety, depression, stress management',
        keywords: ['anxiety', 'depression', 'stress', 'mental health'],
      },
      {
        id: 5,
        title: "Children's Health",
        specialty: 'Pediatrics',
        description: 'Child development, vaccinations, pediatric care',
        keywords: ['child', 'baby', 'vaccination', 'pediatric'],
      },
      {
        id: 6,
        title: 'Bone & Joint Problems',
        specialty: 'Orthopedics',
        description: 'Fractures, joint pain, sports injuries',
        keywords: ['joint pain', 'fracture', 'sports injury', 'bone'],
      },
      {
        id: 7,
        title: 'Digestive Issues',
        specialty: 'Gastroenterology',
        description: 'Stomach pain, digestion problems, acid reflux',
        keywords: ['stomach', 'digestion', 'acid reflux', 'nausea'],
      },
      {
        id: 8,
        title: 'Breathing Problems',
        specialty: 'Pulmonology',
        description: 'Asthma, cough, shortness of breath',
        keywords: ['asthma', 'cough', 'breathing', 'shortness of breath'],
      },
    ];
  }

  async getUserLocation(): Promise<UserLocation> {
    if (Platform.OS === 'web') {
      const geo = (globalThis as any)?.navigator?.geolocation;
      if (!geo?.getCurrentPosition) {
        throw new Error('Geolocation is not supported');
      }

      return await new Promise((resolve, reject) => {
        geo.getCurrentPosition(
          (position: any) => {
            resolve({
              latitude: position.coords.latitude,
              longitude: position.coords.longitude,
              accuracy: position.coords.accuracy,
            });
          },
          (error: any) => {
            reject(new Error(error?.message || 'Unable to get your location'));
          },
          {
            enableHighAccuracy: true,
            timeout: 10000,
            maximumAge: 300000,
          }
        );
      });
    }

    if (!Location) {
      throw new Error('Location services are unavailable');
    }

    const permission = await Location.requestForegroundPermissionsAsync();
    if (!permission.granted) {
      throw new Error('Permission denied for location access');
    }

    const position = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
    return {
      latitude: position.coords.latitude,
      longitude: position.coords.longitude,
      accuracy: position.coords.accuracy ?? undefined,
    };
  }

  getSpecialtyColors(specialty: string) {
    const colorMap: Record<string, { primary: string; secondary: string }> = {
      cardiology: { primary: '#e53e3e', secondary: '#fc8181' },
      dermatology: { primary: '#38b2ac', secondary: '#4fd1c7' },
      pediatrics: { primary: '#3182ce', secondary: '#63b3ed' },
      orthopedics: { primary: '#805ad5', secondary: '#b794f6' },
      neurology: { primary: '#d69e2e', secondary: '#f6e05e' },
      psychiatry: { primary: '#38a169', secondary: '#68d391' },
      'internal medicine': { primary: '#667eea', secondary: '#764ba2' },
      surgery: { primary: '#e53e3e', secondary: '#feb2b2' },
      'family medicine': { primary: '#48bb78', secondary: '#9ae6b4' },
      gastroenterology: { primary: '#ed8936', secondary: '#fbb348' },
      endocrinology: { primary: '#9f7aea', secondary: '#c3aed6' },
      pulmonology: { primary: '#319795', secondary: '#81e6d9' },
    };

    const specialtyKey = String(specialty || '').toLowerCase();
    return colorMap[specialtyKey] || { primary: '#667eea', secondary: '#764ba2' };
  }

  generateSearchAnalytics(doctors: Doctor[], params: DoctorSearchParams) {
    if (!Array.isArray(doctors)) return {};

    const specialties: Record<string, number> = {};
    const locations: Record<string, number> = {};
    let totalRating = 0;
    let ratedDoctors = 0;

    doctors.forEach((doctor) => {
      if (doctor.specialty) {
        specialties[doctor.specialty] = (specialties[doctor.specialty] || 0) + 1;
      }

      if (doctor.location) {
        locations[doctor.location] = (locations[doctor.location] || 0) + 1;
      }

      if ((doctor.rating || 0) > 0) {
        totalRating += doctor.rating || 0;
        ratedDoctors++;
      }
    });

    return {
      totalResults: doctors.length,
      averageRating: ratedDoctors > 0 ? (totalRating / ratedDoctors).toFixed(1) : 0,
      specialtyDistribution: specialties,
      locationDistribution: locations,
      searchParams: params,
    };
  }
}

export const searchService = new SearchService();

export const searchDoctors = (params: DoctorSearchParams) => searchService.searchDoctors(params);
export const analyzeSymptoms = (query: string, location: UserLocation | null) => searchService.analyzeSymptoms(query, location);
export const getDoctorById = (id: string) => searchService.getDoctorById(id);
export const getNearbyDoctors = (location: UserLocation, radius?: number, currentLanguage?: string) =>
  searchService.getNearbyDoctors(location, radius, currentLanguage);

export default searchService;

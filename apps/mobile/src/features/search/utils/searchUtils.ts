import type { Doctor, DoctorSearchParams } from '../types';

import { i18n } from '@/lib/i18n';

export const formatDoctorName = (doctor: any): string => {
  if (!doctor) return '';

  const firstName = doctor.FirstName || doctor.first_name || doctor.firstName || '';
  const lastName = doctor.LastName || doctor.last_name || doctor.lastName || '';

  if (firstName || lastName) {
    const prefix = i18n.t('search.doctorCard.doctorPrefix', { defaultValue: 'Dr.' });
    return `${prefix} ${firstName} ${lastName}`.trim();
  }

  return doctor.name || i18n.t('search.format.unknownDoctor', { defaultValue: 'Unknown doctor' });
};

export const formatDoctorRating = (doctor: any) => {
  const ratingRaw = doctor.RatingScore ?? doctor.ratingScore ?? doctor.rating ?? doctor.doctor_rating ?? 0;
  const count = doctor.RatingCount ?? doctor.ratingCount ?? doctor.number_of_raters ?? 0;
  const rating = Number(ratingRaw || 0);

  return {
    rating: Number.isFinite(rating) ? rating.toFixed(1) : '0.0',
    count,
    display:
      count > 0
        ? `${Number.isFinite(rating) ? rating.toFixed(1) : '0.0'} (${i18n.t('search.format.reviewsCount', {
            defaultValue: '{{count}} reviews',
            count,
          })})`
        : i18n.t('search.format.noReviewsYet', { defaultValue: 'No reviews yet' }),
  };
};

export const formatExperience = (years: number): string => {
  if (!years || years <= 0) return i18n.t('search.format.experience.newPractitioner', { defaultValue: 'New practitioner' });

  if (years === 1) return i18n.t('search.format.experience.oneYear', { defaultValue: '1 year experience' });
  if (years < 5) return i18n.t('search.format.experience.years', { defaultValue: '{{count}} years experience', count: years });
  if (years < 10) return i18n.t('search.format.experience.years', { defaultValue: '{{count}} years experience', count: years });
  if (years < 20) return i18n.t('search.format.experience.yearsPlus', { defaultValue: '{{count}}+ years experience', count: years });

  return i18n.t('search.format.experience.expertise', { defaultValue: '{{count}}+ years of expertise', count: years });
};

export const formatDistance = (distance: number): string => {
  if (!distance || distance <= 0) return '';

  if (distance < 1) {
    const meters = Math.round(distance * 1000);
    return i18n.t('search.format.distance.metersAway', { defaultValue: '{{meters}}m away', meters });
  }
  if (distance < 10) {
    const km = distance.toFixed(1);
    return i18n.t('search.format.distance.kmAwayPrecise', { defaultValue: '{{km}}km away', km });
  }
  const km = Math.round(distance);
  return i18n.t('search.format.distance.kmAway', { defaultValue: '{{km}}km away', km });
};

export const getSpecialtyIcon = (specialty: string): string => {
  const specialtyIcons: Record<string, string> = {
    cardiology: '❤️',
    dermatology: '🧴',
    pediatrics: '👶',
    orthopedics: '🦴',
    neurology: '🧠',
    psychiatry: '💭',
    'internal medicine': '🩺',
    surgery: '⚕️',
    'family medicine': '👨‍👩‍👧‍👦',
    gastroenterology: '🍽️',
    endocrinology: '⚖️',
    pulmonology: '🫁',
    ophthalmology: '👁️',
    ent: '👂',
    gynecology: '👩',
    urology: '🩻',
    oncology: '🎗️',
    radiology: '📡',
  };

  const key = String(specialty || '').toLowerCase();
  return specialtyIcons[key] || '🩺';
};

export const generateSearchSuggestions = (input: string) => {
  if (!input || input.length < 2) return [];

  const suggestions = [
    { type: 'specialty', value: 'Cardiology', match: 'heart|cardiac|cardio' },
    { type: 'specialty', value: 'Dermatology', match: 'skin|derma|rash|acne' },
    { type: 'specialty', value: 'Pediatrics', match: 'child|baby|pediatric|kid' },
    { type: 'specialty', value: 'Orthopedics', match: 'bone|joint|fracture|ortho' },
    { type: 'specialty', value: 'Neurology', match: 'brain|nerve|neuro|headache' },
    { type: 'specialty', value: 'Psychiatry', match: 'mental|depression|anxiety|stress' },
    { type: 'specialty', value: 'Internal Medicine', match: 'internal|general|checkup' },
    { type: 'specialty', value: 'Gastroenterology', match: 'stomach|digestion|gastro|nausea' },
    { type: 'specialty', value: 'Pulmonology', match: 'lung|breathing|cough|asthma' },
    { type: 'specialty', value: 'Endocrinology', match: 'diabetes|hormone|thyroid|endo' },

    { type: 'symptom', value: 'Chest pain', match: 'chest|heart pain' },
    { type: 'symptom', value: 'Headache', match: 'head|migraine' },
    { type: 'symptom', value: 'Fever', match: 'fever|temperature' },
    { type: 'symptom', value: 'Cough', match: 'cough|cold' },
    { type: 'symptom', value: 'Back pain', match: 'back|spine' },
    { type: 'symptom', value: 'Stomach ache', match: 'stomach|belly|abdomen' },
  ];

  const inputLower = input.toLowerCase();

  return suggestions
    .filter(
      (suggestion) => suggestion.value.toLowerCase().includes(inputLower) || new RegExp(suggestion.match, 'i').test(inputLower)
    )
    .slice(0, 5)
    .map((suggestion) => ({
      text: suggestion.value,
      type: suggestion.type,
      icon: suggestion.type === 'specialty' ? getSpecialtyIcon(suggestion.value) : '🔍',
    }));
};

export const validateSearchFilters = (filters: any) => {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (filters.minRating && (filters.minRating < 0 || filters.minRating > 5)) {
    errors.push(i18n.t('search.validation.ratingRange', { defaultValue: 'Rating must be between 0 and 5' }));
  }

  if (filters.maxDistance && (filters.maxDistance < 0 || filters.maxDistance > 500)) {
    errors.push(i18n.t('search.validation.distanceRange', { defaultValue: 'Distance must be between 0 and 500km' }));
  }

  if (filters.query && filters.query.length > 100) {
    errors.push(i18n.t('search.validation.queryTooLong', { defaultValue: 'Search query is too long' }));
  }

  if (filters.query && filters.query.length < 2) {
    warnings.push(i18n.t('search.validation.queryTooShort', { defaultValue: 'Search query is very short - results may be too broad' }));
  }

  if (filters.minRating && filters.minRating > 4.5) {
    warnings.push(i18n.t('search.validation.highRatingWarning', { defaultValue: 'High rating filter may significantly limit results' }));
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
  };
};

export const calculateRelevanceScore = (doctor: Doctor, searchParams: DoctorSearchParams): number => {
  let score = 0;

  const rating = doctor.rating || 0;
  score += (rating / 5) * 30;

  const experience = typeof doctor.experience === 'number' ? doctor.experience : Number(doctor.experience || 0);
  score += Math.min(experience / 20, 1) * 20;

  if (searchParams.specialty) {
    const specialtyMatch = String(doctor.specialty || '').toLowerCase().includes(String(searchParams.specialty).toLowerCase());
    if (specialtyMatch) score += 25;
  }

  if (doctor.distance) {
    const distanceScore = Math.max(0, 1 - doctor.distance / 100);
    score += distanceScore * 15;
  }

  if (searchParams.query) {
    const fullName = formatDoctorName(doctor as any).toLowerCase();
    const queryMatch = fullName.includes(String(searchParams.query).toLowerCase());
    if (queryMatch) score += 10;
  }

  return Math.round(score);
};

export const groupDoctorsBySpecialty = (doctors: Doctor[]) => {
  if (!Array.isArray(doctors)) return {};

  return doctors.reduce((groups: Record<string, Doctor[]>, doctor) => {
    const specialty = doctor.specialty || i18n.t('search.format.other', { defaultValue: 'Other' });
    if (!groups[specialty]) {
      groups[specialty] = [];
    }
    groups[specialty].push(doctor);
    return groups;
  }, {});
};

export const getAvailableDoctors = (doctors: Doctor[]): Doctor[] => {
  if (!Array.isArray(doctors)) return [];

  return doctors.filter((doctor: any) => doctor.acceptingPatients !== false && doctor.status !== 'inactive');
};

export const getTopRatedDoctors = (doctors: Doctor[], limit = 5): Doctor[] => {
  if (!Array.isArray(doctors)) return [];

  return doctors
    .filter((doctor) => (doctor.rating || 0) > 0)
    .sort((a, b) => {
      const ratingA = a.rating || 0;
      const ratingB = b.rating || 0;

      if (ratingA !== ratingB) {
        return ratingB - ratingA;
      }

      const countA = a.ratingCount || 0;
      const countB = b.ratingCount || 0;
      return countB - countA;
    })
    .slice(0, limit);
};

export const formatSearchSummary = (doctors: Doctor[], filters: any): string => {
  if (!Array.isArray(doctors)) return '';

  const count = doctors.length;

  if (count === 0) {
    return i18n.t('search.format.summary.none', { defaultValue: 'No doctors found matching your criteria' });
  }

  let summary = i18n.t('search.format.summary.found', {
    defaultValue: 'Found {{count}} doctor',
    count,
  });

  const appliedFilters: string[] = [];
  if (filters.specialty) {
    appliedFilters.push(i18n.t('search.format.summary.inSpecialty', { defaultValue: 'in {{specialty}}', specialty: filters.specialty }));
  }
  if (filters.location) {
    appliedFilters.push(i18n.t('search.format.summary.nearLocation', { defaultValue: 'near {{location}}', location: filters.location }));
  }
  if (filters.minRating) {
    appliedFilters.push(i18n.t('search.format.summary.minRating', { defaultValue: 'rated {{rating}}+ stars', rating: filters.minRating }));
  }

  if (appliedFilters.length > 0) {
    summary += ` ${appliedFilters.join(', ')}`;
  }

  return summary;
};

export const generateSearchURL = (params: Record<string, any>): string => {
  const searchParams = new URLSearchParams();

  Object.entries(params).forEach(([key, value]) => {
    if (value !== null && value !== undefined && value !== '') {
      searchParams.set(key, String(value));
    }
  });

  return searchParams.toString();
};

export const parseSearchURL = (searchString: string): Record<string, any> => {
  const params = new URLSearchParams(searchString);
  const result: Record<string, any> = {};

  for (const [key, value] of params) {
    if (['minRating', 'maxDistance', 'latitude', 'longitude'].includes(key)) {
      result[key] = parseFloat(value);
    } else if (['availableToday'].includes(key)) {
      result[key] = value === 'true';
    } else {
      result[key] = value;
    }
  }

  return result;
};

export const debounceSearch = <T extends (...args: any[]) => any>(func: T, delay = 300) => {
  let timeoutId: any;

  return (...args: Parameters<T>) => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => func.apply(null, args as any), delay);
  };
};

export const formatSearchError = (error: any): string => {
  if (!error) return i18n.t('search.errors.unknown', { defaultValue: 'An unknown error occurred' });

  const message = error.message || error.toString();

  if (message.includes('Network Error') || message.includes('fetch')) {
    return i18n.t('search.errors.network', { defaultValue: 'Unable to connect to the server. Please check your internet connection.' });
  }

  if (message.includes('timeout')) {
    return i18n.t('search.errors.timeout', { defaultValue: 'Search is taking longer than expected. Please try again.' });
  }

  if (message.includes('permission') || message.includes('denied')) {
    return i18n.t('search.errors.permission', { defaultValue: 'Permission denied. Please try again or contact support.' });
  }

  if (message.includes('location') || message.includes('geolocation')) {
    return i18n.t('search.errors.location', { defaultValue: 'Unable to access your location. Please enter your location manually.' });
  }

  if (message.length < 100 && !message.includes('Error:')) {
    return message;
  }

  return i18n.t('search.errors.generic', { defaultValue: 'Something went wrong with your search. Please try again.' });
};

export const getSearchMetrics = (startTime: number, resultCount: number) => {
  const duration = Date.now() - startTime;

  return {
    duration,
    durationFormatted: duration < 1000 ? `${duration}ms` : `${(duration / 1000).toFixed(1)}s`,
    resultCount: resultCount || 0,
    performance: duration < 500 ? 'excellent' : duration < 1000 ? 'good' : duration < 2000 ? 'fair' : 'slow',
  };
};

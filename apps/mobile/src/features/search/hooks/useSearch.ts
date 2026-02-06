import { useCallback, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

import { storage } from '@/lib/storage';

import { searchService } from '../service';
import type { Doctor, DoctorSearchParams, SymptomAnalysisResult, UserLocation } from '../types';
import {
  calculateRelevanceScore,
  debounceSearch,
  formatSearchError,
  generateSearchSuggestions,
  getSearchMetrics,
  validateSearchFilters,
} from '../utils/searchUtils';

const RECENT_SEARCHES_KEY = 'search.recentSearches';

export type RecentSearchEntry = {
  id: number;
  query?: string;
  specialty?: string;
  location?: string;
  resultCount: number;
  timestamp: string;
};

export const useSearch = (initialFilters: DoctorSearchParams = {}) => {
  const { i18n } = useTranslation();
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [filteredDoctors, setFilteredDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentLanguage = String(i18n?.language || 'en').split('-')[0];

  const [filters, setFilters] = useState<DoctorSearchParams>({
    query: '',
    specialty: '',
    location: '',
    minRating: 0,
    maxDistance: null,
    availableToday: false,
    ...initialFilters,
  });

  const [searchSuggestions, setSearchSuggestions] = useState<any[]>([]);
  const [recentSearches, setRecentSearches] = useState<RecentSearchEntry[]>([]);
  const [searchMetrics, setSearchMetrics] = useState<any>(null);
  const [hasSearched, setHasSearched] = useState(false);

  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const [locationLoading, setLocationLoading] = useState(false);
  const [symptomAnalysis, setSymptomAnalysis] = useState<SymptomAnalysisResult | null>(null);
  const [analysisLoading, setAnalysisLoading] = useState(false);

  const searchStartTimeRef = useRef<number | null>(null);

  const saveRecentSearch = useCallback(async (searchFilters: DoctorSearchParams, resultCount: number) => {
    const entry: RecentSearchEntry = {
      id: Date.now(),
      query: searchFilters.query || '',
      specialty: searchFilters.specialty || '',
      location: searchFilters.location || '',
      resultCount,
      timestamp: new Date().toISOString(),
    };

    setRecentSearches((prev) => {
      const updated = [entry, ...prev.filter((s) => s.query !== entry.query)];
      return updated.slice(0, 10);
    });

    try {
      const saved = await storage.getItem(RECENT_SEARCHES_KEY);
      const prev = saved ? (JSON.parse(saved) as RecentSearchEntry[]) : [];
      const updated = [entry, ...prev.filter((s) => s.query !== entry.query)].slice(0, 10);
      await storage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(updated));
    } catch {
    
    }
  }, []);

  const performSearch = useCallback(
    async (searchFilters: DoctorSearchParams = filters) => {
      const validation = validateSearchFilters(searchFilters);
      if (!validation.isValid) {
        setError(validation.errors.join(', '));
        return;
      }

      setLoading(true);
      setError(null);
      searchStartTimeRef.current = Date.now();

      try {
        const results = await searchService.searchDoctors(searchFilters, currentLanguage);

        const scored = results.map((doctor) => ({
          ...doctor,
          relevanceScore: calculateRelevanceScore(doctor, searchFilters),
        }));

        setDoctors(scored);
        setFilteredDoctors(scored);
        setHasSearched(true);

        const start = searchStartTimeRef.current || Date.now();
        setSearchMetrics(getSearchMetrics(start, results.length));

        await saveRecentSearch(searchFilters, results.length);
      } catch (err: any) {
        const msg = formatSearchError(err);
        setError(msg);
      } finally {
        setLoading(false);
      }
    },
    [currentLanguage, filters, saveRecentSearch]
  );

  const debouncedSearch = useRef(
    debounceSearch((searchFilters: DoctorSearchParams) => {
      performSearch(searchFilters);
    }, 350)
  ).current;

  const searchByQuery = useCallback(
    (query: string) => {
      const newFilters = { ...filters, query: query?.trim() || '' };
      setFilters(newFilters);

      if (query?.trim()) {
        debouncedSearch(newFilters);
        setSearchSuggestions(generateSearchSuggestions(query));
      } else {
        setDoctors([]);
        setFilteredDoctors([]);
        setHasSearched(false);
      }
    },
    [debouncedSearch, filters]
  );

  const applyFilters = useCallback(
    (newFilters: Partial<DoctorSearchParams>) => {
      setFilters((prev) => ({ ...prev, ...newFilters }));

      if (doctors.length > 0) {
        const filtered = searchService.filterDoctors(doctors, { ...filters, ...newFilters });
        setFilteredDoctors(filtered);
      }
    },
    [doctors, filters]
  );

  const analyzeSymptoms = useCallback(
    async (symptomQuery: string) => {
      if (!symptomQuery?.trim()) {
        setError(i18n.t('search.ai.errors.symptomsRequired', { defaultValue: 'Please describe your symptoms' }));
        return;
      }

      setAnalysisLoading(true);
      setError(null);

      try {
        const analysis = await searchService.analyzeSymptoms(symptomQuery, userLocation);
        setSymptomAnalysis(analysis);

        if (analysis.doctors && analysis.doctors.length > 0) {
          setDoctors(analysis.doctors);
          setFilteredDoctors(analysis.doctors);
          setHasSearched(true);
        }

        if (analysis.recommendedSpecialty) {
          const nextFilters: DoctorSearchParams = {
            ...filters,
            specialty: analysis.recommendedSpecialty,
          };

          setFilters(nextFilters);

          if (!analysis.doctors || analysis.doctors.length === 0) {
            const results = await searchService.searchDoctors(nextFilters, currentLanguage);
            setDoctors(results);
            setFilteredDoctors(results);
            setHasSearched(true);
          }
        }
      } catch (err: any) {
        setError(formatSearchError(err));
      } finally {
        setAnalysisLoading(false);
      }
    },
    [currentLanguage, filters, i18n, userLocation]
  );

  const getUserLocation = useCallback(async () => {
    setLocationLoading(true);
    setError(null);

    try {
      const location = await searchService.getUserLocation();
      setUserLocation(location);
    } catch (err: any) {
      setError(formatSearchError(err));
    } finally {
      setLocationLoading(false);
    }
  }, []);

  const searchNearby = useCallback(
    async (radius = 50) => {
      if (!userLocation) {
        await getUserLocation();
        return;
      }

      setLoading(true);
      setError(null);

      try {
        const nearbyDoctors = await searchService.getNearbyDoctors(userLocation, radius, currentLanguage);
        setDoctors(nearbyDoctors);
        setFilteredDoctors(nearbyDoctors);
        setHasSearched(true);
      } catch (err: any) {
        setError(formatSearchError(err));
      } finally {
        setLoading(false);
      }
    },
    [currentLanguage, getUserLocation, userLocation]
  );

  const clearSearch = useCallback(() => {
    setDoctors([]);
    setFilteredDoctors([]);
    setFilters({
      query: '',
      specialty: '',
      location: '',
      minRating: 0,
      maxDistance: null,
      availableToday: false,
    });
    setError(null);
    setHasSearched(false);
    setSymptomAnalysis(null);
    setSearchMetrics(null);
    setSearchSuggestions([]);
  }, []);

  const retrySearch = useCallback(() => {
    if (hasSearched) {
      performSearch(filters);
    }
  }, [filters, hasSearched, performSearch]);

  const applyRecentSearch = useCallback(
    (recentSearch: RecentSearchEntry) => {
      const searchFilters: DoctorSearchParams = {
        query: recentSearch.query || '',
        specialty: recentSearch.specialty || '',
        location: recentSearch.location || '',
        minRating: 0,
        maxDistance: null,
        availableToday: false,
      };

      setFilters(searchFilters);
      performSearch(searchFilters);
    },
    [performSearch]
  );

  useEffect(() => {
    let mounted = true;

    const run = async () => {
      try {
        const saved = await storage.getItem(RECENT_SEARCHES_KEY);
        if (!mounted) return;
        if (saved) {
          setRecentSearches(JSON.parse(saved));
        }
      } catch {
      }
    };

    run();

    return () => {
      mounted = false;
    };
  }, []);

  const isSearching = loading || analysisLoading;
  const hasResults = filteredDoctors.length > 0;
  const isEmpty = hasSearched && filteredDoctors.length === 0;
  const canRetry = !!error && hasSearched;

  return {
    doctors: filteredDoctors,
    allDoctors: doctors,
    loading: isSearching,
    error,
    filters,
    hasSearched,
    hasResults,
    isEmpty,
    canRetry,
    searchMetrics,
    userLocation,
    locationLoading,
    symptomAnalysis,
    analysisLoading,
    searchSuggestions,
    recentSearches,
    searchByQuery,
    performSearch,
    analyzeSymptoms,
    searchNearby,
    applyFilters,
    setFilters,
    clearSearch,
    retrySearch,
    getUserLocation,
    applyRecentSearch,
    popularSpecialties: searchService.getPopularSpecialties(),
    searchSuggestionsData: searchService.getSearchSuggestions(),
  };
};

export default useSearch;

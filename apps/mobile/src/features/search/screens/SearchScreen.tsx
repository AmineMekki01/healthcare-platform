import FontAwesome from '@expo/vector-icons/FontAwesome';
import React from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useRouter } from 'expo-router';
import { useTranslation } from 'react-i18next';

import DoctorCard from '../components/DoctorCard';
import SearchMap from '../components/SearchMap';
import type { MapViewportArea } from '../components/SearchMap.types';
import { useSearch } from '../hooks/useSearch';

const isDoctorInViewport = (doctor: any, viewport: MapViewportArea | null) => {
  if (!viewport) return true;
  const lat = Number(doctor.latitude);
  const lng = Number(doctor.longitude);
  if (!Number.isFinite(lat) || !Number.isFinite(lng)) return false;
  return (
    lat <= viewport.north &&
    lat >= viewport.south &&
    lng <= viewport.east &&
    lng >= viewport.west
  );
};

export default function SearchScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const isWeb = Platform.OS === 'web';
  const { width } = useWindowDimensions();
  const {
    doctors,
    doctorMapClusters,
    closestAvailableDoctor,
    loading,
    error,
    filters,
    setFilters,
    performSearch,
    clearSearch,
    hasSearched,
    symptomAnalysis,
    analysisLoading,
    analyzeSymptoms,
    getUserLocation,
    locationLoading,
    userLocation,
  } = useSearch();

  const [symptomQuery, setSymptomQuery] = React.useState('');
  const [mobileViewMode, setMobileViewMode] = React.useState<'list' | 'map'>('list');
  const [shouldMapFitBounds, setShouldMapFitBounds] = React.useState(true);
  const [mapViewport, setMapViewport] = React.useState<MapViewportArea | null>(null);
  const [webShowMap, setWebShowMap] = React.useState(false);

  const maxContentWidth = 1100;
  const sidebarWidth = 320;
  const sidebarGap = 20;
  const showSidebar = isWeb && width >= 800;
  const outerMaxWidth = showSidebar ? maxContentWidth + sidebarGap + sidebarWidth : maxContentWidth;
  const showWebTwoColumnLayout = isWeb && width >= 1220 && webShowMap;
  const showMapSection = isWeb ? webShowMap : mobileViewMode === 'map';
  const showListSection = isWeb || mobileViewMode === 'list';

  const displayedDoctors = React.useMemo(() => {
    return doctors.filter((d: any) => isDoctorInViewport(d, mapViewport));
  }, [doctors, mapViewport]);

  const handleRefreshMapArea = React.useCallback(
    (viewport: MapViewportArea) => {
      setShouldMapFitBounds(false);
      const next = {
        ...filters,
        latitude: viewport.centerLatitude,
        longitude: viewport.centerLongitude,
        maxDistance: Math.max(1, Math.round(viewport.radiusKm)),
      };

      setFilters(next);
      performSearch(next);
    },
    [filters, performSearch, setFilters]
  );

  const handleViewDoctorProfile = React.useCallback(
    (doctor: any) => {
      const doctorId = doctor?.doctorId || doctor?.userId || doctor?.id;
      if (!doctorId) return;
      router.push({
        pathname: '/(tabs)/doctor-profile/[doctorId]',
        params: { doctorId: String(doctorId) },
      });
    },
    [router]
  );

  const symptomAnalysisPanel = (
    <View className="overflow-hidden rounded-2xl border border-hc-border bg-white mt-6">
      <View className="bg-hc-surface px-4 py-3">
        <Text className="text-base font-extrabold text-hc-text">{t('search.ai.title')}</Text>
        <Text className="mt-1 text-sm font-semibold text-hc-muted">{t('search.ai.subtitle')}</Text>
      </View>

      <View className="p-4">
        <Text className="text-xs font-bold text-hc-muted">{t('search.ai.fields.symptoms')}</Text>
        <TextInput
          value={symptomQuery}
          onChangeText={setSymptomQuery}
          placeholder={t('search.ai.placeholders.symptoms')}
          multiline
          className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
          style={{ minHeight: 96, textAlignVertical: 'top' }}
        />

        <View className="mt-4 flex-row gap-3">
          <Pressable
            onPress={() => {
              setShouldMapFitBounds(true);
              analyzeSymptoms(symptomQuery);
            }}
            className={
              analysisLoading
                ? 'flex-1 items-center justify-center rounded-xl bg-hc-primarySoft px-4 py-4'
                : 'flex-1 items-center justify-center rounded-xl bg-hc-primary px-4 py-4'
            }
            disabled={analysisLoading || !symptomQuery.trim()}
          >
            <Text className="text-base font-extrabold text-white">
              {analysisLoading ? t('search.ai.buttons.analyzing') : t('search.ai.buttons.analyze')}
            </Text>
          </Pressable>
        </View>

        {symptomAnalysis ? (
          <View className="mt-4 rounded-2xl border border-hc-border bg-hc-surface px-4 py-4">
            {symptomAnalysis.recommendedSpecialty ? (
              <View className="flex-row items-center justify-between">
                <Text className="text-sm font-extrabold text-hc-text">{t('search.ai.recommended')}</Text>
                <View className="rounded-full bg-hc-primarySoft px-3 py-1">
                  <Text className="text-xs font-bold text-white">{symptomAnalysis.recommendedSpecialty}</Text>
                </View>
              </View>
            ) : null}

            {symptomAnalysis.analysis ? (
              <Text className="mt-3 text-sm font-semibold text-hc-muted">{symptomAnalysis.analysis}</Text>
            ) : null}

            {symptomAnalysis.recommendedSpecialty ? (
              <Pressable
                className="mt-4 rounded-xl bg-hc-primary px-4 py-3"
                onPress={() => {
                  setShouldMapFitBounds(true);
                  const next = { ...filters, specialty: symptomAnalysis.recommendedSpecialty };
                  setFilters(next);
                  performSearch(next);
                }}
              >
                <Text className="text-center text-sm font-extrabold text-white">{t('search.ai.buttons.searchSpecialty')}</Text>
              </Pressable>
            ) : null}
          </View>
        ) : null}
      </View>
    </View>
  );

  const resultsPanel = (
    <View className="mt-6">
      {loading || analysisLoading ? (
        <View className="mt-2 rounded-2xl border border-hc-border bg-white px-4 py-6">
          <ActivityIndicator />
          <Text className="mt-3 text-center font-semibold text-hc-muted">{t('search.results.loading')}</Text>
        </View>
      ) : null}

      {hasSearched ? (
        <View className="mt-1 flex-row items-center justify-between">
          <View>
            <Text className="text-sm font-extrabold text-hc-text">{t('search.results.title')}</Text>
            <Text className="mt-1 text-xs font-semibold text-hc-muted">{t('search.results.count', { count: displayedDoctors.length })}</Text>
          </View>
          
          {isWeb ? (
            <Pressable
              onPress={() => setWebShowMap((prev) => !prev)}
              className={`flex-row items-center gap-2 rounded-xl border border-hc-border px-4 py-2.5 ${
                webShowMap ? 'bg-[#312E81] border-[#312E81]' : 'bg-white'
              }`}
            >
              <FontAwesome name="map-marker" size={14} color={webShowMap ? '#FFFFFF' : '#4F46E5'} />
              <Text className={`text-xs font-extrabold ${webShowMap ? 'text-white' : 'text-hc-text'}`}>
                {webShowMap 
                  ? t('search.view.hideMap', { defaultValue: 'Hide map' }) 
                  : t('search.view.showMap', { defaultValue: 'Show map' })
                }
              </Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {!loading && hasSearched && displayedDoctors.length === 0 ? (
        <View className="mt-4 rounded-2xl border border-hc-border bg-white px-4 py-6">
          <Text className="text-center font-semibold text-hc-muted">{t('search.results.empty')}</Text>
        </View>
      ) : null}

      <View className={isWeb ? 'flex flex-row justify-center flex-wrap mt-4 gap-4' : 'mt-4 gap-4'}>
        {displayedDoctors.map((d: any) => (
          <DoctorCard key={String(d.doctorId || d.id)} doctor={d} />
        ))}
      </View>
    </View>
  );

  return (
    <View className="flex-1 bg-hc-bg">
      <ScrollView className="flex-1" contentContainerStyle={{ paddingBottom: 28 }}>
        <View style={{ width: '100%', maxWidth: outerMaxWidth, alignSelf: 'center' }} className={isWeb ? 'px-5 pt-10' : 'px-5 pt-10'}>
          <View style={{ flexDirection: showSidebar ? 'row' : 'column', alignItems: 'flex-start' }}>
            <View style={{ flex: 1, minWidth: isWeb ? 0 : '100%' }}>
              <View className="flex-row items-center justify-between">
                <View className="flex-1 min-w-0">
                  <Text className="text-2xl font-extrabold text-hc-text">{t('tabs.search')}</Text>
                  <Text className="mt-2 text-base text-hc-muted">{t('search.subtitle')}</Text>
                </View>
                <View className="h-10 w-10 items-center justify-center rounded-xl bg-hc-surface">
                  <FontAwesome name="search" size={18} color="#312E81" />
                </View>
              </View>

              {error ? (
                <View className="mt-5 rounded-2xl border border-hc-border bg-hc-errorBg px-4 py-3">
                  <Text className="font-semibold text-hc-error">{error}</Text>
                </View>
              ) : null}

              <View className="mt-6 overflow-hidden rounded-2xl border border-hc-border bg-white">
                <View className="bg-hc-surface px-4 py-3">
                  <View className="flex-row items-start justify-between gap-3">
                    <View className="flex-1 min-w-0">
                      <Text className="text-base font-extrabold text-hc-text">{t('search.findDoctor.title')}</Text>
                      <Text className="mt-1 text-sm font-semibold text-hc-muted">{t('search.findDoctor.subtitle')}</Text>
                    </View>

                    <Pressable
                      onPress={() => getUserLocation()}
                      className="items-center justify-center rounded-xl border border-hc-border bg-white px-3 py-3"
                      disabled={locationLoading}
                      style={{ alignSelf: 'flex-start', maxWidth: 180 }}
                    >
                      <Text className="text-sm font-extrabold text-hc-text" numberOfLines={1}>
                        {locationLoading ? t('search.ai.buttons.locating') : t('search.ai.buttons.useLocation')}
                      </Text>
                    </Pressable>
                  </View>

                  {userLocation ? (
                    <View className="mt-3 rounded-xl bg-hc-infoBg px-4 py-3">
                      <Text className="text-sm font-semibold text-hc-text">{t('search.ai.locationEnabled.title')}</Text>
                      <Text className="mt-1 text-sm font-semibold text-hc-muted">
                        {t('search.ai.locationEnabled.coords', {
                          lat: userLocation.latitude.toFixed(3),
                          lng: userLocation.longitude.toFixed(3),
                        })}
                      </Text>
                    </View>
                  ) : null}
                </View>
                <View className="p-4">
                  <Text className="text-xs font-bold text-hc-muted">{t('search.findDoctor.fields.query')}</Text>
                  <TextInput
                    value={filters.query || ''}
                    onChangeText={(v) => setFilters((prev: any) => ({ ...prev, query: v }))}
                    placeholder={t('search.findDoctor.placeholders.query')}
                    className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                  />

                  <Text className="mt-4 text-xs font-bold text-hc-muted">{t('search.findDoctor.fields.specialty')}</Text>
                  <TextInput
                    value={filters.specialty || ''}
                    onChangeText={(v) => setFilters((prev: any) => ({ ...prev, specialty: v }))}
                    placeholder={t('search.findDoctor.placeholders.specialty')}
                    className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                  />

                  <Text className="mt-4 text-xs font-bold text-hc-muted">{t('search.findDoctor.fields.location')}</Text>
                  <TextInput
                    value={filters.location || ''}
                    onChangeText={(v) => setFilters((prev: any) => ({ ...prev, location: v }))}
                    placeholder={t('search.findDoctor.placeholders.location')}
                    className="mt-2 rounded-xl border border-hc-border bg-hc-bg px-4 py-3 text-base text-hc-text"
                  />

                  <View className="mt-4 flex-row gap-3">
                    <Pressable
                      onPress={() => {
                        setShouldMapFitBounds(true);
                        performSearch();
                      }}
                      className={
                        loading
                          ? 'flex-1 items-center justify-center rounded-xl bg-hc-primarySoft px-4 py-4'
                          : 'flex-1 items-center justify-center rounded-xl bg-hc-primary px-4 py-4'
                      }
                      disabled={loading}
                    >
                      <Text className="text-base font-extrabold text-white" numberOfLines={1}>
                        {loading ? t('search.findDoctor.buttons.searching') : t('search.findDoctor.buttons.search')}
                      </Text>
                    </Pressable>
                    
                    <Pressable
                      onPress={() => {
                        setShouldMapFitBounds(true);
                        clearSearch();
                        setSymptomQuery('');
                      }}
                      className="flex-1 items-center justify-center rounded-xl border border-hc-border bg-white px-4 py-4"
                    >
                      <Text className="text-base font-extrabold text-hc-text" numberOfLines={1}>
                        {t('search.findDoctor.buttons.clear')}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              </View>

              {symptomAnalysisPanel}

              {!isWeb ? (
                <View className="mt-5 overflow-hidden rounded-2xl border border-hc-border bg-white p-1">
                  <View className="flex-row rounded-xl bg-hc-surface p-1">
                    <Pressable
                      onPress={() => setMobileViewMode('list')}
                      className={mobileViewMode === 'list' ? 'flex-1 rounded-lg bg-[#312E81] px-4 py-3' : 'flex-1 rounded-lg bg-transparent px-4 py-3'}
                    >
                      <Text className={mobileViewMode === 'list' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-hc-muted'}>
                        {t('search.view.list', { defaultValue: 'List' })}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => setMobileViewMode('map')}
                      className={mobileViewMode === 'map' ? 'flex-1 rounded-lg bg-[#312E81] px-4 py-3' : 'flex-1 rounded-lg bg-transparent px-4 py-3'}
                    >
                      <Text className={mobileViewMode === 'map' ? 'text-center font-extrabold text-white' : 'text-center font-bold text-hc-muted'}>
                        {t('search.view.map', { defaultValue: 'Map' })}
                      </Text>
                    </Pressable>
                  </View>
                </View>
              ) : null}

              {showListSection || showMapSection ? (
                showWebTwoColumnLayout ? (
                  <View className="mt-5 flex-row items-start gap-5">
                    <View className="min-w-0 flex-[0.95]">
                      <SearchMap
                        clusters={doctorMapClusters}
                        userLocation={userLocation}
                        closestAvailableDoctor={closestAvailableDoctor}
                        onRefreshArea={handleRefreshMapArea}
                        onViewProfile={handleViewDoctorProfile}
                        shouldFitBounds={shouldMapFitBounds}
                        onViewportChange={setMapViewport}
                      />
                    </View>
                    <View className="min-w-0 flex-[1.05]">{resultsPanel}</View>
                  </View>
                ) : (
                  <>
                    {showMapSection ? (
                      <View className="mt-5">
                        <SearchMap
                          clusters={doctorMapClusters}
                          userLocation={userLocation}
                          closestAvailableDoctor={closestAvailableDoctor}
                          onRefreshArea={handleRefreshMapArea}
                          onViewProfile={handleViewDoctorProfile}
                          shouldFitBounds={shouldMapFitBounds}
                          onViewportChange={setMapViewport}
                        />
                      </View>
                    ) : null}
                    {showListSection ? resultsPanel : null}
                  </>
                )
              ) : null}
            </View>

            {showSidebar ? (
              <View style={{ width: sidebarWidth, marginLeft: sidebarGap }}>
                <View className="rounded-2xl border border-hc-border bg-white p-4">
                  <Text className="text-sm font-extrabold text-hc-text">{t('search.ads.title')}</Text>
                  <View className="mt-3 rounded-2xl bg-hc-bg border border-hc-border px-4 py-4">
                    <Text className="text-xs font-semibold text-hc-muted">{t('search.ads.sponsored')}</Text>
                    <Text className="mt-1 text-sm font-extrabold text-hc-text">{t('search.ads.card1.title')}</Text>
                    <Text className="mt-1 text-xs font-semibold text-hc-muted">{t('search.ads.card1.subtitle')}</Text>
                  </View>
                  <View className="mt-3 rounded-2xl bg-hc-bg border border-hc-border px-4 py-4">
                    <Text className="text-xs font-semibold text-hc-muted">{t('search.ads.sponsored')}</Text>
                    <Text className="mt-1 text-sm font-extrabold text-hc-text">{t('search.ads.card2.title')}</Text>
                    <Text className="mt-1 text-xs font-semibold text-hc-muted">{t('search.ads.card2.subtitle')}</Text>
                  </View>
                </View>
              </View>
            ) : null}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

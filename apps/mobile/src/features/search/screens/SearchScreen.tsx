import FontAwesome from '@expo/vector-icons/FontAwesome';
import React from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, Text, TextInput, View, useWindowDimensions } from 'react-native';
import { useTranslation } from 'react-i18next';

import DoctorCard from '../components/DoctorCard';
import { useSearch } from '../hooks/useSearch';

export default function SearchScreen() {
  const { t } = useTranslation();
  const isWeb = Platform.OS === 'web';
  const { width } = useWindowDimensions();
  const {
    doctors,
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

  const maxContentWidth = 1100;
  const sidebarWidth = 320;
  const sidebarGap = 20;
  const showSidebar = isWeb && width >= 800;
  const outerMaxWidth = showSidebar ? maxContentWidth + sidebarGap + sidebarWidth : maxContentWidth;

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
                      onPress={() => performSearch()}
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

              <View className="mt-5 overflow-hidden rounded-2xl border border-hc-border bg-white">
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
                      onPress={() => analyzeSymptoms(symptomQuery)}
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

              <View className="mt-6">
                {loading || analysisLoading ? (
                  <View className="mt-2 rounded-2xl border border-hc-border bg-white px-4 py-6">
                    <ActivityIndicator />
                    <Text className="mt-3 text-center font-semibold text-hc-muted">{t('search.results.loading')}</Text>
                  </View>
                ) : null}

                {hasSearched ? (
                  <View className="mt-1 flex-row items-center justify-between">
                    <Text className="text-sm font-extrabold text-hc-text">{t('search.results.title')}</Text>
                    <Text className="text-sm font-semibold text-hc-muted">{t('search.results.count', { count: doctors.length })}</Text>
                  </View>
                ) : null}

                {!loading && hasSearched && doctors.length === 0 ? (
                  <View className="mt-4 rounded-2xl border border-hc-border bg-white px-4 py-6">
                    <Text className="text-center font-semibold text-hc-muted">{t('search.results.empty')}</Text>
                  </View>
                ) : null}

                <View className={isWeb ? 'flex flex-row justify-center flex-wrap mt-4 gap-4' : 'mt-4 gap-4'}>
                  {doctors.map((d: any) => (
                    <DoctorCard key={String(d.doctorId || d.id)} doctor={d} />
                  ))}
                </View>
              </View>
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

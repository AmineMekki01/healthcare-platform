import React from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import MapView, { Circle, Marker, UrlTile } from 'react-native-maps';
import { useTranslation } from 'react-i18next';

import type { MapViewportArea, SearchMapProps } from './SearchMap.types';

const DEFAULT_REGION = {
  latitude: 33.5731,
  longitude: -7.5898,
  latitudeDelta: 0.35,
  longitudeDelta: 0.35,
};

const getClusterCenter = (clusters: SearchMapProps['clusters']) => {
  const coords = clusters.filter((cluster) => Number.isFinite(cluster.latitude) && Number.isFinite(cluster.longitude));
  if (coords.length === 0) return DEFAULT_REGION;

  const latitudes = coords.map((cluster) => cluster.latitude);
  const longitudes = coords.map((cluster) => cluster.longitude);
  const minLat = Math.min(...latitudes);
  const maxLat = Math.max(...latitudes);
  const minLng = Math.min(...longitudes);
  const maxLng = Math.max(...longitudes);
  const latitude = (minLat + maxLat) / 2;
  const longitude = (minLng + maxLng) / 2;
  const latitudeDelta = Math.max(maxLat - minLat, 0.18) * 1.35;
  const longitudeDelta = Math.max(maxLng - minLng, 0.18) * 1.35;

  return { latitude, longitude, latitudeDelta, longitudeDelta };
};

const buildViewportAreaFromRegion = (region: {
  latitude: number;
  longitude: number;
  latitudeDelta: number;
  longitudeDelta: number;
}): MapViewportArea => {
  const north = region.latitude + region.latitudeDelta / 2;
  const south = region.latitude - region.latitudeDelta / 2;
  const east = region.longitude + region.longitudeDelta / 2;
  const west = region.longitude - region.longitudeDelta / 2;

  const latRadiusKm = (region.latitudeDelta / 2) * 111.32;
  const lonRadiusKm = (region.longitudeDelta / 2) * 111.32 * Math.max(Math.cos((region.latitude * Math.PI) / 180), 0.2);

  return {
    north,
    south,
    east,
    west,
    centerLatitude: region.latitude,
    centerLongitude: region.longitude,
    radiusKm: Math.max(latRadiusKm, lonRadiusKm, 1),
  };
};

const isClusterVisible = (cluster: SearchMapProps['clusters'][number], viewport: MapViewportArea | null) => {
  if (!viewport) return true;
  return (
    cluster.latitude <= viewport.north &&
    cluster.latitude >= viewport.south &&
    cluster.longitude <= viewport.east &&
    cluster.longitude >= viewport.west
  );
};

export default function SearchMap({
  clusters,
  userLocation,
  closestAvailableDoctor,
  onRefreshArea,
  onViewProfile,
  shouldFitBounds = true,
  onViewportChange,
}: SearchMapProps) {
  const { t } = useTranslation();
  const mapRef = React.useRef<MapView | null>(null);
  const [selectedClusterId, setSelectedClusterId] = React.useState<string | null>(clusters[0]?.id || null);
  const [viewport, setViewport] = React.useState<MapViewportArea | null>(null);
  const [viewportDirty, setViewportDirty] = React.useState(false);

  React.useEffect(() => {
    setSelectedClusterId(clusters[0]?.id || null);
  }, [clusters]);

  React.useEffect(() => {
    onViewportChange?.(viewport);
  }, [viewport, onViewportChange]);

  const selectedCluster = clusters.find((cluster) => cluster.id === selectedClusterId) || clusters[0] || null;
  const selectedDoctor = selectedCluster?.doctors[0] || null;

  React.useEffect(() => {
    if (!shouldFitBounds) return;
    const points = clusters
      .filter((cluster) => Number.isFinite(cluster.latitude) && Number.isFinite(cluster.longitude))
      .map((cluster) => ({ latitude: cluster.latitude, longitude: cluster.longitude }));

    if (userLocation && Number.isFinite(userLocation.latitude) && Number.isFinite(userLocation.longitude)) {
      points.push({ latitude: userLocation.latitude, longitude: userLocation.longitude });
    }

    if (!mapRef.current || points.length === 0) return;

    const timer = setTimeout(() => {
      try {
        if (points.length === 1) {
          mapRef.current?.animateToRegion({
            latitude: points[0].latitude,
            longitude: points[0].longitude,
            latitudeDelta: 0.12,
            longitudeDelta: 0.12,
          });
        } else {
          mapRef.current?.fitToCoordinates(points, {
            edgePadding: { top: 80, right: 80, bottom: 80, left: 80 },
            animated: true,
          });
        }
      } catch {
        mapRef.current?.animateToRegion(getClusterCenter(clusters));
      }
    }, 150);

    return () => clearTimeout(timer);
  }, [clusters, userLocation, shouldFitBounds]);

  const defaultRegion = React.useMemo(() => {
    if (userLocation && Number.isFinite(userLocation.latitude) && Number.isFinite(userLocation.longitude)) {
      return {
        latitude: userLocation.latitude,
        longitude: userLocation.longitude,
        latitudeDelta: 0.12,
        longitudeDelta: 0.12,
      };
    }

    return getClusterCenter(clusters);
  }, [clusters, userLocation]);

  const visibleClusters = clusters.filter((cluster) => isClusterVisible(cluster, viewport));

  const handleRefreshVisibleArea = () => {
    if (!viewport) return;
    setSelectedClusterId((prev) => (prev && visibleClusters.some((cluster) => cluster.id === prev) ? prev : visibleClusters[0]?.id || clusters[0]?.id || null));
    setViewportDirty(false);
    onRefreshArea?.(viewport);
  };

  return (
    <View className="overflow-hidden rounded-2xl border border-hc-border bg-white">
      <View className="bg-hc-surface px-4 py-3">
        <Text className="text-base font-extrabold text-hc-text">{t('search.map.title', { defaultValue: 'Doctors on map' })}</Text>
        <Text className="mt-1 text-sm font-semibold text-hc-muted">
          {t('search.map.subtitle', { defaultValue: 'OpenStreetMap view with doctor markers and your location.' })}
        </Text>
      </View>

      <View style={{ height: 430, position: 'relative' }}>
        <MapView
          ref={(ref) => {
            mapRef.current = ref;
          }}
          style={{ flex: 1 }}
          initialRegion={defaultRegion}
          showsUserLocation
          showsMyLocationButton
          showsCompass
          showsScale
          zoomEnabled
          scrollEnabled
          pitchEnabled
          rotateEnabled
          mapType="standard"
          onRegionChangeComplete={(region) => {
            const nextViewport = buildViewportAreaFromRegion(region);
            setViewport(nextViewport);
            setViewportDirty(true);
          }}
        >
          <UrlTile urlTemplate="https://tile.openstreetmap.org/{z}/{x}/{y}.png" maximumZ={19} flipY={false} />

          {userLocation ? (
            <Circle
              center={{ latitude: userLocation.latitude, longitude: userLocation.longitude }}
              radius={Math.max(userLocation.accuracy || 100, 120)}
              strokeColor="rgba(59, 130, 246, 0.45)"
              fillColor="rgba(59, 130, 246, 0.16)"
            />
          ) : null}

          {visibleClusters.map((cluster) => {
            const doctor = cluster.doctors[0];
            const isActive = selectedCluster?.id === cluster.id;
            return (
              <Marker
                key={cluster.id}
                coordinate={{ latitude: cluster.latitude, longitude: cluster.longitude }}
                onPress={() => setSelectedClusterId(cluster.id)}
                title={doctor?.firstName && doctor?.lastName ? `${doctor.firstName} ${doctor.lastName}` : t('search.doctorCard.doctorFallback', { defaultValue: 'Doctor' })}
                description={String(doctor?.specialty || doctor?.specialtyCode || '')}
                pinColor={isActive ? '#312E81' : '#4F46E5'}
              >
                <View
                  style={{
                    minWidth: 30,
                    height: 30,
                    borderRadius: 999,
                    backgroundColor: isActive ? '#312E81' : '#FFFFFF',
                    borderWidth: 2,
                    borderColor: isActive ? '#312E81' : '#4F46E5',
                    alignItems: 'center',
                    justifyContent: 'center',
                    paddingHorizontal: 6,
                  }}
                >
                  <Text style={{ color: isActive ? '#FFFFFF' : '#312E81', fontWeight: '800', fontSize: 12 }}>{cluster.doctors.length}</Text>
                </View>
              </Marker>
            );
          })}
        </MapView>

        <View style={{ position: 'absolute', top: 12, right: 12, zIndex: 20 }}>
          <Pressable
            onPress={handleRefreshVisibleArea}
            disabled={!viewport}
            className="rounded-full px-4 py-3"
            style={{
              backgroundColor: viewport ? '#4F46E5' : '#E5E7EB',
              shadowColor: '#000',
              shadowOffset: { width: 0, height: 1 },
              shadowOpacity: viewport ? 0.15 : 0,
              shadowRadius: 2,
              elevation: viewport ? 2 : 0,
            }}
          >
            <Text className="text-xs font-extrabold text-white">
              {viewportDirty
                ? t('search.map.refreshVisibleArea', { defaultValue: 'Search this area' })
                : t('search.map.refreshAreaReady', { defaultValue: 'Visible area ready' })}
            </Text>
          </Pressable>
        </View>
      </View>

      <View className="border-t border-hc-border bg-white px-4 py-4">
        <Text className="text-xs font-bold uppercase tracking-wide text-hc-muted">{t('search.map.quickInfo', { defaultValue: 'Quick info' })}</Text>
        {selectedCluster ? (
          <>
            <Text className="mt-1 text-base font-extrabold text-hc-text">
              {`${selectedCluster.doctors[0]?.firstName || ''} ${selectedCluster.doctors[0]?.lastName || ''}`.trim() ||
                t('search.doctorCard.doctorFallback', { defaultValue: 'Doctor' })}
            </Text>
            <Text className="mt-1 text-sm font-semibold text-hc-muted">
              {String(selectedCluster.doctors[0]?.localizedSpecialty || selectedCluster.doctors[0]?.specialty || selectedCluster.doctors[0]?.specialtyCode || '—')}
            </Text>
            <Text className="mt-1 text-sm font-semibold text-hc-muted">
              {selectedCluster.doctors[0]?.nextAvailableSlotStart
                ? t('search.map.closestAppointment', {
                    defaultValue: 'Closest appointment: {{slot}}',
                    slot: new Date(selectedCluster.doctors[0].nextAvailableSlotStart as any).toLocaleString(),
                  })
                : t('search.map.closestAppointmentMissing', { defaultValue: 'Closest appointment: not available yet' })}
            </Text>
            <Text className="mt-1 text-xs font-semibold text-hc-muted">
              {t('search.map.coordinates', {
                defaultValue: 'Coordinates: {{lat}}, {{lng}}',
                lat: selectedCluster.latitude.toFixed(3),
                lng: selectedCluster.longitude.toFixed(3),
              })}
            </Text>
            {selectedDoctor ? (
              <Pressable onPress={() => onViewProfile?.(selectedDoctor)} className="mt-4 rounded-xl bg-hc-primary px-4 py-3">
                <Text className="text-center text-sm font-extrabold text-white">
                  {t('search.map.viewProfile', { defaultValue: 'View profile' })}
                </Text>
              </Pressable>
            ) : null}
          </>
        ) : (
          <Text className="mt-1 text-sm font-semibold text-hc-muted">
            {t('search.map.noSelection', { defaultValue: 'Select a marker to preview the doctor' })}
          </Text>
        )}

        <View className="mt-3 rounded-xl bg-hc-infoBg px-3 py-3">
          <Text className="text-xs font-semibold text-hc-text">
            {t('search.map.osmNote', { defaultValue: 'Map data is powered by OpenStreetMap tiles.' })}
          </Text>
          <Text className="mt-1 text-xs font-semibold text-hc-muted">
            {t('search.map.visibleCount', {
              defaultValue: '{{visible}} of {{total}} doctors visible in this area',
              visible: visibleClusters.length,
              total: clusters.length,
            })}
          </Text>
          {viewport ? (
            <Text className="mt-1 text-xs font-semibold text-hc-muted">
              {t('search.map.viewportInfo', {
                defaultValue: 'Visible area radius: {{radius}} km',
                radius: viewport.radiusKm.toFixed(1),
              })}
            </Text>
          ) : null}
          {closestAvailableDoctor ? (
            <Text className="mt-1 text-xs font-semibold text-hc-muted">
              {t('search.map.closestDoctor', {
                defaultValue: 'Closest available doctor: {{name}}',
                name: `${closestAvailableDoctor.firstName || ''} ${closestAvailableDoctor.lastName || ''}`.trim() ||
                  t('search.doctorCard.doctorFallback', { defaultValue: 'Doctor' }),
              })}
            </Text>
          ) : null}
        </View>
      </View>
    </View>
  );
}

import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { CircleMarker, MapContainer, Marker, Popup, TileLayer, useMap, useMapEvents } from 'react-leaflet';
import { Link } from 'expo-router';
import L from 'leaflet';
import { useTranslation } from 'react-i18next';

import type { MapViewportArea, SearchMapProps } from './SearchMap.types';
// @ts-ignore
import doctorMarkerIcon from '../../../../assets/images/doctor-marker-icon.png';

const DEFAULT_CENTER: [number, number] = [33.5731, -7.5898];

const normalizeAssetUri = (asset: unknown): string => {
  if (!asset) return '';
  if (typeof asset === 'string') return asset;

  if (typeof asset === 'object') {
    const maybeAsset = asset as { uri?: unknown; default?: unknown; src?: unknown };
    if (typeof maybeAsset.uri === 'string') return maybeAsset.uri;
    if (typeof maybeAsset.default === 'string') return maybeAsset.default;
    if (typeof maybeAsset.src === 'string') return maybeAsset.src;
  }

  return '';
};

const DOCTOR_MARKER_ICON_URI = normalizeAssetUri(doctorMarkerIcon);

const buildViewportArea = (map: any): MapViewportArea => {
  const bounds = map.getBounds();
  const center = map.getCenter();
  const north = bounds.getNorth();
  const south = bounds.getSouth();
  const east = bounds.getEast();
  const west = bounds.getWest();

  const latRadiusKm = (Math.abs(north - south) / 2) * 111.32;
  const lonRadiusKm = (Math.abs(east - west) / 2) * 111.32 * Math.max(Math.cos((center.lat * Math.PI) / 180), 0.2);

  return {
    north,
    south,
    east,
    west,
    centerLatitude: center.lat,
    centerLongitude: center.lng,
    radiusKm: Math.max(latRadiusKm, lonRadiusKm, 1),
  };
};

const getBounds = (clusters: SearchMapProps['clusters'], userLocation: SearchMapProps['userLocation']) => {
  const points = clusters
    .filter((cluster) => Number.isFinite(cluster.latitude) && Number.isFinite(cluster.longitude))
    .map((cluster) => [cluster.latitude, cluster.longitude] as [number, number]);

  if (userLocation && Number.isFinite(userLocation.latitude) && Number.isFinite(userLocation.longitude)) {
    points.push([userLocation.latitude, userLocation.longitude]);
  }

  return points;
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

const FitToBounds = ({ clusters, userLocation, shouldFitBounds = true }: Pick<SearchMapProps, 'clusters' | 'userLocation' | 'shouldFitBounds'>) => {
  const map = useMap();

  React.useEffect(() => {
    if (!shouldFitBounds) return;
    const points = getBounds(clusters, userLocation);
    if (points.length === 0) return;

    if (points.length === 1) {
      map.setView(points[0], 12, { animate: true });
      return;
    }

    map.fitBounds(points as any, { padding: [40, 40] });
  }, [clusters, map, userLocation, shouldFitBounds]);

  return null;
};

const ViewportListener = ({
  onViewportChange,
  onDirtyChange,
}: {
  onViewportChange: (viewport: MapViewportArea) => void;
  onDirtyChange: (dirty: boolean) => void;
}) => {
  const map = useMapEvents({
    moveend: () => {
      onViewportChange(buildViewportArea(map));
      onDirtyChange(true);
    },
    zoomend: () => {
      onViewportChange(buildViewportArea(map));
      onDirtyChange(true);
    },
  });

  React.useEffect(() => {
    onViewportChange(buildViewportArea(map));
  }, [map, onViewportChange]);

  return null;
};

const makeClusterIcon = (count: number, active: boolean) =>
  L.divIcon({
    className: 'doctor-map-marker',
    html: `
      <div style="
        min-width:34px;
        height:34px;
        border-radius:999px;
        border:2px solid ${active ? '#312E81' : '#4F46E5'};
        background:${active ? '#312E81' : '#fff'};
        color:${active ? '#fff' : '#312E81'};
        display:flex;
        align-items:center;
        justify-content:center;
        box-shadow:0 8px 18px rgba(15, 23, 42, 0.16);
        font-weight:800;
        font-size:12px;
      ">${count}</div>
    `,
    iconSize: [34, 34],
    iconAnchor: [17, 17],
  });

const makeDoctorIcon = (active: boolean) =>
  L.icon({
    iconUrl: DOCTOR_MARKER_ICON_URI || 'data:image/svg+xml;charset=UTF-8,%3Csvg xmlns="http://www.w3.org/2000/svg" width="38" height="38" viewBox="0 0 38 38"%3E%3Ccircle cx="19" cy="19" r="18" fill="%23312E81"/%3E%3Ccircle cx="19" cy="19" r="12" fill="white"/%3E%3Cpath d="M19 9c-4.4 0-8 3.6-8 8 0 5.9 8 12 8 12s8-6.1 8-12c0-4.4-3.6-8-8-8zm0 11.2c-1.8 0-3.2-1.4-3.2-3.2s1.4-3.2 3.2-3.2 3.2 1.4 3.2 3.2-1.4 3.2-3.2 3.2z" fill="%23312E81"/%3E%3C/svg%3E',
    iconSize: active ? [38, 38] : [32, 32],
    iconAnchor: active ? [19, 38] : [16, 32],
    popupAnchor: [0, -32],
  });

export default function SearchMap({
  clusters,
  userLocation,
  closestAvailableDoctor,
  onRefreshArea,
  shouldFitBounds = true,
  onViewportChange,
}: SearchMapProps) {
  const { t } = useTranslation();
  const [selectedClusterId, setSelectedClusterId] = React.useState<string | null>(clusters[0]?.id || null);
  const [viewport, setViewport] = React.useState<MapViewportArea | null>(null);
  const [viewportDirty, setViewportDirty] = React.useState(false);

  React.useEffect(() => {
    if (typeof document !== 'undefined') {
      const id = 'leaflet-cdn-css';
      if (!document.getElementById(id)) {
        const link = document.createElement('link');
        link.id = id;
        link.rel = 'stylesheet';
        link.href = 'https://unpkg.com/leaflet@1.9.4/dist/leaflet.css';
        document.head.appendChild(link);
      }
    }
  }, []);

  React.useEffect(() => {
    setSelectedClusterId(clusters[0]?.id || null);
  }, [clusters]);

  React.useEffect(() => {
    onViewportChange?.(viewport);
  }, [viewport, onViewportChange]);

  const selectedCluster = clusters.find((cluster) => cluster.id === selectedClusterId) || clusters[0] || null;
  const selectedDoctor = selectedCluster?.doctors[0] || null;
  const selectedDoctorId = selectedDoctor?.doctorId || selectedDoctor?.userId || selectedDoctor?.id;
  const points = getBounds(clusters, userLocation);
  const center = points.length > 0 ? points[0] : DEFAULT_CENTER;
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
        <MapContainer center={center} zoom={11} style={{ height: '100%', width: '100%' }} scrollWheelZoom dragging>
          <TileLayer
            attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
            url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          />
          <FitToBounds clusters={clusters} userLocation={userLocation} shouldFitBounds={shouldFitBounds} />
          <ViewportListener onViewportChange={setViewport} onDirtyChange={setViewportDirty} />

          {userLocation ? (
            <CircleMarker center={[userLocation.latitude, userLocation.longitude]} radius={10} pathOptions={{ color: '#3B82F6', fillColor: '#3B82F6', fillOpacity: 0.2 }}>
              <Popup>
                <div style={{ fontWeight: 700 }}>{t('search.ai.locationEnabled.title', { defaultValue: 'Your location' })}</div>
                <div>{userLocation.latitude.toFixed(3)}, {userLocation.longitude.toFixed(3)}</div>
              </Popup>
            </CircleMarker>
          ) : null}

          {visibleClusters.map((cluster) => {
            const doctor = cluster.doctors[0];
            const isActive = selectedCluster?.id === cluster.id;
            const icon = cluster.doctors.length > 1
              ? makeClusterIcon(cluster.doctors.length, isActive)
              : makeDoctorIcon(isActive);

            return (
              <Marker
                key={cluster.id}
                position={[cluster.latitude, cluster.longitude]}
                icon={icon}
                eventHandlers={{ click: () => setSelectedClusterId(cluster.id), mouseover: () => setSelectedClusterId(cluster.id) }}
              >
                <Popup>
                  <div style={{ minWidth: 190 }}>
                    <div style={{ fontWeight: 800, marginBottom: 4 }}>
                      {`${doctor?.firstName || ''} ${doctor?.lastName || ''}`.trim() || t('search.doctorCard.doctorFallback', { defaultValue: 'Doctor' })}
                    </div>
                    <div style={{ color: '#4B5563', marginBottom: 4 }}>{String(doctor?.localizedSpecialty || doctor?.specialty || doctor?.specialtyCode || '—')}</div>
                    <div style={{ color: '#4B5563', marginBottom: 4 }}>
                      {doctor?.nextAvailableSlotStart
                        ? t('search.map.closestAppointment', {
                            defaultValue: 'Closest appointment: {{slot}}',
                            slot: new Date(doctor.nextAvailableSlotStart as any).toLocaleString(),
                          })
                        : t('search.map.closestAppointmentMissing', { defaultValue: 'Closest appointment: not available yet' })}
                    </div>
                    <div style={{ color: '#6B7280', fontSize: 12 }}>
                      {t('search.map.coordinates', {
                        defaultValue: 'Coordinates: {{lat}}, {{lng}}',
                        lat: cluster.latitude.toFixed(3),
                        lng: cluster.longitude.toFixed(3),
                      })}
                    </div>
                    {doctor && (doctor.doctorId || doctor.userId || doctor.id) ? (
                      <Link
                        href={{ pathname: '/(tabs)/doctor-profile/[doctorId]', params: { doctorId: String(doctor.doctorId || doctor.userId || doctor.id) } }}
                        asChild
                      >
                        <Pressable className="mt-3 rounded-lg bg-hc-primary px-3 py-2">
                          <Text className="text-center text-xs font-extrabold text-white">
                            {t('search.map.viewProfile', { defaultValue: 'View profile' })}
                          </Text>
                        </Pressable>
                      </Link>
                    ) : null}
                  </div>
                </Popup>
              </Marker>
            );
          })}
        </MapContainer>

        <View style={{ position: 'absolute', top: 12, right: 12, zIndex: 20 }}>
          <Pressable
            onPress={handleRefreshVisibleArea}
            disabled={!viewport}
            className={viewport ? 'rounded-full bg-hc-primary px-4 py-3 shadow-sm' : 'rounded-full bg-hc-border px-4 py-3'}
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
            {selectedDoctorId ? (
              <Link
                href={{ pathname: '/(tabs)/doctor-profile/[doctorId]', params: { doctorId: String(selectedDoctorId) } }}
                asChild
              >
                <Pressable className="mt-4 rounded-xl bg-hc-primary px-4 py-3">
                  <Text className="text-center text-sm font-extrabold text-white">
                    {t('search.map.viewProfile', { defaultValue: 'View profile' })}
                  </Text>
                </Pressable>
              </Link>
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

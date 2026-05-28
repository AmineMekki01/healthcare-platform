import type { DoctorMapCluster } from '../hooks/useSearch';
import type { Doctor, UserLocation } from '../types';

export type MapViewportArea = {
  north: number;
  south: number;
  east: number;
  west: number;
  centerLatitude: number;
  centerLongitude: number;
  radiusKm: number;
};

export type SearchMapProps = {
  clusters: DoctorMapCluster[];
  userLocation: UserLocation | null;
  closestAvailableDoctor?: Doctor | null;
  onRefreshArea?: (viewport: MapViewportArea) => void;
  onViewProfile?: (doctor: Doctor | null) => void;
  shouldFitBounds?: boolean;
  onViewportChange?: (viewport: MapViewportArea | null) => void;
};

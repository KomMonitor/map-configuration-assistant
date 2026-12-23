export interface KomMonitorInstancePlace {
  id: string;
  name: string;
  imagePath: string;
  imageAlt: string;
  ttsText: string;
}

export interface KomMonitorInstancePlaceGroup {
  id: string;
  name: string;
  icon?: string;
  iconPath?: string;
  ttsText: string;
  places: KomMonitorInstancePlace[];
}

export interface KomMonitorInstanceIndicator {
  id: string;
  name: string;
  description: string;
  imagePath: string;
  imageAlt: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface KomMonitorInstanceIndicatorGroup {
  id: string;
  name: string;
  icon?: string;
  iconPath?: string;
  indicators: KomMonitorInstanceIndicator[];
}

export type KomMonitorInstanceMapType = 'xyz' | 'wms';

export interface KomMonitorInstanceMapService {
  type: KomMonitorInstanceMapType;
  url: string;
  layers?: string;
  styles?: string;
  format?: string;
  transparent?: boolean;
  version?: string;
  attribution?: string;
}

export interface KomMonitorInstanceMapStyle {
  id: string;
  externalName: string;
  grayscale: boolean;
  image: string;
  ttsText: string;
  map: KomMonitorInstanceMapService;
}

export interface KomMonitorInstanceSimplePlace {
  name: string;
  image: string;
  lat: number;
  lon: number;
  ttsText: string;
}

export interface KomMonitorInstanceGeocoder {
  searchUrl: string;
  reverseUrl: string;
  limit: number;
  debounceMs: number;
}

export interface KomMonitorInstanceMapView {
  lat: number;
  lon: number;
  zoom: number;
}

export interface KomMonitorInstanceAreaOptions {
  location: { enabled: boolean };
  search: { enabled: boolean };
}

export interface KomMonitorInstanceConfig {
  placeGroups: KomMonitorInstancePlaceGroup[];
  indicatorGroups: KomMonitorInstanceIndicatorGroup[];
  mapStyles: KomMonitorInstanceMapStyle[];
  simplePlaces: KomMonitorInstanceSimplePlace[];
  visualPreviewPhoto: string;
  externalAppUrl: string;
  initialMapView: KomMonitorInstanceMapView;
  geocoder: KomMonitorInstanceGeocoder;
  areaOptions: KomMonitorInstanceAreaOptions;
}

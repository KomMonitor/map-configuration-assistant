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

export interface KomMonitorInstanceConfig {
  placeGroups: KomMonitorInstancePlaceGroup[];
  indicatorGroups: KomMonitorInstanceIndicatorGroup[];
}

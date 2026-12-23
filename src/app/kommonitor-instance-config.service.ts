import { Injectable } from '@angular/core';
import {
  KomMonitorInstanceConfig,
  KomMonitorInstanceIndicator,
  KomMonitorInstanceIndicatorGroup,
  KomMonitorInstanceAreaOptions,
  KomMonitorInstanceGeocoder,
  KomMonitorInstanceMapView,
  KomMonitorInstanceMapService,
  KomMonitorInstanceMapStyle,
  KomMonitorInstancePlace,
  KomMonitorInstancePlaceGroup,
  KomMonitorInstanceSimplePlace,
} from './kommonitor-instance-config.types';

@Injectable({ providedIn: 'root' })
export class KomMonitorInstanceConfigService {
  async load(): Promise<KomMonitorInstanceConfig> {
    const url = new URL('config/kommonitor-instance-config.json', document.baseURI);
    const response = await fetch(url, {
      cache: 'no-cache',
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      throw new Error(`Laden der KomMonitor-Instanzkonfiguration fehlgeschlagen (HTTP ${response.status}).`);
    }

    const config: unknown = await response.json();
    if (!isKomMonitorInstanceConfig(config)) {
      throw new Error('Die KomMonitor-Instanzkonfiguration hat ein ungültiges Format.');
    }

    return config;
  }
}

function isKomMonitorInstanceConfig(value: unknown): value is KomMonitorInstanceConfig {
  return (
    isRecord(value) &&
    Array.isArray(value['placeGroups']) &&
    value['placeGroups'].every(isPlaceGroup) &&
    Array.isArray(value['indicatorGroups']) &&
    value['indicatorGroups'].every(isIndicatorGroup) &&
    Array.isArray(value['mapStyles']) &&
    value['mapStyles'].every(isMapStyle) &&
    Array.isArray(value['simplePlaces']) &&
    value['simplePlaces'].every(isSimplePlace) &&
    isString(value['visualPreviewPhoto']) &&
    isString(value['externalAppUrl']) &&
    isMapView(value['initialMapView']) &&
    isGeocoder(value['geocoder']) &&
    isAreaOptions(value['areaOptions'])
  );
}

function isMapView(value: unknown): value is KomMonitorInstanceMapView {
  return (
    isRecord(value) &&
    typeof value['lat'] === 'number' &&
    Number.isFinite(value['lat']) &&
    typeof value['lon'] === 'number' &&
    Number.isFinite(value['lon']) &&
    typeof value['zoom'] === 'number' &&
    Number.isFinite(value['zoom'])
  );
}

function isSimplePlace(value: unknown): value is KomMonitorInstanceSimplePlace {
  return (
    isRecord(value) &&
    isString(value['name']) &&
    isString(value['image']) &&
    typeof value['lat'] === 'number' &&
    typeof value['lon'] === 'number' &&
    isString(value['ttsText'])
  );
}

function isGeocoder(value: unknown): value is KomMonitorInstanceGeocoder {
  return (
    isRecord(value) &&
    isString(value['searchUrl']) &&
    isString(value['reverseUrl']) &&
    typeof value['limit'] === 'number' &&
    typeof value['debounceMs'] === 'number'
  );
}

function isAreaOptions(value: unknown): value is KomMonitorInstanceAreaOptions {
  return (
    isRecord(value) &&
    isRecord(value['location']) &&
    typeof value['location']['enabled'] === 'boolean' &&
    isRecord(value['search']) &&
    typeof value['search']['enabled'] === 'boolean'
  );
}

function isMapStyle(value: unknown): value is KomMonitorInstanceMapStyle {
  return (
    isRecord(value) &&
    isString(value['id']) &&
    isString(value['externalName']) &&
    typeof value['grayscale'] === 'boolean' &&
    isString(value['image']) &&
    isString(value['ttsText']) &&
    isMapService(value['map'])
  );
}

function isMapService(value: unknown): value is KomMonitorInstanceMapService {
  return (
    isRecord(value) &&
    (value['type'] === 'xyz' || value['type'] === 'wms') &&
    isString(value['url']) &&
    isOptionalString(value['layers']) &&
    isOptionalString(value['styles']) &&
    isOptionalString(value['format']) &&
    (value['transparent'] === undefined || typeof value['transparent'] === 'boolean') &&
    isOptionalString(value['version']) &&
    isOptionalString(value['attribution'])
  );
}

function isPlaceGroup(value: unknown): value is KomMonitorInstancePlaceGroup {
  return (
    isRecord(value) &&
    isString(value['id']) &&
    isString(value['name']) &&
    isOptionalString(value['icon']) &&
    isOptionalString(value['iconPath']) &&
    isString(value['ttsText']) &&
    Array.isArray(value['places']) &&
    value['places'].every(isPlace)
  );
}

function isPlace(value: unknown): value is KomMonitorInstancePlace {
  return (
    isRecord(value) &&
    isString(value['id']) &&
    isString(value['name']) &&
    isString(value['imagePath']) &&
    isString(value['imageAlt']) &&
    isString(value['ttsText'])
  );
}

function isIndicatorGroup(value: unknown): value is KomMonitorInstanceIndicatorGroup {
  return (
    isRecord(value) &&
    isString(value['id']) &&
    isString(value['name']) &&
    isOptionalString(value['icon']) &&
    isOptionalString(value['iconPath']) &&
    Array.isArray(value['indicators']) &&
    value['indicators'].every(isIndicator)
  );
}

function isIndicator(value: unknown): value is KomMonitorInstanceIndicator {
  return (
    isRecord(value) &&
    isString(value['id']) &&
    isString(value['name']) &&
    isString(value['description']) &&
    isString(value['imagePath']) &&
    isString(value['imageAlt']) &&
    (value['metadata'] === undefined || isMetadata(value['metadata']))
  );
}

function isMetadata(value: unknown): value is Record<string, string | number | boolean> {
  return (
    isRecord(value) &&
    Object.values(value).every(
      item => typeof item === 'string' || typeof item === 'number' || typeof item === 'boolean',
    )
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isString(value: unknown): value is string {
  return typeof value === 'string';
}

function isOptionalString(value: unknown): boolean {
  return value === undefined || isString(value);
}
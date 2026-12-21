import { Injectable } from '@angular/core';
import {
  SimpleModeConfig,
  SimpleModeIndicator,
  SimpleModeIndicatorGroup,
  SimpleModePlace,
  SimpleModePlaceGroup,
} from './simple-mode-config.types';

@Injectable({ providedIn: 'root' })
export class SimpleModeConfigService {
  async load(): Promise<SimpleModeConfig> {
    const url = new URL('config/simple-mode.json', document.baseURI);
    const response = await fetch(url, {
      cache: 'no-cache',
      headers: { Accept: 'application/json' },
    });

    if (!response.ok) {
      throw new Error(`Laden der Simple-Mode-Konfiguration fehlgeschlagen (HTTP ${response.status}).`);
    }

    const config: unknown = await response.json();
    if (!isSimpleModeConfig(config)) {
      throw new Error('Die Simple-Mode-Konfiguration hat ein ungültiges Format.');
    }

    return config;
  }
}

function isSimpleModeConfig(value: unknown): value is SimpleModeConfig {
  return (
    isRecord(value) &&
    Array.isArray(value['placeGroups']) &&
    value['placeGroups'].every(isPlaceGroup) &&
    Array.isArray(value['indicatorGroups']) &&
    value['indicatorGroups'].every(isIndicatorGroup)
  );
}

function isPlaceGroup(value: unknown): value is SimpleModePlaceGroup {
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

function isPlace(value: unknown): value is SimpleModePlace {
  return (
    isRecord(value) &&
    isString(value['id']) &&
    isString(value['name']) &&
    isString(value['imagePath']) &&
    isString(value['imageAlt']) &&
    isString(value['ttsText'])
  );
}

function isIndicatorGroup(value: unknown): value is SimpleModeIndicatorGroup {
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

function isIndicator(value: unknown): value is SimpleModeIndicator {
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
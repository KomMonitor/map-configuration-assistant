export interface SimpleModePlace {
  id: string;
  name: string;
  imagePath: string;
  imageAlt: string;
  ttsText: string;
}

export interface SimpleModePlaceGroup {
  id: string;
  name: string;
  icon?: string;
  iconPath?: string;
  ttsText: string;
  places: SimpleModePlace[];
}

export interface SimpleModeIndicator {
  id: string;
  name: string;
  description: string;
  imagePath: string;
  imageAlt: string;
  metadata?: Record<string, string | number | boolean>;
}

export interface SimpleModeIndicatorGroup {
  id: string;
  name: string;
  icon?: string;
  iconPath?: string;
  indicators: SimpleModeIndicator[];
}

export interface SimpleModeConfig {
  placeGroups: SimpleModePlaceGroup[];
  indicatorGroups: SimpleModeIndicatorGroup[];
}

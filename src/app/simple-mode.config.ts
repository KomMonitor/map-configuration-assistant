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

export const SIMPLE_MODE_CONFIG: SimpleModeConfig = {
  placeGroups: [
    {
      id: 'cat_shopping',
      name: 'Einkaufen',
      icon: 'M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z',
      ttsText: 'Dinge zum Einkaufen',
      places: [
      ],
    },
    {
      id: 'cat_leisure',
      name: 'Freizeit',
      icon: 'M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
      ttsText: 'Dinge für die Freizeit',
      places: [
      ],
    },
    {
      id: 'cat_traffic',
      name: 'Verkehr',
      icon: 'M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4',
      ttsText: 'Dinge für den Verkehr',
      places: [
      ],
    },
    {
      id: 'cat_culture',
      name: 'Öffentliche Orte',
      icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
      ttsText: 'öffentliche Orte wie Schulen, Krankenhäuser und Polizeiwachen',
      places: [
      ],
    },
    {
      id: 'cat_care_homes',
      name: 'Betreutes Wohnen und Pflegeeinrichtungen',
      iconPath: 'assets/hand-holding-hand-solid-full.svg',
      ttsText: 'Wohnungen und Einrichtungen für Menschen mit Unterstützungsbedarf',
      places: [
        { id: 'fe10d67e-bc74-4e21-8709-808f49846a7d,c6dc3904-a0ad-41c4-8584-2ccb97ffa418', name: 'Pflege-WGs', imagePath: 'assets/metacom/cafe.png', imageAlt: 'Pfege-WG', ttsText: 'Pfege-WG' },
        { id: '08a93c0d-4809-4382-a690-c07d2ca74e93', name: 'Service-Wohnen', imagePath: 'assets/metacom/cafe.png', imageAlt: 'Service-Wohnen', ttsText: 'Service-Wohnen' },
        { id: '66cb35db-fb84-4a02-97ed-d23f2bc35161', name: 'Pflegeeinrichtungen', imagePath: 'assets/metacom/cafe.png', imageAlt: 'Pflegeeinrichtungen', ttsText: 'Pflegeeinrichtungen' },
      ],
    },
    {
      id: 'cat_young',
      name: 'Orte für junge Menschen',
      iconPath: 'assets/child-solid-full.svg',
      ttsText: 'Orte mit Angeboten für jüngere Menschen',
      places: [
        { id: '215bbe29-31d2-4ef3-b46f-c1ce701a4fde', name: 'Jugendhäuser und Beratungsstellen', imagePath: 'assets/metacom/cafe.png', imageAlt: 'Jugendhilfe', ttsText: 'Jugendhilfe' },
      ],
    },
    {
      id: 'cat_old',
      name: 'Orte für ältere Menschen',
      iconPath: 'assets/person-cane-solid-full.svg',
      ttsText: 'Orte mit Angeboten für ältere Menschen',
      places: [
        { id: '2bf549bd-628f-4e67-bed7-de39d22d4bde', name: 'Zentren 60plus', imagePath: 'assets/metacom/cafe.png', imageAlt: 'Zentren 60plus', ttsText: 'Zentren 60plus' },
      ],
    },
  ],
  indicatorGroups: [
    {
      id: 'social_infr',
      name: 'Einrichtungen und Angebote',
      icon: 'M3 21h18M5 21V7l8-4v18m6 0V11l-6-4m-5 0h.01M8 11h.01M8 15h.01M8 19h.01M13 9h.01M13 13h.01M13 17h.01',
      indicators: [
        {
          id: '564760f9-a5c0-4b8a-81b3-8e3638f38c0b',
          name: 'Jugendhäuser und Beratungsstellen Essen',
          description: 'Anzahl von Jugendhäusern und Beratungsstellen in Essen',
          imagePath: 'assets/indicator-soziale-infrastruktur.svg',
          imageAlt: 'Karte mit markierten sozialen Einrichtungen',
          metadata: { application: 'dikomall' },
        },
      ],
    },
    {
      id: 'population',
      name: 'Menschen',
      iconPath: 'assets/users-solid-full.svg',
      indicators: [
        {
          id: 'f3a69877-8362-4403-b87e-ae75066241c1',
          name: 'Einwohner Essen',
          description: 'Gesamteinwohner der Stadt Essen',
          imagePath: 'assets/indicator-bevoelkerung.svg',
          imageAlt: 'Karte mit nach Einwohnerzahl eingefärbten Bereichen',
          metadata: { application: 'dikomall' },
        },
        {
          id: 'a3afa2c8-455b-476b-b6a7-c48eee145086',
          name: 'ältere Menschen in Essen',
          description: 'Zahl der Einwohner/-innen im Alter von 80 Jahren oder älter (Bevölkerung am Ort der Hauptwohnung)',
          imagePath: 'assets/indicator-bevoelkerung-80plus.svg',
          imageAlt: 'Karte mit markierten Bereichen für Einwohner ab 80 Jahren',
          metadata: { application: 'dikomall' },
        }
      ],
    },
  ],
};

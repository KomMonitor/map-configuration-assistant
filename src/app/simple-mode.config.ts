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
  icon: string;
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
  icon: string;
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
        { id: 'apotheke', name: 'Apotheke', imagePath: 'assets/metacom/apotheke.jpg', imageAlt: 'Apotheke', ttsText: 'Apotheke' },
        { id: 'bakery', name: 'Bäckerei', imagePath: 'assets/metacom/baeckerei.png', imageAlt: 'Bäckerei', ttsText: 'Bäckerei' },
        { id: 'supermarkt', name: 'Supermarkt', imagePath: 'assets/metacom/markt.png', imageAlt: 'Supermarkt', ttsText: 'Supermarkt' },
        { id: 'rewe', name: 'Rewe', imagePath: 'assets/logographeme/Rewe_Logo.png', imageAlt: 'Rewe-Logo', ttsText: 'Rewe Supermarkt' },
        { id: 'aldinord', name: 'ALDI Nord', imagePath: 'assets/logographeme/ALDI_Nord_Logo_2015.png', imageAlt: 'ALDI-Nord-Logo', ttsText: 'ALDI Nord Supermarkt' },
        { id: 'penny', name: 'Penny', imagePath: 'assets/logographeme/Penny-Logo.svg.png', imageAlt: 'Penny-Logo', ttsText: 'Penny Supermarkt' },
        { id: 'edeka', name: 'Edeka', imagePath: 'assets/logographeme/Logo_Edeka.svg.png', imageAlt: 'Edeka-Logo', ttsText: 'Edeka Supermarkt' },
      ],
    },
    {
      id: 'cat_leisure',
      name: 'Freizeit',
      icon: 'M14.752 11.168l-3.197-2.132A1 1 0 0010 9.87v4.263a1 1 0 001.555.832l3.197-2.132a1 1 0 000-1.664z M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
      ttsText: 'Dinge für die Freizeit',
      places: [
        { id: 'kino', name: 'Kino', imagePath: 'assets/metacom/kino.jpeg', imageAlt: 'Kino', ttsText: 'Kino' },
        { id: 'restaurant', name: 'Restaurant', imagePath: 'assets/metacom/restaurant2orange.jpeg', imageAlt: 'Restaurant', ttsText: 'Restaurant oder Gaststätte' },
        { id: 'cafe', name: 'Café', imagePath: 'assets/metacom/cafe.png', imageAlt: 'Café', ttsText: 'Café' },
        { id: 'eis', name: 'Eis', imagePath: 'assets/metacom/eiscafe.png', imageAlt: 'Eisdiele', ttsText: 'Eisdiele' },
        { id: 'bar', name: 'Bar', imagePath: 'assets/metacom/kneipe3.jpeg', imageAlt: 'Bar', ttsText: 'Bar oder Kneipe' },
      ],
    },
    {
      id: 'cat_traffic',
      name: 'Verkehr',
      icon: 'M8 7h12m0 0l-4-4m4 4l-4 4m0 6H4m0 0l4 4m-4-4l4-4',
      ttsText: 'Dinge für den Verkehr',
      places: [
        { id: 'haltestelle', name: 'Bus & Bahn', imagePath: 'assets/metacom/haltestelle.jpeg', imageAlt: 'Haltestelle', ttsText: 'Haltestelle für Bus und Bahn' },
        { id: 'bahn', name: 'U-Bahn', imagePath: 'assets/metacom/bahnhof.jpeg', imageAlt: 'U-Bahn-Station', ttsText: 'U-Bahn' },
        { id: 'tankstelle', name: 'Tankstelle', imagePath: 'assets/metacom/tankstelle.jpeg', imageAlt: 'Tankstelle', ttsText: 'Tankstelle' },
      ],
    },
    {
      id: 'cat_culture',
      name: 'Öffentliche Orte',
      icon: 'M3 12l2-2m0 0l7-7 7 7M5 10v10a1 1 0 001 1h3m10-11l2 2m-2-2v10a1 1 0 01-1 1h-3m-6 0a1 1 0 001-1v-4a1 1 0 011-1h2a1 1 0 011 1v4a1 1 0 001 1m-6 0h6',
      ttsText: 'öffentliche Orte wie Schulen, Krankenhäuser und Polizeiwachen',
      places: [
        { id: 'krankenhaus', name: 'Krankenhaus', imagePath: 'assets/metacom/krankenhaus.jpeg', imageAlt: 'Krankenhaus', ttsText: 'Krankenhaus' },
        { id: 'polizeistation', name: 'Polizeistation', imagePath: 'assets/metacom/polizeiwache.jpeg', imageAlt: 'Polizeiwache', ttsText: 'Polizeiwachen' },
        { id: 'schule', name: 'Schule', imagePath: 'assets/metacom/schule_inklusion2.jpeg', imageAlt: 'Schule', ttsText: 'Schule' },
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
      icon: 'M3 3v18h18M7 14l4-4 4 4 6-7M17 7h4v4',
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

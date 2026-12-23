import { Component, signal, computed, OnInit, AfterViewInit, OnDestroy, inject, ViewChild, Renderer2, ElementRef } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { Router, ActivatedRoute } from '@angular/router';
import { TtsIconComponent } from '../tts-icon/tts-icon.component';
import { MapPreviewComponent } from '../map-preview/map-preview.component';
import { TtsService } from '../../services/tts.service';
import { AccessibilityService } from '../../services/accessibility.service';

// Import der Konfigurationsdaten und Typen
import { DATA_CONFIG, TEXTS, ProfileType, STEP_INDICATOR_SIZES } from '../../app.config.data';
import { KomMonitorInstanceConfig } from '../../kommonitor-instance-config.types';
import { KomMonitorInstanceConfigService } from '../../kommonitor-instance-config.service';

interface ExpertCatalogEntry {
  id: string;
  name: string;
  description: string;
  topicReference: string | null;
}

interface ExpertIndicator extends ExpertCatalogEntry {
  metadata?: Record<string, string | number | boolean>;
}

type ExpertGeoresource = ExpertCatalogEntry;

interface ExpertTopicDefinition {
  id: string;
  name: string;
  description: string;
  subTopics: ExpertTopicDefinition[];
}

interface ExpertTopic<TEntry extends ExpertCatalogEntry> extends ExpertTopicDefinition {
  items: TEntry[];
  subTopics: ExpertTopic<TEntry>[];
}

const PUBLIC_INDICATORS_URL =
  'https://demo.kommonitor.de.52north.org/data-management-v6/management/public/indicators';
const PUBLIC_GEORESOURCES_URL =
  'https://demo.kommonitor.de.52north.org/data-management-v6/management/public/georesources';
const PUBLIC_TOPICS_URL =
  'https://demo.kommonitor.de.52north.org/data-management-v6/management/public/topics';

@Component({
  selector: 'app-wizard',
  standalone: true,
  imports: [CommonModule, FormsModule, TtsIconComponent, MapPreviewComponent],
  templateUrl: './wizard.component.html'
})
export class WizardComponent implements OnInit, AfterViewInit, OnDestroy {
  currentStep = signal(0);
  profile = signal<ProfileType>('simple');
  t = computed(() => TEXTS[this.profile()]);
  data = DATA_CONFIG;
  komMonitorInstanceConfig = signal<KomMonitorInstanceConfig>({
    placeGroups: [],
    indicatorGroups: [],
    mapStyles: [],
    simplePlaces: [],
    visualPreviewPhoto: 'assets/sankt_bonifacius.jpg',
    externalAppUrl: 'http://localhost:8000/',
    initialMapView: { lat: 51.538957, lon: 7.221126, zoom: 12 },
    geocoder: {
      searchUrl: 'https://geocoder.fbg-hsbo.de/nominatim/search',
      reverseUrl: 'https://geocoder.fbg-hsbo.de/nominatim/reverse',
      limit: 5,
      debounceMs: 600,
    },
    areaOptions: {
      location: { enabled: true },
      search: { enabled: true },
    },
  });
  isLoadingKomMonitorInstanceConfig = signal(true);
  komMonitorInstanceConfigError = signal('');
  expertIndicators = signal<ExpertIndicator[]>([]);
  expertTopics = signal<ExpertTopic<ExpertIndicator>[]>([]);
  expertTopicExpanded = signal<Set<string>>(new Set());
  expertIndicatorSearch = signal('');
  filteredExpertTopics = computed(() =>
    this.filterExpertTopicHierarchy(this.expertTopics(), this.expertIndicatorSearch()),
  );
  expertGeoresources = signal<ExpertGeoresource[]>([]);
  expertGeoresourceTopics = signal<ExpertTopic<ExpertGeoresource>[]>([]);
  expertGeoresourceTopicExpanded = signal<Set<string>>(new Set());
  expertGeoresourceSearch = signal('');
  filteredExpertGeoresourceTopics = computed(() =>
    this.filterExpertTopicHierarchy(this.expertGeoresourceTopics(), this.expertGeoresourceSearch()),
  );
  isLoadingExpertIndicators = signal(false);
  expertIndicatorsError = signal('');
  private expertIndicatorsLoaded = false;
  isLoadingExpertGeoresources = signal(false);
  expertGeoresourcesError = signal('');
  private expertGeoresourcesLoaded = false;
  private expertTopicRequest: Promise<ExpertTopicDefinition[]> | null = null;

  // Computed availability for area tabs (browser capability + config)
  get locationTabEnabled(): boolean {
    return this.geolocationAvailable && this.komMonitorInstanceConfig().areaOptions.location.enabled;
  }

  get searchTabEnabled(): boolean {
    return this.komMonitorInstanceConfig().areaOptions.search.enabled;
  }

  // Tab State
  activeAreaTab = DATA_CONFIG.defaultAreaTab; // Default: 'location'
  expertSelectionTab = 'favorites';
  expertLandmarkTab = 'visual';

  // Geolocation State
  geolocationAvailable = true;
  isDetectingLocation = false;
  locationError = '';
  detectedLocation: any = null;
  showLocationDetails = false;
  noStartPointSelected = true;

  // Search State
  searchTerm = '';
  isSearching = false;
  searchResults: any[] = [];
  searchError = '';
  searchTimeout: any;

  // Accordion state for landmark categories (mobile optimization)
  categoryExpanded = signal<Set<string>>(new Set());
  indicatorGroupExpanded = signal<Set<string>>(new Set());

  // Swipe gesture support for mobile navigation
  // Step transition state for animated navigation
  stepTransitionState = signal<'idle' | 'exiting' | 'entering'>('idle');
  stepDirection = signal<'next' | 'prev'>('next');

  // Real-time swipe offset for visual feedback (px)
  swipeOffset = signal(0);

  // Whether a swipe gesture is currently active
  isSwiping = signal(false);

  // Swipe hint visibility
  showSwipeHint = signal(false);
  swipeHintDismissed = signal(false);

  // Private fields for touch tracking
  private touchStartX: number = 0;
  private touchStartY: number = 0;
  private touchStartTime: number = 0;

  config: {
    baseLayer: string;
    area: string;
    viewMode: string;
    georesources: string[];
    indicator: string;
    symbolStyle: string;
    speechOutput: boolean;
    lat: number;
    lon: number;
  } = {
    baseLayer: 'color',
    area: '',
    viewMode: 'twodimensional',
    georesources: [] as string[],
    indicator: '',
    symbolStyle: 'symbols_labels', 
    speechOutput: false,
    lat: Number.NaN,
    lon: Number.NaN,
  };

  // Hidden original steps remain in TEXTS and their ngSwitch templates below.
  // This list controls which original steps are currently exposed in the wizard.
  readonly enabledStepIndexes = [0, 1, 3, 4, 5, 6] as const;
  steps = new Array(this.enabledStepIndexes.length);

  get originalStepIndex(): number {
    return this.enabledStepIndexes[this.currentStep()] ?? this.enabledStepIndexes[0];
  }

  enabledStepIndex(visibleStepIndex: number): number {
    return this.enabledStepIndexes[visibleStepIndex] ?? visibleStepIndex;
  }

  expertSelectedLevel = 'bezirke';
  viewModeKeys = ['twodimensional', 'twoandhalfdimensional', 'threedimensional'] as const;

  landmarkKeys = ['restaurant', 'kirche', 'haltestelle', 'apotheke', 'bank', 'eis', 'rewe', 'aldinord', 'aldisued', 'penny', 'edeka', 'tankstelle', 'polizeistation', 'krankenhaus', 'schule'] as const;

  progressPercentage = computed(() => {
    return ((this.currentStep() + 1) / this.steps.length) * 100;
  });

  // Step completion tracking (for navigator)
  completedSteps = signal<Set<number>>(new Set());

  // Step info for navigator - computed from steps
  get stepsInfo() {
    return this.enabledStepIndexes.map(index => ({ title: this.t().steps[index]?.title ?? '' }));
  }

  // Get step indicator sizes from config
  get numberSizeClass() {
    return DATA_CONFIG.stepIndicatorSizes?.number || STEP_INDICATOR_SIZES.number;
  }

  get iconSizeClass() {
    return DATA_CONFIG.stepIndicatorSizes?.icon || STEP_INDICATOR_SIZES.icon;
  }

  // Accessibility label for step navigation buttons
  getStepAriaLabel(stepIndex: number): string {
    const stepNum = stepIndex + 1;
    const title = this.t().steps[this.enabledStepIndex(stepIndex)]?.title;
    if (title) {
      return `${this.t().ui.stepIndicator} ${stepNum}: ${title}`;
    }
    return `Schritt ${stepNum}`;
  }

  // Accessibility service
  private accessibilityService = inject(AccessibilityService);

  /** Reference to the swipe container element for targeted touch listeners */
  @ViewChild('wizardStepContent', { static: false }) wizardStepContent!: ElementRef<HTMLElement>;

  /** Cleanup functions for the dynamically attached passive touch listeners.
   *  All touch listeners are attached via Renderer2.listen with { passive: true }
   *  to prevent iOS Safari from suppressing synthetic click events. They are
   *  only attached when swipeConfig.enabled is true. */
  private touchStartUnlisten?: () => void;
  private touchMoveUnlisten?: () => void;
  private touchEndUnlisten?: () => void;
  private touchCancelUnlisten?: () => void;

  /**
   * True only when a genuine horizontal swipe is detected (deltaX > 10px).
   * Distinct from isSwiping(): isSwiping is set on every touchstart,
   * while isGestureSwipe is only set when touchmove exceeds 10px
   * horizontally — so taps never trigger it. Used as a guard in
   * nextStep()/prevStep() to prevent click + swipe double-navigation.
   * (The primary defense is isStepTransitioning(), set by navigateWithAnimation
   * for ~600ms, which covers iOS's ~300ms synthetic click delay.)
   */
  private isGestureSwipe = false;

  /** Deferred delta for RAF-based signal updates */
  private pendingDeltaX = 0;

  /** requestAnimationFrame ID for canceling pending signal updates */
  private rafId: number | null = null;

  constructor(
    public ttsService: TtsService,
    private router: Router,
    private route: ActivatedRoute,
    private renderer: Renderer2,
    private komMonitorInstanceConfigService: KomMonitorInstanceConfigService
  ) {}

  // Volume and Rate controls for step 4 with presets
  setVolume(event: Event) {
    const input = event.target as HTMLInputElement;
    const volume = parseFloat(input.value);
    this.ttsService.setVolume(volume);
  }

  setRate(event: Event) {
    const input = event.target as HTMLInputElement;
    const rate = parseFloat(input.value);
    this.ttsService.setRate(rate);
  }

  setVolumePreset(preset: 'quiet' | 'medium' | 'loud') {
    const volume = this.data.ttsPresets.volume[preset];
    this.ttsService.setVolume(volume);
  }

  setRatePreset(preset: 'slow' | 'normal' | 'fast') {
    const rate = this.data.ttsPresets.rate[preset];
    this.ttsService.setRate(rate);
  }

  setVolumePresetAndTest(preset: 'quiet' | 'medium' | 'loud') {
    this.setVolumePreset(preset);
    if (this.ttsService.isTtsActive()) {
      this.ttsService.speak(this.data.ttsTestMessage);
    }
  }

  setRatePresetAndTest(preset: 'slow' | 'normal' | 'fast') {
    this.setRatePreset(preset);
    if (this.ttsService.isTtsActive()) {
      this.ttsService.speak(this.data.ttsTestMessage);
    }
  }

  getVolume(): number {
    return this.ttsService.getVolume();
  }

  getRate(): number {
    return this.ttsService.getRate();
  }

  // Helper methods for determining active state
  isVolumeActive(preset: 'quiet' | 'medium' | 'loud'): boolean {
    const vol = this.ttsService.getVolume();
    const thresholds = this.data.ttsThresholds.volume;
    if (preset === 'quiet') return vol <= thresholds.quiet;
    if (preset === 'medium') return vol > thresholds.quiet && vol <= thresholds.medium;
    return vol > thresholds.medium;
  }

  isRateActive(preset: 'slow' | 'normal' | 'fast'): boolean {
    const rate = this.ttsService.getRate();
    const thresholds = this.data.ttsThresholds.rate;
    if (preset === 'slow') return rate < thresholds.slow;
    if (preset === 'normal') return rate >= thresholds.slow && rate <= thresholds.normalUpper;
    return rate > thresholds.normalUpper;
  }

  // Navigator methods
  goToStep(stepIndex: number) {
    if (stepIndex >= 0 && stepIndex < this.steps.length && !this.isStepTransitioning()) {
      // Cancel any pending TTS
      this.ttsService.cancelPendingSpeech();
      this.ttsService.stop();

      // For direct navigation, use a fade transition
      this.isStepTransitioning.set(true);
      this.stepTransitionState.set('exiting');

      const duration = this.data.swipeConfig.animationDuration;
      const halfDuration = duration / 2;

      setTimeout(() => {
        this.currentStep.set(stepIndex);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        this.stepTransitionState.set('entering');

        setTimeout(() => {
          this.stepTransitionState.set('idle');
          this.isStepTransitioning.set(false);
          if (this.ttsService.isTtsActive()) {
            const stepTitle = this.t().steps[this.originalStepIndex]?.title || '';
            this.ttsService.speak('Schritt ' + (stepIndex + 1) + ': ' + stepTitle);
          }

          // Confetti on final step
          const isFinalStep = stepIndex === this.steps.length - 1;
          if (isFinalStep && this.profile() === 'simple' && this.data.celebrateAnimation) {
            this.showConfetti();
          }
        }, halfDuration);
      }, halfDuration);
    }
  }

  isStepCompleted(stepIndex: number): boolean {
    return this.completedSteps().has(stepIndex);
  }

  markStepCompleted(stepIndex: number) {
    const completed = new Set(this.completedSteps());
    completed.add(stepIndex);
    this.completedSteps.set(completed);
  }

  ngOnInit() {
    void this.loadKomMonitorInstanceConfig();
    this.checkGeolocation();
    
    // Aktuellen Schritt aus der URL laden, falls vorhanden (nach Rückkehr von Einstellungen)
    const stepParam = this.route.snapshot.queryParamMap.get('step');
    if (stepParam) {
      const stepIdx = parseInt(stepParam, 10);
      if (!isNaN(stepIdx) && stepIdx >= 0 && stepIdx < this.steps.length) {
        this.currentStep.set(stepIdx);
      }
    }

    // Beim ersten Laden den aktuellen Schritt vorlesen, wenn TTS aktiv ist
    if (this.ttsService.isTtsActive()) {
      const currentTitle = this.t().steps[this.originalStepIndex].title;
      this.ttsService.speak(currentTitle);
    }
  }

  async loadKomMonitorInstanceConfig() {
    this.isLoadingKomMonitorInstanceConfig.set(true);
    this.komMonitorInstanceConfigError.set('');
    try {
      this.komMonitorInstanceConfig.set(await this.komMonitorInstanceConfigService.load());
    } catch (error) {
      console.error('Die KomMonitor-Instanzkonfiguration konnte nicht geladen werden.', error);
      this.komMonitorInstanceConfigError.set(
        'Die KomMonitor-Instanzkonfiguration konnte nicht geladen werden. Bitte prüfen Sie die JSON-Datei und versuchen Sie es erneut.',
      );
    } finally {
      this.isLoadingKomMonitorInstanceConfig.set(false);
    }
  }

  getGermanVoices(): SpeechSynthesisVoice[] {
    return this.ttsService.getVoices().filter(v => v.lang.startsWith('de'));
  }

  getSelectedVoiceName(): string {
    return this.ttsService.getSelectedVoice()?.name || '';
  }

  getAvatarUrl(voiceName: string): string {
    const seed = encodeURIComponent(voiceName);
    return `https://api.dicebear.com/7.x/fun-emoji/svg?seed=${seed}`;
  }

  getFriendlyName(fullName: string): string {
    // 1. Remove everything in brackets or after dash/comma
    let name = fullName.split('(')[0].split('-')[0].split(',')[0].trim();
    
    // 2. Remove common technical prefixes and language names
    const toRemove = [
      'Microsoft', 'Google', 'Apple', 'Android', 'Samsung', 
      'German', 'Deutsch', 'Germany', 'Deutschland',
      'Desktop', 'Natural', 'Online', 'Speech', 'Synthesis'
    ];
    
    // Iterate and remove (case-insensitive)
    for (const term of toRemove) {
      const regex = new RegExp(term, 'gi');
      name = name.replace(regex, '').trim();
    }

    // 3. Clean up potential leftover special characters
    name = name.replace(/[^a-zA-Z\u00C0-\u017F]/g, ' ').trim();

    // 4. Fallback if the name is empty or too generic
    if (!name || name.length < 2 || name.toLowerCase() === 'female' || name.toLowerCase() === 'male') {
      return 'Robin';
    }

    // Return the first word (usually the actual name)
    return name.split(' ')[0];
  }

  onVoiceChange(event: Event) {
    const select = event.target as HTMLSelectElement;
    const voice = this.getGermanVoices().find(v => v.name === select.value);
    if (voice) {
      this.ttsService.setVoice(voice);
      this.ttsService.speak(this.t().ui.voiceTestLabel);
    }
  }

  goToTtsSettings() {
    this.router.navigate(['/'], { queryParams: { returnStep: this.currentStep().toString() } });
  }

  toggleTts() {
    if (this.ttsService.isTtsActive()) {
      this.ttsService.disableTts();
    } else {
      this.ttsService.enableTts();
      this.ttsService.speak(this.t().ui.ttsEnabledFeedback);
    }
  }

  toggleConfirmSelection() {
    if (this.ttsService.isConfirmSelectionActive()) {
      this.ttsService.disableConfirmSelection();
    } else {
      this.ttsService.enableConfirmSelection();
      this.ttsService.speak(this.t().ui.confirmSelectionLabel + ' ' + this.t().ui.audioConfirmOn);
    }
  }

  private speakSelectionChange(name: string, isAdded: boolean, description?: string) {
    if (this.ttsService.isTtsActive() && this.ttsService.isConfirmSelectionActive()) {
      const prefix = isAdded ? this.t().ui.selectionAdded : this.t().ui.selectionRemoved;
      let text = `${prefix} ${name}`;
      if (isAdded && description) {
        text += `. ${description}`;
      }
      this.ttsService.speak(text);
    }
  }

  checkGeolocation() {
    if (!navigator.geolocation) {
      this.geolocationAvailable = false;
    } else {
      this.geolocationAvailable = true;
    }

    // Fallback to selection if the active tab is disabled by config
    if (this.activeAreaTab === 'location' && !this.locationTabEnabled) {
      this.activeAreaTab = 'selection';
    }
    if (this.activeAreaTab === 'search' && !this.searchTabEnabled) {
      this.activeAreaTab = 'selection';
    }
  }

  selectMapStyle(id: string) {
    this.config.baseLayer = id;
    const style = this.t().mapStyles[id];
    this.speakSelectionChange(style.name, true, style.description);
  }

  onViewModeClick(mode: string) {
    const viewMode = this.t().viewModes[mode];
    if (viewMode.disabled) {
      if (this.ttsService.isTtsActive()) {
        this.ttsService.speak(viewMode.disabledText || this.t().ui.notAvailableError);
      }
      return;
    }
    this.config.viewMode = mode;
    this.speakSelectionChange(viewMode.name, true, viewMode.description);
  }

  // --- AREA SELECTION LOGIC ---

  activateAreaTab(tab: string) {
    this.activeAreaTab = tab;
  }

  // GEOLOCATION LOGIC
  detectLocation() {
    if (!this.geolocationAvailable) return;
    
    this.isDetectingLocation = true;
    this.locationError = '';
    
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const coords = pos.coords;
        let address = '';
        
        // Reverse Geocode
        try {
          const url = `${this.komMonitorInstanceConfig().geocoder.reverseUrl}?lat=${coords.latitude}&lon=${coords.longitude}&format=json`;
          const res = await fetch(url);
          const data = await res.json();
          address = data.display_name || '';
        } catch(e) { console.warn('Reverse geocode failed', e); }

        this.detectedLocation = { coords, address };
        this.isDetectingLocation = false;
        this.showLocationDetails = true; // Auto-show details on find
        
        if (this.ttsService.isTtsActive()) {
          this.ttsService.speak("Standort gefunden: " + (address || "Breitengrad " + coords.latitude.toFixed(2)));
        }
      },
      (err: GeolocationPositionError) => {
        console.error(err);
        this.isDetectingLocation = false;
        let msg = 'Standort nicht abrufbar.';
        switch(err.code) {
          case 1: msg = 'Keine Berechtigung für Standortzugriff.'; break;
          case 2: msg = 'Position nicht verfügbar.'; break;
          case 3: msg = 'Zeitüberschreitung bei der Ermittlung.'; break;
          default: msg = 'Unbekannter Fehler bei der Standortbestimmung.'; break;
        }
        this.locationError = `Fehler: ${msg} (${err.message})`;
        if (this.ttsService.isTtsActive()) {
          this.ttsService.speak(this.locationError);
        }
      },
      { timeout: 10000, maximumAge: 60000, enableHighAccuracy: false }
    );
  }

  toggleLocationDetails() {
    this.showLocationDetails = !this.showLocationDetails;
  }

  useLocation() {
    if (!this.detectedLocation) return;
    this.noStartPointSelected = false;
    // Set config area to address or generic label + coords
    const label = this.detectedLocation.address 
      ? this.detectedLocation.address 
      : `Standort (${this.detectedLocation.coords.latitude.toFixed(4)}, ${this.detectedLocation.coords.longitude.toFixed(4)})`;
    
    this.config.area = label;
    this.config.lat = this.detectedLocation.coords.latitude;
    this.config.lon = this.detectedLocation.coords.longitude;
  }

  // SEARCH LOGIC (Nominatim)
  onSearchInput() {
    if (this.searchTimeout) clearTimeout(this.searchTimeout);
    this.searchTimeout = setTimeout(
      () => this.performSearch(),
      this.komMonitorInstanceConfig().geocoder.debounceMs,
    );
  }

  async performSearch() {
    if (this.searchTerm.length < 3) {
      this.searchResults = [];
      this.searchError = '';
      return;
    }

    this.isSearching = true;
    this.searchError = '';
    try {
      const geocoder = this.komMonitorInstanceConfig().geocoder;
      const url = `${geocoder.searchUrl}?q=${encodeURIComponent(this.searchTerm)}&format=json&limit=${geocoder.limit}&addressdetails=1`;
      const res = await fetch(url);
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}: ${res.statusText}`);
      }
      const data = await res.json();
      this.searchResults = data;
      if (this.ttsService.isTtsActive() && data.length === 0) {
        this.ttsService.speak(this.t().areas.searchNoResults);
      }
    } catch (e) {
      console.error('Geocoding error', e);
      this.searchResults = [];
      this.searchError = this.t().areas.searchError;
      if (this.ttsService.isTtsActive()) {
        this.ttsService.speak(this.searchError);
      }
    } finally {
      this.isSearching = false;
    }
  }

  selectSearchResult(result: any) {
    this.noStartPointSelected = false;
    this.config.area = result.display_name;
    this.config.lat = result.lat ? parseFloat(result.lat) : Number.NaN;
    this.config.lon = result.lon ? parseFloat(result.lon) : Number.NaN;
  }

  toggleArea(area: string) {
    this.noStartPointSelected = false;
    const place = this.komMonitorInstanceConfig().simplePlaces.find(p => p.name === area);
    const description = place?.ttsText || '';

    // Wenn dieselbe Area bereits ausgewählt ist, nichts ändern (bleibt ausgewählt)
    if (this.config.area === area) {
      return;
    }

    this.config.area = area;
    this.speakSelectionChange(area, true, description);

    // set coordinates in config object from selected place
    if (place) {
      this.config.lat = place.lat;
      this.config.lon = place.lon;
    } else {
      this.config.lat = Number.NaN;
      this.config.lon = Number.NaN;
    }
  }

  clearStartPoint() {
    this.noStartPointSelected = true;
    this.config.area = '';
    this.config.lat = Number.NaN;
    this.config.lon = Number.NaN;
    this.detectedLocation = null;
    this.showLocationDetails = false;
  }

  // ------------------------------------------------

  // --- LANDMARK CATEGORY LOGIC ---

  toggleLandmarkCategory(categoryId: string) {
    const category = this.komMonitorInstanceConfig().placeGroups.find(c => c.id === categoryId);
    if (!category) return;

    const allSelected = this.isCategoryFullySelected(categoryId);
    
    if (allSelected) {
      // Deselect all in this category
      category.places.forEach(place => {
        const idx = this.config.georesources.indexOf(place.id);
        if (idx > -1) this.config.georesources.splice(idx, 1);
      });
      this.ttsService.speak(this.t().georesources.categoryDeselectFeedback + " " + category.name);
    } else {
      // Select all in this category (only those not already selected)
      category.places.forEach(place => {
        if (!this.config.georesources.includes(place.id)) {
          this.config.georesources.push(place.id);
        }
      });
      this.ttsService.speak(this.t().georesources.categorySelectFeedback + " " + category.name);
    }
  }

  getSelectedCountInCategory(categoryId: string): number {
    const category = this.komMonitorInstanceConfig().placeGroups.find(c => c.id === categoryId);
    if (!category) return 0;
    return category.places.filter(place => this.config.georesources.includes(place.id)).length;
  }

  isCategoryFullySelected(categoryId: string): boolean {
    const category = this.komMonitorInstanceConfig().placeGroups.find(c => c.id === categoryId);
    if (!category) return false;
    return category.places.every(place => this.config.georesources.includes(place.id));
  }

  toggleLandmark(id: string) {
    const index = this.config.georesources.indexOf(id);
    let name = this.t().georesources.items[id] || id;
    let description = '';

    if (this.profile() === 'simple') {
      const place = this.komMonitorInstanceConfig().placeGroups.flatMap(group => group.places).find(item => item.id === id);
      name = place?.name || name;
      description = place?.ttsText || '';
    }

    // In expert mode, the id might be from catalog resources
    if (this.profile() === 'expert' && !this.t().georesources.items[id]) {
      const georesource = this.expertGeoresources().find(resource => resource.id === id);
      if (georesource) {
        name = georesource.name;
        description = georesource.description;
      }
    }

    // Wenn es die letzte Auswahl wäre, nicht abwählen (im einfachen Modus)
    const isLastSelection = this.config.georesources.length === 1 && index > -1;
    if (isLastSelection && this.profile() === 'simple') {
      this.speakSelectionChange(name + ' bleibt ausgewählt, damit etwas immer aktiv ist', false);
      return;
    }

    if (index > -1) {
      this.config.georesources.splice(index, 1);
      this.speakSelectionChange(name, false);
    } else {
      this.config.georesources.push(id);
      this.speakSelectionChange(name, true, description);
    }
  }

  toggleSpeech() {
    this.config.speechOutput = !this.config.speechOutput;
    const stateName = this.config.speechOutput ? this.t().summary.values.active : this.t().summary.values.inactive;
    this.speakSelectionChange(this.t().audio.btnTitle + ' ' + stateName, true);
  }

  selectSymbolStyle(style: string) {
    const opt = this.t().visuals.options[style];
    if (opt.disabled) {
      if (this.ttsService.isTtsActive()) {
        this.ttsService.speak(opt.disabledText || this.t().ui.notAvailableError);
      }
      return;
    }
    this.config.symbolStyle = style;
    this.speakSelectionChange(opt.name, true, opt.description);
  }

  selectIndicator(indicator: string) {
    this.config.indicator = indicator;
    if (!indicator) {
      this.speakSelectionChange(this.t().indicator.none.name, true, this.t().indicator.none.description);
      return;
    }

    const selected = this.getIndicatorById(indicator);
    if (selected) {
      this.speakSelectionChange(selected.name, true, selected.description);
    }
  }

  private getIndicatorById(indicatorId: string) {
    if (this.profile() === 'expert') {
      return this.expertIndicators().find(option => option.id === indicatorId);
    }

    return this.komMonitorInstanceConfig().indicatorGroups
      .flatMap(group => group.indicators)
      .find(option => option.id === indicatorId);
  }

  toggleExpertTopic(topicId: string) {
    const expandedTopics = new Set(this.expertTopicExpanded());
    if (expandedTopics.has(topicId)) {
      expandedTopics.delete(topicId);
    } else {
      expandedTopics.add(topicId);
    }
    this.expertTopicExpanded.set(expandedTopics);
  }

  isExpertTopicExpanded(topicId: string): boolean {
    return this.expertTopicExpanded().has(topicId);
  }

  toggleExpertGeoresourceTopic(topicId: string) {
    const expandedTopics = new Set(this.expertGeoresourceTopicExpanded());
    if (expandedTopics.has(topicId)) {
      expandedTopics.delete(topicId);
    } else {
      expandedTopics.add(topicId);
    }
    this.expertGeoresourceTopicExpanded.set(expandedTopics);
  }

  isExpertGeoresourceTopicExpanded(topicId: string): boolean {
    return this.expertGeoresourceTopicExpanded().has(topicId);
  }

  setExpertIndicatorSearch(search: string) {
    this.expertIndicatorSearch.set(search);
    if (search.trim()) {
      this.expertTopicExpanded.set(
        new Set(this.collectExpertTopicIds(this.filteredExpertTopics())),
      );
    }
  }

  setExpertGeoresourceSearch(search: string) {
    this.expertGeoresourceSearch.set(search);
    if (search.trim()) {
      this.expertGeoresourceTopicExpanded.set(
        new Set(this.collectExpertTopicIds(this.filteredExpertGeoresourceTopics())),
      );
    }
  }

  async loadExpertIndicators() {
    if (this.expertIndicatorsLoaded || this.isLoadingExpertIndicators()) {
      return;
    }

    this.isLoadingExpertIndicators.set(true);
    this.expertIndicatorsError.set('');
    try {
      const [indicatorsResponse, topics] = await Promise.all([
        fetch(PUBLIC_INDICATORS_URL, { headers: { Accept: 'application/json' } }),
        this.fetchExpertTopicDefinitions(),
      ]);
      if (!indicatorsResponse.ok) {
        throw new Error(`Indikatoren-API antwortet mit HTTP ${indicatorsResponse.status}.`);
      }

      const indicatorPayload: unknown = await indicatorsResponse.json();
      const indicators = this.parseExpertIndicators(indicatorPayload);
      const topicHierarchy = this.buildExpertTopicHierarchy(topics, indicators);
      this.expertIndicators.set(indicators);
      this.expertTopics.set(topicHierarchy);
      this.expertTopicExpanded.set(new Set());
      this.expertIndicatorsLoaded = true;
    } catch (error) {
      console.error('Öffentliche Indikatoren und Themen konnten nicht geladen werden.', error);
      this.expertIndicatorsError.set(
        'Die öffentliche Indikatorenauswahl konnte nicht geladen werden. Bitte versuchen Sie es erneut.',
      );
    } finally {
      this.isLoadingExpertIndicators.set(false);
    }
  }

  async loadExpertGeoresources() {
    if (this.expertGeoresourcesLoaded || this.isLoadingExpertGeoresources()) {
      return;
    }

    this.isLoadingExpertGeoresources.set(true);
    this.expertGeoresourcesError.set('');
    try {
      const [georesourcesResponse, topics] = await Promise.all([
        fetch(PUBLIC_GEORESOURCES_URL, { headers: { Accept: 'application/json' } }),
        this.fetchExpertTopicDefinitions(),
      ]);
      if (!georesourcesResponse.ok) {
        throw new Error(`Georessourcen-API antwortet mit HTTP ${georesourcesResponse.status}.`);
      }

      const payload: unknown = await georesourcesResponse.json();
      const georesources = this.parseExpertGeoresources(payload);
      const topicHierarchy = this.buildExpertTopicHierarchy(topics, georesources);
      this.expertGeoresources.set(georesources);
      this.expertGeoresourceTopics.set(topicHierarchy);
      this.expertGeoresourceTopicExpanded.set(new Set(this.collectExpertTopicIds(topicHierarchy)));
      this.expertGeoresourcesLoaded = true;
    } catch (error) {
      console.error('Öffentliche Georessourcen und Themen konnten nicht geladen werden.', error);
      this.expertGeoresourcesError.set(
        'Die öffentlichen Georessourcen konnten nicht geladen werden. Bitte versuchen Sie es erneut.',
      );
    } finally {
      this.isLoadingExpertGeoresources.set(false);
    }
  }

  private fetchExpertTopicDefinitions(): Promise<ExpertTopicDefinition[]> {
    if (!this.expertTopicRequest) {
      this.expertTopicRequest = (async () => {
        const response = await fetch(PUBLIC_TOPICS_URL, {
          headers: { Accept: 'application/json' },
        });
        if (!response.ok) {
          throw new Error(`Themen-API antwortet mit HTTP ${response.status}.`);
        }
        return this.parseExpertTopics(await response.json());
      })().catch(error => {
        this.expertTopicRequest = null;
        throw error;
      });
    }

    return this.expertTopicRequest;
  }

  private parseExpertIndicators(payload: unknown): ExpertIndicator[] {
    if (!Array.isArray(payload)) {
      throw new Error('Die Antwort des Indikator-Endpunkts ist keine Liste.');
    }

    return payload.map((item: unknown) => {
      if (typeof item !== 'object' || item === null) {
        throw new Error('Ein Eintrag des Indikator-Endpunkts ist ungültig.');
      }

      const indicator = item as Record<string, unknown>;
      if (
        typeof indicator['indicatorId'] !== 'string' ||
        typeof indicator['indicatorName'] !== 'string' ||
        (typeof indicator['topicReference'] !== 'string' && indicator['topicReference'] !== null)
      ) {
        throw new Error('Ein Indikator enthält keine gültige ID, keinen Namen oder kein Thema.');
      }

      const metadata = indicator['metadata'];
      const metadataDescription =
        typeof metadata === 'object' && metadata !== null
          ? (metadata as Record<string, unknown>)['description']
          : undefined;
      const description =
        typeof metadataDescription === 'string'
          ? metadataDescription
          : typeof indicator['interpretation'] === 'string'
            ? indicator['interpretation']
            : '';

      return {
        id: indicator['indicatorId'],
        name: indicator['indicatorName'],
        description,
        topicReference: indicator['topicReference'],
      };
    });
  }

  private parseExpertGeoresources(payload: unknown): ExpertGeoresource[] {
    if (!Array.isArray(payload)) {
      throw new Error('Die Antwort des Georessourcen-Endpunkts ist keine Liste.');
    }

    return payload.map((item: unknown) => {
      if (typeof item !== 'object' || item === null) {
        throw new Error('Ein Eintrag des Georessourcen-Endpunkts ist ungültig.');
      }

      const georesource = item as Record<string, unknown>;
      if (
        typeof georesource['georesourceId'] !== 'string' ||
        typeof georesource['datasetName'] !== 'string' ||
        (typeof georesource['topicReference'] !== 'string' && georesource['topicReference'] !== null)
      ) {
        throw new Error('Eine Georessource enthält keine gültige ID, keinen Namen oder kein Thema.');
      }

      const metadata = georesource['metadata'];
      const description =
        typeof metadata === 'object' && metadata !== null &&
        typeof (metadata as Record<string, unknown>)['description'] === 'string'
          ? (metadata as Record<string, string>)['description']
          : '';

      return {
        id: georesource['georesourceId'],
        name: georesource['datasetName'],
        description,
        topicReference: georesource['topicReference'],
      };
    });
  }

  private parseExpertTopics(payload: unknown): ExpertTopicDefinition[] {
    if (!Array.isArray(payload)) {
      throw new Error('Die Antwort des Themen-Endpunkts ist keine Liste.');
    }

    const parseTopic = (item: unknown): ExpertTopicDefinition => {
      if (typeof item !== 'object' || item === null) {
        throw new Error('Ein Eintrag des Themen-Endpunkts ist ungültig.');
      }

      const topic = item as Record<string, unknown>;
      if (
        typeof topic['topicId'] !== 'string' ||
        typeof topic['topicName'] !== 'string' ||
        !Array.isArray(topic['subTopics'])
      ) {
        throw new Error('Ein Thema enthält keine gültige ID, keinen Namen oder keine Unterthemenliste.');
      }

      return {
        id: topic['topicId'],
        name: topic['topicName'],
        description: typeof topic['topicDescription'] === 'string' ? topic['topicDescription'] : '',
        subTopics: topic['subTopics'].map(parseTopic),
      };
    };

    return payload.map(parseTopic);
  }

  private buildExpertTopicHierarchy<TEntry extends ExpertCatalogEntry>(
    topics: ExpertTopicDefinition[],
    entries: TEntry[],
  ): ExpertTopic<TEntry>[] {
    const knownTopicIds = new Set<string>();
    const addEntries = (topicList: ExpertTopicDefinition[]): ExpertTopic<TEntry>[] =>
      topicList.flatMap(topic => {
        knownTopicIds.add(topic.id);
        const subTopics = addEntries(topic.subTopics);
        const topicEntries = entries.filter(entry => entry.topicReference === topic.id);
        if (topicEntries.length === 0 && subTopics.length === 0) {
          return [];
        }

        return [{ ...topic, items: topicEntries, subTopics }];
      });

    const hierarchy = addEntries(topics);
    const unassignedEntries = entries.filter(
      entry => !entry.topicReference || !knownTopicIds.has(entry.topicReference),
    );
    if (unassignedEntries.length > 0) {
      hierarchy.push({
        id: '__unassigned__',
        name: 'Ohne Themenzuordnung',
        description: '',
        items: unassignedEntries,
        subTopics: [],
      });
    }

    return hierarchy;
  }

  private collectExpertTopicIds<TEntry extends ExpertCatalogEntry>(
    topics: ExpertTopic<TEntry>[],
  ): string[] {
    return topics.flatMap(topic => [topic.id, ...this.collectExpertTopicIds(topic.subTopics)]);
  }

  private filterExpertTopicHierarchy<TEntry extends ExpertCatalogEntry>(
    topics: ExpertTopic<TEntry>[],
    search: string,
  ): ExpertTopic<TEntry>[] {
    const keywords = search.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
    if (keywords.length === 0) {
      return topics;
    }

    return topics.flatMap(topic => {
      const items = topic.items.filter(entry => {
        const name = entry.name.toLocaleLowerCase();
        const description = entry.description.toLocaleLowerCase();
        return keywords.every(keyword => name.includes(keyword) || description.includes(keyword));
      });
      const subTopics = this.filterExpertTopicHierarchy(topic.subTopics, search);
      return items.length > 0 || subTopics.length > 0 ? [{ ...topic, items, subTopics }] : [];
    });
  }

  selectFirstIndicator() {
    const firstIndicator = this.komMonitorInstanceConfig().indicatorGroups
      .flatMap(group => group.indicators)[0];
    if (firstIndicator) {
      this.selectIndicator(firstIndicator.id);
    }
  }

  toggleProfile() {
    this.profile.update(p => p === 'simple' ? 'expert' : 'simple');
    if (this.profile() === 'expert') {
      void this.loadExpertIndicators();
      void this.loadExpertGeoresources();
    }

    // Switching profiles resets the area to "no starting point".
    this.noStartPointSelected = true;
    this.config.area = '';
    this.config.lat = Number.NaN;
    this.config.lon = Number.NaN;
    this.activeAreaTab = this.locationTabEnabled ? 'location' : 'selection';
    this.searchTerm = '';
    this.searchResults = [];
    this.searchError = '';
    this.detectedLocation = null;
    this.showLocationDetails = false;
    this.config.georesources = [];
  }

  nextStep() {
    if (this.currentStep() < this.steps.length - 1 && !this.isStepTransitioning()) {
      // Prevent double-navigation: if a real horizontal swipe triggered
      // navigation, the synthetic click from that swipe (~300ms after touchend
      // on iOS) could also fire. isGestureSwipe is only true for genuine
      // horizontal swipes, while isStepTransitioning() (checked above) covers
      // the ~600ms animation window.
      if (this.isGestureSwipe) return;
      this.markStepCompleted(this.currentStep());
      this.navigateWithAnimation('next');
    }
  }

  showConfetti() {
    if (this.profile() === 'expert') {
      return;
    }

    // Einfache CSS-basierte Konfetti-Animation
    const colors = ['#10b981', '#3b82f6', '#f59e0b', '#ef4444', '#8b5cf6'];
    const container = document.body;
    
    for (let i = 0; i < 50; i++) {
      const confetti = document.createElement('div');
      confetti.className = 'confetti-piece';
      confetti.style.left = Math.random() * 100 + 'vw';
      confetti.style.backgroundColor = colors[Math.floor(Math.random() * colors.length)];
      confetti.style.animationDelay = Math.random() * 2 + 's';
      confetti.style.transform = `rotate(${Math.random() * 360}deg)`;
      container.appendChild(confetti);
      
      // Nach Animation entfernen
      setTimeout(() => confetti.remove(), 4000);
    }
  }

  prevStep() {
    if (this.currentStep() > 0 && !this.isStepTransitioning()) {
      if (this.isGestureSwipe) return;
      this.navigateWithAnimation('prev');
    }
  }

  getExpertFeatures() {
    return this.data.expertSpatialUnits.find(l => l.id === this.expertSelectedLevel)?.features || [];
  }

  // Build a query string from all summary values and open the target application in a new tab
  openExternalApp() {
    const base = this.komMonitorInstanceConfig().externalAppUrl;
    const params = new URLSearchParams();
    const selectedIndicator = this.config.indicator
      ? this.getIndicatorById(this.config.indicator)
      : undefined;
    params.set('share', 'true');

    if (this.noStartPointSelected) {
      const { lat, lon, zoom } = this.komMonitorInstanceConfig().initialMapView;
      params.set('lat', String(lat));
      params.set('lon', String(lon));
      params.set('zoom', String(zoom));
    } else if (this.detectedLocation?.coords) {
      params.set('lat', String(this.detectedLocation.coords.latitude));
      params.set('lon', String(this.detectedLocation.coords.longitude));
      params.set('zoom', '18');
    } else if (this.config.area) {
      params.set('lat', String(this.config.lat));
      params.set('lon', String(this.config.lon));
      params.set('zoom', '18');
      params.set('placeName', this.config.area);
    }

    // Map style & view
    const baseLayer = this.komMonitorInstanceConfig().mapStyles.find(
      style => style.id === this.config.baseLayer,
    );
    if (baseLayer) params.set('baseLayer', baseLayer.externalName);
    if (this.config.viewMode) params.set('viewMode', this.config.viewMode);

    // georesources (comma separated list)
    if (this.config.georesources && this.config.georesources.length) params.set('georesources', this.config.georesources.join(','));

    // Visual style & audio
    params.set('symbolStyle', this.config.symbolStyle);
    params.set('speechOutput', this.config.speechOutput ? 'true' : 'false');

    params.set('application', String(selectedIndicator?.metadata?.['application'] || 'dikomall'));
    params.set('ind', this.config.indicator || 'dikomall');
    params.set('hideIndicator', this.config.indicator ? 'false' : 'true');

    const url = `${base}?${params.toString()}`;
    window.open(url, '_blank');
  }

  getPreviewPlaceImage(): string {
    return this.komMonitorInstanceConfig().placeGroups
      .flatMap(group => group.places)[0]?.imagePath
      || this.komMonitorInstanceConfig().visualPreviewPhoto;
  }

  getPreviewPlaceName(): string {
    return this.komMonitorInstanceConfig().placeGroups
      .flatMap(group => group.places)[0]?.name
      || 'Beispielort';
  }

  // --- MOBILE OPTIMIZATION: Accordion for landmark categories ---
  toggleLandmarkCategoryExpansion(categoryId: string) {
    const expanded = new Set(this.categoryExpanded());
    if (expanded.has(categoryId)) {
      expanded.delete(categoryId);
    } else {
      expanded.add(categoryId);
    }
    this.categoryExpanded.set(expanded);
  }

  isCategoryExpanded(categoryId: string): boolean {
    return this.categoryExpanded().has(categoryId);
  }

  toggleIndicatorGroupExpansion(categoryId: string) {
    const expanded = new Set(this.indicatorGroupExpanded());
    if (expanded.has(categoryId)) {
      expanded.delete(categoryId);
    } else {
      expanded.add(categoryId);
    }
    this.indicatorGroupExpanded.set(expanded);
  }

  isIndicatorGroupExpanded(categoryId: string): boolean {
    return this.indicatorGroupExpanded().has(categoryId);
  }

  // --- MOBILE OPTIMIZATION: Swipe gesture navigation with visual feedback ---

  onTouchStart(e: TouchEvent) {
    if (!this.data.swipeConfig.enabled || e.touches.length !== 1 || this.isStepTransitioning()) {
      return;
    }
    // Ignore touches that originate on interactive elements (buttons,
    // inputs, links) — these should not trigger swipe tracking.
    // Touch listeners are attached as { passive: true } via Renderer2.listen
    // in ngAfterViewInit (not @HostListener), which prevents iOS Safari from
    // suppressing the synthetic click event that fires ~300ms after touchend.
    const target = e.target as HTMLElement;
    if (target.closest('button, input, select, textarea, a, [role="button"], .tts-button')) {
      return;
    }
    const touch = e.touches[0];
    this.touchStartX = touch.clientX;
    this.touchStartY = touch.clientY;
    this.touchStartTime = Date.now();
    this.isSwiping.set(true);
    this.isGestureSwipe = false;
    this.swipeOffset.set(0);
    // Add class to prevent iOS touch-action/transform bug on content div
    this.wizardStepContent?.nativeElement.classList.add('is-swiping');
    // Dismiss swipe hint on first interaction
    if (this.showSwipeHint()) {
      this.showSwipeHint.set(false);
      this.swipeHintDismissed.set(true);
    }
  }

  /**
   * Passive touchmove handler — attached via Renderer2.listen with
   * { passive: true } in ngAfterViewInit. Using a passive listener
   * tells iOS Safari that preventDefault() will NOT be called, which
   * prevents iOS from suppressing the subsequent synthetic click
   * event — the root cause of button taps failing on iOS.
   *
   * Signal updates are deferred via requestAnimationFrame to avoid
   * triggering Angular change detection during the passive touchmove
   * event, keeping the main thread free.
   */
  private onPassiveTouchMove(e: TouchEvent) {
    if (!this.data.swipeConfig.enabled || this.isStepTransitioning()) {
      return;
    }
    if (e.touches.length !== 1 || !this.isSwiping()) {
      return;
    }
    const touch = e.touches[0];
    const deltaX = touch.clientX - this.touchStartX;
    const deltaY = touch.clientY - this.touchStartY;

    // Only show swipe feedback when horizontal movement clearly exceeds vertical
    // This prevents the screen from moving left/right during vertical scrolling
    if (Math.abs(deltaX) > Math.abs(deltaY) && Math.abs(deltaX) > 10) {
      this.isGestureSwipe = true;
      this.pendingDeltaX = deltaX;
      // Defer signal write to next animation frame to avoid triggering
      // Angular change detection during the passive touchmove event
      if (this.rafId === null) {
        this.rafId = requestAnimationFrame(() => {
          this.swipeOffset.set(this.pendingDeltaX);
          this.rafId = null;
        });
      }
    }
  }

  onTouchEnd() {
    if (!this.data.swipeConfig.enabled) {
      this.cleanupSwipeState();
      return;
    }

    // Cancel any pending RAF update
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    const delta = this.swipeOffset();
    const threshold = this.data.swipeConfig.threshold;
    const elapsed = Date.now() - this.touchStartTime;
    const velocity = elapsed > 0 ? Math.abs(delta) / elapsed : 0;
    const minVelocity = this.data.swipeConfig.minSwipeVelocity;

    // Determine if swipe should trigger step change
    const shouldNavigate = Math.abs(delta) >= threshold || (velocity >= minVelocity && Math.abs(delta) > 10);

    // Only navigate if a genuine horizontal swipe was detected.
    // isGestureSwipe is only true if touchmove exceeded 10px horizontally,
    // so taps (where the finger barely moved) never trigger navigation.
    if (shouldNavigate && this.isGestureSwipe) {
      if (delta < 0 && this.currentStep() < this.steps.length - 1) {
        this.navigateWithAnimation('next');
      } else if (delta > 0 && this.currentStep() > 0) {
        this.navigateWithAnimation('prev');
      }
    }

    // Clean up all swipe state. The synthetic click fires ~300ms after
    // touchend on iOS; thanks to passive listeners (see ngAfterViewInit),
    // that click is NOT suppressed. If a swipe triggered navigation,
    // isStepTransitioning() (set by navigateWithAnimation) guards
    // nextStep()/prevStep() against double-navigation within the ~600ms
    // transition window.
    this.cleanupSwipeState();
  }

  onTouchCancel() {
    // Handle interrupted touch (phone call, browser UI, etc.)
    this.cleanupSwipeState();
  }

  /**
   * Reset all swipe-related state and restore touch-action on the
   * content element. Called from touchend and touchcancel.
   */
  private cleanupSwipeState() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.pendingDeltaX = 0;
    this.swipeOffset.set(0);
    this.isSwiping.set(false);
    this.isGestureSwipe = false;
    // Remove the class that prevents iOS touch-action/transform bug
    this.wizardStepContent?.nativeElement.classList.remove('is-swiping');
  }

  // --- Animated step navigation (unified for swipe, buttons, and nav bar) ---

  private navigateWithAnimation(direction: 'next' | 'prev') {
    if (this.isStepTransitioning()) return;

    // Reset all swipe state before starting transition
    this.cleanupSwipeState();

    const target = direction === 'next' ? this.currentStep() + 1 : this.currentStep() - 1;
    if (target < 0 || target >= this.steps.length) return;

    this.isStepTransitioning.set(true);
    this.stepDirection.set(direction);
    this.stepTransitionState.set('exiting');

    const duration = this.data.swipeConfig.animationDuration;
    const halfDuration = duration / 2;

    // Phase 1: Exit animation (slide current step out)
    setTimeout(() => {
      this.currentStep.set(target);
      this.stepTransitionState.set('entering');

      // Phase 2: Enter animation (slide new step in)
      setTimeout(() => {
        this.stepTransitionState.set('idle');
        this.isStepTransitioning.set(false);

        // TTS feedback
        if (this.ttsService.isTtsActive()) {
          const title = this.t().steps[this.originalStepIndex]?.title || '';
          const label = direction === 'next' ? this.t().ui.nextStepLabel : this.t().ui.prevStepLabel;
          this.ttsService.speak(label + ' ' + title);
        }

        // Confetti on final step
        const isFinalStep = this.currentStep() === this.steps.length - 1;
        if (isFinalStep && this.profile() === 'simple' && this.data.celebrateAnimation) {
          this.showConfetti();
        }
      }, halfDuration);
    }, halfDuration);
  }

  // --- Helper methods for template bindings ---

  // Whether a step transition is in progress
  isStepTransitioning = signal(false);

  // CSS class for step content based on transition state
  getStepContentClass(): string {
    const state = this.stepTransitionState();
    const dir = this.stepDirection();
    if (state === 'exiting') {
      return dir === 'next' ? 'wizard-step-exit-next' : 'wizard-step-exit-prev';
    }
    if (state === 'entering') {
      return 'wizard-step-enter';
    }
    return '';
  }

  // Swipe transform for real-time feedback (returns empty string during transition)
  getSwipeTransform(): string {
    if (this.stepTransitionState() !== 'idle') return '';
    const offset = this.swipeOffset();
    if (offset === 0) return ''; // No transform when not swiping — prevents iOS
    // compositing layer bug where transform + will-change captures all touches
    // Apply a slight resistance factor for natural feel
    const resistance = 0.7;
    return `translateX(${offset * resistance}px)`;
  }

  // Transition style — 'none' during swipe for real-time feedback
  getTransitionStyle(): string {
    if (this.isSwiping() && this.swipeOffset() !== 0) {
      return 'none';
    }
    return '';
  }

  // Swipe hint lifecycle
  ngAfterViewInit() {
    // Show swipe hint after delay if enabled and not dismissed
    if (this.data.swipeConfig.showSwipeHint && !this.swipeHintDismissed()) {
      const hintDelay = this.data.swipeConfig.swipeHintDelay;
      const hintDuration = this.data.swipeConfig.swipeHintDuration;
      setTimeout(() => {
        if (!this.swipeHintDismissed()) {
          this.showSwipeHint.set(true);
          setTimeout(() => {
            if (!this.swipeHintDismissed()) {
              this.showSwipeHint.set(false);
            }
          }, hintDuration);
        }
      }, hintDelay);
    }

    // Attach PASSIVE touch event listeners ONLY when swipe is enabled.
    //
    // CRITICAL iOS FIX: Angular's @HostListener creates non-passive listeners
    // that CANNOT be marked as passive. On iOS Safari, any non-passive
    // touchstart/touchend listener on an element causes iOS to suppress
    // the synthetic click event (~300ms tap delay), which broke ALL button
    // taps and selections on iPhone/iPad — even when swipe gestures were
    // disabled in the config.
    //
    // By using Renderer2.listen with { passive: true } and conditionally
    // attaching only when swipeConfig.enabled is true, we ensure:
    // 1. When swipe is DISABLED (default): zero touch listeners attached →
    //    no iOS click suppression, all taps work on all devices.
    // 2. When swipe is ENABLED: passive listeners allow real-time swipe
    //    feedback without iOS click suppression.
    //
    // All listeners are attached to wizardStepContent (the .wizard-step-content
    // div), NOT the host element, so footer/header buttons are never affected.
    if (this.data.swipeConfig.enabled && this.wizardStepContent) {
      const el = this.wizardStepContent.nativeElement;
      this.touchStartUnlisten = this.renderer.listen(
        el, 'touchstart', this.onTouchStart.bind(this), { passive: true }
      );
      this.touchMoveUnlisten = this.renderer.listen(
        el, 'touchmove', this.onPassiveTouchMove.bind(this), { passive: true }
      );
      this.touchEndUnlisten = this.renderer.listen(
        el, 'touchend', this.onTouchEnd.bind(this), { passive: true }
      );
      this.touchCancelUnlisten = this.renderer.listen(
        el, 'touchcancel', this.onTouchCancel.bind(this), { passive: true }
      );
    }
  }

  // Clean up on destroy
  ngOnDestroy() {
    // Cancel any pending animation frame
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    // Remove all dynamically attached passive touch listeners
    this.touchStartUnlisten?.();
    this.touchMoveUnlisten?.();
    this.touchEndUnlisten?.();
    this.touchCancelUnlisten?.();
  }
}

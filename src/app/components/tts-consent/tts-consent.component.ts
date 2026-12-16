import { Component, OnInit, OnDestroy, signal, computed, inject, HostListener } from '@angular/core';
import { CommonModule } from '@angular/common';
import { Router, ActivatedRoute } from '@angular/router';
import { TtsService } from '../../services/tts.service';
import { AccessibilityService } from '../../services/accessibility.service';
import { TEXTS, ProfileType, DATA_CONFIG } from '../../app.config.data';

@Component({
  selector: 'app-tts-consent',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './tts-consent.component.html',
  styleUrls: ['./tts-consent.component.css']
})
export class TtsConsentComponent implements OnInit, OnDestroy {
  showStartButton = false;
  ttsChoiceMade = false; // Track if user made a TTS choice (yes/no)
  returnStep: string | null = null;
  profile = signal<ProfileType>('simple');
  t = computed(() => TEXTS[this.profile()]);
  data = DATA_CONFIG;
  fontDropdownOpen = signal(false);

  // Accessibility settings (using AccessibilityService)
  private accessibilityService = inject(AccessibilityService);

  // Local signals removed - now using AccessibilityService

  constructor(
    public ttsService: TtsService,
    private router: Router,
    private route: ActivatedRoute
  ) {}

  ngOnInit() {
    // Falls TTS bereits aktiv ist (z.B. Rückkehr aus dem Wizard), direkt Einstellungen zeigen
    if (this.ttsService.isTtsActive()) {
      this.showStartButton = true;
      // Kurze Verzögerung, damit die Stimmen geladen sind
      setTimeout(() => this.greet(), 500);
    }

    // Merken, zu welchem Schritt wir zurückkehren müssen
    this.returnStep = this.route.snapshot.queryParamMap.get('returnStep');
  }

  ngOnDestroy() {
    clearTimeout(this.closeFlagTimer);
  }

  /**
   * Timestamp of the last dropdown trigger interaction (toggle or select).
   * Uses a time-based window instead of a boolean flag because on iOS,
   * click events can be suppressed by touchmove — a boolean flag may
   * never be consumed, leaving the dropdown permanently open.
   */
  private lastTriggerTime = 0;

  /** Timer handle for resetting the trigger debounce window. */
  private closeFlagTimer: any = null;

  /**
   * Close dropdown when clicking or tapping outside.
   * On iOS, click events can be suppressed by touchmove; we also
   * listen to document:touchend as a fallback.
   */
  @HostListener('document:click')
  onDocumentClick() {
    if (this.isWithinTriggerWindow()) return;
    this.fontDropdownOpen.set(false);
  }

  @HostListener('document:touchend', ['$event'])
  onDocumentTouchEnd(e: TouchEvent) {
    // iOS fallback: click may be suppressed, so close on touchend outside dropdown
    if (this.isWithinTriggerWindow()) return;
    if (!this.fontDropdownOpen()) return;

    const target = e.changedTouches[0]?.target as HTMLElement;
    if (target && !target.closest('.font-dropdown-container')) {
      this.fontDropdownOpen.set(false);
    }
  }

  /**
   * Check whether we're within the 500ms debounce window after
   * a trigger interaction. This covers the iOS 300ms click delay
   * plus margin for both click and touchend event types.
   */
  private isWithinTriggerWindow(): boolean {
    return Date.now() - this.lastTriggerTime < 500;
  }

  /** Set the trigger timestamp and start the reset timer. */
  private setTriggerDebounce() {
    this.lastTriggerTime = Date.now();
    clearTimeout(this.closeFlagTimer);
    this.closeFlagTimer = setTimeout(() => {
      this.lastTriggerTime = 0;
    }, 500);
  }

  // Methods moved to use AccessibilityService
  getGermanVoices(): SpeechSynthesisVoice[] {
    return this.ttsService.getVoices().filter(v => v.lang.startsWith('de'));
  }

  getSelectedVoiceName(): string {
    return this.ttsService.getSelectedVoice()?.name || '';
  }

  getAvatarUrl(voiceName: string): string {
    // Wir nutzen freundliche Emojis als Avatare, basierend auf dem Namen der Stimme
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

  selectVoice(voice: SpeechSynthesisVoice) {
    this.ttsService.setVoice(voice);
    this.greet();
  }

  private greet() {
    if (this.ttsService.isTtsActive()) {
      this.ttsService.speak(this.t().ui.ttsGreeting);
    }
  }

  toggleConfirmSelection() {
    if (this.ttsService.isConfirmSelectionActive()) {
      this.ttsService.disableConfirmSelection();
    } else {
      this.ttsService.enableConfirmSelection();
      this.ttsService.speak(this.t().ui.confirmSelectionLabel + " " + this.t().ui.audioConfirmOn);
    }
  }

  // Volume and rate controls with presets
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

  // Helper methods for determining active state and labels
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

  getVolumeLabel(preset: 'quiet' | 'medium' | 'loud'): string {
    return this.data.ttsLabels.volume[preset];
  }

  getRateLabel(preset: 'slow' | 'normal' | 'fast'): string {
    return this.data.ttsLabels.rate[preset];
  }

  getVolume(): number {
    return this.ttsService.getVolume();
  }

  getRate(): number {
    return this.ttsService.getRate();
  }

  // Accessibility settings (using AccessibilityService)
  setFontSize(size: any) {
    this.accessibilityService.setFontSize(size);
  }

  setFontFamily(family: any) {
    this.accessibilityService.setFontFamily(family);
  }

  // Font dropdown methods
  toggleFontDropdown() {
    this.fontDropdownOpen.update(open => !open);
    this.setTriggerDebounce();
  }

  selectFontFamily(family: any) {
    this.setFontFamily(family);
    this.fontDropdownOpen.set(false);
    this.setTriggerDebounce();
  }

  // Get font label for display
  getFontLabel(fontFamily: string): string {
    const labels = this.data.fontSettings.fontFamilyOptions;
    return labels[fontFamily as keyof typeof labels] || labels.default;
  }

  // Get font class for preview
  getFontPreviewClass(): string {
    const font = this.getFontFamily();
    if (font === 'lexend-deca') return 'lexend-deca-preview';
    if (font === 'lexend-exa') return 'lexend-exa-preview';
    if (font === 'lexend-giga') return 'lexend-giga-preview';
    if (font === 'open-dyslexic') return 'dyslexic-preview';
    return 'default-preview';
  }

  getFontSize(): string {
    return this.accessibilityService.getFontSize();
  }

  getFontFamily(): string {
    return this.accessibilityService.getFontFamily();
  }

  enableTts() {
    this.ttsService.enableTts();
    this.showStartButton = true;
    this.ttsChoiceMade = true;
    // Begrüßung erfolgt automatisch
    setTimeout(() => this.greet(), 100);
  }

  resetTts() {
    this.ttsService.disableTts();
    this.showStartButton = false;
  }

  disableTts() {
    // Disable TTS but stay on page to let user adjust font settings
    this.ttsService.disableTts();
    this.ttsChoiceMade = true;
    this.showStartButton = false;
  }

  startApp() {
    this.navigateToApp();
  }

  private navigateToApp() {
    const queryParams = this.returnStep ? { step: this.returnStep } : {};
    this.router.navigate(['/wizard'], { queryParams });
  }
}

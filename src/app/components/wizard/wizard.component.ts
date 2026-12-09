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
import { SIMPLE_MODE_CONFIG } from '../../simple-mode.config';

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
  template: `
    <!-- NOTE: overflow-hidden is intentionally removed from this root div.
         On iOS Safari, overflow:hidden on a container with position:fixed
         children (the header and footer) causes the fixed elements to
         capture all touch events and prevent clicks from reaching the
         main content. The .wizard-step-wrapper inside <main> already has
         its own overflow-hidden for swipe animation clipping. -->
    <div class="min-h-screen bg-slate-50 text-slate-800 pb-28 relative flex flex-col" style="font-family: var(--font-family-body);">
      
      <!-- Top Bar -->
      <header class="bg-white sticky top-0 z-40 shadow-sm safe-area-top" role="banner">
        <div class="px-4 py-3 flex items-center justify-between">
          <h1 class="text-lg font-bold text-slate-900 truncate flex-1" [attr.aria-label]="t().ui.appTitle">
            {{ t().ui.appTitle }}
            <app-tts-icon [text]="t().ui.appTitle"></app-tts-icon>
          </h1>
          <div class="flex items-center gap-2">
            <!-- TTS Settings Toggle -->
            <div class="relative">
              <button
                (click)="goToTtsSettings()"
                class="p-2 rounded-full border transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500"
                [class.bg-emerald-500]="ttsService.isTtsActive()"
                [class.text-white]="ttsService.isTtsActive()"
                [class.bg-white]="!ttsService.isTtsActive()"
                [class.text-slate-600]="!ttsService.isTtsActive()"
                title="Vorleseeinstellungen"
              >
                <svg xmlns="http://www.w3.org/2000/svg" height="20" viewBox="0 -960 960 960" width="20" fill="currentColor">
                  <path d="M560-131v-82q90-26 145-100t55-167q0-93-55-167T560-747v-82q123 28 201.5 125.5T840-480q0 127-78.5 224.5T560-131ZM120-360v-240h160l200-200v640L280-360H120Zm440 40v-320q47 15 73.5 56.5T660-480q0 47-26.5 88.5T560-320ZM400-606l-86 86H200v80h114l86 86v-252ZM300-480Z"/>
                </svg>
              </button>
            </div>

            <button
              (click)="toggleProfile()"
              class="ml-2 px-3 py-1.5 rounded-full text-xs font-bold border transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500"
              [class.bg-slate-900]="profile() === 'expert'"
              [class.text-white]="profile() === 'expert'"
              [class.bg-emerald-100]="profile() === 'simple'"
              [class.text-emerald-800]="profile() === 'simple'"
              [class.border-transparent]="profile() === 'expert'"
              [class.border-emerald-200]="profile() === 'simple'"
            >
              {{ t().ui.profileLabel }}
            </button>
          </div>
        </div>
        <div class="h-1.5 w-full bg-slate-100" role="progressbar">
          <div class="h-full bg-emerald-500 transition-all duration-500 ease-out" [style.width.%]="progressPercentage()"></div>
        </div>
        <!-- Step Navigator - Direct Jump Navigation -->
        <nav class="bg-slate-50 border-t border-slate-200 px-2 py-2 overflow-x-auto" role="navigation" aria-label="Schritt-Navigation">
          <div class="flex items-center justify-center gap-1 min-w-max">
            <button
              *ngFor="let stepInfo of stepsInfo; let i = index"
              (click)="goToStep(i)"
              [disabled]="isStepTransitioning()"
              class="flex items-center justify-center px-2.5 py-2 rounded-lg text-xs font-bold transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500"
              [class.bg-emerald-600]="currentStep() === i"
              [class.text-white]="currentStep() === i"
              [class.bg-slate-200]="currentStep() !== i && isStepCompleted(i)"
              [class.text-slate-700]="currentStep() !== i && isStepCompleted(i)"
              [class.bg-slate-100]="currentStep() !== i && !isStepCompleted(i)"
              [class.text-slate-500]="currentStep() !== i && !isStepCompleted(i)"
              [attr.aria-label]="getStepAriaLabel(i)"
            >
              <!-- Step number (always visible) -->
              <span class="flex items-center justify-center rounded-full mr-1.5 shrink-0 transition-all duration-200"
                [class]="numberSizeClass"
                [class.bg-white]="currentStep() === i"
                [class.bg-emerald-100]="currentStep() !== i && isStepCompleted(i)"
                [class.bg-slate-200]="currentStep() !== i && !isStepCompleted(i)"
              >
                {{ i + 1 }}
              </span>
              <!-- Icon or short label on medium screens and up -->
              <span class="hidden sm:inline-flex items-center justify-center shrink-0 transition-all duration-200"
                [class]="iconSizeClass">
                <svg *ngIf="data.stepIndicators[enabledStepIndex(i)]?.icon" xmlns="http://www.w3.org/2000/svg" class="w-full h-full" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" [attr.d]="data.stepIndicators[enabledStepIndex(i)]?.icon" />
                </svg>
                <span *ngIf="!data.stepIndicators[enabledStepIndex(i)]?.icon && data.stepIndicators[enabledStepIndex(i)]?.shortLabel" class="text-[10px] font-normal sm:text-xs md:text-sm">
                  {{ data.stepIndicators[enabledStepIndex(i)]?.shortLabel }}
                </span>
              </span>
            </button>
          </div>
        </nav>
      </header>

      <!-- Main Content -->
      <main class="flex-1 container mx-auto max-w-4xl px-4 py-6 animate-fade-in focus:outline-none" role="main" id="main-content">
        <!-- Step Header -->
        <div class="mb-6 text-center">
          <span class="text-xs font-bold uppercase tracking-wider text-emerald-600 mb-1 block">
            {{ t().ui.stepIndicator }} {{ currentStep() + 1 }} {{ t().ui.stepIndicatorSeparator }} {{ steps.length }}
            <app-tts-icon [text]="t().ui.stepIndicator + ' ' + (currentStep() + 1) + ' ' + t().ui.stepIndicatorSeparator + ' ' + steps.length"></app-tts-icon>
          </span>
          <h2 class="text-2xl font-bold mb-2 text-slate-900 leading-tight">
            {{ t().steps[originalStepIndex].title }}
            <app-tts-icon [text]="t().steps[originalStepIndex].title"></app-tts-icon>
          </h2>
          <p *ngIf="t().steps[originalStepIndex].description" class="text-slate-500 text-base md:text-lg max-w-lg mx-auto">
            {{ t().steps[originalStepIndex].description }}
            <app-tts-icon [text]="t().steps[originalStepIndex].description"></app-tts-icon>
          </p>
        </div>

        <div class="wizard-step-wrapper relative overflow-hidden"
             [style.--wizard-half-duration.px]="(data.swipeConfig.animationDuration / 2)">
          <div #wizardStepContent class="wizard-step-content"
               [class]="getStepContentClass()"
               [style.transform]="getSwipeTransform()"
               [style.transition]="getTransitionStyle()"
               [style.touch-action]="data.swipeConfig.preventScroll ? 'pan-y' : 'auto'">

            <div [ngSwitch]="originalStepIndex">

            <!-- STEP 0: BEREICH (War Step 2 im Original-Code, aber Case 0 hier) -->
          <div *ngSwitchCase="0" class="max-w-lg mx-auto">
            
            <div class="flex rounded-xl bg-slate-100 p-1 mb-6 shadow-inner">
              
              <button (click)="activateAreaTab('selection')"
                class="flex-1 py-2.5 px-4 rounded-lg text-sm font-bold transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500"
                [class.bg-white]="activeAreaTab === 'selection'" [class.text-slate-900]="activeAreaTab === 'selection'" [class.shadow-sm]="activeAreaTab === 'selection'" [class.text-slate-500]="activeAreaTab !== 'selection'" [class.hover:text-slate-700]="activeAreaTab !== 'selection'">
                <span class="flex items-center justify-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" [attr.d]="data.icons.tabList" /></svg>
                  <span class="hidden sm:inline">{{ t().areas.tabSelection }}</span>
                  <app-tts-icon [text]="t().areas.tabSelection"></app-tts-icon>
                </span>
              </button>
              <button *ngIf="geolocationAvailable" (click)="activateAreaTab('location')"
                class="flex-1 py-2.5 px-4 rounded-lg text-sm font-bold transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500"
                [class.bg-white]="activeAreaTab === 'location'" [class.text-slate-900]="activeAreaTab === 'location'" [class.shadow-sm]="activeAreaTab === 'location'" [class.text-slate-500]="activeAreaTab !== 'location'" [class.hover:text-slate-700]="activeAreaTab !== 'location'">
                <span class="flex items-center justify-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" [attr.d]="data.icons.tabLocation" /></svg>
                  <span class="hidden sm:inline">{{ t().areas.tabLocation }}</span>
                  <app-tts-icon [text]="t().areas.tabLocation"></app-tts-icon>
                </span>
              </button>
              <button (click)="activateAreaTab('search')"
                class="flex-1 py-2.5 px-4 rounded-lg text-sm font-bold transition-all focus:outline-none focus:ring-2 focus:ring-emerald-500"
                [class.bg-white]="activeAreaTab === 'search'" [class.text-slate-900]="activeAreaTab === 'search'" [class.shadow-sm]="activeAreaTab === 'search'" [class.text-slate-500]="activeAreaTab !== 'search'" [class.hover:text-slate-700]="activeAreaTab !== 'search'">
                <span class="flex items-center justify-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" [attr.d]="data.icons.tabSearch" /></svg>
                  <span class="hidden sm:inline">{{ t().areas.tabSearch }}</span>
                  <app-tts-icon [text]="t().areas.tabSearch"></app-tts-icon>
                </span>
              </button>
            </div>

            <!-- Tab Content Location -->
            <div *ngIf="activeAreaTab === 'location' && geolocationAvailable && data.areaOptions.location.enabled" class="animate-fade-in">
              <div class="bg-blue-50 border border-blue-100 rounded-2xl p-6 text-center">
                <div class="w-16 h-16 bg-blue-100 rounded-full flex items-center justify-center mx-auto mb-4 text-blue-600 relative">
                  <svg *ngIf="!isDetectingLocation" xmlns="http://www.w3.org/2000/svg" class="h-8 w-8" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" [attr.d]="data.icons.tabLocation" /></svg>
                  <div *ngIf="isDetectingLocation" class="animate-spin h-8 w-8 border-4 border-blue-600 border-t-transparent rounded-full"></div>
                </div>
                <div *ngIf="!detectedLocation">
                  <h3 class="text-xl font-bold text-blue-900 mb-2">
                    {{ t().areas.locationBtnStart }}
                    <app-tts-icon [text]="t().areas.locationBtnStart"></app-tts-icon>
                  </h3>
                  <p class="text-blue-700/80 mb-6">
                    {{ t().areas.locationDesc }}
                    <app-tts-icon [text]="t().areas.locationDesc"></app-tts-icon>
                  </p>
                  <button (click)="detectLocation()" [disabled]="isDetectingLocation" class="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3 px-6 rounded-xl shadow-md transition-transform active:scale-95 flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed">
                    <span>{{ t().areas.locationBtnStart }}</span>
                    <app-tts-icon [text]="t().areas.locationBtnStart"></app-tts-icon>
                  </button>
                  <p *ngIf="locationError" class="text-red-500 text-sm mt-3 font-medium bg-red-50 p-2 rounded border border-red-100">
                    {{ locationError }}
                    <app-tts-icon [text]="locationError"></app-tts-icon>
                  </p>
                </div>
                <div *ngIf="detectedLocation" class="animate-scale-in">
                  <h3 class="text-xl font-bold text-emerald-800 mb-1">
                    {{ t().ui.locationFound }}
                    <app-tts-icon [text]="t().ui.locationFound"></app-tts-icon>
                  </h3>
                  <p class="text-blue-900/70 mb-4 text-sm font-medium">
                    {{ detectedLocation.address || (detectedLocation.coords.latitude.toFixed(4) + ', ' + detectedLocation.coords.longitude.toFixed(4)) }}
                    <app-tts-icon [text]="detectedLocation.address || t().ui.coordinatesFound"></app-tts-icon>
                  </p>
                  <button (click)="useLocation()" class="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3 px-6 rounded-xl shadow-md transition-transform active:scale-95 flex items-center justify-center gap-2 mb-4">
                    <span>{{ t().areas.locationBtnConfirm }}</span>
                    <app-tts-icon [text]="t().areas.locationBtnConfirm"></app-tts-icon>
                    <svg *ngIf="config.area.includes('Standort') || config.area.includes(detectedLocation.address || '')" xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" /></svg>
                  </button>
                  <button (click)="toggleLocationDetails()" class="text-blue-600 text-sm font-semibold hover:underline flex items-center justify-center gap-1 mx-auto">
                    {{ showLocationDetails ? t().areas.hideDetails : t().areas.showDetails }}
                    <app-tts-icon [text]="showLocationDetails ? t().areas.hideDetails : t().areas.showDetails"></app-tts-icon>
                    <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4 transition-transform duration-200" [class.rotate-180]="showLocationDetails" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" /></svg>
                  </button>
                </div>
              </div>
            </div>

            <!-- Location unavailable message (when disabled by config or browser) -->
            <div *ngIf="activeAreaTab === 'location' && (!geolocationAvailable || !data.areaOptions.location.enabled)" class="animate-fade-in">
              <div class="bg-slate-50 border border-slate-200 rounded-2xl p-8 text-center">
                <div class="w-12 h-12 bg-slate-200 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-500">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                          d="M12 15v2m0 0v2m0-2h2m-2 0h-2zm0 0V9a3 3 0 10-6 0v6m6 0H9m3 0V5m-3 0h6"/>
                  </svg>
                </div>
                <p class="text-slate-500">{{ t().areas.locationUnavailable }}</p>
                <app-tts-icon [text]="t().areas.locationUnavailable"></app-tts-icon>
              </div>
            </div>

            <!-- Tab Content Selection -->
            <div *ngIf="activeAreaTab === 'selection'" class="animate-fade-in">
               <div *ngIf="profile() === 'expert'" class="flex items-center space-x-2 border-b border-slate-200 mb-4">
                 <button (click)="expertSelectionTab = 'favorites'" class="pb-2 px-1 text-sm font-medium transition-colors border-b-2"
                   [class.border-emerald-500]="expertSelectionTab === 'favorites'" [class.text-emerald-700]="expertSelectionTab === 'favorites'" [class.border-transparent]="expertSelectionTab !== 'favorites'" [class.text-slate-500]="expertSelectionTab !== 'favorites'">{{ t().areas.subTabFavorites }}</button>
                 <app-tts-icon [text]="t().areas.subTabFavorites"></app-tts-icon>
                 
                 <button (click)="expertSelectionTab = 'hierarchy'" class="pb-2 px-1 text-sm font-medium transition-colors border-b-2"
                   [class.border-emerald-500]="expertSelectionTab === 'hierarchy'" [class.text-emerald-700]="expertSelectionTab === 'hierarchy'" [class.border-transparent]="expertSelectionTab !== 'hierarchy'" [class.text-slate-500]="expertSelectionTab !== 'hierarchy'">{{ t().areas.subTabAdmin }}</button>
                 <app-tts-icon [text]="t().areas.subTabAdmin"></app-tts-icon>
               </div>
               <h3 *ngIf="profile() === 'simple'" class="text-sm font-bold text-slate-500 uppercase tracking-wider mb-4" id="area-label">
                 {{ t().areas.manualSelectionTitle }}
                 <app-tts-icon [text]="t().areas.manualSelectionTitle"></app-tts-icon>
               </h3>
               
               <div *ngIf="profile() === 'simple' || (profile() === 'expert' && expertSelectionTab === 'favorites')" class="grid grid-cols-1 gap-4">
                  <div *ngFor="let place of data.simplePlaces" class="relative group">
                    <button (click)="toggleArea(place.name)" [attr.aria-pressed]="config.area === place.name"
                      class="w-full relative h-40 rounded-xl overflow-hidden border-2 text-left transition-all focus:outline-none focus:ring-4 focus:ring-emerald-500/50"
                      [class.border-emerald-500]="config.area === place.name" [class.border-transparent]="config.area !== place.name">
                      <div class="absolute inset-0 z-0 bg-cover bg-center transition-transform duration-700 group-hover:scale-105" [style.background-image]="'url(' + place.image + ')'"><div class="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent"></div></div>
                      <div class="absolute bottom-0 left-0 p-4 z-10 w-full flex justify-between items-end">
                        <span class="text-white font-bold text-xl">{{ place.name }}</span>
                        <div *ngIf="config.area === place.name" class="bg-emerald-500 text-white rounded-full p-1 animate-scale-in"><svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" /></svg></div>
                      </div>
                    </button>
                    <div class="absolute top-2 right-2 z-20 bg-white/80 rounded-full">
                      <app-tts-icon [text]="place.ttsText || place.name"></app-tts-icon>
                    </div>
                  </div>
               </div>

               <div *ngIf="profile() === 'expert' && expertSelectionTab === 'hierarchy'" class="space-y-4 bg-white p-4 rounded-xl border border-slate-200">
                  <div>
                    <label class="block text-xs font-semibold text-slate-500 mb-1">
                      {{ t().areas.spatialLevelLabel }}
                      <app-tts-icon *ngIf="t().areas.spatialLevelLabel" [text]="t().areas.spatialLevelLabel || ''"></app-tts-icon>
                    </label>
                    <div class="flex flex-wrap gap-2">
                      <div *ngFor="let level of data.expertSpatialUnits" class="flex items-center gap-1">
                        <button (click)="expertSelectedLevel = level.id"
                          class="px-3 py-2 rounded-lg text-sm font-medium border transition-colors"
                          [class.bg-slate-800]="expertSelectedLevel === level.id" [class.text-white]="expertSelectedLevel === level.id" [class.border-slate-800]="expertSelectedLevel === level.id" [class.bg-white]="expertSelectedLevel !== level.id" [class.text-slate-600]="expertSelectedLevel !== level.id" [class.border-slate-300]="expertSelectedLevel !== level.id">{{ level.name }}</button>
                        <app-tts-icon [text]="level.name"></app-tts-icon>
                      </div>
                    </div>
                  </div>
                  <div class="max-h-60 overflow-y-auto pr-1 custom-scrollbar">
                    <div class="grid grid-cols-2 gap-2">
                       <div *ngFor="let feat of getExpertFeatures()" class="flex items-center gap-1 bg-white border border-slate-200 p-1 rounded">
                         <button (click)="toggleArea(feat)" class="flex-1 p-2 text-sm text-left border-0 transition-colors hover:bg-slate-50 focus:ring-2 focus:ring-emerald-500"
                            [class.bg-emerald-50]="config.area === feat" [class.text-emerald-800]="config.area === feat">
                            {{ feat }}
                         </button>
                         <app-tts-icon [text]="feat"></app-tts-icon>
                       </div>
                    </div>
                  </div>
               </div>
            </div>

            <!-- Tab Content Search -->
            <div *ngIf="activeAreaTab === 'search' && data.areaOptions.search.enabled" class="animate-fade-in space-y-4">
              <div class="relative flex items-center gap-2">
                <div class="relative flex-1">
                  <input type="text" [(ngModel)]="searchTerm" (input)="onSearchInput()" [placeholder]="t().areas.searchPlaceholder"
                    class="w-full pl-4 pr-12 py-4 rounded-xl border-2 focus:border-emerald-500 focus:ring-2 focus:ring-emerald-200 outline-none text-lg shadow-sm bg-white transition-all"
                    [class.border-emerald-500]="config.area === searchTerm && searchTerm.length > 0" [class.border-slate-300]="config.area !== searchTerm">
                  <div class="absolute right-4 top-1/2 transform -translate-y-1/2">
                     <div *ngIf="isSearching" class="animate-spin h-5 w-5 border-2 border-emerald-500 border-t-transparent rounded-full"></div>
                     <svg *ngIf="!isSearching" class="h-6 w-6 text-slate-400" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" [attr.d]="data.icons.tabSearch" /></svg>
                  </div>
                </div>
                <app-tts-icon [text]="t().areas.searchPlaceholder"></app-tts-icon>
              </div>

              <!-- Search error message -->
              <div *ngIf="searchError" class="bg-red-50 border border-red-100 rounded-xl p-4 text-center">
                <p class="text-red-600 text-sm font-medium">{{ searchError }}</p>
                <app-tts-icon [text]="searchError"></app-tts-icon>
              </div>

              <!-- No search results message -->
              <div *ngIf="!isSearching && searchResults.length === 0 && searchTerm.length >= 3 && !searchError" class="bg-slate-50 border border-slate-200 rounded-xl p-4 text-center">
                <p class="text-slate-500 text-sm">{{ t().areas.searchNoResults }}</p>
                <app-tts-icon [text]="t().areas.searchNoResults"></app-tts-icon>
              </div>

              <div *ngIf="searchResults.length > 0" class="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm">
                 <div class="bg-slate-50 px-4 py-2 text-xs font-bold text-slate-500 border-b border-slate-100 uppercase tracking-wider flex justify-between items-center">
                   <span>{{ t().areas.searchResultLabel }}</span>
                   <app-tts-icon [text]="t().areas.searchResultLabel"></app-tts-icon>
                 </div>
                 <div class="divide-y divide-slate-100">
                   <div *ngFor="let result of searchResults" class="flex items-center gap-2 p-2 hover:bg-emerald-50 transition-colors" [class.bg-emerald-50]="config.area === result.display_name">
                     <button (click)="selectSearchResult(result)" class="flex-1 text-left p-2 flex items-start gap-3 group">
                       <div class="mt-0.5 text-slate-400 group-hover:text-emerald-600">
                          <svg *ngIf="result.class === 'place' || result.type === 'administrative'" xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" [attr.d]="data.icons.searchResultPlace" /></svg>
                          <svg *ngIf="result.class === 'building' || result.type === 'house'" xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" [attr.d]="data.icons.searchResultBuilding" /></svg>
                          <svg *ngIf="result.class !== 'place' && result.class !== 'building' && result.type !== 'administrative'" xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" [attr.d]="data.icons.searchResultGeneric" /></svg>
                       </div>
                       <div><span class="block font-medium text-slate-900 text-sm leading-tight">{{ result.display_name }}</span><span class="text-xs text-slate-500">{{ result.type }}</span></div>
                       <div *ngIf="config.area === result.display_name" class="ml-auto text-emerald-600"><svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" /></svg></div>
                     </button>
                     <app-tts-icon [text]="result.display_name"></app-tts-icon>
                   </div>
                 </div>
              </div>
            </div>

            <!-- Search unavailable message (when disabled by config) -->
            <div *ngIf="activeAreaTab === 'search' && !data.areaOptions.search.enabled" class="animate-fade-in">
              <div class="bg-slate-50 border border-slate-200 rounded-2xl p-8 text-center">
                <div class="w-12 h-12 bg-slate-200 rounded-full flex items-center justify-center mx-auto mb-4 text-slate-500">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                          d="M12 15v2m0 0v2m0-2h2m-2 0h-2zm0 0V9a3 3 0 10-6 0v6m6 0H9m3 0V5m-3 0h6"/>
                  </svg>
                </div>
                <p class="text-slate-500">{{ t().areas.searchUnavailable }}</p>
                <app-tts-icon [text]="t().areas.searchUnavailable"></app-tts-icon>
              </div>
            </div>
          </div>

          <!-- STEP 1: BASIS KARTE -->
          <fieldset *ngSwitchCase="1" class="border-0 m-0 p-0">
            <legend class="sr-only">{{ t().steps[0].title }}</legend>
            <div class="grid gap-4" 
                 [ngClass]="{
                   'grid-cols-1 md:grid-cols-3': profile() === 'expert',
                   'grid-cols-1 md:grid-cols-2': profile() === 'simple'
                 }">
              <div *ngFor="let map of data.mapStyles" class="relative group">
                <button 
                  type="button"
                  (click)="selectMapStyle(map.id)"
                  [attr.aria-pressed]="config.mapStyle === map.id"
                  class="relative overflow-hidden rounded-2xl border-2 transition-all duration-200 text-left w-full shadow-sm hover:shadow-md focus:outline-none focus:ring-4 focus:ring-emerald-500/50"
                  [class.border-emerald-500]="config.mapStyle === map.id"
                  [class.border-transparent]="config.mapStyle !== map.id"
                  [ngClass]="{
                     'h-32 md:h-48': profile() === 'expert',
                     'h-40 md:h-64': profile() === 'simple'
                  }"
                >
                  <div class="absolute inset-0 z-0 bg-cover bg-center transition-transform duration-500 group-hover:scale-105"
                       [style.background-image]="'url(' + map.image + ')'">
                       <div class="absolute inset-0 bg-black/40 group-hover:bg-black/30 transition-colors"></div>
                  </div>
                  <div class="absolute bottom-0 left-0 right-0 p-4 z-10 bg-gradient-to-t from-black/90 to-transparent">
                    <div class="flex items-end justify-between">
                      <div>
                        <span class="text-white font-bold block leading-tight"
                              [class.text-lg]="profile() === 'expert'"
                              [class.text-2xl]="profile() === 'simple'">
                          {{ t().mapStyles[map.id].name }}
                        </span>
                        <span *ngIf="t().mapStyles[map.id].description" class="text-white/80 text-xs block mt-1">
                          {{ t().mapStyles[map.id].description }}
                        </span>
                      </div>
                      <div *ngIf="config.mapStyle === map.id" class="bg-emerald-500 text-white rounded-full p-1 shadow-lg shrink-0 ml-2">
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" /></svg>
                      </div>
                    </div>
                  </div>
                </button>
                <div class="absolute top-2 right-2 z-20 bg-white/80 rounded-full">
                  <app-tts-icon [text]="map.ttsText || t().mapStyles[map.id].name + (t().mapStyles[map.id].description ? '. ' + t().mapStyles[map.id].description : '')"></app-tts-icon>
                </div>
              </div>
            </div>
          </fieldset>

          <!-- STEP 2: Ansicht -->
          <fieldset *ngSwitchCase="2" class="space-y-6 border-0 p-0 m-0">
             <legend class="sr-only">{{ t().steps[2].title }}</legend>
             <div *ngFor="let mode of viewModeKeys" class="relative group">
               <button 
                  type="button" 
                  (click)="onViewModeClick(mode)" 
                  [disabled]="t().viewModes[mode].disabled"
                  class="w-full rounded-xl border-2 overflow-hidden transition-all bg-white text-left focus:outline-none focus:ring-4 focus:ring-emerald-500/50" 
                  [class.border-emerald-500]="config.viewMode === mode" 
                  [class.ring-2]="config.viewMode === mode" 
                  [class.ring-emerald-100]="config.viewMode === mode" 
                  [class.border-slate-200]="config.viewMode !== mode"
                  [class.opacity-60]="t().viewModes[mode].disabled"
                  [class.grayscale]="t().viewModes[mode].disabled"
                  [attr.aria-pressed]="config.viewMode === mode"
               >
                 <div class="relative w-full p-4 flex items-center justify-between bg-slate-50 border-b border-slate-100"
                      [class.bg-slate-200]="t().viewModes[mode].disabled">
                   <div class="flex-1">
                     <span class="font-bold text-lg text-slate-900 block flex items-center gap-2">
                       {{ t().viewModes[mode].name }}
                       <span *ngIf="t().viewModes[mode].disabled" class="text-xs bg-slate-500 text-white px-2 py-0.5 rounded-full uppercase">{{ t().ui.notAvailableBadge }}</span>
                     </span>
                     <span *ngIf="t().viewModes[mode].description" class="text-sm text-slate-500 block">{{ t().viewModes[mode].description }}</span>
                     <span *ngIf="t().viewModes[mode].disabled && t().viewModes[mode].disabledText" class="text-sm text-red-600 font-bold block mt-1">{{ t().viewModes[mode].disabledText }}</span>
                   </div>
                   <div class="flex items-center gap-4 ml-4">
                     <div class="w-6 h-6 rounded-full border-2 flex items-center justify-center bg-white border-slate-300" [class.border-emerald-500]="config.viewMode === mode && !t().viewModes[mode].disabled">
                       <div class="w-3 h-3 rounded-full bg-emerald-500" *ngIf="config.viewMode === mode && !t().viewModes[mode].disabled"></div>
                     </div>
                   </div>
                 </div>
                 <div class="h-32 md:h-48 w-full bg-slate-100 relative">
                   <img [src]="data.viewModeImages[mode]" class="w-full h-full object-cover" alt="" aria-hidden="true">
                 </div>
               </button>
               <div class="absolute top-4 right-14 z-20">
                 <app-tts-icon [text]="t().viewModes[mode].name + (t().viewModes[mode].description ? '. ' + t().viewModes[mode].description : '') + (t().viewModes[mode].disabled ? '. ' + t().viewModes[mode].disabledText : '')"></app-tts-icon>
               </div>
             </div>
          </fieldset>

          <!-- STEP 3: Wichtige Orte -->
          <div *ngSwitchCase="3" class="space-y-6">
            <!-- Bedienhinweis Landmarken -->
            <div class="bg-blue-50 border border-blue-100 rounded-2xl p-4 flex gap-4 items-start animate-fade-in shadow-sm">
               <div class="w-10 h-10 bg-blue-500 rounded-full flex items-center justify-center text-white shrink-0 mt-0.5">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
               </div>
               <div>
                 <p class="text-blue-900 font-bold leading-tight">
                    {{ t().georesources.instruction }}
                    <app-tts-icon [text]="t().georesources.instruction"></app-tts-icon>
                 </p>
               </div>
            </div>

            <h3 class="text-sm font-bold text-slate-500 uppercase tracking-wider text-center mb-4">
              {{ profile() === 'simple' ? t().georesources.title : t().georesources.expertTitle }}
              <app-tts-icon [text]="profile() === 'simple' ? t().georesources.title : t().georesources.expertTitle || ''"></app-tts-icon>
            </h3>

            <div *ngIf="profile() === 'expert'" class="flex items-center space-x-2 border-b border-slate-200 mb-4">
               <button (click)="expertLandmarkTab = 'visual'" class="pb-2 px-1 text-sm font-medium transition-colors border-b-2" [class.border-emerald-500]="expertLandmarkTab === 'visual'" [class.text-emerald-700]="expertLandmarkTab === 'visual'" [class.border-transparent]="expertLandmarkTab !== 'visual'" [class.text-slate-500]="expertLandmarkTab !== 'visual'">{{ t().georesources.subTabVisual }}</button>
               <app-tts-icon [text]="t().georesources.subTabVisual"></app-tts-icon>
               
               <button (click)="expertLandmarkTab = 'catalog'" class="pb-2 px-1 text-sm font-medium transition-colors border-b-2" [class.border-emerald-500]="expertLandmarkTab === 'catalog'" [class.text-emerald-700]="expertLandmarkTab === 'catalog'" [class.border-transparent]="expertLandmarkTab !== 'catalog'" [class.text-slate-500]="expertLandmarkTab !== 'catalog'">{{ t().georesources.subTabCatalog }}</button>
               <app-tts-icon [text]="t().georesources.subTabCatalog"></app-tts-icon>
            </div>

            <!-- CATEGORIZED GEORESOURCE SELECTION -->
            <div *ngIf="profile() === 'simple' || (profile() === 'expert' && expertLandmarkTab === 'visual')" class="space-y-3">
              <div *ngFor="let cat of simpleModeConfig.placeGroups"
                   class="bg-white rounded-[2rem] border-2 border-slate-200 shadow-xl overflow-hidden">
                
                <!-- Category Header - Clickable Toggle -->
                <!-- MOBILE: Stacked vertical layout (name on top, select-all + chevron below)
                     to prevent category name truncation on small screens with large fonts.
                     On sm+ screens: original horizontal layout with full-width "Alle auswählen" button. -->
                <button (click)="toggleLandmarkCategoryExpansion(cat.id)"
                  class="w-full p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between sm:gap-3 hover:bg-slate-50 transition-colors focus:outline-none focus:ring-2 focus:ring-emerald-500">
                  <div class="flex items-center gap-3">
                    <div class="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-emerald-600 shadow-md border border-emerald-100 shrink-0">
                      @if (cat.iconPath) {
                        <span
                          class="category-icon-mask"
                          [style.--icon-url]="'url(' + cat.iconPath + ')'"
                          aria-hidden="true">
                        </span>
                      }
                      @else {
                        <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" [attr.d]="cat.icon" /></svg>
                      }
                    </div>
                    <div class="text-left">
                      <span class="font-black text-lg sm:text-xl text-slate-900 block">
                        {{ cat.name }}
                      </span>
                      <app-tts-icon [text]="cat.ttsText"></app-tts-icon>
                      <span class="text-xs font-bold text-emerald-600 uppercase tracking-wide">
                        {{ getSelectedCountInCategory(cat.id) }} {{ t().georesources.itemsSelectedSuffix }}
                      </span>
                    </div>
                  </div>

                  <!-- Expand/Collapse Indicator: compact checkbox on mobile, full button on sm+ -->
                  <div class="flex items-center justify-end gap-2 shrink-0 mt-2 sm:mt-0">
                    <!-- Mobile only: small select-all checkbox replaces the bulky button -->
                    <input (click)="$event.stopPropagation()"
                      (change)="toggleLandmarkCategory(cat.id); $event.stopPropagation()"
                      [checked]="isCategoryFullySelected(cat.id)"
                      type="checkbox"
                      class="sm:hidden w-5 h-5 text-emerald-600 border-slate-300 rounded focus:ring-emerald-500"
                      [attr.aria-label]="isCategoryFullySelected(cat.id) ? t().georesources.deselectAll : t().georesources.selectAll" />
                    <!-- sm+ only: select/deselect all button -->
                    <button (click)="toggleLandmarkCategory(cat.id); $event.stopPropagation()"
                      class="hidden sm:inline-block px-3 py-1.5 rounded-xl text-xs font-bold transition-all shadow-md active:scale-95 border-2"
                      [attr.aria-label]="isCategoryFullySelected(cat.id) ? t().georesources.deselectAll : t().georesources.selectAll"
                      [class.bg-emerald-600]="isCategoryFullySelected(cat.id)"
                      [class.text-white]="isCategoryFullySelected(cat.id)"
                      [class.border-emerald-700]="isCategoryFullySelected(cat.id)"
                      [class.bg-white]="!isCategoryFullySelected(cat.id)"
                      [class.text-emerald-700]="!isCategoryFullySelected(cat.id)"
                      [class.border-emerald-500]="!isCategoryFullySelected(cat.id)">
                      {{ isCategoryFullySelected(cat.id) ? t().georesources.deselectAll : t().georesources.selectAll }}
                    </button>
                    <svg xmlns="http://www.w3.org/2000/svg"
                         class="h-6 w-6 text-slate-500 transition-transform duration-200"
                         [class.rotate-180]="isCategoryExpanded(cat.id)"
                         fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M19 9l-7 7-7-7" />
                    </svg>
                  </div>
                </button>

                <!-- Expandable Content -->
                <div *ngIf="isCategoryExpanded(cat.id)" class="px-3 pb-4 animate-fade-in">
                  <div class="grid grid-cols-2 md:grid-cols-3 gap-3 mt-3">
                    <div *ngFor="let place of cat.places" class="relative group">
                      <button (click)="toggleLandmark(place.id)"
                        class="w-full relative rounded-xl overflow-hidden border-2 text-left transition-all focus:outline-none focus:ring-4 focus:ring-emerald-500/50"
                        [class.border-emerald-500]="config.georesources.includes(place.id)"
                        [class.border-slate-100]="!config.georesources.includes(place.id)"
                        [ngClass]="{'aspect-square': true}">
                        <div class="absolute inset-2 z-0 bg-slate-50 transition-transform duration-700 group-hover:scale-110">
                          <img [src]="place.imagePath" [alt]="place.imageAlt" class="absolute inset-0 w-full h-full object-contain">
                          <div class="absolute inset-0 transition-colors duration-300"
                               [ngClass]="{'bg-emerald-600/40': config.georesources.includes(place.id), 'bg-black/20': !config.georesources.includes(place.id)}">
                          </div>
                        </div>
                        <div class="absolute inset-0 z-10 flex flex-col items-center justify-center p-2 text-center">
                          <span class="text-white font-black text-sm leading-tight drop-shadow-[0_2px_2px_rgba(0,0,0,0.8)]">
                            {{ place.name }}
                          </span>
                        </div>
                        <div *ngIf="config.georesources.includes(place.id)" class="absolute top-2 right-2 bg-emerald-500 text-white rounded-full p-1 shadow-lg border-2 border-white z-20 animate-scale-in">
                          <svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" />
                          </svg>
                        </div>
                      </button>
                      <div class="absolute bottom-1 left-1 z-20">
                        <app-tts-icon [text]="place.ttsText"></app-tts-icon>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
            <div *ngIf="profile() === 'expert' && expertLandmarkTab === 'catalog'" class="space-y-4">
              <p *ngIf="isLoadingExpertGeoresources()" class="text-center text-slate-600" role="status">
                Georessourcen und Themen werden geladen …
              </p>
              <div *ngIf="expertGeoresourcesError()" class="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800" role="alert">
                <p>{{ expertGeoresourcesError() }}</p>
                <button type="button" (click)="loadExpertGeoresources()" class="mt-2 font-bold underline">
                  Erneut versuchen
                </button>
              </div>
              <label *ngIf="expertGeoresources().length > 0" for="expert-georesource-search"
                class="block text-sm font-medium text-slate-700">
                Georessourcen nach Schlagwort suchen
                <input id="expert-georesource-search" type="search"
                  [ngModel]="expertGeoresourceSearch()"
                  (ngModelChange)="setExpertGeoresourceSearch($event)"
                  [ngModelOptions]="{ standalone: true }"
                  placeholder="Titel und Beschreibung durchsuchen"
                  class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500">
              </label>
              <p *ngIf="!isLoadingExpertGeoresources() && !expertGeoresourcesError() && expertGeoresources().length === 0"
                class="text-center text-slate-600">
                Es wurden keine öffentlichen Georessourcen gefunden.
              </p>
              <p *ngIf="expertGeoresources().length > 0 && expertGeoresourceSearch().trim() && filteredExpertGeoresourceTopics().length === 0"
                class="text-center text-slate-600" role="status">
                Keine Georessourcen für dieses Schlagwort gefunden.
              </p>
              <ng-template #georesourceTopicTree let-topics>
                <div *ngFor="let topic of topics" class="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <button type="button" (click)="toggleExpertGeoresourceTopic(topic.id)"
                    class="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-emerald-500"
                    [attr.aria-expanded]="isExpertGeoresourceTopicExpanded(topic.id)"
                    [attr.aria-controls]="'expert-georesource-topic-' + topic.id">
                    <span>
                      <span class="font-bold text-slate-900 block">{{ topic.name }}</span>
                      <span *ngIf="topic.description" class="text-sm text-slate-600 block mt-1">
                        {{ topic.description }}
                      </span>
                    </span>
                    <svg class="h-5 w-5 text-slate-500 transition-transform duration-200 shrink-0"
                      [class.rotate-180]="isExpertGeoresourceTopicExpanded(topic.id)"
                      fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  <div *ngIf="isExpertGeoresourceTopicExpanded(topic.id)"
                    [id]="'expert-georesource-topic-' + topic.id"
                    class="border-t border-slate-100 p-3 space-y-3">
                    <div *ngFor="let resource of topic.items"
                      class="flex items-center p-3 rounded-lg hover:bg-slate-50 transition-colors">
                      <label class="flex-1 flex items-center cursor-pointer">
                        <input type="checkbox" [checked]="config.georesources.includes(resource.id)"
                          (change)="toggleLandmark(resource.id)"
                          class="w-5 h-5 text-emerald-600 border-slate-300 rounded focus:ring-emerald-500">
                        <span class="ml-3 text-sm">
                          <span class="block font-medium text-slate-900"
                            [class.text-emerald-900]="config.georesources.includes(resource.id)">
                            {{ resource.name }}
                          </span>
                          <span *ngIf="resource.description" class="block text-slate-500 text-xs mt-0.5">
                            {{ resource.description }}
                          </span>
                        </span>
                      </label>
                      <app-tts-icon [text]="resource.name + (resource.description ? '. ' + resource.description : '')"></app-tts-icon>
                    </div>
                    <div *ngIf="topic.subTopics.length" class="ml-2 border-l-2 border-slate-100 pl-3">
                      <ng-container *ngTemplateOutlet="georesourceTopicTree; context: { $implicit: topic.subTopics }"></ng-container>
                    </div>
                  </div>
                </div>
              </ng-template>
              <ng-container *ngTemplateOutlet="georesourceTopicTree; context: { $implicit: filteredExpertGeoresourceTopics() }"></ng-container>
            </div>
          </div>

          <!-- STEP 4: Aussehen -->
          <div *ngSwitchCase="4" class="space-y-8">
            <fieldset class="border-0 p-0 m-0">
              <legend class="text-sm font-bold text-slate-500 uppercase tracking-wider mb-4 block">
                {{ t().visuals.title }}
                <app-tts-icon [text]="t().visuals.title"></app-tts-icon>
              </legend>
              <div *ngIf="profile() === 'simple'" class="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div *ngFor="let opt of ['symbols', 'symbols_labels', 'photos']" class="relative group"
                     [class.opacity-60]="t().visuals.options[opt].disabled"
                     [class.grayscale]="t().visuals.options[opt].disabled">
                  <button type="button" (click)="selectSymbolStyle(opt)" [attr.aria-pressed]="config.symbolStyle === opt" 
                    class="w-full relative h-48 rounded-2xl border-2 overflow-hidden text-left transition-all focus:outline-none focus:ring-4 focus:ring-emerald-500/50 flex flex-col" 
                    [class.border-emerald-500]="config.symbolStyle === opt" 
                    [class.border-slate-200]="config.symbolStyle !== opt"
                    [class.cursor-not-allowed]="t().visuals.options[opt].disabled">
                    <div class="flex-1 bg-slate-100 relative overflow-hidden">
                      <div class="absolute inset-0 opacity-30" style="background-image: radial-gradient(#94a3b8 1px, transparent 1px); background-size: 10px 10px;"></div>
                      
                      <!-- Preview logic matching Step 6 -->
                      <div *ngIf="opt === 'symbols'" class="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 scale-75">
                        <div class="marker-pin !static" style="background: #3b82f6;">
                          <div class="marker-pin-inner">
                             <img [src]="getPreviewImage()" style="padding: 5px;">
                          </div>
                        </div>
                      </div>
                      <div *ngIf="opt === 'symbols_labels'" class="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 scale-75">
                        <div class="marker-pin !static" style="background: #3b82f6;">
                          <div class="marker-pin-inner">
                             <img [src]="getPreviewImage()" style="padding: 5px;">
                          </div>
                          <div class="marker-label">{{ t().georesources.items[data.previewExampleLandmarkId] }}</div>
                        </div>
                      </div>
                      <div *ngIf="opt === 'photos'" class="absolute top-1/2 left-1/2 transform -translate-x-1/2 -translate-y-1/2 scale-75">
                        <div class="marker-pin !static">
                          <div class="marker-pin-inner">
                             <img [src]="data.assets.visualPreviewPhoto" class="w-full h-full object-cover">
                          </div>
                        </div>
                      </div>
                    </div>
                    <div class="p-3 bg-white border-t border-slate-100 flex justify-between items-center">
                      <div>
                        <span class="font-bold text-slate-900 text-sm block">{{ t().visuals.options[opt].name }}</span>
                        <span *ngIf="t().visuals.options[opt].disabled" class="text-[10px] bg-slate-500 text-white px-1.5 py-0.5 rounded uppercase mt-1 inline-block">{{ t().ui.notAvailableBadge }}</span>
                      </div>
                      <div *ngIf="config.symbolStyle === opt" class="bg-emerald-500 text-white rounded-full p-1"><svg class="w-3 h-3" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M5 13l4 4L19 7" /></svg></div>
                    </div>
                  </button>
                  <div class="absolute top-2 right-2 z-20 bg-white/80 rounded-full">
                    <app-tts-icon [text]="t().visuals.options[opt].name + (t().visuals.options[opt].disabled ? '. ' + t().visuals.options[opt].disabledText : '')"></app-tts-icon>
                  </div>
                </div>
              </div>
              <div *ngIf="profile() === 'expert'" class="space-y-3">
                <div *ngFor="let opt of ['symbols', 'symbols_labels', 'photos']" class="flex items-center gap-2"
                     [class.opacity-60]="t().visuals.options[opt].disabled"
                     [class.grayscale]="t().visuals.options[opt].disabled">
                  <button type="button" (click)="selectSymbolStyle(opt)" 
                    class="flex-1 p-4 rounded-xl border-2 flex items-center gap-4 text-left transition-all bg-white hover:border-slate-400 focus:outline-none focus:ring-4 focus:ring-emerald-500/50" 
                    [class.border-emerald-500]="config.symbolStyle === opt" 
                    [class.border-slate-200]="config.symbolStyle !== opt"
                    [class.cursor-not-allowed]="t().visuals.options[opt].disabled">
                    <div class="w-16 h-12 bg-white rounded border border-slate-200 flex items-center justify-center shadow-sm relative overflow-hidden shrink-0">
                       <ng-container *ngIf="opt === 'photos'"><img [src]="data.assets.visualPreviewPhoto" class="w-full h-full object-cover opacity-80" alt=""></ng-container>
                       <ng-container *ngIf="opt !== 'photos'"><div class="bg-slate-100 absolute inset-0"></div><div class="w-3 h-3 rounded-full bg-blue-500 border border-white relative z-10 shadow-sm"></div><div *ngIf="opt === 'symbols_labels'" class="ml-1 h-2 w-6 bg-white border border-slate-300 rounded shadow-sm relative z-10"></div></ng-container>
                    </div>
                    <div class="flex-1">
                      <span class="font-bold text-slate-900 block flex items-center gap-2">
                        {{ t().visuals.options[opt].name }}
                        <span *ngIf="t().visuals.options[opt].disabled" class="text-[10px] bg-slate-500 text-white px-2 py-0.5 rounded-full uppercase">{{ t().ui.notAvailableBadge }}</span>
                      </span>
                      <span *ngIf="t().visuals.options[opt].description" class="text-sm text-slate-500">{{ t().visuals.options[opt].description }}</span>
                      <span *ngIf="t().visuals.options[opt].disabled && t().visuals.options[opt].disabledText" class="text-xs text-red-600 font-bold block mt-1">{{ t().visuals.options[opt].disabledText }}</span>
                    </div>
                    <div class="w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 border-slate-300" [class.border-emerald-500]="config.symbolStyle === opt && !t().visuals.options[opt].disabled">
                      <div class="w-3 h-3 rounded-full bg-emerald-500" *ngIf="config.symbolStyle === opt && !t().visuals.options[opt].disabled"></div>
                    </div>
                  </button>
                  <app-tts-icon [text]="t().visuals.options[opt].name + (t().visuals.options[opt].description ? '. ' + t().visuals.options[opt].description : '') + (t().visuals.options[opt].disabled ? '. ' + t().visuals.options[opt].disabledText : '')"></app-tts-icon>
                </div>
              </div>
              <div *ngIf="config.symbolStyle === 'photos'" class="mt-4 p-3 bg-amber-50 border border-amber-100 rounded-lg flex gap-3 animate-fade-in" role="alert">
                <svg class="w-5 h-5 text-amber-500 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
                <p class="text-xs text-amber-800 leading-tight">
                  {{ t().visuals.photoWarning }}
                  <app-tts-icon [text]="t().visuals.photoWarning"></app-tts-icon>
                </p>
              </div>
            </fieldset>
            <hr class="border-slate-200" />
            <section>
              <!-- TTS Volume/Rate Controls -->
              <div *ngIf="getGermanVoices().length > 0" class="mb-6">
                <h4 class="text-sm font-bold text-slate-600 mb-3">Vorlesefunktion Einstellungen</h4>
                <div class="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
                  <div>
                    <span class="text-xs font-semibold block mb-2">🔊 Lautstärke</span>
                    <div class="flex gap-2">
                      <button (click)="setVolumePresetAndTest('quiet')" [class.bg-emerald-600]="isVolumeActive('quiet')" [class.text-white]="isVolumeActive('quiet')" [class.bg-slate-200]="!isVolumeActive('quiet')" [class.text-slate-700]="!isVolumeActive('quiet')" class="flex-1 py-2 px-3 rounded-lg font-bold text-sm transition-colors">
                        <span class="block text-lg mb-1">🔈</span>{{ data.ttsLabels.volume.quiet }}
                      </button>
                      <button (click)="setVolumePresetAndTest('medium')" [class.bg-emerald-600]="isVolumeActive('medium')" [class.text-white]="isVolumeActive('medium')" [class.bg-slate-200]="!isVolumeActive('medium')" [class.text-slate-700]="!isVolumeActive('medium')" class="flex-1 py-2 px-3 rounded-lg font-bold text-sm transition-colors">
                        <span class="block text-lg mb-1">🔉</span>{{ data.ttsLabels.volume.medium }}
                      </button>
                      <button (click)="setVolumePresetAndTest('loud')" [class.bg-emerald-600]="isVolumeActive('loud')" [class.text-white]="isVolumeActive('loud')" [class.bg-slate-200]="!isVolumeActive('loud')" [class.text-slate-700]="!isVolumeActive('loud')" class="flex-1 py-2 px-3 rounded-lg font-bold text-sm transition-colors">
                        <span class="block text-lg mb-1">🔊</span>{{ data.ttsLabels.volume.loud }}
                      </button>
                    </div>
                  </div>
                  <div>
                    <span class="text-xs font-semibold block mb-2">⚡ Geschwindigkeit</span>
                    <div class="flex gap-2">
                      <button (click)="setRatePresetAndTest('slow')" [class.bg-emerald-600]="isRateActive('slow')" [class.text-white]="isRateActive('slow')" [class.bg-slate-200]="!isRateActive('slow')" [class.text-slate-700]="!isRateActive('slow')" class="flex-1 py-2 px-3 rounded-lg font-bold text-sm transition-colors">
                        <span class="block text-lg mb-1">🐢</span>{{ data.ttsLabels.rate.slow }}
                      </button>
                      <button (click)="setRatePresetAndTest('normal')" [class.bg-emerald-600]="isRateActive('normal')" [class.text-white]="isRateActive('normal')" [class.bg-slate-200]="!isRateActive('normal')" [class.text-slate-700]="!isRateActive('normal')" class="flex-1 py-2 px-3 rounded-lg font-bold text-sm transition-colors">
                        <span class="block text-lg mb-1">⚡</span>{{ data.ttsLabels.rate.normal }}
                      </button>
                      <button (click)="setRatePresetAndTest('fast')" [class.bg-emerald-600]="isRateActive('fast')" [class.text-white]="isRateActive('fast')" [class.bg-slate-200]="!isRateActive('fast')" [class.text-slate-700]="!isRateActive('fast')" class="flex-1 py-2 px-3 rounded-lg font-bold text-sm transition-colors">
                        <span class="block text-lg mb-1">🐇</span>{{ data.ttsLabels.rate.fast }}
                      </button>
                    </div>
                  </div>
                </div>
              </div>

              <h3 class="text-sm font-bold text-slate-500 uppercase tracking-wider mb-2">
                {{ t().audio.title }}
                <app-tts-icon [text]="t().audio.title"></app-tts-icon>
              </h3>
              <div class="flex items-center gap-2">
                <button type="button" (click)="toggleSpeech()" [attr.aria-pressed]="config.speechOutput" class="flex-1 p-4 rounded-xl border-2 flex items-center gap-4 text-left transition-all active:scale-[0.99] focus:outline-none focus:ring-4 focus:ring-blue-500/50" [class.border-blue-400]="config.speechOutput" [class.bg-blue-50]="config.speechOutput" [class.border-slate-200]="!config.speechOutput" [class.bg-white]="!config.speechOutput">
                  <div class="w-12 h-12 rounded-full flex items-center justify-center shrink-0" [class.bg-blue-200]="config.speechOutput" [class.bg-slate-100]="!config.speechOutput" [class.text-blue-700]="config.speechOutput" [class.text-slate-500]="!config.speechOutput" aria-hidden="true"><svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.536 8.464a5 5 0 010 7.072m2.828-9.9a9 9 0 010 12.728M5.586 15H4a1 1 0 01-1-1v-4a1 1 0 011-1h1.586l4.707-4.707C10.923 3.663 12 4.109 12 5v14c0 .891-1.077 1.337-1.707.707L5.586 15z" /></svg></div>
                  <div class="flex-1">
                    <div class="flex items-center justify-between"><span class="font-bold text-lg text-slate-900">{{ t().audio.btnTitle }}</span><div class="w-12 h-7 rounded-full p-1 transition-colors duration-200 ease-in-out" [class.bg-blue-500]="config.speechOutput" [class.bg-slate-300]="!config.speechOutput" aria-hidden="true"><div class="bg-white w-5 h-5 rounded-full shadow-sm transform transition-transform duration-200 ease-in-out" [class.translate-x-5]="config.speechOutput" [class.translate-x-0]="!config.speechOutput"></div></div></div>
                    <p *ngIf="t().audio.btnDesc" class="text-sm text-slate-500 mt-1">{{ t().audio.btnDesc }}</p>
                  </div>
                </button>
                <app-tts-icon [text]="t().audio.btnTitle + (t().audio.btnDesc ? '. ' + t().audio.btnDesc : '')"></app-tts-icon>
              </div>
              <div class="mt-4" *ngIf="getGermanVoices().length > 0">
                <label class="block text-sm font-bold text-slate-700 mb-4">Bevorzugte Stimme:</label>
                <div class="grid grid-cols-2 sm:grid-cols-3 gap-3 mb-4">
                  <button 
                    *ngFor="let voice of getGermanVoices()" 
                    (click)="ttsService.setVoice(voice)"
                    class="flex flex-col items-center p-3 rounded-xl border-2 transition-all"
                    [class.border-emerald-500]="getSelectedVoiceName() === voice.name"
                    [class.bg-emerald-50]="getSelectedVoiceName() === voice.name"
                    [class.border-slate-200]="getSelectedVoiceName() !== voice.name"
                    [class.bg-white]="getSelectedVoiceName() !== voice.name"
                  >
                    <div class="w-12 h-12 mb-2 bg-white rounded-full p-1 border shadow-sm" [class.border-emerald-500]="getSelectedVoiceName() === voice.name" [class.border-slate-200]="getSelectedVoiceName() !== voice.name">
                      <img [src]="getAvatarUrl(voice.name)" [alt]="getFriendlyName(voice.name)" class="w-full h-full object-contain">
                    </div>
                    <span class="text-xs font-bold truncate w-full text-center">{{ getFriendlyName(voice.name) }}</span>
                  </button>
                </div>
                <button (click)="ttsService.speak('Stimme wurde gewechselt.')" class="w-full py-2 bg-slate-100 rounded-lg border border-slate-300 hover:bg-slate-200 font-bold text-sm">Auswahl testen</button>
              </div>
            </section>
          </div>

          <!-- STEP 5: Indikator -->
          <fieldset *ngSwitchCase="5" class="max-w-2xl mx-auto border-0 p-0 m-0">
            <legend class="sr-only">{{ t().indicator.title }}</legend>
            <div *ngIf="profile() === 'simple'" class="grid gap-4 sm:grid-cols-2">
              <button type="button" (click)="selectFirstIndicator()"
                [attr.aria-pressed]="!!config.indicator"
                class="p-5 rounded-2xl border-2 text-left bg-white transition-all focus:outline-none focus:ring-4 focus:ring-emerald-500/50"
                [class.border-emerald-500]="!!config.indicator"
                [class.border-slate-200]="!config.indicator">
                <div class="flex items-center gap-3 mb-3">
                  <div class="flex items-end gap-1 h-10 p-2 rounded-lg bg-emerald-50" aria-hidden="true">
                    <span class="w-2 h-3 rounded-sm bg-emerald-300"></span>
                    <span class="w-2 h-5 rounded-sm bg-emerald-500"></span>
                    <span class="w-2 h-7 rounded-sm bg-emerald-700"></span>
                  </div>
                  <span class="font-bold text-lg text-slate-900">{{ t().indicator.population.name }}</span>
                </div>
                <p class="text-sm text-slate-600">{{ t().indicator.population.description }}</p>
                <app-tts-icon [text]="t().indicator.population.name + '. ' + t().indicator.population.description"></app-tts-icon>
              </button>
              <button type="button" (click)="selectIndicator('')"
                [attr.aria-pressed]="config.indicator === ''"
                class="p-5 rounded-2xl border-2 text-left bg-white transition-all focus:outline-none focus:ring-4 focus:ring-emerald-500/50"
                [class.border-emerald-500]="config.indicator === ''"
                [class.border-slate-200]="config.indicator !== ''">
                <div class="flex items-center gap-3 mb-3">
                  <div class="w-10 h-10 rounded-lg bg-slate-100 flex items-center justify-center text-slate-500" aria-hidden="true">
                    <svg class="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 12h12" />
                    </svg>
                  </div>
                  <span class="font-bold text-lg text-slate-900">{{ t().indicator.none.name }}</span>
                </div>
                <p class="text-sm text-slate-600">{{ t().indicator.none.description }}</p>
                <app-tts-icon [text]="t().indicator.none.name + '. ' + t().indicator.none.description"></app-tts-icon>
              </button>
            </div>
            <section *ngIf="profile() === 'simple' && config.indicator" class="mt-8 space-y-5" aria-label="Indikatorauswahl">
              <div *ngFor="let category of simpleModeConfig.indicatorGroups" class="bg-white border border-slate-200 rounded-xl overflow-hidden shadow-sm">
                <button type="button" (click)="toggleIndicatorGroupExpansion(category.id)"
                  class="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-emerald-500"
                  [attr.aria-expanded]="isIndicatorGroupExpanded(category.id)"
                  [attr.aria-controls]="'indicator-category-' + category.id">
                  <span class="flex items-center gap-3">
                    <span class="w-10 h-10 bg-white rounded-xl flex items-center justify-center text-emerald-600 shadow-md border border-emerald-100 shrink-0">
                      @if (category.iconPath) {
                        <span
                          class="category-icon-mask"
                          [style.--icon-url]="'url(' + category.iconPath + ')'"
                          aria-hidden="true">
                        </span>
                      }
                      @else if (category.icon) {
                        <svg class="w-5 h-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" [attr.d]="category.icon" />
                        </svg>
                      }
                    </span>
                    <span class="font-black text-lg sm:text-xl text-slate-900">{{ category.name }}</span>
                  </span>
                  <svg class="h-6 w-6 text-slate-500 transition-transform duration-200 shrink-0"
                    [class.rotate-180]="isIndicatorGroupExpanded(category.id)"
                    fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                <div *ngIf="isIndicatorGroupExpanded(category.id)" [id]="'indicator-category-' + category.id"
                  class="px-3 pb-4 animate-fade-in">
                  <div class="grid gap-3 sm:grid-cols-2 mt-3">
                    <button *ngFor="let indicator of category.indicators" type="button"
                      (click)="selectIndicator(indicator.id)"
                      [attr.aria-pressed]="config.indicator === indicator.id"
                      class="p-3 rounded-xl border-2 text-left transition-all focus:outline-none focus:ring-4 focus:ring-emerald-500/50"
                      [class.border-emerald-500]="config.indicator === indicator.id"
                      [class.bg-emerald-50]="config.indicator === indicator.id"
                      [class.border-slate-200]="config.indicator !== indicator.id"
                      [class.bg-white]="config.indicator !== indicator.id">
                      <img [src]="indicator.imagePath" [alt]="indicator.imageAlt" class="w-full h-28 object-cover rounded-lg mb-3">
                      <span class="font-bold text-slate-900 block">{{ indicator.name }}</span>
                      <span *ngIf="indicator.description" class="text-sm text-slate-600 block mt-1">{{ indicator.description }}</span>
                      <app-tts-icon [text]="indicator.name + (indicator.description ? '. ' + indicator.description : '')"></app-tts-icon>
                    </button>
                  </div>
                </div>
              </div>
            </section>
            <section *ngIf="profile() === 'expert'" class="mt-8 space-y-5" aria-label="Indikatorauswahl">
              <button type="button" (click)="selectIndicator('')"
                [attr.aria-pressed]="config.indicator === ''"
                class="w-full p-5 rounded-2xl border-2 text-left bg-white transition-all focus:outline-none focus:ring-4 focus:ring-emerald-500/50"
                [class.border-emerald-500]="config.indicator === ''"
                [class.border-slate-200]="config.indicator !== ''">
                <span class="font-bold text-lg text-slate-900">{{ t().indicator.none.name }}</span>
                <p class="text-sm text-slate-600 mt-1">{{ t().indicator.none.description }}</p>
                <app-tts-icon [text]="t().indicator.none.name + '. ' + t().indicator.none.description"></app-tts-icon>
              </button>
              <p *ngIf="isLoadingExpertIndicators()" class="text-center text-slate-600" role="status">
                Indikatoren und Themen werden geladen …
              </p>
              <div *ngIf="expertIndicatorsError()" class="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800" role="alert">
                <p>{{ expertIndicatorsError() }}</p>
                <button type="button" (click)="loadExpertIndicators()" class="mt-2 font-bold underline">
                  Erneut versuchen
                </button>
              </div>
              <label *ngIf="expertIndicators().length > 0" for="expert-indicator-search"
                class="block text-sm font-medium text-slate-700">
                Indikatoren nach Schlagwort suchen
                <input id="expert-indicator-search" type="search"
                  [ngModel]="expertIndicatorSearch()"
                  (ngModelChange)="setExpertIndicatorSearch($event)"
                  [ngModelOptions]="{ standalone: true }"
                  placeholder="Titel und Beschreibung durchsuchen"
                  class="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-sm focus:border-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500">
              </label>
              <p *ngIf="!isLoadingExpertIndicators() && !expertIndicatorsError() && expertIndicators().length === 0"
                class="text-center text-slate-600">
                Es wurden keine öffentlichen Indikatoren gefunden.
              </p>
              <p *ngIf="expertIndicators().length > 0 && expertIndicatorSearch().trim() && filteredExpertTopics().length === 0"
                class="text-center text-slate-600" role="status">
                Keine Indikatoren für dieses Schlagwort gefunden.
              </p>
              <ng-template #topicTree let-topics>
                <div *ngFor="let topic of topics" class="rounded-xl border border-slate-200 bg-white overflow-hidden">
                  <button type="button" (click)="toggleExpertTopic(topic.id)"
                    class="w-full p-4 flex items-center justify-between gap-3 text-left hover:bg-slate-50 transition-colors focus:outline-none focus:ring-2 focus:ring-inset focus:ring-emerald-500"
                    [attr.aria-expanded]="isExpertTopicExpanded(topic.id)"
                    [attr.aria-controls]="'expert-topic-' + topic.id">
                    <span>
                      <span class="font-bold text-slate-900 block">{{ topic.name }}</span>
                      <span *ngIf="topic.description" class="text-sm text-slate-600 block mt-1">
                        {{ topic.description }}
                      </span>
                    </span>
                    <svg class="h-5 w-5 text-slate-500 transition-transform duration-200 shrink-0"
                      [class.rotate-180]="isExpertTopicExpanded(topic.id)"
                      fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 9l-7 7-7-7" />
                    </svg>
                  </button>
                  <div *ngIf="isExpertTopicExpanded(topic.id)" [id]="'expert-topic-' + topic.id"
                    class="border-t border-slate-100 p-3 space-y-3">
                    <button *ngFor="let indicator of topic.items" type="button"
                      (click)="selectIndicator(indicator.id)"
                      [attr.aria-pressed]="config.indicator === indicator.id"
                      class="w-full p-4 rounded-xl border-2 text-left transition-all focus:outline-none focus:ring-4 focus:ring-emerald-500/50"
                      [class.border-emerald-500]="config.indicator === indicator.id"
                      [class.bg-emerald-50]="config.indicator === indicator.id"
                      [class.border-slate-200]="config.indicator !== indicator.id"
                      [class.bg-white]="config.indicator !== indicator.id">
                      <span class="font-bold text-slate-900 block">{{ indicator.name }}</span>
                      <span *ngIf="indicator.description" class="text-sm text-slate-600 block mt-1">
                        {{ indicator.description }}
                      </span>
                      <app-tts-icon [text]="indicator.name + (indicator.description ? '. ' + indicator.description : '')"></app-tts-icon>
                    </button>
                    <div *ngIf="topic.subTopics.length" class="ml-2 border-l-2 border-slate-100 pl-3">
                      <ng-container *ngTemplateOutlet="topicTree; context: { $implicit: topic.subTopics }"></ng-container>
                    </div>
                  </div>
                </div>
              </ng-template>
              <ng-container *ngTemplateOutlet="topicTree; context: { $implicit: filteredExpertTopics() }"></ng-container>
            </section>
          </fieldset>

          <!-- STEP 6: Zusammenfassung -->
          <div *ngSwitchCase="6" class="text-center py-6">
            <!-- hide jumping hook -->
            <!-- <div class="w-24 h-24 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-6 text-emerald-600 animate-bounce" aria-hidden="true">
              <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" /></svg>
            </div> -->

            <!-- hide congrats text as it consumes too much space and prevents display of preview map -->
            
            <!-- <h2 class="text-4xl font-black text-slate-900 mb-2 drop-shadow-sm">
              {{ t().summary.congratsTitle }}
              <app-tts-icon [text]="t().summary.congratsTitle"></app-tts-icon>
            </h2>
            
            <p class="text-xl text-emerald-700 font-bold mb-8 max-w-md mx-auto leading-tight">
              {{ t().summary.congratsMessage }}
              <app-tts-icon [text]="t().summary.congratsMessage"></app-tts-icon>
            </p> -->

            <!-- start external map - position it here to make it more visible to mobile users -->
            <div class="bg-emerald-50 border-2 border-emerald-100 rounded-2xl p-6 mb-8 animate-pulse">
                  <!-- hide additional text -->
              <!-- <p class="text-emerald-900 font-black text-lg mb-4">
                 {{ t().ui.startAppHint }}
                 <app-tts-icon [text]="t().ui.startAppHint"></app-tts-icon>
               </p> -->
               <div class="w-24 h-24 bg-emerald-100 rounded-full flex items-center justify-center mx-auto mb-6 text-emerald-600 animate-bounce" aria-hidden="true">
                <svg xmlns="http://www.w3.org/2000/svg" class="h-12 w-12" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" /></svg>
              </div>
               <div class="flex items-center gap-2">
                 <button (click)="openExternalApp()" class="flex-1 bg-emerald-600 hover:bg-emerald-700 focus:ring-4 focus:ring-emerald-500/50 text-white font-black text-xl py-5 px-8 rounded-2xl shadow-xl shadow-emerald-200 transform transition hover:scale-105 active:scale-95 outline-none flex items-center justify-center gap-3">
                   <svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="3" d="M13 5l7 7-7 7M5 5l7 7-7 7" /></svg>
                   {{ t().ui.finishBtn }}
                 </button>
                 <app-tts-icon [text]="t().ui.finishBtn"></app-tts-icon>
               </div>
            </div>

            <div class="h-px w-full bg-slate-200 mb-8"></div>

            <div class="mb-8 space-y-6">
              <div class="text-left">
                <h3 class="text-lg font-bold text-slate-900 mb-1 flex items-center gap-2">
                  <svg xmlns="http://www.w3.org/2000/svg" class="h-5 w-5 text-emerald-600" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" /><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z" /></svg>
                  {{ t().ui.previewLabel }}
                  <app-tts-icon [text]="t().ui.previewLabel"></app-tts-icon>
                </h3>
                <p class="text-sm text-slate-500 mb-4">{{ t().ui.mapInstructions }}
                  <app-tts-icon [text]="t().ui.mapInstructions"></app-tts-icon>
                  
                </p>
              </div>

              <app-map-preview [config]="config" [profile]="profile()" [animationEnabled]="data.mapAnimationEnabled"></app-map-preview>

              <!-- map animation control switch -->
              <!-- <div class="flex items-center justify-between gap-4 bg-white p-4 rounded-xl border border-slate-200 shadow-sm">
                <label class="font-bold text-slate-700 cursor-pointer flex items-center gap-2" (click)="data.mapAnimationEnabled = !data.mapAnimationEnabled">
                  <div class="w-12 h-7 rounded-full p-1 transition-colors duration-200 ease-in-out" [class.bg-emerald-500]="data.mapAnimationEnabled" [class.bg-slate-300]="!data.mapAnimationEnabled">
                    <div class="bg-white w-5 h-5 rounded-full shadow-sm transform transition-transform duration-200 ease-in-out" [class.translate-x-5]="data.mapAnimationEnabled" [class.translate-x-0]="!data.mapAnimationEnabled"></div>
                  </div>
                  <span>{{ t().ui.mapAnimationLabel }}</span>
                </label>
                <app-tts-icon [text]="t().ui.mapAnimationLabel"></app-tts-icon>
              </div> -->
            </div>

            
          </div>
        </div>
        </div>
        </div>

        <!-- Swipe Hint -->
        <div *ngIf="showSwipeHint() && data.swipeConfig.showSwipeHint"
             class="fixed bottom-20 left-1/2 transform -translate-x-1/2 z-40
                    bg-slate-800/90 text-white px-4 py-2 rounded-full text-sm
                    flex items-center gap-2 animate-fade-in"
             (click)="showSwipeHint.set(false); swipeHintDismissed.set(true)">
          <svg xmlns="http://www.w3.org/2000/svg" class="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2"
                  d="M7 11l6-6 6 6m-6 6l6-6"/>
          </svg>
          <span>{{ t().ui.swipeHint }}</span>
          <app-tts-icon [text]="t().ui.swipeHint"></app-tts-icon>
        </div>
      </main>

      <footer class="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 p-4 z-40 flex gap-4 justify-between items-center safe-area-bottom" role="contentinfo">
        <div class="flex items-center gap-2">
          <button (click)="prevStep()" [disabled]="currentStep() === 0 || isStepTransitioning()" [class.invisible]="currentStep() === 0" class="flex items-center text-slate-600 font-bold px-4 py-3 rounded-lg hover:bg-slate-50 focus:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-slate-400 transition-all min-h-[48px]" [attr.aria-label]="t().ui.prevBtn"><svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6 mr-1" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15 19l-7-7 7-7" /></svg><span class="text-base">{{ t().ui.prevBtn }}</span></button>
          <app-tts-icon *ngIf="currentStep() > 0" [text]="t().ui.prevBtn"></app-tts-icon>
        </div>
        
        <div class="flex items-center gap-2">
          <button *ngIf="currentStep() < steps.length - 1" (click)="nextStep()" [disabled]="isStepTransitioning()" class="bg-slate-900 text-white font-bold px-6 py-3 rounded-xl shadow-md flex items-center gap-2 hover:bg-slate-800 active:bg-slate-900 focus:outline-none focus:ring-4 focus:ring-slate-500 transition-all min-h-[48px]"><span class="text-base">{{ t().ui.nextBtn }}</span><svg xmlns="http://www.w3.org/2000/svg" class="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true"><path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 5l7 7-7 7" /></svg></button>
          <app-tts-icon *ngIf="currentStep() < steps.length - 1" [text]="t().ui.nextBtn"></app-tts-icon>
        </div>
      </footer>
    </div>
  `
})
export class WizardComponent implements OnInit, AfterViewInit, OnDestroy {
  currentStep = signal(0);
  profile = signal<ProfileType>('simple');
  t = computed(() => TEXTS[this.profile()]);
  data = DATA_CONFIG;
  simpleModeConfig = SIMPLE_MODE_CONFIG;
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
    return this.geolocationAvailable && this.data.areaOptions.location.enabled;
  }

  get searchTabEnabled(): boolean {
    return this.data.areaOptions.search.enabled;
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
    mapStyle: string;
    area: string;
    viewMode: string;
    georesources: string[];
    indicator: string;
    symbolStyle: string;
    speechOutput: boolean;
    lat: number;
    lon: number;
  } = {
    mapStyle: 'color',
    area: DATA_CONFIG.simplePlaces && DATA_CONFIG.simplePlaces[0] ? DATA_CONFIG.simplePlaces[0].name : '', // Start with first simple place
    viewMode: 'twodimensional',
    georesources: [] as string[],
    indicator: '',
    symbolStyle: 'symbols_labels', 
    speechOutput: false,
    lat: DATA_CONFIG.simplePlaces && DATA_CONFIG.simplePlaces[0] ? DATA_CONFIG.simplePlaces[0].lat : Number.NaN,
    lon: DATA_CONFIG.simplePlaces && DATA_CONFIG.simplePlaces[0] ? DATA_CONFIG.simplePlaces[0].lon : Number.NaN,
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
    private renderer: Renderer2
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
    this.config.mapStyle = id;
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
          const url = `${DATA_CONFIG.geocoder.reverseUrl}?lat=${coords.latitude}&lon=${coords.longitude}&format=json`;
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
    this.searchTimeout = setTimeout(() => this.performSearch(), DATA_CONFIG.geocoder.debounceMs);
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
      const url = `${DATA_CONFIG.geocoder.searchUrl}?q=${encodeURIComponent(this.searchTerm)}&format=json&limit=${DATA_CONFIG.geocoder.limit}&addressdetails=1`;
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
    this.config.area = result.display_name;
    this.config.lat = result.lat ? parseFloat(result.lat) : Number.NaN;
    this.config.lon = result.lon ? parseFloat(result.lon) : Number.NaN;
  }

  toggleArea(area: string) {
    const place = this.data.simplePlaces.find(p => p.name === area);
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

  // ------------------------------------------------

  // --- LANDMARK CATEGORY LOGIC ---

  toggleLandmarkCategory(categoryId: string) {
    const category = this.simpleModeConfig.placeGroups.find(c => c.id === categoryId);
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
    const category = this.simpleModeConfig.placeGroups.find(c => c.id === categoryId);
    if (!category) return 0;
    return category.places.filter(place => this.config.georesources.includes(place.id)).length;
  }

  isCategoryFullySelected(categoryId: string): boolean {
    const category = this.simpleModeConfig.placeGroups.find(c => c.id === categoryId);
    if (!category) return false;
    return category.places.every(place => this.config.georesources.includes(place.id));
  }

  toggleLandmark(id: string) {
    const index = this.config.georesources.indexOf(id);
    let name = this.t().georesources.items[id] || id;
    let description = '';

    if (this.profile() === 'simple') {
      const place = this.simpleModeConfig.placeGroups.flatMap(group => group.places).find(item => item.id === id);
      name = place?.name || name;
      description = place?.ttsText || '';
    }

    // In expert mode, the id might be from catalog resources
    if (this.profile() === 'expert' && !this.t().georesources.items[id]) {
      const georesource = this.expertGeoresources().find(resource => resource.id === id);
      if (georesource) {
        name = georesource.name;
        description = georesource.description;
      } else {
        for (const cat of this.data.expertLandmarkResources) {
          const res = cat.resources.find(r => r.id === id);
          if (res) {
            name = res.name;
            description = res.description || '';
            break;
          }
        }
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

    return this.simpleModeConfig.indicatorGroups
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
      this.expertTopicExpanded.set(new Set(this.collectExpertTopicIds(topicHierarchy)));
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
    const firstIndicator = this.simpleModeConfig.indicatorGroups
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

    // Reset area and coordinates based on new profile
    if (this.profile() === 'simple') {
      const defaultPlace = this.data.simplePlaces[0];
      if (defaultPlace) {
        this.config.area = defaultPlace.name;
        this.config.lat = defaultPlace.lat;
        this.config.lon = defaultPlace.lon;
      } else {
        this.config.area = '';
        this.config.lat = Number.NaN;
        this.config.lon = Number.NaN;
      }
    } else {
      this.config.area = '';
      this.config.lat = Number.NaN;
      this.config.lon = Number.NaN;
    }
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
    const base = this.data.externalAppUrl;
    const params = new URLSearchParams();
    const selectedIndicator = this.config.indicator
      ? this.getIndicatorById(this.config.indicator)
      : undefined;
    params.set('share', 'true');

    // Location preference: if geolocation is present, include lat/lon + zoom
    if (this.detectedLocation?.coords) {
      params.set('lat', String(this.detectedLocation.coords.latitude));
      params.set('lon', String(this.detectedLocation.coords.longitude));
      params.set('zoom', '18');
    }

    // Fallback: include textual area/spu
    if (this.config.area) {
      params.set('lat', String(this.config.lat));
      params.set('lon', String(this.config.lon));
      params.set('zoom', '18');
      params.set('placeName', this.config.area);
    }

    // Map style & view
    if (this.config.mapStyle) params.set('mapStyle', this.config.mapStyle);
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

  getPreviewIcon() {
    // Return icon for the example landmark defined in config
    return (this.data.georesources as any)[DATA_CONFIG.previewExampleLandmarkId].icon;
  }
  getPreviewImage() {
    // Return icon for the example landmark defined in config
    return (this.data.georesources as any)[DATA_CONFIG.previewExampleLandmarkId].image;
  }

  getLandmarkData(key: string): any {
    return (this.data.georesources as any)[key];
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

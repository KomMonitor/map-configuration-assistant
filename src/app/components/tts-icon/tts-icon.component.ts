import { Component, Input } from '@angular/core';
import { CommonModule } from '@angular/common';
import { TtsService } from '../../services/tts.service';

@Component({
  selector: 'app-tts-icon',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './tts-icon.component.html',
  styleUrls: ['./tts-icon.component.css']
})
export class TtsIconComponent {
  @Input() text: string = '';

  constructor(public ttsService: TtsService) {}

  speak(event: Event): void {
    event.stopPropagation();
    this.ttsService.speak(this.text);
  }
}

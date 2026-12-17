import { DOCUMENT, NgIf } from '@angular/common';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  NgZone,
  ViewEncapsulation,
  inject,
} from '@angular/core';
import { NG_XRAY_CONFIG, NG_XRAY_DEFAULTS } from './ng-xray.config';
import { NgXrayOverlayController } from './ng-xray-overlay.controller';
import { NgXrayRegistryService } from './ng-xray-registry.service';

@Component({
  selector: 'ng-xray-overlay',
  standalone: true,
  imports: [NgIf],
  changeDetection: ChangeDetectionStrategy.OnPush,
  encapsulation: ViewEncapsulation.ShadowDom,
  templateUrl: './ng-xray-overlay.component.html',
  styleUrl: './ng-xray-overlay.component.css',
})
export class NgXrayOverlayComponent extends NgXrayOverlayController {
  constructor() {
    super(
      inject(NgXrayRegistryService),
      inject(DOCUMENT),
      inject(ElementRef).nativeElement,
      inject(NgZone),
      inject(ChangeDetectorRef),
      inject(NG_XRAY_CONFIG).hotkey ?? NG_XRAY_DEFAULTS.hotkey,
    );
    inject(DestroyRef).onDestroy(() => this.destroy());
  }
}

import { Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import { NG_XRAY_CONFIG } from './ng-xray.config';

import { CapturedResponse, NgXrayHistory, NgXrayMatch } from './ng-xray-history';

export type { NgXrayMatch } from './ng-xray-history';

@Injectable({ providedIn: 'root' })
export class NgXrayRegistryService {
  private readonly history = new NgXrayHistory(inject(NG_XRAY_CONFIG));
  private readonly count = signal(0);
  private readonly route = signal('/');

  readonly isInspecting = signal(false);
  readonly activeMatch = signal<NgXrayMatch | null>(null);
  readonly historyCount = this.count.asReadonly();
  readonly currentRoute = this.route.asReadonly();

  constructor() {
    const router = inject(Router, { optional: true });
    if (router) {
      this.route.set(router.url);
      router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
        if (event instanceof NavigationEnd) {
          this.route.set(event.urlAfterRedirects);
        }
      });
    }
  }

  recordResponse(response: CapturedResponse): void {
    this.count.set(this.history.recordResponse(response));
  }

  findMatches(text: string, locale?: string): readonly NgXrayMatch[] {
    return this.history.findMatches(text, this.currentRoute(), locale);
  }

  findSources(source: object, displayedValue: string): readonly NgXrayMatch[] {
    return this.history.findSources(source, displayedValue, this.currentRoute());
  }
}

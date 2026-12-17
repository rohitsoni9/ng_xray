import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import {
  ApplicationRef,
  DestroyRef,
  ENVIRONMENT_INITIALIZER,
  EnvironmentInjector,
  EnvironmentProviders,
  PLATFORM_ID,
  createComponent,
  inject,
  makeEnvironmentProviders,
} from '@angular/core';
import { NG_XRAY_CONFIG, NG_XRAY_DEFAULTS, NgXrayConfig, isNgXrayEnabled } from './ng-xray.config';
import { NgXrayOverlayComponent } from './ng-xray-overlay.component';

const mounted = new WeakSet<ApplicationRef>();

function mountOverlay(): void {
  if (!isNgXrayEnabled(inject(NG_XRAY_CONFIG)) || !isPlatformBrowser(inject(PLATFORM_ID))) {
    return;
  }

  const document = inject(DOCUMENT);
  const app = inject(ApplicationRef);
  const environmentInjector = inject(EnvironmentInjector);
  const destroyRef = inject(DestroyRef);
  let destroyed = false;
  const mount = () => {
    if (destroyed || mounted.has(app) || !document.body) {
      return;
    }
    const hostElement = document.createElement('ng-xray-overlay');
    document.body.append(hostElement);
    const overlay = createComponent(NgXrayOverlayComponent, { environmentInjector, hostElement });
    app.attachView(overlay.hostView);
    overlay.changeDetectorRef.detectChanges();
    mounted.add(app);
    overlay.onDestroy(() => {
      hostElement.remove();
      mounted.delete(app);
    });
  };

  destroyRef.onDestroy(() => {
    destroyed = true;
    document.removeEventListener('DOMContentLoaded', mount);
  });
  if (document.body) {
    queueMicrotask(mount);
  } else {
    document.addEventListener('DOMContentLoaded', mount, { once: true });
  }
}

export function provideNgXray(config: Partial<NgXrayConfig> = {}): EnvironmentProviders {
  return makeEnvironmentProviders([
    { provide: NG_XRAY_CONFIG, useValue: { ...NG_XRAY_DEFAULTS, ...config } },
    // Angular 18 exposes this token. provideEnvironmentInitializer wraps the same multi-provider.
    { provide: ENVIRONMENT_INITIALIZER, multi: true, useValue: mountOverlay },
  ]);
}

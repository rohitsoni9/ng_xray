import { CommonModule, DOCUMENT, isPlatformBrowser } from '@angular/common';
import { HTTP_INTERCEPTORS, HttpHandler, HttpInterceptor, HttpRequest } from '@angular/common/http';
import {
  ApplicationRef,
  ChangeDetectorRef,
  Component,
  ComponentFactoryResolver,
  ComponentRef,
  ElementRef,
  Inject,
  Injectable,
  Injector,
  ModuleWithProviders,
  NgModule,
  NgZone,
  OnDestroy,
  Optional,
  PLATFORM_ID,
  ViewEncapsulation,
} from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import {
  NG_XRAY_CONFIG,
  NG_XRAY_DEFAULTS,
  NgXrayConfig,
  isNgXrayEnabled,
} from '../src/lib/ng-xray.config';
import { CapturedResponse, NgXrayHistory, NgXrayMatch } from '../src/lib/ng-xray-history';
import { captureResponses } from '../src/lib/ng-xray-http-capture';
import { NgXrayOverlayController } from '../src/lib/ng-xray-overlay.controller';
import { NgXraySourceDirective } from '../src/lib/ng-xray-source.directive';

export { NG_XRAY_CONFIG, NgXrayConfig } from '../src/lib/ng-xray.config';
export { NgXrayMatch } from '../src/lib/ng-xray-history';
export { NgXraySourceDirective } from '../src/lib/ng-xray-source.directive';

function state<T>(initial: T) {
  let value = initial;
  return Object.assign(() => value, {
    set: (next: T) => {
      value = next;
    },
  });
}

@Injectable({ providedIn: 'root' })
class NgModuleRegistry implements OnDestroy {
  private readonly history: NgXrayHistory;
  private readonly navigation;
  readonly currentRoute = state('/');
  readonly historyCount = state(0);
  readonly isInspecting = state(false);
  readonly activeMatch = state<NgXrayMatch | null>(null);

  constructor(
    @Inject(NG_XRAY_CONFIG) config: NgXrayConfig,
    @Optional() @Inject(Router) router: Router | null,
  ) {
    this.history = new NgXrayHistory(config);
    if (router) {
      this.currentRoute.set(router.url);
      this.navigation = router.events.subscribe((event) => {
        if (event instanceof NavigationEnd) {
          this.currentRoute.set(event.urlAfterRedirects);
        }
      });
    }
  }

  recordResponse(response: CapturedResponse): void {
    this.historyCount.set(this.history.recordResponse(response));
  }

  findMatches(text: string, locale?: string): readonly NgXrayMatch[] {
    return this.history.findMatches(text, this.currentRoute(), locale);
  }

  findSources(source: object, displayedValue: string): readonly NgXrayMatch[] {
    return this.history.findSources(source, displayedValue, this.currentRoute());
  }

  ngOnDestroy(): void {
    this.navigation?.unsubscribe();
  }
}

@Injectable()
class NgModuleInterceptor implements HttpInterceptor {
  constructor(
    private readonly injector: Injector,
    @Inject(NG_XRAY_CONFIG) private readonly config: NgXrayConfig,
    @Inject(PLATFORM_ID) private readonly platform: Object,
  ) {}

  intercept(request: HttpRequest<unknown>, next: HttpHandler) {
    if (!isNgXrayEnabled(this.config) || !isPlatformBrowser(this.platform)) {
      return next.handle(request);
    }
    return captureResponses(
      request,
      () => next.handle(request),
      this.config,
      () => this.injector.get(NgModuleRegistry),
    );
  }
}

@Component({
  selector: 'ng-xray-overlay',
  encapsulation: ViewEncapsulation.ShadowDom,
  templateUrl: '../src/lib/ng-xray-overlay.component.html',
  styleUrls: ['../src/lib/ng-xray-overlay.component.css'],
})
export class ɵNgModuleOverlay extends NgXrayOverlayController implements OnDestroy {
  constructor(
    registry: NgModuleRegistry,
    @Inject(DOCUMENT) document: Document,
    element: ElementRef<HTMLElement>,
    zone: NgZone,
    changeDetector: ChangeDetectorRef,
    @Inject(NG_XRAY_CONFIG) config: NgXrayConfig,
  ) {
    super(
      registry,
      document,
      element.nativeElement,
      zone,
      changeDetector,
      config.hotkey ?? NG_XRAY_DEFAULTS.hotkey,
    );
  }

  ngOnDestroy(): void {
    this.destroy();
  }
}

const mounted = new WeakSet<ApplicationRef>();

@NgModule({
  imports: [CommonModule],
  declarations: [ɵNgModuleOverlay, NgXraySourceDirective],
  exports: [NgXraySourceDirective],
})
export class NgXrayModule implements OnDestroy {
  private destroyed = false;
  private overlay?: ComponentRef<ɵNgModuleOverlay>;

  constructor(
    private readonly app: ApplicationRef,
    private readonly injector: Injector,
    private readonly resolver: ComponentFactoryResolver,
    @Inject(DOCUMENT) private readonly document: Document,
    @Inject(NG_XRAY_CONFIG) config: NgXrayConfig,
    @Inject(PLATFORM_ID) platform: Object,
  ) {
    if (!isNgXrayEnabled(config) || !isPlatformBrowser(platform)) {
      return;
    }
    if (document.body) {
      void Promise.resolve().then(this.mount);
    } else {
      document.addEventListener('DOMContentLoaded', this.mount, { once: true });
    }
  }

  static forRoot(config: NgXrayConfig = {}): ModuleWithProviders<NgXrayModule> {
    return {
      ngModule: NgXrayModule,
      providers: [
        { provide: NG_XRAY_CONFIG, useValue: { ...NG_XRAY_DEFAULTS, ...config } },
        { provide: HTTP_INTERCEPTORS, useClass: NgModuleInterceptor, multi: true },
      ],
    };
  }

  ngOnDestroy(): void {
    this.destroyed = true;
    this.document.removeEventListener('DOMContentLoaded', this.mount);
    this.overlay?.destroy();
  }

  private readonly mount = () => {
    if (this.destroyed || mounted.has(this.app) || !this.document.body) {
      return;
    }
    const host = this.document.createElement('ng-xray-overlay');
    this.document.body.append(host);
    const factory = this.resolver.resolveComponentFactory(ɵNgModuleOverlay);
    const overlay = factory.create(this.injector, [], host);
    this.overlay = overlay;
    mounted.add(this.app);
    overlay.onDestroy(() => {
      this.overlay = undefined;
      mounted.delete(this.app);
      host.remove();
    });
    this.app.attachView(overlay.hostView);
    overlay.changeDetectorRef.detectChanges();
  };
}

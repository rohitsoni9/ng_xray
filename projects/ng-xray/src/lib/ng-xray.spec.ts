import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import {
  NgXrayRegistryService,
  NgXraySourceDirective,
  ngXrayInterceptor,
  provideNgXray,
} from '../public-api';

@Component({
  imports: [NgXraySourceDirective],
  template: '<span [ngXraySource]="items" ngXrayDerivation="Age 7 and below">{{ count }}</span>',
})
class DerivedCountFixture {
  readonly items = [{ age: 1 }, { age: 2 }, { age: 3 }, { age: 7 }, { age: 8 }];
  readonly count = this.items.filter(({ age }) => age <= 7).length;
}

describe('ng-xray', () => {
  it('prefers an annotated derived source over an unrelated exact value', async () => {
    TestBed.configureTestingModule({ providers: [provideNgXray()] });
    const fixture = TestBed.createComponent(DerivedCountFixture);
    fixture.detectChanges();
    document.body.append(fixture.nativeElement);
    const registry = TestBed.inject(NgXrayRegistryService);
    const response = { method: 'GET', status: 200, durationMs: 10, timestamp: 0, route: '/' };
    registry.recordResponse({
      ...response,
      url: '/work-items',
      body: { items: fixture.componentInstance.items },
    });
    registry.recordResponse({ ...response, url: '/unrelated', body: { floor: 4 } });
    await Promise.resolve();

    try {
      const shadow = document.querySelector('ng-xray-overlay')!.shadowRoot!;
      shadow.querySelector<HTMLButtonElement>('.pill')!.click();
      fixture.nativeElement
        .querySelector('span')
        .dispatchEvent(new MouseEvent('mousemove', { bubbles: true, composed: true }));
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      expect(registry.activeMatch()).toEqual(
        expect.objectContaining({
          url: '/work-items',
          jsonPath: 'items',
          matchedValue: '4',
          derived: true,
        }),
      );
      expect(shadow.querySelector('.derivation')?.textContent).toContain('Age 7 and below');
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    } finally {
      fixture.nativeElement.remove();
    }
  });

  it('mounts once, captures JSON and locks the hovered match without delivering the click', async () => {
    TestBed.configureTestingModule({
      providers: [
        provideNgXray(),
        provideNgXray(),
        provideRouter([]),
        provideHttpClient(withInterceptors([ngXrayInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    const http = TestBed.inject(HttpClient);
    const backend = TestBed.inject(HttpTestingController);
    const registry = TestBed.inject(NgXrayRegistryService);
    await Promise.resolve();

    const overlays = document.querySelectorAll('ng-xray-overlay');
    expect(overlays.length).toBe(1);
    const shadow = overlays[0].shadowRoot!;
    const body = {
      data: { items: [{ customerName: 'Ada Lovelace' }] },
      featured: { name: 'Ada Lovelace' },
    };
    http.get('/api/customers').subscribe((received) => expect(received).toBe(body));
    backend.expectOne('/api/customers').flush(body);
    expect(registry.historyCount()).toBe(1);

    const target = document.createElement('button');
    target.textContent = 'Ada Lovelace';
    document.body.append(target);
    try {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: '≈', code: 'KeyX', altKey: true }));
      target.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, composed: true }));
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      expect(shadow.querySelector('.path')?.textContent).toContain('data.items[0].customerName');
      const click = new MouseEvent('click', { bubbles: true, composed: true, cancelable: true });
      target.dispatchEvent(click);
      expect(click.defaultPrevented).toBe(true);
      expect(shadow.querySelector('.tooltip.locked')).toBeTruthy();
      const previous = shadow.querySelector<HTMLButtonElement>('[aria-label="Previous match"]')!;
      const next = shadow.querySelector<HTMLButtonElement>('[aria-label="Next match"]')!;
      expect(previous.disabled).toBe(true);
      next.click();
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      expect(registry.activeMatch()?.jsonPath).toBe('featured.name');
      expect(shadow.querySelector('.match-navigation')?.textContent).toContain('Match 2 of 2');
      expect(next.disabled).toBe(true);

      shadow.querySelector<HTMLButtonElement>('.path button')!.click();
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      const copyField = shadow.querySelector<HTMLInputElement>('input[aria-label="JSON path"]')!;
      expect(copyField.readOnly).toBe(true);
      expect(copyField.value).toBe('featured.name');
      expect(copyField.selectionStart).toBe(0);
      expect(copyField.selectionEnd).toBe(copyField.value.length);

      previous.click();
      await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
      expect(shadow.querySelector('.path')?.textContent).toContain('data.items[0].customerName');
      expect(shadow.querySelector('.manual-path')).toBeNull();
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(shadow.querySelector('.tooltip')).toBeNull();
    } finally {
      target.remove();
      backend.verify();
    }
  });

  it('indexes JSON error responses while preserving the error and skipping HTML and network failures', () => {
    TestBed.configureTestingModule({
      providers: [
        provideHttpClient(withInterceptors([ngXrayInterceptor])),
        provideHttpClientTesting(),
      ],
    });
    const http = TestBed.inject(HttpClient);
    const backend = TestBed.inject(HttpTestingController);
    const registry = TestBed.inject(NgXrayRegistryService);
    const body = { errors: [{ message: 'Invalid customer name' }] };

    const onError = vi.fn();
    http.post('/api/customers', {}).subscribe({ error: onError });
    backend.expectOne('/api/customers').flush(body, {
      status: 422,
      statusText: 'Unprocessable Content',
      headers: { 'Content-Type': 'application/problem+json' },
    });
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ status: 422, error: body }));
    expect(registry.findMatches('Invalid customer name')).toEqual([
      expect.objectContaining({ method: 'POST', status: 422, jsonPath: 'errors[0].message' }),
    ]);

    http.get('/api/html').subscribe({ error: onError });
    backend.expectOne('/api/html').flush('<h1>Service unavailable</h1>', {
      status: 503,
      statusText: 'Service Unavailable',
      headers: { 'Content-Type': 'text/html' },
    });
    http.get('/api/network').subscribe({ error: onError });
    backend.expectOne('/api/network').error(new ProgressEvent('error'));
    expect(onError).toHaveBeenCalledTimes(3);
    expect(registry.historyCount()).toBe(1);
    backend.verify();
  });

  it('keeps array and shared-object paths, skips cycles, and honors the history cap', () => {
    TestBed.configureTestingModule({
      providers: [provideNgXray({ maxHistory: 2 }), provideRouter([])],
    });
    const registry = TestBed.inject(NgXrayRegistryService);
    const router = TestBed.inject(Router);
    const shared = { 'customer name': ' Ada Lovelace ' };
    const cyclic: { items: unknown[]; self?: unknown } = { items: [shared, shared] };
    cyclic.self = cyclic;
    const response = { method: 'GET', status: 200, durationMs: 1, timestamp: 0 };
    registry.recordResponse({ ...response, route: router.url, url: '/expired', body: shared });
    registry.recordResponse({ ...response, route: router.url, url: '/current', body: cyclic });
    registry.recordResponse({ ...response, route: '/other', url: '/newest', body: shared });

    const matches = registry.findMatches('  Ada  ');
    expect(registry.historyCount()).toBe(2);
    expect(matches.map(({ jsonPath }) => jsonPath)).toEqual([
      'items[0]["customer name"]',
      'items[1]["customer name"]',
      '["customer name"]',
    ]);
    expect(matches.map(({ url }) => url)).toEqual(['/current', '/current', '/newest']);
  });
});

import { HttpClient, provideHttpClient, withInterceptors } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { NgXrayRegistryService, ngXrayInterceptor, provideNgXray } from '../public-api';

describe('ng-xray', () => {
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
    const body = { data: { items: [{ customerName: 'Ada Lovelace' }] } };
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
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      expect(shadow.querySelector('.tooltip')).toBeNull();
    } finally {
      target.remove();
      backend.verify();
    }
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

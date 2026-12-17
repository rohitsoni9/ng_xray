import '@angular/compiler';
import { HttpClient } from '@angular/common/http';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { Component, NgModule, NgZone, VERSION, enableProdMode } from '@angular/core';
import { BrowserModule, platformBrowser } from '@angular/platform-browser';
import { NgXrayModule } from 'ng-xray-vision/ngmodule';

@Component({ selector: 'app-root', template: '<button id="customer">Nina Okafor</button>' })
class AppComponent {}

@NgModule({
  imports: [BrowserModule, HttpClientTestingModule, NgXrayModule.forRoot()],
  declarations: [AppComponent],
  bootstrap: [AppComponent],
})
class AppModule {}

function assert(condition: unknown, message: string): asserts condition {
  if (!condition) throw new Error(message);
}

export async function smoke(production: boolean): Promise<void> {
  if (production) enableProdMode();
  const platform = platformBrowser();
  const app = await platform.bootstrapModule(AppModule);
  try {
    const http = app.injector.get(HttpClient);
    const backend = app.injector.get(HttpTestingController);
    app.injector.get(NgZone).run(() => {
      http.get('/api/customers').subscribe();
      backend.expectOne('/api/customers').flush({
        data: { items: [{ customerName: 'Nina Okafor' }] },
        featuredCustomer: { customerName: 'Nina Okafor' },
      });
    });
    backend.verify();

    const host = document.querySelector('ng-xray-overlay');
    if (production) {
      assert(!host, 'Production should leave the inspector disabled by default');
      console.log(`Angular ${VERSION.full} NgModule: production overlay disabled`);
      return;
    }

    const overlay = host?.shadowRoot;
    assert(overlay, 'The overlay did not mount');
    const pill = overlay.querySelector<HTMLButtonElement>('.pill');
    assert(
      pill?.querySelector('.count')?.textContent?.trim() === '1',
      'The interceptor missed the response',
    );
    pill.click();

    const target = document.querySelector<HTMLButtonElement>('#customer');
    assert(target, 'The app did not render its target');
    target.dispatchEvent(new MouseEvent('mousemove', { bubbles: true, composed: true }));
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    assert(
      overlay.querySelector('.request')?.textContent?.includes('/api/customers'),
      'Hover missed the endpoint',
    );
    assert(
      overlay.querySelector('.path code')?.textContent === 'data.items[0].customerName',
      'Hover missed the JSON path',
    );

    target.click();
    const next = overlay.querySelector<HTMLButtonElement>('[aria-label="Next match"]');
    assert(next, 'Click did not lock the result');
    next.click();
    await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()));
    assert(
      overlay.querySelector('.path code')?.textContent === 'featuredCustomer.customerName',
      'Next did not select the alternate path',
    );

    overlay.querySelector<HTMLButtonElement>('.path button')?.click();
    const field = overlay.querySelector<HTMLInputElement>('.manual-path');
    assert(
      field?.value === 'featuredCustomer.customerName',
      'Manual copy did not select the current path',
    );
    console.log(
      `Angular ${VERSION.full} NgModule: captured HTTP, inspected text, locked and changed matches, and selected the copy path`,
    );
  } finally {
    platform.destroy();
    assert(!document.querySelector('ng-xray-overlay'), 'The overlay survived application teardown');
  }
}

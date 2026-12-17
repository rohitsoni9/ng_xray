import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Customers } from './app';

describe('Customers demo', () => {
  it('renders values from the sample API', async () => {
    TestBed.configureTestingModule({
      imports: [Customers],
      providers: [provideHttpClient(), provideHttpClientTesting()],
    });
    const fixture = TestBed.createComponent(Customers);
    fixture.detectChanges();
    const http = TestBed.inject(HttpTestingController);
    http.expectOne('/api/customers.json').flush({
      data: { items: [{ customerName: 'Nina Okafor', company: 'Fieldwork Labs', openOrders: 35 }] },
    });
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector('td')?.textContent).toContain('Nina Okafor');
    http.verify();
  });
});

import { HttpClient } from '@angular/common/http';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Component, afterNextRender, inject, signal } from '@angular/core';
import { RouterOutlet } from '@angular/router';

interface Customer {
  customerName: string;
  company: string;
  openOrders: number;
}

@Component({
  selector: 'app-root',
  imports: [RouterOutlet],
  template: '<router-outlet />',
})
export class App {}

@Component({
  selector: 'app-customers',
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class Customers {
  protected readonly customers = signal<Customer[]>([]);
  protected readonly status = signal('Loading customers…');

  constructor() {
    const http = inject(HttpClient);
    const response = http
      .get<{ data: { items: Customer[] } }>('/api/customers.json')
      .pipe(takeUntilDestroyed());
    afterNextRender(() =>
      response.subscribe({
        next: ({ data }) => {
          this.customers.set(data.items);
          this.status.set('');
        },
        error: () => this.status.set('Could not load customers.'),
      }),
    );
  }
}

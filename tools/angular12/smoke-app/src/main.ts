import { HttpClient, HttpClientModule } from '@angular/common/http';
import { Component, enableProdMode, NgModule, OnInit } from '@angular/core';
import { BrowserModule, platformBrowser } from '@angular/platform-browser';
import { NgXrayModule } from 'ng-xray-vision/ngmodule';

interface Customers {
  data: { items: { customerName: string }[] };
  counts: { open: number };
  workItems: { age: number }[];
}

@Component({
  selector: 'app-root',
  template: `
    <button id="customer">{{ customer }}</button>
    <span id="open-count">{{ openCount }}</span>
    <span id="age-count" [ngXraySource]="workItems" ngXrayDerivation="Age 7 and below">
      {{ ageCount }}
    </span>
    <span id="missing-source" [ngXraySource]="null">{{ ageCount }}</span>
    <span id="no-match">Text absent from responses</span>
  `,
})
class AppComponent implements OnInit {
  customer = '';
  openCount?: number;
  ageCount?: number;
  workItems?: Customers['workItems'];

  constructor(private readonly http: HttpClient) {}

  ngOnInit(): void {
    this.http
      .get<Customers>('/api/customers.json?location=main&sort=createdAt')
      .subscribe(({ data, counts, workItems }) => {
        this.customer = data.items[0].customerName;
        this.openCount = counts.open;
        this.workItems = workItems;
        this.ageCount = workItems.filter(({ age }) => age <= 7).length;
      });
  }
}

@NgModule({
  imports: [
    BrowserModule,
    HttpClientModule,
    NgXrayModule.forRoot({ onlyDevMode: new URLSearchParams(location.search).has('default') }),
  ],
  declarations: [AppComponent],
  bootstrap: [AppComponent],
})
class AppModule {}

enableProdMode();
void platformBrowser().bootstrapModule(AppModule);

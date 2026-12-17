import { HttpClient, HttpClientModule } from '@angular/common/http';
import { Component, enableProdMode, NgModule, OnInit } from '@angular/core';
import { BrowserModule, platformBrowser } from '@angular/platform-browser';
import { NgXrayModule } from 'ng-xray-vision/ngmodule';

interface Customers {
  data: { items: { customerName: string }[] };
}

@Component({
  selector: 'app-root',
  template: '<button id="customer">{{ customer }}</button>',
})
class AppComponent implements OnInit {
  customer = '';

  constructor(private readonly http: HttpClient) {}

  ngOnInit(): void {
    this.http.get<Customers>('/assets/customers.json').subscribe(({ data }) => {
      this.customer = data.items[0].customerName;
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

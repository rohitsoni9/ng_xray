# ng-xray

**Trace rendered Angular text back to its API response.**

ng-xray is a runtime inspector for Angular 12+ apps, packaged on npm as `ng-xray-vision`. Hover over a value to see the HTTP method, endpoint, status, latency, JSON path, and active route. The overlay mounts automatically from your app's configuration.

[![ng-xray demo showing Nina Okafor linked to GET /api/customers.json and data.items[2].customerName](docs/media/ng-xray-preview.jpg)](docs/media/ng-xray-demo.mp4)

[Watch the demo walkthrough](docs/media/ng-xray-demo.mp4) · [Package setup and configuration](projects/ng-xray/README.md) · [Changelog](projects/ng-xray/CHANGELOG.md)

## Dashboard counts

**Raw counts match whole API values.** Selecting `278` can match a count of `278`, and exact values appear ahead of text fragments.

**Calculated counts can point to their source collection.** For a value produced by filtering or grouping API data, bind the original collection on the element that displays the result:

```html
<strong [ngXraySource]="workItems" ngXrayDerivation="Count of items aged 7 days or less">
  {{ sevenAndBelow }}
</strong>
```

The overlay displays the collection's endpoint and JSON path, with the result labeled **Derived from API data**. See the [derived value setup](projects/ng-xray/README.md#trace-a-derived-value) for standalone and NgModule imports.

## Run the demo

Use a Node.js version supported by the workspace CLI, such as **24.15+ on the 24.x line**. From the repository root, run:

```sh
npm ci
npx ng build ng-xray
npm start
```

Open [the Customers demo](http://localhost:4200/customers). The table loads a sample JSON response through Angular's `HttpClient`.

| Step       | What to check                                                                                                                                                     |
| ---------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Enable** | Press <kbd>Alt</kbd>+<kbd>X</kbd> or select the **ng-xray** badge. The badge shows one captured response.                                                         |
| **Hover**  | Move over **Nina Okafor**. The tooltip shows `GET /api/customers.json`, status `200`, the measured latency, `data.items[2].customerName`, and route `/customers`. |
| **Lock**   | Click **Nina Okafor**, then move over a different row. The tooltip stays on Nina and shows **Copy** and **Unlock**.                                               |
| **Copy**   | Select **Copy** and look for **Copied**. Paste into a text field to check the path is exactly `data.items[2].customerName`.                                       |
| **Exit**   | Select **Unlock** to resume hovering or press <kbd>Esc</kbd> to exit inspection.                                                                                  |

The walkthrough uses captures from the running demo and shows the tooltip, locked state, and **Copied** confirmation.

## Use in Angular

Install `ng-xray-vision` from npm once published, or install the local tarball produced by the package commands below.

```sh
npm install ng-xray-vision
```

For Angular 12–17, use version `1.0.4` or newer, import `NgXrayModule` from `ng-xray-vision/ngmodule`, and add `NgXrayModule.forRoot()` to the root module's imports. See the [NgModule setup](projects/ng-xray/README.md#angular-1217-ngmodule-apps) for the HTTP registration and the Angular 15–17 standalone variant.

For Angular 18+ standalone apps, use the root package export.

Add ng-xray to your existing providers in `app.config.ts`. If you already have `provideHttpClient`, add `ngXrayInterceptor` to its existing interceptor list.

```ts
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig } from '@angular/core';
import { ngXrayInterceptor, provideNgXray } from 'ng-xray-vision';

export const appConfig: ApplicationConfig = {
  providers: [provideHttpClient(withInterceptors([ngXrayInterceptor])), provideNgXray()],
};
```

By default, the inspector runs only in Angular development mode and keeps the latest 50 browser JSON responses in memory. Matches are inferred from DOM text, so repeated or formatted values can be ambiguous. See the [package README](projects/ng-xray/README.md#configuration) for all options.

For QA, lock repeated text and use **Previous** or **Next** to compare candidate matches. Try it with **Nina Okafor** in the demo. Failed JSON responses can also be matched to visible validation messages. See the package guide for [QA build setup](projects/ng-xray/README.md#enable-inspection-on-qa-builds) and [browser compatibility](projects/ng-xray/README.md#browser-support).

## Build, test, and pack

Run from the repository root:

```sh
npm ci
npm ci --prefix tools/angular12
npm run build:package
npx ng build demo
npx ng test --watch=false
npm pack ./dist/ng-xray --pack-destination ./dist/ng-xray
node tools/angular12/smoke.mjs dist/ng-xray/ng-xray-vision-1.1.0.tgz
```

To publish the built package, run this from the workspace root:

```sh
npm publish ./dist/ng-xray/ng-xray-vision-1.1.0.tgz --access public
```

[MIT License](projects/ng-xray/LICENSE)

# ng-xray-vision

**Find the API source behind an Angular screen.**

Hover over rendered text to see its API endpoint, HTTP status, latency, and JSON path alongside the active Angular route. Lock a match to copy the JSON path or full API URL, or compare other candidates. The overlay mounts from your app configuration.

| What you inspect                  | What the overlay can show                                                             |
| --------------------------------- | ------------------------------------------------------------------------------------- |
| A raw count such as `278`         | The complete matching number and its JSON path                                        |
| A formatted count such as `1,234` | The corresponding raw numeric value, using the element's language for formatting      |
| A calculated count such as `4`    | The annotated API collection that feeds the calculation, plus an optional description |

## Install

```sh
npm install ng-xray-vision
```

| Entry point               | Angular            | RxJS                                                              | Application setup                                          |
| ------------------------- | ------------------ | ----------------------------------------------------------------- | ---------------------------------------------------------- |
| `ng-xray-vision/ngmodule` | `>=12.0.0 <18.0.0` | `^6.5.3` or `^7.4.0`, subject to the Angular app's own peer range | `NgXrayModule.forRoot()`, with a DI-based HTTP interceptor |
| `ng-xray-vision`          | `>=18.0.0`         | `>=7.4.0 <8.0.0`                                                  | `provideNgXray()` and the functional `ngXrayInterceptor`   |

[Changelog](CHANGELOG.md)

### Angular 18+ standalone apps

Add the providers in `app.config.ts`. If the app already calls `provideHttpClient`, add `ngXrayInterceptor` to its existing interceptor list.

```ts
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig } from '@angular/core';
import { ngXrayInterceptor, provideNgXray } from 'ng-xray-vision';

export const appConfig: ApplicationConfig = {
  providers: [provideHttpClient(withInterceptors([ngXrayInterceptor])), provideNgXray()],
};
```

### Angular 12–17 NgModule apps

Use version `1.0.4` or newer for Angular CLI 12 production builds:

```sh
npm install ng-xray-vision@1.1.1
```

Add `NgXrayModule.forRoot()` to the root app module. Register `HttpClientModule` once at the root so its interceptors also apply to requests made from lazy-loaded modules. A standard Angular CLI AOT build links the dependency without a manual `@angular/compiler` import or a custom ngcc command.

```ts
import { HttpClientModule } from '@angular/common/http';
import { NgModule } from '@angular/core';
import { NgXrayModule } from 'ng-xray-vision/ngmodule';

@NgModule({
  imports: [HttpClientModule, NgXrayModule.forRoot()],
})
export class AppModule {}
```

Add those imports to your existing module declaration. For Angular 15–17 apps that use standalone bootstrap and `provideHttpClient`, register `importProvidersFrom(NgXrayModule.forRoot())` in the app providers and add `withInterceptorsFromDi()` to `provideHttpClient`. [Angular HTTP setup](https://v18.angular.dev/guide/http/setup/)

## Configuration

Pass options to `provideNgXray({ … })` or `NgXrayModule.forRoot({ … })`.

| Option          | Default                                           | Behavior                                                                                                  |
| --------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------- |
| `enabled`       | `true`                                            | Enables the overlay and response capture.                                                                 |
| `onlyDevMode`   | `true`                                            | Enables inspection only when Angular's `isDevMode()` is true.                                             |
| `hotkey`        | `'Alt+X'`                                         | Toggles inspection. Combine a key with any of `Alt`, `Ctrl`, `Meta`, and `Shift`.                         |
| `maxHistory`    | `50`                                              | Caps the number of incoming JSON responses held in browser memory. Use `0` to skip capture.               |
| `ignoreUrls`    | URLs with an `assets` or `analytics` path segment | Replaces the default filter. Strings match literal substrings. Regular expressions match the request URL. |
| `minTextLength` | `2`                                               | Minimum length of normalized text. Whole-number queries also support single-digit counts.                 |

## Controls

- Select the floating badge or press **Alt+X** to toggle inspection.
- Hover an element to see the first matching value.
- **Click or tap** an element to lock the result. Use **Copy path** for the JSON path, **Copy URL** for the absolute API URL including its query string, or **Unlock** to resume inspection.
- The compact **API** endpoint has a full URL tooltip. Screen readers can read the full URL and hear it as the **Copy URL** button description. **Angular route** identifies the current page in the app.
- When a locked value has multiple matches, use **Previous** and **Next** to compare their endpoints and paths. Both copy actions use the selected match.
- Press **Esc** to exit inspection.

ng-xray normalizes whitespace in rendered text and searches recent Angular `HttpClient` JSON responses. A numeric query matches a whole value, so `278` never matches digits inside a phone number. Exact values come first across all responses, with the active route and response recency used to break ties. JSON error responses are searchable too. **No matching API value** means the displayed text did not match anything in the captured history.

## Trace a derived value

An app might receive five work items and display **4** after filtering them by age. Bind the original array to the element that displays the count:

```ts
// Keep the array reference from the captured response.
this.workItems = response.data.items;
this.sevenAndBelow = this.workItems.filter((item) => item.age <= 7).length;
```

```html
<strong [ngXraySource]="workItems" ngXrayDerivation="Count of items aged 7 days or less">
  {{ sevenAndBelow }}
</strong>
```

- **Standalone component:** import `NgXraySourceDirective` from `ng-xray-vision` and add it to the component's `imports`.
- **NgModule component:** use the directive exported by `NgXrayModule`. In a feature module, import `NgXrayModule` there and keep `NgXrayModule.forRoot()` at the app root.

The same binding works for other derived values. For a label assembled from first and last name, bind the original response object, for example `[ngXraySource]="customer"`, on the element that displays the full name.

The inspector labels the result **Derived from API data** and shows the recorded endpoint and source path, such as `data.items` or `data.customer`. **Copy path** gives you the source path. Use the original response object or array as the input so the inspector can locate it by reference. **Source data unavailable in captured responses** means the annotation was found but its original object was absent from history. This can happen if the response was ignored, was evicted, is still loading, or the app bound a clone. The inspector cannot infer arbitrary frontend calculations or assemble fields without that binding.

## Enable inspection on QA builds

Optimized Angular builds keep inspection off by default. To enable it in a dedicated QA deployment, pass your environment's QA flag to `provideNgXray` or `NgXrayModule.forRoot`:

```ts
provideNgXray({ onlyDevMode: !environment.qa, maxHistory: 100 });
```

Set `environment.qa` to `true` in the QA build configuration and `false` in public production. Use `ignoreUrls` to exclude endpoints whose payloads should stay out of the inspector. Custom URL filters replace the defaults.

## Browser support

The overlay targets the Chrome, Edge, Firefox, and Safari versions supported by your Angular release. On touch devices, tap an element to lock its result. [Angular browser compatibility](https://angular.dev/reference/versions#browser-support)

**Copy path** and **Copy URL** use the Clipboard API when the browser permits it. If access is unavailable or denied, the overlay selects the requested text in a read-only field for manual copy. [Clipboard API requirements](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText)

## Run the workspace demo

```sh
npx ng build ng-xray
npx ng serve demo
```

1. Open [the Customers demo](http://localhost:4200/customers). The ng-xray badge counts one captured response.
2. Press **Alt+X** or select the badge. Hover **Nina Okafor** to see `GET /api/customers.json`, HTTP `200`, the measured latency, `data.items[2].customerName`, and route `/customers`.
3. Click **Nina Okafor**, then move the pointer to a different row. The tooltip stays on Nina.
4. Select **Next** to see `featuredCustomer.customerName`, then **Previous** to return to the table's match.
5. Select **Copy path** or **Copy URL** and paste into a text field to verify the path or absolute URL. Use **Unlock** to return to hover inspection or **Esc** to exit.

## Verify and publish

From the workspace root, build both entry points into the same npm package:

```sh
npm ci
npm ci --prefix tools/angular12
npm run build:package
npm pack ./dist/ng-xray --pack-destination ./dist/ng-xray
node tools/angular12/smoke.mjs dist/ng-xray/ng-xray-vision-1.1.1.tgz
```

The smoke test installs the tarball into a temporary Angular CLI 12.2 app with Angular 12.2.17 and RxJS 6.6.7, runs a production AOT build, and serves the built app on localhost. It checks HTTP capture, overlay interaction, and the default production opt-out.

Publish the verified tarball:

```sh
npm publish ./dist/ng-xray/ng-xray-vision-1.1.1.tgz --access public
```

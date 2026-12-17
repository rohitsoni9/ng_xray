# ng-xray-vision

ng-xray Vision provides the ng-xray overlay for inspecting API-backed UI text in Angular 12+ apps. Hover over rendered text to see the matching JSON path and value, HTTP method, endpoint, response status, latency, and active route. The overlay mounts automatically with no component, template, or model changes.

## Install

```sh
npm install ng-xray-vision
```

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

Add `NgXrayModule.forRoot()` to the root app module. Register `HttpClientModule` once at the root so its interceptors also apply to requests made from lazy-loaded modules.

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
| `minTextLength` | `2`                                               | Minimum length of trimmed text to match.                                                                  |

## Controls

- Select the floating badge or press **Alt+X** to toggle inspection.
- Hover an element to see the first matching value.
- **Click or tap** an element to lock the result, then use **Copy** to copy its JSON path or **Unlock** to resume inspection.
- When a locked value has multiple matches, use **Previous** and **Next** to compare their endpoints and paths. **Copy** uses the selected match.
- Press **Esc** to exit inspection.

ng-xray matches trimmed DOM text against string and number values from recent Angular `HttpClient` JSON responses. It prioritizes responses captured on the active route, then newer responses. Duplicate values can yield multiple matches, and formatted or combined text may have no match. JSON error responses are also searchable, so a displayed validation message can be traced to a failed request and its HTTP status.

## Enable inspection on QA builds

Optimized Angular builds keep inspection off by default. To enable it in a dedicated QA deployment, pass your environment's QA flag to `provideNgXray` or `NgXrayModule.forRoot`:

```ts
provideNgXray({ onlyDevMode: !environment.qa, maxHistory: 100 });
```

Set `environment.qa` to `true` in the QA build configuration and `false` in public production. Use `ignoreUrls` to exclude endpoints whose payloads should stay out of the inspector. Custom URL filters replace the defaults.

## Browser support

The overlay targets the Chrome, Edge, Firefox, and Safari versions supported by your Angular release. On touch devices, tap an element to lock its result. [Angular browser compatibility](https://angular.dev/reference/versions#browser-support)

**Copy** uses the Clipboard API when the browser permits it. If access is unavailable or denied, the overlay selects the exact JSON path in a read-only field for manual copy. [Clipboard API requirements](https://developer.mozilla.org/en-US/docs/Web/API/Clipboard/writeText)

## Run the workspace demo

```sh
npx ng build ng-xray
npx ng serve demo
```

1. Open [the Customers demo](http://localhost:4200/customers). The ng-xray badge counts one captured response.
2. Press **Alt+X** or select the badge. Hover **Nina Okafor** to see `GET /api/customers.json`, HTTP `200`, the measured latency, `data.items[2].customerName`, and route `/customers`.
3. Click **Nina Okafor**, then move the pointer to a different row. The tooltip stays on Nina.
4. Select **Next** to see `featuredCustomer.customerName`, then **Previous** to return to the table's match.
5. Select **Copy** and paste into a text field to verify the exact path. Use **Unlock** to return to hover inspection or **Esc** to exit.

## Verify and publish

From the workspace root, build both entry points into the same npm package:

```sh
npm ci
npm ci --prefix tools/angular12
npm run build:package
npm pack ./dist/ng-xray --pack-destination ./dist/ng-xray
node tools/angular12/smoke.mjs dist/ng-xray/ng-xray-vision-1.0.3.tgz
node tools/angular12/smoke.mjs dist/ng-xray/ng-xray-vision-1.0.3.tgz --production
npm publish ./dist/ng-xray/ng-xray-vision-1.0.3.tgz --access public
```

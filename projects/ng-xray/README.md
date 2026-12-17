# ng-xray-vision

ng-xray Vision provides the ng-xray overlay for inspecting API-backed UI text in Angular 18+ standalone apps. Hover over rendered text to see the matching JSON path and value, HTTP method, endpoint, response status, latency, and active route. The overlay mounts automatically with no component, template, or model changes.

## Install

```sh
npm install ng-xray-vision
```

Add the providers in `app.config.ts`. If the app already calls `provideHttpClient`, add `ngXrayInterceptor` to its existing interceptor list.

```ts
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { ApplicationConfig } from '@angular/core';
import { ngXrayInterceptor, provideNgXray } from 'ng-xray-vision';

export const appConfig: ApplicationConfig = {
  providers: [provideHttpClient(withInterceptors([ngXrayInterceptor])), provideNgXray()],
};
```

## Configuration

Pass options to `provideNgXray({ … })`.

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
- **Click** an element to lock the result, then use **Copy** to copy its JSON path or **Unlock** to resume inspection.
- Press **Esc** to exit inspection.

ng-xray matches trimmed DOM text against string and number values from recent Angular `HttpClient` JSON responses. It prioritizes responses captured on the active route, then newer responses. Duplicate values can yield multiple matches, and formatted or combined text may have no match. The result is inferred from text and response history.

## Run the workspace demo

```sh
npx ng build ng-xray
npx ng serve demo
```

1. Open [the Customers demo](http://localhost:4200/customers). The ng-xray badge counts one captured response.
2. Press **Alt+X** or select the badge. Hover **Nina Okafor** to see `GET /api/customers.json`, HTTP `200`, the measured latency, `data.items[2].customerName`, and route `/customers`.
3. Click **Nina Okafor**, then move the pointer to a different row. The tooltip stays on Nina.
4. Select **Copy** and look for **Copied**. Paste into a text field to verify the exact path. Use **Unlock** to return to hover inspection or **Esc** to exit.

## Verify and publish

```sh
npx ng build ng-xray
cd dist/ng-xray
npm pack
npm publish ./ng-xray-vision-0.1.0.tgz --access public
```

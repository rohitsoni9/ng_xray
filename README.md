# ng-xray

**Trace rendered Angular text back to its API response.**

ng-xray is a runtime inspector for standalone Angular 18+ apps, packaged on npm as `ng-xray-vision`. Hover over a value to see the HTTP method, endpoint, status, latency, JSON path, and active route. The overlay mounts automatically from your app providers.

[![ng-xray demo showing Nina Okafor linked to GET /api/customers.json and data.items[2].customerName](docs/media/ng-xray-preview.jpg)](docs/media/ng-xray-demo.mp4)

[Watch the demo walkthrough](docs/media/ng-xray-demo.mp4) · [Package setup and configuration](projects/ng-xray/README.md)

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

## Use in a standalone Angular app

Install `ng-xray-vision` from npm once published, or install the local tarball produced by the package commands below.

```sh
npm install ng-xray-vision
```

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
npx ng build ng-xray
npx ng build demo
npx ng test --watch=false
cd dist/ng-xray
npm pack
```

To publish the built package, run this from `dist/ng-xray`:

```sh
npm publish ./ng-xray-vision-1.0.0.tgz --access public
```

[MIT License](projects/ng-xray/LICENSE)

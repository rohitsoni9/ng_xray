# Changelog

## 1.1.1

- Added **Copy URL** to locked results. Compact endpoints expose the complete API URL through a native tooltip and to assistive technology.
- Separated the API endpoint from the active Angular route in the overlay.
- Covered fractional and scientific numeric queries, assembled labels, and missing derived sources. Select controls now match the visible option label.

## 1.1.0

- Numeric queries match whole values, including single-digit counts and locale-formatted numbers such as `1,234`. A count can no longer match a fragment of a phone number or ID.
- Exact values rank ahead of text fragments across captured responses. Route and response recency break ties within each match tier.
- Added `NgXraySourceDirective` for tracing frontend calculations such as filtered dashboard counts to the exact API collection that produced them.

## 1.0.4

- Fixed Angular CLI 12 production builds skipping the linker for `ng-xray-vision/ngmodule`. The package now preserves Angular’s partial Ivy declarations in its ES2015 bundle.
- Aligned the NgModule subpath export, package metadata, and TypeScript declarations without changing the standalone API.
- Added an Angular CLI 12.2 and RxJS 6.6 smoke test that installs the npm tarball, builds with AOT, and verifies the overlay and HTTP interceptor at runtime.

## 1.0.3

- Added the NgModule entry point for Angular 12–17 alongside the Angular 18+ standalone entry point.

## 1.0.0

- Added navigation between matching JSON paths, capture of JSON error responses, and a manual clipboard fallback.

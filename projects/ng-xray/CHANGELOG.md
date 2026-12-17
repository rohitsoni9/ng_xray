# Changelog

## 1.0.4

- Fixed Angular CLI 12 production builds skipping the linker for `ng-xray-vision/ngmodule`. The package now preserves Angular’s partial Ivy declarations in its ES2015 bundle.
- Aligned the NgModule subpath export, package metadata, and TypeScript declarations without changing the standalone API.
- Added an Angular CLI 12.2 and RxJS 6.6 smoke test that installs the npm tarball, builds with AOT, and verifies the overlay and HTTP interceptor at runtime.

## 1.0.3

- Added the NgModule entry point for Angular 12–17 alongside the Angular 18+ standalone entry point.

## 1.0.0

- Added navigation between matching JSON paths, capture of JSON error responses, and a manual clipboard fallback.

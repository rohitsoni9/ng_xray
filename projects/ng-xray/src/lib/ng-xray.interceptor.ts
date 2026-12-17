import { isPlatformBrowser } from '@angular/common';
import { HttpErrorResponse, HttpInterceptorFn, HttpResponse } from '@angular/common/http';
import { PLATFORM_ID, inject } from '@angular/core';
import { tap } from 'rxjs';
import { NG_XRAY_CONFIG, NG_XRAY_DEFAULTS, isNgXrayEnabled } from './ng-xray.config';
import { NgXrayRegistryService } from './ng-xray-registry.service';

export const ngXrayInterceptor: HttpInterceptorFn = (request, next) => {
  const config = inject(NG_XRAY_CONFIG);
  if (
    !isNgXrayEnabled(config) ||
    !isPlatformBrowser(inject(PLATFORM_ID)) ||
    request.responseType !== 'json'
  ) {
    return next(request);
  }

  const ignored = config.ignoreUrls ?? NG_XRAY_DEFAULTS.ignoreUrls;
  const ignores = (url: string) =>
    ignored.some((pattern) => {
      if (typeof pattern === 'string') {
        return url.includes(pattern);
      }
      // Clone stateful patterns so testing them cannot alter the caller's lastIndex.
      return (pattern.global || pattern.sticky ? new RegExp(pattern) : pattern).test(url);
    });
  if (ignores(request.urlWithParams)) {
    return next(request);
  }

  const registry = inject(NgXrayRegistryService);
  const start = performance.now();
  const record = (response: HttpResponse<unknown> | HttpErrorResponse, body: unknown) => {
    const contentType = response.headers.get('Content-Type')?.split(';', 1)[0].trim();
    const url = response.url || request.urlWithParams;
    if (
      body == null ||
      (contentType && !/^(?:application\/json|[^/]+\/[^/]+\+json)$/i.test(contentType)) ||
      (url !== request.urlWithParams && ignores(url))
    ) {
      return;
    }
    registry.recordResponse({
      method: request.method,
      url,
      status: response.status,
      durationMs: performance.now() - start,
      route: registry.currentRoute(),
      body,
      timestamp: Date.now(),
    });
  };

  return next(request).pipe(
    tap({
      next: (event) => {
        if (event instanceof HttpResponse) {
          record(event, event.body);
        }
      },
      error: (error: unknown) => {
        if (!(error instanceof HttpErrorResponse) || error.status < 400) {
          return;
        }
        const body: unknown = error.error;
        // Angular can pass through unparseable error text when a request asks for JSON.
        if (typeof body !== 'string' || error.headers.has('Content-Type')) {
          record(error, body);
        }
      },
    }),
  );
};

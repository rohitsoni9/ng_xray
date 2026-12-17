import { isPlatformBrowser } from '@angular/common';
import { HttpInterceptorFn, HttpResponse } from '@angular/common/http';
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
  return next(request).pipe(
    tap((event) => {
      if (!(event instanceof HttpResponse) || event.body == null) {
        return;
      }
      const contentType = event.headers.get('Content-Type')?.split(';', 1)[0].trim();
      const url = event.url || request.urlWithParams;
      if (
        (contentType && !/^(?:application\/json|[^/]+\/[^/]+\+json)$/i.test(contentType)) ||
        (url !== request.urlWithParams && ignores(url))
      ) {
        return;
      }
      registry.recordResponse({
        method: request.method,
        url,
        status: event.status,
        durationMs: performance.now() - start,
        route: registry.currentRoute(),
        body: event.body,
        timestamp: Date.now(),
      });
    }),
  );
};

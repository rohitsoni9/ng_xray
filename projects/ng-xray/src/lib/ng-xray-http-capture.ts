import { HttpErrorResponse, HttpEvent, HttpRequest, HttpResponse } from '@angular/common/http';
import { Observable } from 'rxjs';
import { tap } from 'rxjs/operators';
import { NG_XRAY_DEFAULTS, NgXrayConfig } from './ng-xray.config';
import { CapturedResponse } from './ng-xray-history';

interface CaptureRegistry {
  currentRoute(): string;
  recordResponse(response: CapturedResponse): void;
}

export function captureResponses(
  request: HttpRequest<unknown>,
  next: () => Observable<HttpEvent<unknown>>,
  config: NgXrayConfig,
  getRegistry: () => CaptureRegistry,
): Observable<HttpEvent<unknown>> {
  if (request.responseType !== 'json') {
    return next();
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
    return next();
  }

  const registry = getRegistry();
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

  return next().pipe(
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
}

import { isPlatformBrowser } from '@angular/common';
import { HttpInterceptorFn } from '@angular/common/http';
import { PLATFORM_ID, inject } from '@angular/core';
import { NG_XRAY_CONFIG, isNgXrayEnabled } from './ng-xray.config';
import { captureResponses } from './ng-xray-http-capture';
import { NgXrayRegistryService } from './ng-xray-registry.service';

export const ngXrayInterceptor: HttpInterceptorFn = (request, next) => {
  const config = inject(NG_XRAY_CONFIG);
  if (!isNgXrayEnabled(config) || !isPlatformBrowser(inject(PLATFORM_ID))) {
    return next(request);
  }
  return captureResponses(
    request,
    () => next(request),
    config,
    () => inject(NgXrayRegistryService),
  );
};

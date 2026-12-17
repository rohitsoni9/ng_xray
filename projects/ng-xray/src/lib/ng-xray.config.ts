import { InjectionToken, isDevMode } from '@angular/core';

export interface NgXrayConfig {
  enabled?: boolean;
  onlyDevMode?: boolean;
  hotkey?: string;
  maxHistory?: number;
  ignoreUrls?: (string | RegExp)[];
  minTextLength?: number;
}

export const NG_XRAY_DEFAULTS: Required<NgXrayConfig> = {
  enabled: true,
  onlyDevMode: true,
  hotkey: 'Alt+X',
  maxHistory: 50,
  ignoreUrls: [/\/(?:assets|analytics)(?:\/|[?#]|$)/i],
  minTextLength: 2,
};

export const NG_XRAY_CONFIG = new InjectionToken<NgXrayConfig>('NG_XRAY_CONFIG', {
  providedIn: 'root',
  factory: () => NG_XRAY_DEFAULTS,
});

export function isNgXrayEnabled(config: NgXrayConfig): boolean {
  return (config.enabled ?? true) && (!(config.onlyDevMode ?? true) || isDevMode());
}

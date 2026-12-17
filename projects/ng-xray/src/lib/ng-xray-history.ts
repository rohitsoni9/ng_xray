import { NgXrayConfig, NG_XRAY_DEFAULTS } from './ng-xray.config';

export interface NgXrayMatch {
  method: string;
  url: string;
  status: number;
  durationMs: number;
  jsonPath: string;
  matchedValue: string | number;
  route: string;
}

export interface CapturedResponse extends Omit<NgXrayMatch, 'jsonPath' | 'matchedValue'> {
  body: unknown;
  timestamp: number;
}

interface IndexedValue {
  jsonPath: string;
  matchedValue: NgXrayMatch['matchedValue'];
  text: string;
}

interface HistoryEntry {
  response: CapturedResponse;
  values?: IndexedValue[];
}

function indexValues(body: unknown): IndexedValue[] {
  const values: IndexedValue[] = [];
  const ancestors = new WeakSet<object>();
  type Frame = { value: unknown; path: string } | { leave: object };
  const stack: Frame[] = [{ value: body, path: '' }];

  while (stack.length) {
    const frame = stack.pop()!;
    if ('leave' in frame) {
      ancestors.delete(frame.leave);
      continue;
    }

    const { value, path } = frame;
    if (typeof value === 'string' || typeof value === 'number') {
      values.push({ jsonPath: path || '$', matchedValue: value, text: String(value).trim() });
      continue;
    }
    if (typeof value !== 'object' || value === null || ancestors.has(value)) {
      continue;
    }
    ancestors.add(value);
    stack.push({ leave: value });

    const keys = Object.keys(value);
    for (let i = keys.length - 1; i >= 0; i--) {
      const key = keys[i];
      const property = Object.getOwnPropertyDescriptor(value, key);
      if (!property || !('value' in property)) {
        continue;
      }
      const segment =
        Array.isArray(value) && /^(0|[1-9]\d*)$/.test(key)
          ? `[${key}]`
          : /^[a-z_$][\w$]*$/i.test(key)
            ? path
              ? `.${key}`
              : key
            : `[${JSON.stringify(key)}]`;
      stack.push({ value: property.value, path: path + segment });
    }
  }
  return values;
}

export class NgXrayHistory {
  private readonly history: HistoryEntry[] = [];
  private lastLookup?: { text: string; route: string; matches: readonly NgXrayMatch[] };

  constructor(private readonly config: NgXrayConfig) {}

  recordResponse(response: CapturedResponse): number {
    const configuredMax = this.config.maxHistory ?? NG_XRAY_DEFAULTS.maxHistory;
    const limit = Number.isFinite(configuredMax)
      ? Math.max(0, Math.floor(configuredMax))
      : NG_XRAY_DEFAULTS.maxHistory;
    if (limit === 0) {
      return this.history.length;
    }

    this.history.unshift({ response });
    this.history.length = Math.min(this.history.length, limit);
    this.lastLookup = undefined;
    return this.history.length;
  }

  findMatches(text: string, route: string): readonly NgXrayMatch[] {
    const query = text.trim();
    const minLength = this.config.minTextLength ?? NG_XRAY_DEFAULTS.minTextLength;
    if (!query || query.length < minLength) {
      return [];
    }
    if (this.lastLookup?.text === query && this.lastLookup.route === route) {
      return this.lastLookup.matches;
    }

    const current: NgXrayMatch[] = [];
    const other: NgXrayMatch[] = [];

    for (const entry of this.history) {
      const { method, url, status, durationMs, route: capturedRoute } = entry.response;
      const matches = capturedRoute === route ? current : other;
      const exact: NgXrayMatch[] = [];
      const partial: NgXrayMatch[] = [];
      entry.values ??= indexValues(entry.response.body);
      for (const value of entry.values) {
        if (value.text === query || value.text.includes(query)) {
          const { jsonPath, matchedValue } = value;
          (value.text === query ? exact : partial).push({
            method,
            url,
            status,
            durationMs,
            route: capturedRoute,
            jsonPath,
            matchedValue,
          });
        }
      }
      for (const match of exact) matches.push(match);
      for (const match of partial) matches.push(match);
    }

    const matches = current.concat(other);
    this.lastLookup = { text: query, route, matches };
    return matches;
  }
}

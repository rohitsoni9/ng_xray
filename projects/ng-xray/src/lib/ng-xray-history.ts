import { NgXrayConfig, NG_XRAY_DEFAULTS } from './ng-xray.config';

export interface NgXrayMatch {
  method: string;
  url: string;
  status: number;
  durationMs: number;
  jsonPath: string;
  matchedValue: string | number;
  route: string;
  derived?: true;
}

export interface CapturedResponse extends Omit<
  NgXrayMatch,
  'jsonPath' | 'matchedValue' | 'derived'
> {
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
  index?: ResponseIndex;
}

interface ResponseIndex {
  values: IndexedValue[];
  sources: WeakMap<object, string>;
}

function normalizeText(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

// Treat digit sequences as numeric queries even if their formatting cannot be parsed.
// They must never match fragments of phone numbers, identifiers, or larger numbers.
const numericText = /^[+\-−]?(?:\p{Nd}|[.,\u066b]\p{Nd})[\p{Nd} .,\u066b\u066c'’]*$/u;
const scientificText = /^[+\-−]?(?:\d+(?:\.\d*)?|\.\d+)[eE][+-]?\d+$/;

function parseDisplayNumber(text: string, locale?: string): number | undefined {
  if (scientificText.test(text)) {
    const value = Number(text.replace(/^−/, '-'));
    return Number.isFinite(value) && Math.abs(value) <= Number.MAX_SAFE_INTEGER ? value : undefined;
  }
  let formatter: Intl.NumberFormat;
  try {
    formatter = new Intl.NumberFormat(locale, { maximumFractionDigits: 20 });
  } catch {
    formatter = new Intl.NumberFormat(undefined, { maximumFractionDigits: 20 });
  }
  const parts = formatter.formatToParts(12345.6);
  const decimal = parts.find(({ type }) => type === 'decimal')?.value ?? '.';
  const group = parts.find(({ type }) => type === 'group')?.value.replace(/\s/g, ' ');
  const [whole, fraction, extra] = text.replace(/^−/, '-').split(decimal);
  const ungrouped = group ? whole.split(group).join('') : whole;
  const integer = fraction !== undefined && /^[+-]?$/.test(ungrouped) ? `${ungrouped}0` : ungrouped;
  if (
    extra !== undefined ||
    !/^[+-]?(?:0|[1-9]\d*)$/.test(integer) ||
    (fraction !== undefined && !/^\d+$/.test(fraction))
  ) {
    return undefined;
  }

  const value = Number(fraction === undefined ? integer : `${integer}.${fraction}`);
  if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) {
    return undefined;
  }
  if (whole !== ungrouped) {
    const formattedWhole = formatter
      .formatToParts(value)
      .filter(({ type }) => type === 'integer' || type === 'group')
      .map(({ value }) => value.replace(/\s/g, ' '))
      .join('');
    if (whole.replace(/^[+-]/, '') !== formattedWhole) {
      return undefined;
    }
  }
  return value;
}

function indexResponse(body: unknown): ResponseIndex {
  const values: IndexedValue[] = [];
  const sources = new WeakMap<object, string>();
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
      values.push({
        jsonPath: path || '$',
        matchedValue: value,
        text: normalizeText(String(value)),
      });
      continue;
    }
    if (typeof value !== 'object' || value === null || ancestors.has(value)) {
      continue;
    }
    if (!sources.has(value)) {
      sources.set(value, path || '$');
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
  return { values, sources };
}

export class NgXrayHistory {
  private readonly history: HistoryEntry[] = [];
  private lastLookup?: {
    text: string;
    route: string;
    locale?: string;
    matches: readonly NgXrayMatch[];
  };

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

  findMatches(text: string, route: string, locale?: string): readonly NgXrayMatch[] {
    const query = normalizeText(text);
    const isNumeric = numericText.test(query) || scientificText.test(query);
    const minLength = this.config.minTextLength ?? NG_XRAY_DEFAULTS.minTextLength;
    if (!query || (!isNumeric && query.length < minLength)) {
      return [];
    }
    if (
      this.lastLookup?.text === query &&
      this.lastLookup.route === route &&
      this.lastLookup.locale === locale
    ) {
      return this.lastLookup.matches;
    }

    const number = isNumeric ? parseDisplayNumber(query, locale) : undefined;
    const canonical = number === undefined ? undefined : String(number);
    const ranked: { match: NgXrayMatch; priority: number }[] = [];

    for (const entry of this.history) {
      const { method, url, status, durationMs, route: capturedRoute } = entry.response;
      entry.index ??= indexResponse(entry.response.body);
      for (const value of entry.index.values) {
        const { jsonPath, matchedValue } = value;
        const exact = value.text === query;
        const numericEquivalent =
          canonical !== undefined && (matchedValue === number || value.text === canonical);
        if (!exact && !numericEquivalent && (isNumeric || !value.text.includes(query))) {
          continue;
        }
        // Exact value outranks a substring. Within either tier, prefer the active route.
        ranked.push({
          priority: (exact || numericEquivalent ? 0 : 2) + (capturedRoute === route ? 0 : 1),
          match: { method, url, status, durationMs, route: capturedRoute, jsonPath, matchedValue },
        });
      }
    }

    const matches = ranked.sort((a, b) => a.priority - b.priority).map(({ match }) => match);
    this.lastLookup = { text: query, route, locale, matches };
    return matches;
  }

  findSources(source: object, displayedValue: string, route: string): readonly NgXrayMatch[] {
    const current: NgXrayMatch[] = [];
    const other: NgXrayMatch[] = [];
    for (const entry of this.history) {
      entry.index ??= indexResponse(entry.response.body);
      const jsonPath = entry.index.sources.get(source);
      if (jsonPath === undefined) {
        continue;
      }
      const { method, url, status, durationMs, route: capturedRoute } = entry.response;
      const matches = capturedRoute === route ? current : other;
      matches.push({
        method,
        url,
        status,
        durationMs,
        route: capturedRoute,
        jsonPath,
        matchedValue: displayedValue,
        derived: true,
      });
    }
    return current.concat(other);
  }
}

import { NgXrayHistory } from './ng-xray-history';

const response = { method: 'GET', status: 200, durationMs: 10, timestamp: 0 };
const route = '/dashboard';

describe('NgXrayHistory matching', () => {
  it('never treats numeric input as a substring and accepts single-digit counts', () => {
    const history = new NgXrayHistory({});
    history.recordResponse({
      ...response,
      url: '/appointments',
      route,
      body: { senderPhoneNo: '+60-00027800', number: 12789, reference: 'WO-278 / WO-1e3 / WO-.5' },
    });
    expect(history.findMatches('278', route)).toEqual([]);
    expect(history.findMatches('1e3', route)).toEqual([]);
    expect(history.findMatches('.5', route)).toEqual([]);

    history.recordResponse({
      ...response,
      url: '/counts',
      route,
      body: { total: 278, pending: '4', grouped: 1234.5, half: 0.5, thousand: 1000 },
    });
    expect(history.findMatches('278', route).map(({ jsonPath }) => jsonPath)).toEqual(['total']);
    expect(history.findMatches('4', route).map(({ jsonPath }) => jsonPath)).toEqual(['pending']);
    expect(history.findMatches('1,234.50', route, 'en-US')[0]?.jsonPath).toBe('grouped');
    expect(history.findMatches('1.234,50', route, 'de-DE')[0]?.jsonPath).toBe('grouped');
    expect(history.findMatches('1,234.50', route, 'de-DE')).toEqual([]);
    expect(history.findMatches('.5', route, 'en-US')[0]?.jsonPath).toBe('half');
    expect(history.findMatches('1e3', route)[0]?.jsonPath).toBe('thousand');
  });

  it('ranks exact text ahead of all substring matches and uses route priority within a tier', () => {
    const history = new NgXrayHistory({});
    history.recordResponse({
      ...response,
      url: '/stats',
      route: '/other',
      body: { status: 'Ready' },
    });
    history.recordResponse({ ...response, url: '/current', route, body: { status: 'Ready' } });
    history.recordResponse({
      ...response,
      url: '/article',
      route,
      body: { title: 'Ready to print' },
    });

    expect(history.findMatches('Ready', route).map(({ url }) => url)).toEqual([
      '/current',
      '/stats',
      '/article',
    ]);
    history.recordResponse({ ...response, url: '/owner', route, body: { name: 'Nina   Okafor' } });
    expect(history.findMatches('Nina\nOkafor', route)[0]?.jsonPath).toBe('name');
  });

  it('traces a derived count to its original collection by reference', () => {
    const history = new NgXrayHistory({});
    const items = [{ age: 1 }, { age: 2 }, { age: 3 }, { age: 7 }, { age: 8 }];
    history.recordResponse({
      ...response,
      url: '/work-items',
      route,
      body: { data: { items } },
    });
    const count = String(items.filter(({ age }) => age <= 7).length);

    expect(history.findMatches(count, route)).toEqual([]);
    expect(history.findSources([...items], count, route)).toEqual([]);
    expect(history.findSources(items, count, route)).toEqual([
      expect.objectContaining({
        url: '/work-items',
        jsonPath: 'data.items',
        matchedValue: '4',
        derived: true,
      }),
    ]);
  });
});

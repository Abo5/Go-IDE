import React from 'react';
import TestRenderer, {act} from 'react-test-renderer';
import {I18nProvider, useT, useLocale, Locale} from '../I18nContext';

function Probe(props: {
  onResolve: (t: ReturnType<typeof useT>, locale: ReturnType<typeof useLocale>) => void;
}): React.JSX.Element {
  const t = useT();
  const locale = useLocale();
  React.useEffect(() => {
    props.onResolve(t, locale);
  }, [t, locale, props]);
  return null as unknown as React.JSX.Element;
}

describe('I18nProvider', () => {
  it('returns English by default', () => {
    let value = '';
    act(() => {
      TestRenderer.create(
        <I18nProvider>
          <Probe onResolve={t => (value = t('app.subtitle'))} />
        </I18nProvider>,
      );
    });
    expect(value).toContain('Go IDE');
  });

  it('returns Arabic when initial=ar', () => {
    let value = '';
    act(() => {
      TestRenderer.create(
        <I18nProvider initial="ar">
          <Probe onResolve={t => (value = t('home.activity'))} />
        </I18nProvider>,
      );
    });
    expect(value).toBe('النشاط');
  });

  it('falls back to English when key missing in current locale', () => {
    let value = '';
    act(() => {
      TestRenderer.create(
        <I18nProvider initial="ar">
          <Probe onResolve={t => (value = t('missing.key', 'default'))} />
        </I18nProvider>,
      );
    });
    expect(value).toBe('default');
  });

  it('isRTL is true for Arabic', () => {
    let isRTL: boolean | null = null;
    act(() => {
      TestRenderer.create(
        <I18nProvider initial="ar">
          <Probe onResolve={(_, loc) => (isRTL = loc.isRTL)} />
        </I18nProvider>,
      );
    });
    expect(isRTL).toBe(true);
  });

  it('all keys present in en are also present in ar (parity)', () => {

    const en: Record<string, string> = require('../locales/en.json');

    const ar: Record<string, string> = require('../locales/ar.json');
    const enKeys = Object.keys(en).sort();
    const arKeys = Object.keys(ar).sort();
    expect(arKeys).toEqual(enKeys);
  });
});

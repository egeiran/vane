import { afterEach, describe, expect, it } from '@jest/globals';

import { setLang } from '@/i18n';

import { runningText, updateAction, updatePhase } from '../appUpdate';
import { NORWEGIAN_REGION, setDeviceRegion } from '../region';

describe('oppdateringen i Innstillinger', () => {
  afterEach(() => {
    setLang('nb');
    setDeviceRegion(NORWEGIAN_REGION);
  });

  it('sier når oppdateringen eller bygget som kjører, ble laget', () => {
    const at = new Date(2026, 11, 24, 18, 1);
    expect(runningText(at, false, '2026-12-24')).toBe('Oppdatering fra i dag kl.\u00a018:01');
    expect(runningText(at, false, '2026-12-25')).toBe('Oppdatering fra i går kl.\u00a018:01');
    expect(runningText(at, false, '2026-12-31')).toBe('Oppdatering fra 24. des kl.\u00a018:01');
    expect(runningText(at, false, '2027-01-04')).toBe('Oppdatering fra 24. desember 2026 kl.\u00a018:01');
    expect(runningText(at, true, '2026-12-31')).toBe('Bygg fra 24. des kl.\u00a018:01');
  });

  it('på engelsk og med 12-timersklokke', () => {
    setLang('en');
    setDeviceRegion({ currency: 'USD', weekStart: 'sun', clock24: false });
    expect(runningText(new Date(2026, 11, 24, 18, 1), false, '2026-12-24')).toBe('Update from today, 6:01 PM');
  });

  it('viser ingen linje når tidspunktet er ukjent eller fram i tid', () => {
    expect(runningText(null, false, '2026-12-24')).toBeNull();
    expect(runningText(new Date(2026, 11, 25, 8, 0), false, '2026-12-24')).toBeNull();
  });

  it('en hentet oppdatering går foran alt annet, og et svar vises bare når ingenting pågår', () => {
    expect(updatePhase({ pending: true, busy: true, result: 'failed' })).toBe('ready');
    expect(updatePhase({ pending: false, busy: true, result: 'none' })).toBe('busy');
    expect(updatePhase({ pending: false, busy: false, result: 'none' })).toBe('none');
    expect(updatePhase({ pending: false, busy: false, result: null })).toBe('idle');
    expect(updateAction('idle')).toBe('Se etter oppdatering');
    expect(updateAction('ready')).toBe('Ta i bruk ny oppdatering');
  });
});

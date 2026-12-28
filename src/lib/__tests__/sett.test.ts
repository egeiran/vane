import { describe, expect, it } from '@jest/globals';

import { readBackup, backupJson, createBackup } from '../backup';
import { EMPTY_FOOD } from '../food';
import { valueOn } from '../habits';
import { EMPTY_MONEY } from '../money';
import { applySett, countsFor, keepOwnChoice, readSettFile, settActive, settWorkoutsOn, type SettFile } from '../sett';
import { addHabit, loadData, setValue, toggleHabit, updateHabit } from '../state';
import type { Data, HabitInput } from '../types';

const TODAY = '2026-12-09';
const at = (day: string, h = 18) => new Date(`${day}T${String(h).padStart(2, '0')}:00:00`).getTime();

const check = (patch: Partial<HabitInput> = {}): HabitInput => ({
  name: 'Trene',
  color: 'salvie',
  type: 'check',
  target: 1,
  unit: '',
  schedule: { kind: 'daily' },
  reminder: null,
  sett: { routines: null },
  ...patch,
});

function file(days: SettFile['days'], patch: Partial<SettFile> = {}): SettFile {
  return { writtenAt: at(TODAY), routines: [{ id: 'push', name: 'Push' }, { id: 'pull', name: 'Pull' }], days, bodyWeight: null, active: null, ...patch };
}

const w = (id: string, routineId: string | null = 'push') => ({ id, routineId, title: 'Push', min: 60, sets: 18 });

function withHabit(input = check(), created = '2026-12-01'): Data {
  return addHabit(loadData(undefined), input, created, 'h1');
}

describe('Sett-fila', () => {
  it('leser fila Sett skriver, og ser bort fra det som er ukjent eller ødelagt', () => {
    const text = JSON.stringify({
      app: 'sett',
      schema: 1,
      writtenAt: 5,
      extra: { framtid: true },
      routines: [{ id: 'r1', name: 'Push' }, { id: 2 }],
      days: { '2026-12-08': [{ id: 'w1', routineId: 'r1', title: 'Push', min: 61.6, sets: 18, ny: 1 }, { nope: 1 }], tull: [], '2026-12-07': [] },
      bodyWeight: { g: 81200, at: 4 },
      active: { workoutId: 'w9', routineId: null, title: 'Pull', startedAt: 3 },
    });
    expect(readSettFile(text)).toEqual({
      writtenAt: 5,
      routines: [{ id: 'r1', name: 'Push' }],
      days: { '2026-12-08': [{ id: 'w1', routineId: 'r1', title: 'Push', min: 62, sets: 18 }] },
      bodyWeight: { g: 81200, at: 4 },
      active: { workoutId: 'w9', routineId: null, title: 'Pull', startedAt: 3 },
    });
  });

  it('bruker ikke en fil som ikke er fra Sett, ikke er JSON eller er fra et nyere format', () => {
    expect(readSettFile('{')).toBeNull();
    expect(readSettFile(JSON.stringify({ app: 'vane', schema: 1 }))).toBeNull();
    expect(readSettFile(JSON.stringify({ app: 'sett', schema: 2 }))).toBeNull();
    expect(readSettFile(JSON.stringify({ app: 'sett', schema: 1 }))).toEqual({ writtenAt: 0, routines: [], days: {}, bodyWeight: null, active: null });
  });

  it('teller alle økter, eller bare dem fra rutinene som er valgt', () => {
    expect(countsFor({ sett: { routines: null } }, [w('a', null)])).toBe(true);
    expect(countsFor({ sett: { routines: ['pull'] } }, [w('a', 'push')])).toBe(false);
    expect(countsFor({ sett: { routines: ['pull'] } }, [w('a', 'push'), w('b', 'pull')])).toBe(true);
    expect(countsFor({ sett: { routines: ['pull'] } }, [w('a', null)])).toBe(false);
    expect(countsFor({}, [w('a')])).toBe(false);
    expect(countsFor({ sett: { routines: null } }, [])).toBe(false);
  });

  it('viser økta som pågår bare når den startet i dag eller i går', () => {
    const active = { workoutId: 'w', routineId: null, title: 'Push', startedAt: at('2026-12-08', 23) };
    expect(settActive(file({}, { active }), TODAY)).toEqual(active);
    expect(settActive(file({}, { active: { ...active, startedAt: at('2026-12-07') } }), TODAY)).toBeNull();
    expect(settActive(null, TODAY)).toBeNull();
    expect(settWorkoutsOn(file({ [TODAY]: [w('a')] }), TODAY)).toHaveLength(1);
    expect(settWorkoutsOn(null, TODAY)).toEqual([]);
  });
});

describe('vaner som hukes av av Sett', () => {
  it('huker av dager med en økt, også eldre enn i går, og husker hvilke haker Sett satte', () => {
    const data = applySett(withHabit(), file({ [TODAY]: [w('a')], '2026-12-02': [w('b')] }), TODAY);
    expect(valueOn(data, 'h1', TODAY)).toBe(1);
    expect(valueOn(data, 'h1', '2026-12-02')).toBe(1);
    expect(data.settMarks).toEqual({ [TODAY]: ['h1'], '2026-12-02': ['h1'] });
  });

  it('rører ikke dager før vanen fantes, dager i framtiden eller dager vanen ikke skal gjøres', () => {
    const habit = check({ schedule: { kind: 'days', days: [true, false, false, false, false, false, false] } }); // mandag
    const data = applySett(withHabit(habit, '2026-12-05'), file({ '2026-12-04': [w('a')], '2026-12-08': [w('b')], '2026-12-09': [w('c')], '2026-12-10': [w('d')] }), TODAY);
    expect(data.logs).toEqual({});
    expect(data.settMarks).toEqual({});
    const monday = applySett(withHabit(habit, '2026-12-05'), file({ '2026-12-07': [w('a')] }), TODAY);
    expect(valueOn(monday, 'h1', '2026-12-07')).toBe(1);
  });

  it('tar bort bare haken Sett satte når økta slettes', () => {
    let data = setValue(withHabit(), 'h1', '2026-12-08', 1); // huket av for hånd
    data = applySett(data, file({ [TODAY]: [w('a')] }), TODAY);
    const after = applySett(data, file({}), TODAY);
    expect(valueOn(after, 'h1', TODAY)).toBe(0);
    expect(valueOn(after, 'h1', '2026-12-08')).toBe(1);
    expect(after.settMarks).toEqual({});
  });

  it('setter ikke på igjen en hake man selv tok bort', () => {
    const f = file({ [TODAY]: [w('a')] });
    let data = applySett(withHabit(), f, TODAY);
    data = setValue(data, 'h1', TODAY, 0);
    const again = applySett(data, f, TODAY);
    expect(valueOn(again, 'h1', TODAY)).toBe(0);
    expect(again).toBe(data);
  });

  it('teller bare rutinene som er valgt', () => {
    const data = applySett(withHabit(check({ sett: { routines: ['pull'] } })), file({ [TODAY]: [w('a', 'push')], '2026-12-08': [w('b', 'pull')] }), TODAY);
    expect(valueOn(data, 'h1', TODAY)).toBe(0);
    expect(valueOn(data, 'h1', '2026-12-08')).toBe(1);
  });

  it('gir de samme dataene tilbake når ingenting endres', () => {
    const f = file({ [TODAY]: [w('a')] });
    const once = applySett(withHabit(), f, TODAY);
    expect(applySett(once, f, TODAY)).toBe(once);
    const unlinked = withHabit(check({ sett: undefined }));
    expect(applySett(unlinked, f, TODAY)).toBe(unlinked);
  });

  it('glemmer merkene for en vane som ikke lenger er koblet, men lar haken stå', () => {
    let data = applySett(withHabit(), file({ [TODAY]: [w('a')] }), TODAY);
    data = updateHabit(data, 'h1', check({ sett: undefined }));
    const after = applySett(data, file({}), TODAY);
    expect(valueOn(after, 'h1', TODAY)).toBe(1);
    expect(after.settMarks).toEqual({});
  });

  it('kobler bare ja/nei-vaner', () => {
    const data = withHabit(check({ type: 'count', target: 3 }));
    expect(data.habits[0].sett).toBeUndefined();
    expect(applySett(data, file({ [TODAY]: [w('a')] }), TODAY)).toBe(data);
  });
});

describe('lagrede data med Sett', () => {
  it('laster gamle data uten Sett-feltene', () => {
    const old = { habits: [{ id: 'h', name: 'Gå', color: 'salvie', type: 'check', target: 1, unit: '', schedule: { kind: 'daily' }, reminder: null, createdAt: '2026-01-01' }], logs: {}, goals: {}, goalsSkipped: {}, settings: { modules: { money: true } } };
    const data = loadData(old);
    expect(data.settMarks).toEqual({});
    expect(data.settings.modules.sett).toBe(false);
    expect(data.habits[0].sett).toBeUndefined();
  });

  it('tar med koblingen og merkene i sikkerhetskopien', () => {
    let data = withHabit(check({ sett: { routines: ['push'] } }));
    data = applySett(data, file({ [TODAY]: [w('a')] }), TODAY);
    const res = readBackup(backupJson(createBackup(data, EMPTY_MONEY, EMPTY_FOOD, new Date(at(TODAY)))));
    expect(res.ok).toBe(true);
    if (!res.ok) return;
    expect(res.backup.data.habits[0].sett).toEqual({ routines: ['push'] });
    expect(res.backup.data.settMarks).toEqual({ [TODAY]: ['h1'] });
  });

  it('avviser en kopi med en ødelagt kobling', () => {
    const data = withHabit();
    const json = JSON.parse(backupJson(createBackup(data, EMPTY_MONEY, EMPTY_FOOD, new Date(at(TODAY)))));
    json.data.habits[0].sett = { routines: 'alle' };
    expect(readBackup(JSON.stringify(json)).ok).toBe(false);
  });
});

describe('haker man retter selv', () => {
  const old = '2026-12-04';
  const sett = file({ [old]: [w('w1')] });

  it('settes ikke på igjen av Sett, heller ikke når man selv hadde satt dem', () => {
    // Haken var ens egen før Sett så økta.
    let d = applySett(setValue(withHabit(), 'h1', old, 1), sett, TODAY);
    expect(d.settMarks).toEqual({});
    d = keepOwnChoice(toggleHabit(d, 'h1', old), 'h1', old, TODAY);
    expect(valueOn(applySett(d, sett, TODAY), 'h1', old)).toBe(0);
  });

  it('blir stående når man setter dem på selv og økta slettes', () => {
    let d = applySett(withHabit(), sett, TODAY);
    expect(d.settMarks).toEqual({ [old]: ['h1'] });
    for (let i = 0; i < 2; i++) d = keepOwnChoice(toggleHabit(d, 'h1', old), 'h1', old, TODAY);
    expect(valueOn(applySett(d, file({}), TODAY), 'h1', old)).toBe(1);
  });

  it('gjelder ikke i dag, der økta kan komme senere, og ikke vaner uten Sett', () => {
    const d = withHabit();
    expect(keepOwnChoice(d, 'h1', TODAY, TODAY)).toBe(d);
    const plain = withHabit(check({ sett: undefined }));
    expect(keepOwnChoice(plain, 'h1', old, TODAY)).toBe(plain);
  });
});

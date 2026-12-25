import { test } from 'node:test';
import assert from 'node:assert/strict';
import { FELDER_L1, KINDFELDER } from './felder-e14';
import {
  L16_PRUEFKATALOG,
  L16_PRUEFKATALOG_QUELLE,
  L16_PRUEFKATALOG_ZEILEN,
  L16_STATUS,
  l16Regel,
  l16RegelGiltAmTag,
  l16RegelGiltFuerJahr,
  l16Zeilen,
} from './pruefkatalog-l16';

test('Stand 12/2026: 532 Zeilen zu 376 Codes', () => {
  assert.match(L16_PRUEFKATALOG_QUELLE, /Version 004 vom 01\.12\.2026/);
  assert.equal(L16_PRUEFKATALOG_ZEILEN.length, 532);
  assert.equal(L16_PRUEFKATALOG.size, 376);
  assert.equal([...L16_PRUEFKATALOG.values()].flat().length, 532);
});

test('Jede Zeile in der Form des Katalogs: Code, Jahre, Tage, Status', () => {
  for (const r of L16_PRUEFKATALOG_ZEILEN) {
    assert.match(r.code, /^(F\d{4}|KA\d\d|N2\d\d)$/, r.code);
    if (r.jahrVon !== null && r.jahrBis !== null) assert.ok(r.jahrVon <= r.jahrBis, `${r.code}: Jahre`);
    for (const tag of [r.aktivAb, r.inaktivAb]) if (tag !== null) assert.match(tag, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(['', 'P', 'N', 'G', 'I', 'P(F)', 'P(H)', 'P(I)', 'G(H)', 'I(F)'].includes(r.status), r.status);
    for (const art of r.lzArten) assert.ok(art >= 1 && art <= 99, `${r.code}: Art ${art}`);
  }
});

test('Jedes Element ist ein Feld der Feldtabelle (Version 28 oder 29) oder des Kinderblocks', () => {
  const felder = new Set([
    ...FELDER_L1['28'].map((f) => f.name),
    ...FELDER_L1['29'].map((f) => f.name),
    ...KINDFELDER['28'],
    ...KINDFELDER['29'],
  ]);
  const ohne = L16_PRUEFKATALOG_ZEILEN.filter((r) => r.element === '').map((r) => r.code);
  assert.deepEqual(ohne, ['F0480', 'F0481', 'F9900', 'F9901', 'F9901']);
  for (const r of L16_PRUEFKATALOG_ZEILEN) {
    if (r.element !== '') assert.ok(felder.has(r.element), `${r.code}: ${r.element}`);
  }
});

test('Je Code und Element gilt ab 2017 an jedem Tag höchstens eine Zeile; davor nur F6201 doppelt', () => {
  const tage = new Set<string>(['2000-01-01', '2026-12-28', '2027-02-15', '2027-03-01']);
  for (const r of L16_PRUEFKATALOG_ZEILEN) {
    if (r.aktivAb) tage.add(r.aktivAb);
    if (r.inaktivAb) tage.add(r.inaktivAb);
  }
  const doppelt = new Set<string>();
  for (const [code, zeilen] of L16_PRUEFKATALOG) {
    for (let jahr = 2010; jahr <= 2028; jahr++) {
      for (const tag of tage) {
        const gilt = zeilen.filter((r) => l16RegelGiltFuerJahr(r, jahr) && l16RegelGiltAmTag(r, tag));
        const elemente = gilt.map((r) => r.element);
        if (new Set(elemente).size !== elemente.length) doppelt.add(`${code} ${jahr}`);
        // l16Zeilen gibt je Element genau eine zurück.
        const auswahl = l16Zeilen(code, { jahr, tag }).map((r) => r.element);
        assert.deepEqual(auswahl, [...new Set(elemente)], `${code} ${jahr} ${tag}`);
      }
    }
  }
  assert.deepEqual(
    [...doppelt],
    [2010, 2011, 2012, 2013, 2014, 2015, 2016].map((j) => `F6201 ${j}`),
  );
  // Doppelt gilt die zuletzt in Kraft gesetzte Zeile (bis 2021, aktiv ab 01.01.2020).
  assert.equal(l16Regel('6201', { jahr: 2015, tag: '2026-12-28' })?.aktivAb, '2020-01-01');
});

test('Inaktiv ist der erste Tag ohne die Zeile: F0800 wechselt am 01.01.2027 von P auf N', () => {
  assert.equal(l16Regel('0800', { jahr: 2026, tag: '2026-12-31' })?.status, 'P');
  assert.equal(l16Regel('0800', { jahr: 2026, tag: '2027-01-01' })?.status, 'N');
  assert.equal(l16Regel('0800', { jahr: 2026 })?.status, 'N', 'ohne Tag: die zuletzt in Kraft gesetzte');
});

test('Erklärungsjahr: F9575 nur 2025, F9576 nur 2026 und erst ab 01.01.2027', () => {
  assert.equal(l16Zeilen('F9575', { jahr: 2026, tag: '2027-02-15' }).length, 0);
  assert.equal(l16Zeilen('F9575', { jahr: 2025, tag: '2027-02-15' }).length, 1);
  assert.equal(l16Regel('9576', { jahr: 2026, tag: '2027-02-15' })?.status, 'P');
  assert.equal(l16Regel('9576', { jahr: 2026, tag: '2026-12-31' }), undefined);
});

test('F9411 für 2026: Aktiv = Inaktiv, gilt also nie', () => {
  assert.equal(l16Regel('9411', { jahr: 2026, tag: '2027-01-01' }), undefined);
  assert.equal(l16Regel('9411', { jahr: 2027, tag: '2027-01-01' })?.status, 'G');
});

test('Mitteilungscodes: ohne „F", mit Erklärungsjahr, Kinderblock', () => {
  assert.equal(l16Regel('1706')?.code, 'F1706');
  assert.equal(l16Regel(' 9991 ')?.code, 'F9991');
  assert.equal(l16Regel('KA42')?.code, 'KA42');
  const r = l16Regel('6201_2026', { tag: '2027-02-15' });
  assert.equal(r?.code, 'F6201');
  assert.deepEqual([r?.jahrVon, r?.jahrBis, r?.status], [2026, 2026, 'N']);
  assert.equal(l16Regel('6201_2025')?.jahrBis, 2025);
  assert.equal(l16Regel('F6201_2027')?.jahrVon, 2027);
  assert.equal(l16Regel('0000'), undefined);
  assert.equal(
    l16Regel('6201_2026', { jahr: 2025 })?.jahrBis,
    2025,
    'ein angegebenes Jahr gilt vor dem Zusatz',
  );
});

test('F6700 an zwei Elementen; F6900 und F1603 führt der Katalog nicht mehr', () => {
  assert.deepEqual(
    l16Zeilen('F6700', { jahr: 2026, tag: '2027-02-15' }).map((r) => r.element),
    ['VABL', 'V260'],
  );
  assert.equal(L16_PRUEFKATALOG.has('F6900'), false);
  assert.equal(L16_PRUEFKATALOG.has('F1603'), false);
});

test('Status laut Blatt „Erläuterungen"', () => {
  assert.deepEqual(Object.keys(L16_STATUS), ['P', 'N', 'T', 'S']);
  assert.match(L16_STATUS.P, /Übermittlung ist möglich/);
  for (const s of ['N', 'T', 'S'] as const) assert.match(L16_STATUS[s], /Übermittlung ist nicht möglich/);
});

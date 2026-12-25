import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lohnzettelSaetze, type Lohnzettel } from './lohnzettel';
import {
  L16_GEPRUEFT,
  L16_NICHT_GEPRUEFT,
  L16_OFFEN,
  L16_REGELSCHLUESSEL,
  NUMERISCH_KATALOG,
  pruefeLohnzettel,
  steuernummerPruefzifferGueltig,
  VORZEICHEN_KATALOG,
  vsnrPruefzifferGueltig,
  type LohnzettelPruefOptionen,
} from './pruefung-e14';
import { L16_PRUEFKATALOG, l16Zeilen } from './pruefkatalog-l16';
import { BESTAND_OPT, LOHNZETTEL_2026, UEBERMITTLUNG_2026 } from './testdaten-l16.test';

/** Prüft genau einen Lohnzettel und liefert die Codes der Befunde. */
function codes(lz: Lohnzettel): string[] {
  const saetze = lohnzettelSaetze({ ...UEBERMITTLUNG_2026, lohnzettel: [lz] }, BESTAND_OPT.erstellt);
  return pruefeLohnzettel(saetze, '28').map((b) => b.code);
}

const mit = (
  felder: Record<string, string | undefined> = {},
  betraege: Record<string, number | undefined> = {},
): Lohnzettel => ({
  ...LOHNZETTEL_2026,
  felder: { ...LOHNZETTEL_2026.felder, ...felder },
  betraege: { ...LOHNZETTEL_2026.betraege, ...betraege },
});

test('Stimmiger Lohnzettel: keine Befunde', () => {
  assert.deepEqual(codes(LOHNZETTEL_2026), []);
});

test('Jede nachgerechnete Regel steht im Katalog', () => {
  for (const code of L16_GEPRUEFT) assert.ok(L16_PRUEFKATALOG.has(code), code);
  for (const code of L16_NICHT_GEPRUEFT) assert.ok(L16_PRUEFKATALOG.has(code), code);
});

test('Jeder Schlüssel einer Regel trifft eine Zeile des Katalogs: Fassung, Element, Code', () => {
  for (const schluessel of L16_REGELSCHLUESSEL) {
    const [, code, art, wert] = /^([A-Z0-9]+)(?:([@/])(.+))?$/.exec(schluessel)!;
    const zeilen = L16_PRUEFKATALOG.get(code!) ?? [];
    assert.ok(zeilen.length > 0, `${schluessel}: Code fehlt im Katalog`);
    if (art === '@')
      assert.ok(
        zeilen.some((r) => r.aktivAb === wert),
        `${schluessel}: keine Zeile ab ${wert}`,
      );
    if (art === '/')
      assert.ok(
        zeilen.some((r) => r.element === wert),
        `${schluessel}: keine Zeile an ${wert}`,
      );
  }
});

test('Befund trägt Status, Indikation und Fehlertext des Katalogs', () => {
  const saetze = lohnzettelSaetze(
    { ...UEBERMITTLUNG_2026, lohnzettel: [mit({}, { B230: 600_000 })] },
    BESTAND_OPT.erstellt,
  );
  const befund = pruefeLohnzettel(saetze, '28').find((b) => b.code === 'F4800');
  assert.deepEqual(befund, {
    code: 'F4800',
    lohnzettel: 1,
    status: 'N',
    indikation: 'N',
    meldung: 'Betrag KZ 230 rechnerisch unrichtig',
  });
});

test('Summenregeln mit den Toleranzen des Katalogs', () => {
  // F4800: KZ 230 = insgesamt einbehalten − KZ 225 − KZ 226, ± 1,00 €
  assert.ok(!codes(mit({}, { B230: 685_100 })).includes('F4800'));
  assert.ok(codes(mit({}, { B230: 685_101 })).includes('F4800'));
  // F7004: KZ 260 = einbehaltene LSt − LSt mit festen Sätzen, ± 0,20 €
  assert.ok(!codes(mit({}, { B260: 356_240 })).includes('F7004'));
  assert.ok(codes(mit({}, { B260: 356_241 })).includes('F7004'));
  // F6401: KZ 245 aus KZ 210, 215, 220, 230, 243, ± 1,00 €
  assert.ok(codes(mit({}, { B245: 2_900_000 })).includes('F6401'));
  // F6201: KZ 243 = Summe der übrigen Abzüge (Formel 2026), ± 0,40 €
  assert.ok(codes(mit({}, { B243: 10_000, B245: 2_905_000 })).includes('F6201'));
  assert.ok(!codes(mit({}, { B243: 10_000, BPEN: 10_000, BPEND: 1_000, B245: 2_905_000 })).includes('F6201'));
});

test('Geschlecht und Beschäftigungsform: genau eine Angabe', () => {
  assert.ok(codes(mit({ GESW: 'J', GESM: 'J' })).includes('F2801'));
  assert.ok(codes(mit({ GESW: undefined })).includes('F2801'));
  assert.ok(codes(mit({ TEIL: 'J' })).includes('F3001'));
});

test('Lohnzettelart begrenzt die Regeln: KZ 225 bei Art 3 und 4 unzulässig', () => {
  assert.ok(codes(mit({ ARTL: '03' })).includes('F4402'));
  assert.ok(!codes(LOHNZETTEL_2026).includes('F4402'));
});

test('Unzulässige Lohnzettelart: nur F1100', () => {
  assert.deepEqual(codes(mit({ ARTL: '10' })), ['F1100']);
});

test('Zeitraum: Ende vor Beginn, Übermittlung vor dem Ende, Aufrollungszeitraum', () => {
  // `F1603` („Feld 15 <= Feld 16") führt Stand 12/2026 nicht mehr.
  assert.ok(!codes(mit({ BELZ: '0107', ENLZ: '3006' })).includes('F1603'));
  // DTUE 15.01.2027 — ein Lohnzettel bis 31.12.2026 ist nicht „vor dem Ende" übermittelt
  assert.ok(!codes(LOHNZETTEL_2026).includes('F1703'));
  const mai = lohnzettelSaetze(UEBERMITTLUNG_2026, new Date('2027-05-04T10:00:00+02:00'));
  assert.deepEqual(
    pruefeLohnzettel(mai, '28').map((b) => b.code),
    ['F1706'],
  );
});

test('Plausibilitätsgrenzen in Euro', () => {
  assert.ok(codes(mit({}, { B215: 930_001, SB681: 930_001 })).includes('F3805'));
  assert.ok(codes(mit({}, { SB681: 720_001, B215: 720_001 })).includes('F9710'));
  assert.ok(codes(mit({}, { MARAB: 100_001 })).includes('F9743'));
});

test('Kinderblock: Codes je Kind (KA…, KB…) und Abgleich mit der Anzahl', () => {
  const kind = {
    KFAM: 'Weinzierl',
    KVON: 'Livia',
    KSTAAT: 'A',
    KVSNR: '1235150315',
    KAFBZ: 'J',
    KBGFP: '01',
    KEGFP: '12',
  };
  // Familienbonus Plus 2.000 € senkt die Jahressteuer nach Tarif auf
  // max(0; 3.798,40 − 2.000) − 496 + 259,80 = 1.562,20 — sonst schlüge F7003 an.
  const ok: Lohnzettel = {
    ...mit({ BFABO: 'J', KFABO: '1' }, { FABO: 200_000, BIEL: 156_220, B260: 156_220 }),
    kinder: [kind],
  };
  assert.deepEqual(codes(ok), []);
  // FABO über 12 × 166,68 €
  assert.ok(codes({ ...ok, betraege: { ...ok.betraege, FABO: 200_017 } }).includes('F9230'));
  // zweites Kind ohne Antragsteller, Anzahl nicht nachgezogen
  const zwei = codes({ ...ok, kinder: [kind, { ...kind, KAFBZ: undefined }] });
  assert.ok(zwei.includes('KB42'));
  assert.ok(zwei.includes('F9213'));
  assert.ok(!zwei.includes('KA42'));
});

test('Version 29: für 2026 wie Version 28 geprüft, Erklärungsjahre ab 2027 noch nicht', () => {
  const v29 = lohnzettelSaetze({ ...UEBERMITTLUNG_2026, version: '29' }, BESTAND_OPT.erstellt);
  assert.deepEqual(pruefeLohnzettel(v29, '29'), []);
  const saetze = lohnzettelSaetze({ ...UEBERMITTLUNG_2026, version: '29', jahr: 2027 }, BESTAND_OPT.erstellt);
  assert.throws(() => pruefeLohnzettel(saetze, '29'), /Erklärungsjahr 2027/);
  assert.throws(() => pruefeLohnzettel(v29, '30' as '29'), /nicht belegt/);
});

// --- Regeln auf dem rohen Satz ---------------------------------------------

/**
 * Baut den Lohnzettel, ändert danach Felder im fertigen L1-Satz und prüft —
 * so, wie ein von Hand oder aus einer anderen Quelle zusammengestellter Satz
 * ankäme. Der Bau selbst ließe die meisten dieser Werte gar nicht zu.
 */
function roh(
  aenderung: Record<string, string>,
  lz: Lohnzettel = LOHNZETTEL_2026,
  optionen: LohnzettelPruefOptionen = {},
): string[] {
  const [info, l1] = lohnzettelSaetze({ ...UEBERMITTLUNG_2026, lohnzettel: [lz] }, BESTAND_OPT.erstellt);
  const satz = { ...l1!, werte: { ...l1!.werte, ...aenderung } };
  return pruefeLohnzettel([info!, satz], '28', optionen).map((b) => b.code);
}

test('Offene Codes: jeder mit Begründung, keiner doppelt', () => {
  assert.deepEqual(Object.keys(L16_OFFEN).sort(), [...L16_NICHT_GEPRUEFT].sort());
  assert.deepEqual(Object.keys(L16_OFFEN).sort(), ['F0200', 'F9160']);
  assert.equal(L16_GEPRUEFT.length, 352);
});

/** Hat der Code eine Zeile für 2026 am Tag der Testdaten (15.01.2027)? */
const giltFuer2026 = (code: string): boolean => l16Zeilen(code, { jahr: 2026, tag: '2027-01-15' }).length > 0;

test('Vorzeichen nach dem Katalog: leer und erlaubte Zeichen gehen, andere nicht', () => {
  const ohne2026: string[] = [];
  for (const [schluessel, [feld, erlaubt]] of Object.entries(VORZEICHEN_KATALOG)) {
    const code = schluessel.split('/')[0]!;
    if (!giltFuer2026(code)) {
      ohne2026.push(code);
      assert.ok(!roh({ [feld]: '*' }).includes(code), `${code}: gilt 2026 nicht`);
      continue;
    }
    assert.ok(roh({ [feld]: '*' }).includes(code), `${code}: '*' in ${feld}`);
    assert.ok(!roh({ [feld]: '+' }).includes(code), `${code}: '+' in ${feld}`);
    assert.ok(!roh({ [feld]: '' }).includes(code), `${code}: leer in ${feld}`);
    assert.equal(roh({ [feld]: '-' }).includes(code), !erlaubt.includes('-'), `${code}: '-' in ${feld}`);
  }
  // Vorzeichen zu den Aushilfskräften: nur bis 2019.
  assert.deepEqual(ohne2026, ['F9180']);
});

test('Katalog strenger als die Feldtabelle: „-" zu den insgesamt einbehaltenen Beiträgen ist F4100', () => {
  // VORZEICHEN_L1 (DM-Org) erlaubt bei VIEB „+" und „-", der Katalog nur „+".
  assert.ok(roh({ VIEB: '-' }).includes('F4100'));
});

test('Numerische Felder: Ziffern und leer gehen, anderes ist „unzulässiger Wert"', () => {
  const ohne2026: string[] = [];
  for (const [code, feld] of Object.entries(NUMERISCH_KATALOG)) {
    if (!giltFuer2026(code)) {
      ohne2026.push(code);
      assert.ok(!roh({ [feld]: '12a' }).includes(code), `${code}: gilt 2026 nicht`);
      continue;
    }
    assert.ok(roh({ [feld]: '12a' }).includes(code), `${code}: '12a' in ${feld}`);
    assert.ok(!roh({ [feld]: '' }).includes(code), `${code}: leer in ${feld}`);
    assert.ok(!roh({ [feld]: '0' }).includes(code), `${code}: 0 in ${feld}`);
  }
  // Teuerungsprämie nur 2022 und 2023; Aktivitätsfreibetrag (Version 29) erst ab 2027.
  assert.deepEqual(ohne2026, ['F9550', 'N214', 'N215', 'N216']);
});

test('Kopf: Satzart, Art der Übermittlung, Datum, Uhrzeit, Fehlermeldung, TTMM', () => {
  assert.ok(roh({ FSART: 'I' }).includes('F0100'));
  // `F0700` prüft ELDA nur bis 31.12.2026 (Stand 12/2026); die Testdaten übermitteln am 15.01.2027.
  const dezember = { heute: new Date('2026-12-28T10:00:00+01:00') };
  assert.ok(roh({ ARTU: 'X' }, LOHNZETTEL_2026, dezember).includes('F0700'));
  assert.ok(!roh({ ARTU: 'A' }, LOHNZETTEL_2026, dezember).includes('F0700'));
  assert.ok(!roh({ ARTU: 'X' }).includes('F0700'));
  assert.ok(roh({ DTUE: '20270230' }).includes('F0800'));
  assert.ok(roh({ ZTUE: '246000' }).includes('F0900'));
  assert.ok(!roh({ ZTUE: '' }).includes('F0900'));
  assert.ok(!roh({ FEHL: '1100KB00' }).includes('F1200'), 'F1100 und KB00 sind Codes des Katalogs');
  assert.ok(roh({ FEHL: '9999' }).includes('F1200'));
  assert.ok(roh({ FEHL: 'F110' }).includes('F1200'));
  assert.ok(roh({ BELZ: '1.01' }).includes('F1502'));
  assert.ok(roh({ ENLZ: '31.2' }).includes('F1602'));
  // „bei einstellig übermittelten Tages-, Monatsangaben wird blank durch "0" ersetzt"
  assert.deepEqual(roh({ BELZ: ' 101' }), []);
  assert.deepEqual(roh({ ENLZ: '3112', BELZ: '01 1' }), []);
  const februar = roh({ ENLZ: '31 2' });
  assert.ok(februar.includes('F1600') && !februar.includes('F1602'), februar.join());
});

test('Übermittlungsdatum in der Zukunft: nur mit dem Tag des Einlangens', () => {
  // Die Testdaten übermitteln am 15.01.2027.
  assert.ok(!roh({}).includes('F0800'));
  assert.ok(!roh({}, LOHNZETTEL_2026, { heute: new Date('2027-01-15T08:00:00+01:00') }).includes('F0800'));
  assert.ok(roh({}, LOHNZETTEL_2026, { heute: new Date('2027-01-14T23:30:00+01:00') }).includes('F0800'));
});

test('Versicherungsnummer: Geburtsdatum (F2000) und Prüfziffer (F2001)', () => {
  assert.ok(roh({ AGBD: '320180' }).includes('F2000'));
  // Fiktive Monate 13 bis 16 nur mit Laufnummer
  assert.ok(!roh({ AGBD: '011380' }).includes('F2000'));
  assert.ok(roh({ AVLN: '0000', AGBD: '011380' }).includes('F2000'));
  assert.ok(roh({ AVLN: '1234' }).includes('F2001'));
  assert.ok(!roh({ AVLN: '1237' }).includes('F2001'));
});

test('Prüfziffer der Versicherungsnummer nach der Anfragebeantwortung 4690/AB', () => {
  assert.ok(vsnrPruefzifferGueltig('1237010180'));
  assert.ok(!vsnrPruefzifferGueltig('1234010180'));
  // Laufnummer 100 mit 01.01.80 ergibt Rest 10 — keine Prüfziffer ist gültig.
  for (let p = 0; p <= 9; p++) assert.ok(!vsnrPruefzifferGueltig(`100${p}010180`), `P = ${p}`);
  assert.ok(!vsnrPruefzifferGueltig('123701018'));
});

test('Prüfziffer der Steuernummer nach STUZZA „Finanzamtszahlung in MBS"', () => {
  // Beispiel des Dokuments: 26–913572–9
  assert.ok(steuernummerPruefzifferGueltig('269135729'));
  assert.ok(!steuernummerPruefzifferGueltig('269135728'));
  assert.ok(steuernummerPruefzifferGueltig('911234565'), 'Ersatz-Steuernummer 91-123/4565');
  assert.ok(roh({ STNRA: '911234566' }).includes('F9991'));
  assert.ok(!roh({}).includes('F9991'));
  // Achtstellig: die führende 0 des Finanzamts wird vorangestellt
  assert.ok(!roh({ STNRA: '91234567' }).includes('F9991'));
  assert.ok(!roh({ STNRA: '91234567' }).includes('F9992'));
  assert.ok(roh({ STNRA: '1234567' }).includes('F9992'));
  // Neun Zeichen, aber keine Ziffern: keine zu kurze, sondern eine ungültige Steuernummer.
  const zeichen = roh({ STNRA: '91123456A' });
  assert.ok(zeichen.includes('F9991') && !zeichen.includes('F9992'), zeichen.join());
});

test('Namen und Anschrift gegen den Zeichenvorrat des Zeichensatz-Dokuments', () => {
  assert.ok(roh({ ANAM: 'Weinzierl Mirélà' }).includes('F2100'));
  assert.ok(!roh({ ANAM: "O'Neill-Weinzierl Mirela" }).includes('F2100'));
  assert.ok(roh({ AADR: 'Musterweg á' }).includes('F2300'));
  assert.ok(roh({ ALKZ: 'A1' }).includes('F2400'));
  assert.ok(!roh({ ALKZ: 'D' }).includes('F2400'));
  assert.ok(roh({ APLZ: '50á0' }).includes('F2500'));
  assert.ok(roh({ AORT: 'Salzburgá' }).includes('F2600'));
});

test('Partner: Laufnummer (F3200) und Geburtsdatum (F3300), ohne Partner keine Prüfung', () => {
  assert.ok(roh({ PVLN: '0999' }).includes('F3200'));
  assert.ok(!roh({ PVLN: '0000' }).includes('F3200'));
  assert.ok(roh({ PVLN: '1237', PGBD: '320180' }).includes('F3300'));
  assert.ok(!roh({ PVLN: '1237', PGBD: '010180' }).includes('F3300'));
  assert.ok(!roh({ PVLN: '', PGBD: '' }).includes('F3300'));
});

test('Storno durch Nullen (KORR K, KZ 210 leer): weitere Beträge sind F3602', () => {
  assert.ok(roh({ KORR: 'K', V210: '', B210: '' }).includes('F3602'));
  const alleNull = Object.fromEntries(
    ['B220', 'BIEB', 'B225', 'B230', 'B245', 'BIEL', 'B260'].map((f) => [f, '']),
  );
  assert.ok(!roh({ KORR: 'K', V210: '', B210: '', ...alleNull }).includes('F3602'));
  assert.ok(!roh({ KORR: 'S', V210: '', B210: '' }).includes('F3602'));
});

test('Aushilfskräfte und Sterbedatum (Reservefelder der Version 28)', () => {
  assert.ok(roh({ RESE_141: '1' }).includes('F9184'));
  assert.ok(!roh({ RESE_141: '' }).includes('F9184'));
  // „gültige Zeichen" → F9800 (Status P), „Prüfung auf Datum" → F9802 (Status N).
  assert.deepEqual(roh({ RESE_99: '2026AB01' }), ['F9800', 'F9802']);
  assert.deepEqual(roh({ RESE_99: '20260230' }), ['F9802']);
  assert.deepEqual(roh({ RESE_99: '2026' }), ['F9802']);
  assert.ok(!roh({ RESE_99: '00000000' }).some((c) => c.startsWith('F98')));
  const nachher = { heute: new Date('2027-01-15T10:00:00+01:00') };
  assert.ok(roh({ RESE_99: '20270120' }, LOHNZETTEL_2026, nachher).includes('F9801'));
  assert.ok(!roh({ RESE_99: '20270120' }).includes('F9801'), 'ohne Tag des Einlangens keine Prüfung');
  assert.ok(!roh({ RESE_99: '20260620' }, LOHNZETTEL_2026, nachher).some((c) => c.startsWith('F98')));
});

test('Aliquotierte Obergrenzen: Jahresbetrag / 12 × Kalendermonate (Stand 12/2026)', () => {
  // Ganzes Jahr: 12/12 der Grenze.
  assert.ok(codes(mit({ ARTL: '16' }, { BAUS: 8_316_001 })).includes('F5205'));
  assert.ok(!codes(mit({ ARTL: '16' }, { BAUS: 8_316_000 })).includes('F5205'));
  // Pendlerpauschale 3.672 € + 5,00 € Toleranz, Freibetrag § 105 801 € + 6,00 €.
  assert.ok(codes(mit({}, { BPEN: 367_701, BPEND: 1_000 })).includes('F5402'));
  assert.ok(!codes(mit({}, { BPEN: 367_700, BPEND: 1_000 })).includes('F5402'));
  assert.ok(codes(mit({}, { BFB1: 80_701 })).includes('F7402'));
  assert.ok(!codes(mit({}, { BFB1: 80_700 })).includes('F7402'));
  assert.ok(codes(mit({}, { BFB3: 10_000 })).includes('F8202'), 'soziale Stellung unter 6');
  assert.ok(codes(mit({ SOZS: '6' }, { BFB3: 400_000 })).includes('F8202'));
  assert.ok(!codes(mit({ SOZS: '6' }, { BFB3: 386_800 })).includes('F8202'));
  assert.ok(codes(mit({}, { BPEND: 310_000 })).includes('F9121'));
  assert.ok(!codes(mit({}, { BPEND: 300_000 })).includes('F9121'));
  // Halbes Jahr: 3.000 € × 6/12 = 1.500 €
  const halb = { BELZ: '0101', ENLZ: '3006' };
  assert.ok(codes(mit(halb, { BPEND: 150_001 })).includes('F9121'));
  assert.ok(!codes(mit(halb, { BPEND: 150_000 })).includes('F9121'));
  // Angebrochene Monate zählen voll: 15.01. bis 10.03. sind drei Monate, 3.000 € × 3/12 = 750 €.
  const angebrochen = { BELZ: '1501', ENLZ: '1003' };
  assert.ok(!codes(mit(angebrochen, { BPEND: 75_000 })).includes('F9121'));
  assert.ok(codes(mit(angebrochen, { BPEND: 75_001 })).includes('F9121'));
});

test('F8202: 3.868 € gelten ohne Aliquotierung, 5.434 € mit Alleinverdiener aliquotiert', () => {
  const halb = { BELZ: '0101', ENLZ: '3006', SOZS: '6' };
  // Version 09 aliquotierte beide Grenzen: 2.500 € im halben Jahr lagen über 1.934 €.
  assert.ok(!codes(mit(halb, { BFB3: 250_000 })).includes('F8202'));
  assert.ok(codes(mit(halb, { BFB3: 386_801 })).includes('F8202'));
  // Mit AVAB: 5.434 € × 6/12 = 2.717 €.
  const avab = { ...halb, AVAB: 'J', PVLN: '1237', PGBD: '010180' };
  assert.ok(codes(mit(avab, { BFB3: 271_701 })).includes('F8202'));
  assert.ok(!codes(mit(avab, { BFB3: 271_700 })).includes('F8202'));
});

test('Aliquotierte Untergrenze F4802: unter 4.500 € / 12 × Kalendermonate', () => {
  // Soziale Stellung 6, KZ 230 unter 4.500 € und über 9,5 % von (KZ 210 − KZ 220) = 3.420 €.
  assert.ok(codes(mit({ SOZS: '6' }, { B230: 400_000 })).includes('F4802'));
  assert.ok(codes(mit({ SOZS: '6' }, { B230: 449_999 })).includes('F4802'));
  assert.ok(!codes(mit({ SOZS: '6' }, { B230: 450_000 })).includes('F4802'));
  assert.ok(!codes(mit({ SOZS: '3' }, { B230: 400_000 })).includes('F4802'));
});

test('F7006 und F7010: Sollwert mit Toleranz über alle Lesarten', () => {
  // Art 4, ganzes Jahr: 20 % von (42.000 € − 7.300 € aliquotiert) liegt zwischen 6.919,72 € und 6.947,97 €.
  assert.ok(codes(mit({ ARTL: '04' })).includes('F7006'));
  assert.ok(!codes(mit({ ARTL: '04' }, { BIEL: 693_000, B260: 693_000 })).includes('F7006'));
  // Art 3, 31 Tage, 3.100 €: Sollwert 434,00 € (mit Endtag) bis 440,00 € (ohne), Toleranz ± 10 €.
  const jaenner = { ARTL: '03', BELZ: '0101', ENLZ: '3101' };
  const mit3 = (lst: number): string[] => codes(mit(jaenner, { B210: 310_000, BIEL: lst, B260: lst }));
  assert.ok(!mit3(43_700).includes('F7010'));
  assert.ok(!mit3(44_900).includes('F7010'));
  assert.ok(mit3(42_300).includes('F7010'));
  assert.ok(mit3(45_100).includes('F7010'));
});

test('Freiwilliger Lohnsteuerabzug: F7011/F7012 zusätzlich zu F7002/F7003', () => {
  const zuWenig = mit({}, { BIEL: 200_000, B260: 200_000 });
  assert.ok(codes(zuWenig).includes('F7002'));
  assert.ok(!codes(zuWenig).includes('F7011'));
  const zuWenigFreiwillig = { ...zuWenig, felder: { ...zuWenig.felder, FLABZ: 'J' } };
  assert.ok(codes(zuWenigFreiwillig).includes('F7002'));
  assert.ok(codes(zuWenigFreiwillig).includes('F7011'));
  const zuViel = mit({ FLABZ: 'J' }, { BIEL: 500_000, B260: 500_000 });
  assert.ok(codes(zuViel).includes('F7003'));
  assert.ok(codes(zuViel).includes('F7012'));
});

test('Kinderblock: Namen, Versicherungsnummer und Geburtsdatum je Kind', () => {
  const kind = {
    KFAM: 'Weinzierl',
    KVON: 'Livia',
    KSTAAT: 'A',
    KVSNR: '1235150315',
    KGEBD: '15032015',
    KAFBZ: 'J',
    KBGFP: '01',
    KEGFP: '12',
  };
  const lz = (k: Record<string, string>): Lohnzettel => ({
    ...mit({ BFABO: 'J', KFABO: '2' }, { FABO: 200_000, BIEL: 156_220, B260: 156_220 }),
    kinder: [kind, { ...kind, ...k }],
  });
  assert.deepEqual(
    codes(lz({})).filter((c) => /^K.(00|05|20|25)$/.test(c)),
    [],
  );
  assert.ok(roh({ KFAM_K2: 'Weinzierl é' }, lz({})).includes('KB00'));
  assert.ok(roh({ KVON_K2: 'Lívia' }, lz({})).includes('KB05'));
  assert.ok(roh({ KVSNR_K2: '1234010180' }, lz({})).includes('KB20'));
  assert.ok(!roh({ KGEBD_K2: '20150315' }, lz({})).includes('KB25'), 'JJJJMMTT ist ebenfalls ein Datum');
  assert.ok(roh({ KGEBD_K2: '31022015' }, lz({})).includes('KB25'));
});

// --- Stand 12/2026: Zeilen je Erklärungsjahr und Prüftag --------------------

/** Wie `roh`, liefert aber die ganzen Befunde. */
function befundeRoh(aenderung: Record<string, string>, optionen: LohnzettelPruefOptionen = {}) {
  return befundeJahr(2026, aenderung, optionen);
}

/** Wie `befundeRoh`, aber für ein anderes Erklärungsjahr (Informationssatz und JALZ). */
function befundeJahr(
  jahr: number,
  aenderung: Record<string, string>,
  optionen: LohnzettelPruefOptionen = {},
) {
  const [info, l1] = lohnzettelSaetze({ ...UEBERMITTLUNG_2026, jahr }, BESTAND_OPT.erstellt);
  return pruefeLohnzettel([info!, { ...l1!, werte: { ...l1!.werte, ...aenderung } }], '28', optionen);
}

const DEZEMBER = { heute: new Date('2026-12-28T10:00:00+01:00') };
const FEBRUAR = { heute: new Date('2027-02-15T10:00:00+01:00') };

test('Stimmiger Lohnzettel 2026: auch im Dezember 2026 und im Februar 2027 ohne Befund', () => {
  assert.deepEqual(roh({}, LOHNZETTEL_2026, { heute: new Date('2027-01-15T09:30:05+01:00') }), []);
  assert.deepEqual(roh({}, LOHNZETTEL_2026, FEBRUAR), []);
  // Im Dezember liegt das Übermittlungsdatum der Testdaten (15.01.2027) in der Zukunft.
  assert.deepEqual(roh({}, LOHNZETTEL_2026, DEZEMBER), ['F0800']);
});

test('Der Prüftag wählt die Zeile: F0800 bis 31.12.2026 Prüfhinweis, ab 01.01.2027 Nichtübernahme', () => {
  const status = (optionen: LohnzettelPruefOptionen) =>
    befundeRoh({ DTUE: '20270230' }, optionen).find((b) => b.code === 'F0800')?.status;
  assert.equal(status(DEZEMBER), 'P');
  assert.equal(status(FEBRUAR), 'N');
  assert.equal(status({ heute: new Date('2026-12-31T23:59:00+01:00') }), 'P');
  assert.equal(status({ heute: new Date('2027-01-01T00:00:00+01:00') }), 'N');
});

test('Ohne „heute" ist das Übermittlungsdatum der Prüftag', () => {
  const mitTag = (erstellt: string) => {
    const [info, l1] = lohnzettelSaetze(UEBERMITTLUNG_2026, new Date(erstellt));
    return pruefeLohnzettel([info!, { ...l1!, werte: { ...l1!.werte, ARTU: 'X' } }], '28').map((b) => b.code);
  };
  assert.ok(mitTag('2026-12-28T10:00:00+01:00').includes('F0700'));
  assert.ok(!mitTag('2027-01-02T10:00:00+01:00').includes('F0700'));
});

test('Ohne gültigen Prüftag gilt die zuletzt in Kraft gesetzte Zeile, und nur eine', () => {
  const f0800 = befundeRoh({ DTUE: '20271340' }).filter((b) => b.code === 'F0800');
  assert.deepEqual(
    f0800.map((b) => b.status),
    ['N'],
  );
});

test('Fassungen: F5804 ab 01.01.2027 auch, wenn nur die Mitarbeiterprämie belegt ist', () => {
  const nurPraemie = { MAPR: '0000010000', B226: '0000020000' };
  assert.ok(!befundeRoh(nurPraemie, DEZEMBER).some((b) => b.code === 'F5804'));
  assert.ok(befundeRoh(nurPraemie, FEBRUAR).some((b) => b.code === 'F5804'));
  // Mit belegtem BSTF schlägt die Regel in beiden Fassungen an.
  const mitBstf = { ...nurPraemie, BSTF: '0000000100' };
  assert.ok(befundeRoh(mitBstf, DEZEMBER).some((b) => b.code === 'F5804'));
  assert.ok(befundeRoh(mitBstf, FEBRUAR).some((b) => b.code === 'F5804'));
});

test('Mitarbeiterprämie: 2026 über 500 € ist F9576 (ab 01.01.2027), F9575 gilt nur 2025', () => {
  const mapr = (euro: number, optionen: LohnzettelPruefOptionen, jahr = 2026) =>
    befundeJahr(jahr, { MAPR: String(euro * 100).padStart(10, '0') }, optionen).map((b) => b.code);
  assert.ok(mapr(501, FEBRUAR).includes('F9576'));
  assert.ok(!mapr(500, FEBRUAR).includes('F9576'));
  assert.ok(!mapr(501, DEZEMBER).includes('F9576'));
  assert.ok(!mapr(1001, FEBRUAR).includes('F9575'));
  assert.ok(mapr(1001, FEBRUAR, 2025).includes('F9575'));
  // F9573: für 2026 nie; ein JALZ 2023 unter einem Informationssatz 2026 in beiden Fassungen.
  assert.ok(!mapr(100, FEBRUAR).includes('F9573'));
  const jalz2023 = (optionen: LohnzettelPruefOptionen) =>
    befundeRoh({ MAPR: '0000010000', JALZ: '2023' }, optionen).map((b) => b.code);
  assert.ok(jalz2023(DEZEMBER).includes('F9573'));
  assert.ok(jalz2023(FEBRUAR).includes('F9573'));
});

test('Neue Jahresregeln ab 01.01.2027: Telearbeitspauschale, Sachbezug Kfz 0 % und 0,375 %', () => {
  const codesRoh = (a: Record<string, string>) => befundeRoh(a, FEBRUAR).map((b) => b.code);
  assert.ok(codesRoh({ HOPA: '0000010000', HOTA: '010', JALZ: '2020' }).includes('F9434'));
  assert.ok(!codesRoh({ HOPA: '0000010000', HOTA: '010' }).includes('F9434'));
  assert.ok(codesRoh({ SBK00: 'J', JALZ: '2025' }).includes('F9746'));
  assert.ok(!codesRoh({ SBK00: 'J' }).includes('F9746'));
  assert.ok(!codesRoh({ SBK00: 'N', JALZ: '2025' }).includes('F9746'));
  assert.ok(codesRoh({ SBK37: 'J' }).includes('F9786'));
  assert.ok(!befundeRoh({ SBK37: 'J' }, DEZEMBER).some((b) => b.code === 'F9786'));
});

test('Landarbeiterfreibetrag (Reservefeld 52) und KZ 225 ohne KZ 220', () => {
  assert.ok(roh({ RESE_52: '0000010000' }).includes('F5004'));
  assert.ok(!roh({ RESE_52: '' }).includes('F5004'));
  const f4400 = befundeRoh({ B220: '' }).find((b) => b.code === 'F4400');
  assert.equal(f4400?.status, 'P(H)');
  assert.ok(!roh({}).includes('F4400'));
});

test('Entwicklungshelfer*innen: KZ 243 gegen die Summe aus F6202, Toleranz 0,30 €', () => {
  // KZ 210 − 215 − 220 − 230 = 42.000 − 6.000 − 6.850 = 29.150 €
  const f6202 = (b243: string) => roh({ ARTL: '02', ENTW: '0000100000', B243: b243 }).includes('F6202');
  assert.ok(f6202('0000000000'));
  assert.ok(!f6202('0002915000'));
  assert.ok(!f6202('0002915030'));
  assert.ok(f6202('0002915031'));
  assert.ok(!roh({ ARTL: '01', ENTW: '0000100000', B243: '0000000000' }).includes('F6202'));
});

test('Vorzeichen zu „Lohnsteuer m. festen Sätzen" ist F6700, zu KZ 260 F6900 (Zeile berichtigt)', () => {
  assert.deepEqual(roh({ VABL: '*' }), ['F6700']);
  assert.deepEqual(roh({ V260: '*' }), ['F6900']);
});

// --- Stand 12/2026: Bedingungen je Erklärungsjahr und die Änderungen für 2026 ----

/** Codes für ein Erklärungsjahr, mit Lohnzettelfeldern wie `mit`. */
function codesJahr(
  jahr: number,
  felder: Record<string, string>,
  betraege: Record<string, number> = {},
): string[] {
  const lz = mit(felder, betraege);
  const saetze = lohnzettelSaetze({ ...UEBERMITTLUNG_2026, jahr, lohnzettel: [lz] }, BESTAND_OPT.erstellt);
  return pruefeLohnzettel(saetze, '28', FEBRUAR).map((b) => b.code);
}

test('Grenzen je Erklärungsjahr: F3805, F9192, F5205', () => {
  // KZ 215 über 9.300 €: 2026 ein Befund, 2024 und 2025 erst über 9.600 €.
  assert.ok(codesJahr(2026, {}, { B215: 940_000, SB681: 940_000 }).includes('F3805'));
  assert.ok(!codesJahr(2025, {}, { B215: 940_000, SB681: 940_000 }).includes('F3805'));
  assert.ok(codesJahr(2024, {}, { B215: 960_001, SB681: 960_001 }).includes('F3805'));
  // Erhöhter Verkehrsabsetzbetrag: 2024 bis 15.030 €, 2025 bis 15.782 €, 2026 bis 16.056 €.
  const ervab = { ERVAB: 'J' };
  const pendler = { BPEN: 10_000, BPEND: 1_000 };
  assert.ok(codesJahr(2024, ervab, { ...pendler, B245: 1_550_000 }).includes('F9192'));
  assert.ok(!codesJahr(2025, ervab, { ...pendler, B245: 1_550_000 }).includes('F9192'));
  assert.ok(codesJahr(2025, ervab, { ...pendler, B245: 1_578_201 }).includes('F9192'));
  // Auslandstätigkeit, ganzes Jahr: 2024 72.720 €, 2025 77.400 €, 2026 83.160 €.
  assert.ok(codesJahr(2024, { ARTL: '16' }, { BAUS: 7_272_001 }).includes('F5205'));
  assert.ok(!codesJahr(2025, { ARTL: '16' }, { BAUS: 7_740_000 }).includes('F5205'));
  assert.ok(codesJahr(2025, { ARTL: '16' }, { BAUS: 7_740_001 }).includes('F5205'));
});

test('F4603 und F5804 je Erklärungsjahr', () => {
  // KZ 226 mit Mitarbeitergewinnbeteiligung: Stand 12/2026 nennt #152 nicht mehr.
  const ohneBstf = { B226: 10_000, MAGB: 50_000 };
  assert.ok(codesJahr(2026, {}, ohneBstf).includes('F4603'));
  // 2024: nur #58 zählt; eine Mitarbeiterprämie verhindert den Befund dort nicht.
  assert.ok(codesJahr(2024, {}, { B226: 10_000, MAPR: 20_000 }).includes('F4603'));
  assert.ok(!codesJahr(2025, {}, { B226: 10_000, MAPR: 20_000 }).includes('F4603'));
  // F5804 2024 ohne Mitarbeiterprämie in der Summe: 100 € + (200 €) < 150 €?
  const summe = { BSTF: 10_000, MAPR: 20_000, B226: 15_000 };
  assert.ok(codesJahr(2024, {}, summe).includes('F5804'));
  assert.ok(!codesJahr(2025, {}, summe).includes('F5804'));
});

test('F6201 je Erklärungsjahr: Zuschuss zur Kinderbetreuung erst ab 2025 in KZ 243', () => {
  const zukb = { ZUKB: 100_000, B243: 100_000 };
  assert.ok(!codesJahr(2026, { AKZKB: '01' }, zukb).includes('F6201'));
  assert.ok(!codesJahr(2025, { AKZKB: '01' }, zukb).includes('F6201'));
  assert.ok(codesJahr(2024, { AKZKB: '01' }, zukb).includes('F6201'));
});

test('Rechenblatt je Erklärungsjahr: das Beispiel 2025 löst F7002 aus', () => {
  // Wie das Beispiel im Rechenblatt 2026 (beispiele-e14.test.ts), als Lohnzettel 2025.
  const felder = { ENLZ: '0709', SOZS: '4', AVAB: 'J', PVLN: '1237', PGBD: '010180' };
  const betraege = {
    B210: 3_500_000,
    B220: 2_500_000,
    BIEB: 100,
    B225: 100,
    B245: 1_000_000,
    BIEL: 50_000,
    B260: 50_000,
  };
  for (const jahr of [2024, 2025, 2026]) {
    const c = codesJahr(jahr, felder, betraege);
    assert.ok(c.includes('F7002'), `${jahr}: ${c.join()}`);
    assert.ok(!c.includes('F7003'), `${jahr}: ${c.join()}`);
  }
});

test('Stand 12/2026 für 2026: F9633 ohne Alleinerzieher, F9705 ohne Sachbezug 0 %, Finanzamt 05', () => {
  assert.ok(!roh({ PLST: 'J', AEAB: 'J' }).includes('F9633'));
  assert.ok(roh({ PLST: 'J', AVAB: 'J' }).includes('F9633'));
  // SBK00 = J (0 %) ohne Sachbezug: kein Befund mehr; Sachbezug nur mit SBK00: Befund.
  assert.ok(!roh({ SBK00: 'J' }).includes('F9705'));
  assert.ok(roh({ SBK00: 'J', BSBKFZ: '0000100000' }).includes('F9705'));
  assert.ok(!roh({ SBK15: 'J', BSBKFZ: '0000100000' }).includes('F9705'));
  assert.ok(!roh({ STNRA: '051234565' }).includes('F9901'));
  assert.ok(roh({ STNRA: '021234562' }).includes('F9901'));
});

test('Erklärungsjahr aus dem Informationssatz: ein vertipptes JALZ bricht die Prüfung nicht ab', () => {
  const c = roh({ JALZ: '2207' });
  assert.ok(c.includes('F1704'), c.join());
  const [info, l1] = lohnzettelSaetze(UEBERMITTLUNG_2026, BESTAND_OPT.erstellt);
  const mitJahr = (jahr: string) => [{ ...info!, werte: { ...info!.werte, JAHR: jahr } }, l1!];
  assert.throws(() => pruefeLohnzettel(mitJahr('2027'), '28'), /Erklärungsjahr 2027 des Informationssatzes/);
  assert.throws(() => pruefeLohnzettel(mitJahr('2023'), '28'), /Erklärungsjahr 2023/);
  // Die Grenzen nimmt die Prüfung aus dem Jahr des Informationssatzes, nicht aus dem JALZ.
  const c2025 = befundeJahr(2025, { JALZ: '2026', B215: '0000940000', SB681: '0000940000' }, FEBRUAR).map(
    (b) => b.code,
  );
  assert.ok(!c2025.includes('F3805'), c2025.join());
  assert.ok(
    befundeJahr(2026, { B215: '0000940000', SB681: '0000940000' }, FEBRUAR).some((b) => b.code === 'F3805'),
  );
  // Ohne lesbares Jahr im Informationssatz gilt das JALZ.
  assert.throws(
    () => pruefeLohnzettel([mitJahr('')[0]!, { ...l1!, werte: { ...l1!.werte, JALZ: '2027' } }], '28'),
    /von Lohnzettel 1/,
  );
});

test('Geburtsdatum in der Zukunft (F9680): am Tag aus „heute", sonst am Übermittlungsdatum', () => {
  // Die Testdaten übermitteln am 15.01.2027.
  assert.ok(roh({ GEBD: '01022027' }).includes('F9680'));
  assert.ok(!roh({ GEBD: '01022027' }, LOHNZETTEL_2026, FEBRUAR).includes('F9680'));
  assert.ok(roh({ GEBD: '01032027' }, LOHNZETTEL_2026, FEBRUAR).includes('F9680'));
});

test('Erreichbar: jeder Code, der für 2024 bis 2026 gelten kann, ist geprüft oder offen', () => {
  // Prüftage: Beginn 2026 und jeder Tag, an dem sich für diese Jahre eine Zeile ändert.
  const tage = ['2026-01-01', '2026-02-01', '2026-06-02', '2027-01-01'];
  const erreichbar = [...L16_PRUEFKATALOG.keys()].filter((code) =>
    [2024, 2025, 2026].some((jahr) => tage.some((tag) => l16Zeilen(code, { jahr, tag }).length > 0)),
  );
  const offen = erreichbar.filter((c) => !L16_GEPRUEFT.includes(c));
  assert.deepEqual(offen.sort(), [...L16_NICHT_GEPRUEFT].sort());
  assert.equal(erreichbar.length, 337);
});

test('Ohne gültigen Prüftag kommen außer Kraft gesetzte Zeilen nicht zurück', () => {
  const lz = { ...LOHNZETTEL_2026, kinder: [{ KFAM: 'Weinzierl', KVON: 'Livia', KSTAAT: 'A' }] };
  const [info, l1] = lohnzettelSaetze({ ...UEBERMITTLUNG_2026, lohnzettel: [lz] }, BESTAND_OPT.erstellt);
  const c = pruefeLohnzettel([info!, { ...l1!, werte: { ...l1!.werte, DTUE: '20271340' } }], '28').map(
    (b) => b.code,
  );
  for (const alt of ['KA11', 'KA21']) assert.ok(!c.includes(alt), c.join());
});

// --- Zweite Durchsicht: Bedingungen wörtlich nach Stand 12/2026 ----------------

const c = (aenderung: Record<string, string>, optionen: LohnzettelPruefOptionen = {}) =>
  befundeRoh(aenderung, optionen).map((b) => b.code);

test('F3101: Alleinverdiener „N" mit Partnerdaten (seit Stand 12/2026)', () => {
  assert.ok(c({ AVAB: 'N', PVLN: '1237', PGBD: '010180' }).includes('F3101'));
  // #33 ist das Geburtsdatum; die Laufnummer allein meldet F3300, nicht F3101.
  assert.ok(!c({ AVAB: 'N', PVLN: '1237', PGBD: '' }).includes('F3101'));
  assert.ok(!c({ AVAB: 'N', PVLN: '', PGBD: '' }).includes('F3101'));
  assert.ok(c({ AVAB: 'J', PVLN: '', PGBD: '' }).includes('F3101'));
  assert.ok(!c({ AVAB: 'J', PVLN: '1237', PGBD: '010180' }).includes('F3101'));
});

test('F1500/F1600: gültiger Kalendertag im Jahr des Lohnzettels', () => {
  assert.ok(c({ BELZ: '3002' }).includes('F1500'));
  assert.ok(c({ ENLZ: '3104' }).includes('F1600'));
  assert.ok(c({ ENLZ: '2902' }).includes('F1600'), '2026 ist kein Schaltjahr');
  assert.ok(!befundeJahr(2024, { BELZ: '0101', ENLZ: '2902' }).some((b) => b.code === 'F1600'));
  assert.ok(c({ BELZ: '3201' }).includes('F1500'));
  // Ein unmöglicher Monat ist F1501, nicht zusätzlich F1500.
  const monat = c({ BELZ: '0113' });
  assert.ok(monat.includes('F1501') && !monat.includes('F1500'), monat.join());
});

test('Zahlfelder: nicht numerische Werte sind Befunde (F1700, F8500, F8600, F9410)', () => {
  const jahr = c({ JALZ: 'ABCD' });
  assert.ok(jahr.includes('F1700') && jahr.includes('F1704'), jahr.join());
  assert.ok(c({ JALZ: '2O26' }).includes('F1700'));
  assert.ok(c({ HOTA: 'AB' }).includes('F9410'));
  assert.ok(c({ HOTA: '1A' }).includes('F9410'));
  assert.ok(!c({ HOTA: '100' }).includes('F9410'));
  assert.ok(c({ PBIS: 'AB' }).includes('F8600'));
  assert.ok(c({ PVON: '1A' }).includes('F8500'));
  assert.ok(c({ PVON: '13' }).includes('F8500'));
  assert.ok(!c({ PVON: '05', PBIS: '12', BPFG: '0000100000' }).some((x) => x === 'F8500' || x === 'F8600'));
});

test('Ohne lesbares Jahr: F1700 sperrt, kein Wurf', () => {
  const [info, l1] = lohnzettelSaetze(UEBERMITTLUNG_2026, BESTAND_OPT.erstellt);
  const codesOhneJahr = pruefeLohnzettel(
    [
      { ...info!, werte: { ...info!.werte, JAHR: '' } },
      { ...l1!, werte: { ...l1!.werte, JALZ: 'ABCD' } },
    ],
    '28',
  ).map((b) => b.code);
  assert.ok(codesOhneJahr.includes('F1700'), codesOhneJahr.join());
});

test('F9072 bei jedem Betrag außer 0, F9161 auch bei „0"', () => {
  assert.ok(c({ ARTL: '02', SOZS: '6', VENT: '-', ENTW: '0000010000' }).includes('F9072'));
  assert.ok(c({ ARTL: '02', SOZS: '6', ENTW: '0000010000' }).includes('F9072'));
  assert.ok(!c({ ARTL: '02', SOZS: '6' }).includes('F9072'));
  assert.ok(c({ ARTL: '24', LDKZA: '0' }).includes('F9161'));
  assert.ok(!c({ ARTL: '24', LDKZA: 'D' }).includes('F9161'));
});

test('Vorzeichen zu KZ 230: der Katalog lässt „-" zu (F4700)', () => {
  assert.ok(!c({ V230: '-' }).includes('F4700'));
  assert.ok(c({ V230: '*' }).includes('F4700'));
});

test('F7011/F7012 nur, wo F7002/F7003 gelten (Lohnzettelarten 1, 18, 24)', () => {
  const art2 = c({ ARTL: '02', FLABZ: 'J', B260: '0000000000', BIEL: '0000000000' });
  assert.ok(!art2.includes('F7011') && !art2.includes('F7002'), art2.join());
});

test('Bezugstag: „laufendes Jahr" und „Datum ELDA Eingang" aus heute, sonst DTUE', () => {
  const mai = { heute: new Date('2027-05-02T10:00:00+02:00') };
  assert.ok(c({ DTUE: '20270429' }, mai).includes('F1706'));
  assert.ok(!c({ DTUE: '20270429' }).includes('F1706'));
  assert.ok(!c({ DTUE: '20270429', KORR: 'A' }, mai).includes('F1706'));
});

test('F1703: Übermittlungsdatum + 2 Monate endet am Monatsletzten', () => {
  // 31.12.2026 + 2 Monate = 28.02.2027; ein Lohnzettel bis 01.03.2027 liegt danach.
  assert.ok(c({ JALZ: '2027', BELZ: '0101', ENLZ: '0103', DTUE: '20261231' }).includes('F1703'));
  assert.ok(!c({ JALZ: '2027', BELZ: '0101', ENLZ: '2802', DTUE: '20261231' }).includes('F1703'));
});

test('F9680/F9690 vor dem 01.02.2026 nur „gültiges Datum", danach auch „in Zukunft"', () => {
  const jaenner = { heute: new Date('2026-01-15T10:00:00+01:00') };
  assert.ok(!c({ GEBD: '01022026' }, jaenner).includes('F9680'));
  assert.ok(c({ GEBD: '30022000' }, jaenner).includes('F9680'));
  assert.ok(c({ GEBD: '01032026' }, { heute: new Date('2026-02-15T10:00:00+01:00') }).includes('F9680'));
});

test('F9575 ab 01.01.2027: „#17 = 2025"', () => {
  const mapr = { MAPR: '0000150000' };
  assert.ok(befundeJahr(2025, mapr, FEBRUAR).some((b) => b.code === 'F9575'));
  assert.ok(!befundeJahr(2025, { ...mapr, JALZ: '2026' }, FEBRUAR).some((b) => b.code === 'F9575'));
  assert.ok(befundeJahr(2025, { ...mapr, JALZ: '2026' }, DEZEMBER).some((b) => b.code === 'F9575'));
});

test('Ein ungültiges „heute" wirft eine EldaError', () => {
  assert.throws(() => befundeRoh({}, { heute: new Date('x') }), /kein gültiger Zeitpunkt/);
});

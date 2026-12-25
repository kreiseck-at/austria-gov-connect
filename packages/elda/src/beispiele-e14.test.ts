import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lohnzettelSaetze } from './lohnzettel';
import {
  jahressteuerNachRechenblatt,
  jahressteuerNachRechenblatt2026,
  pruefeLohnzettel,
} from './pruefung-e14';
import { BESTAND_OPT, LOHNZETTEL_2026, UEBERMITTLUNG_2026 } from './testdaten-l16.test';

// Quelle: Prüfkatalog L16 ab 1.1.2026, Version 09 vom 17.02.2026 (elda.at,
// l16_2026_pruefkatalog_v09_2026_02_17.xlsx), Blatt „FC 7002, 7003 für KJ 2026";
// in Stand 12/2026 (Version 004) als Blatt „7002u3 2026" mit denselben Zahlen.
// Das Blatt rechnet ein Beispiel vor; die Eingaben und Zwischenergebnisse
// unten sind die Zellen des Blatts.
//
//   Eingaben: KZ220 25000, KZ225 1, KZ260 500, KZ245 10000, Soziale Stellung 4,
//   Lohnzettel Dauer 250 Tage (0,684931506849315), AVAB oder AEAB J, Kinder 0,
//   EHPAB N, Pendlerpauschale 0, FABO Plus Betrag 0.
//
//   BMGsB 24999 → (24999-620)*0,06 = 1462,74 / (24999-2490)*0,3 = 6752,7 → 1462,74
//   SUMME A 14600, SUMME B 14468, SUMME H 185,8, Verkehrsabsetzbetrag -496
//   SUMME I 1462,74; SUMME F -730; SUMME G 730
//   KZ260 - SUMME I < SUMME F → FC7002 „JA"; > SUMME G → FC7003 „NEIN"
const BLATT = {
  kz220: 25000,
  kz225: 1,
  kz245: 10000,
  freibetrag105: 0,
  freibetrag35: 0,
  sozialeStellung: 4,
  tage: 250,
  avabOderAeab: true,
  kinder: 0,
  erhoehterPab: false,
  pendlerpauschale: 0,
  fabo: 0,
};

test('Rechenblatt FC 7002/7003 (KJ 2026): SUMME I wie im Blatt', () => {
  const summeI = jahressteuerNachRechenblatt2026(BLATT);
  assert.ok(summeI !== undefined);
  assert.ok(Math.abs(summeI - 1462.74) < 0.005, String(summeI));
});

test('Rechenblatt: bis zur Freigrenze 0 € Steuer auf sonstige Bezüge, die Prüfung läuft weiter', () => {
  // Die Zeilen des Blatts ergeben bis 2.615 € je 0 (Formel `IF($E$21>C24, …, 0)`).
  assert.equal(jahressteuerNachRechenblatt2026({ ...BLATT, kz220: 2615, kz225: 0 }), 0);
  assert.ok(Math.abs(jahressteuerNachRechenblatt2026({ ...BLATT, kz220: 2616, kz225: 0 }) - 37.8) < 1e-9);
});

// Stand 12/2026, Blatt „7002u3 2025": dieselben Eingaben wie das Blatt 2026.
//   BMGsB 24999 → (24999-620)*0,06 = 1462,74 / (24999-2447)*0,3 = 6765,6 → 1462,74
//   SUMME B 14468 → SUMME H 232; Verkehrsabsetzbetrag -487 → SUMME I 1462,74; FC7002 „JA"
test('Rechenblatt 7002u3 2025: SUMME I wie im Blatt', () => {
  const summeI = jahressteuerNachRechenblatt(2025, BLATT);
  assert.ok(summeI !== undefined && Math.abs(summeI - 1462.74) < 0.005, String(summeI));
});

// Stand 12/2026, Blatt „7002u3 2024": KZ220 2200, KZ225 leer, FABO Plus 1500, sonst wie oben.
//   BMGsB 2200 (unter 2447) → SUMME E 0; SUMME B 14468 → SUMME H 330,4; FABO → 0
//   SUMME I 0 („Die Steuer auf Sonstige Bezüge muss immer mitgerechnet werden");
//   SUMME F -730, SUMME G 730; KZ260 500 → FC7002 „NEIN", FC7003 „NEIN"
test('Rechenblatt 7002u3 2024: unter der Freigrenze SUMME I 0 wie im Blatt', () => {
  assert.equal(jahressteuerNachRechenblatt(2024, { ...BLATT, kz220: 2200, kz225: 0, fabo: 1500 }), 0);
  // Ohne FABO Plus: SUMME H 330,4 − Verkehrsabsetzbetrag 463 → 0.
  assert.equal(jahressteuerNachRechenblatt(2024, { ...BLATT, kz220: 2200, kz225: 0 }), 0);
  assert.equal(jahressteuerNachRechenblatt(2023, BLATT), undefined);
  assert.equal(jahressteuerNachRechenblatt(2027, BLATT), undefined);
});

test('Rechenblätter 2024 bis 2026: Tarif ohne Sprung an den Stufengrenzen', () => {
  // Bei Pensionisten (soziale Stellung 6, kein Werbungskostenpauschale, Absetzbetrag
  // eingeschliffen) ist SUMME B = KZ 245; die Steuer muss an jeder Grenze stetig sein.
  const grenzen: Record<number, number[]> = {
    2024: [12816, 20818, 34513, 66612, 99266, 1000000],
    2025: [13308, 21617, 35836, 69166, 103072, 1000000],
    2026: [13539, 21992, 36458, 70365, 104859, 1000000],
  };
  for (const [jahr, liste] of Object.entries(grenzen)) {
    for (const g of liste) {
      const bei = (kz245: number) =>
        jahressteuerNachRechenblatt(Number(jahr), {
          ...BLATT,
          kz220: 0,
          kz225: 0,
          kz245,
          sozialeStellung: 6,
          tage: 365,
          avabOderAeab: false,
        })!;
      assert.ok(Math.abs(bei(g + 0.01) - bei(g - 0.01)) < 0.02, `${jahr}: Sprung bei ${g}`);
    }
  }
});

test('Rechenblatt: das Beispiel als Lohnzettel löst F7002 aus, nicht F7003', () => {
  // 01.01.–07.09.2026 sind 250 Tage, soziale Stellung 4, AVAB ohne Kinder.
  const lz = {
    ...LOHNZETTEL_2026,
    felder: { ...LOHNZETTEL_2026.felder, ENLZ: '0709', SOZS: '4', AVAB: 'J', PVLN: '1237', PGBD: '010180' },
    betraege: {
      B210: 3_500_000,
      B220: 2_500_000,
      BIEB: 100,
      B225: 100,
      B245: 1_000_000,
      BIEL: 50_000,
      B260: 50_000,
    },
  };
  const saetze = lohnzettelSaetze({ ...UEBERMITTLUNG_2026, lohnzettel: [lz] }, BESTAND_OPT.erstellt);
  const codes = pruefeLohnzettel(saetze, '28').map((b) => b.code);
  assert.ok(codes.includes('F7002'), codes.join());
  assert.ok(!codes.includes('F7003'), codes.join());
});

test('Testdaten: KZ 260 trifft die Jahressteuer nach Tarif genau', () => {
  const summeI = jahressteuerNachRechenblatt2026({
    ...BLATT,
    kz220: 6000,
    kz225: 1050,
    kz245: 29150,
    sozialeStellung: 3,
    tage: 365,
    avabOderAeab: false,
  });
  assert.ok(summeI !== undefined && Math.abs(summeI - 3562.2) < 0.005, String(summeI));
});

test('Rechenblätter 2024 bis 2026: jedes Jahr mit seinen Zahlen (von Hand nachgerechnet)', () => {
  const nah = (ist: number | undefined, soll: number) =>
    assert.ok(ist !== undefined && Math.abs(ist - soll) < 1e-6, `${ist} statt ${soll}`);
  // Pensionist (soziale Stellung 6), ganzes Jahr, KZ 245 50.000 € in der Stufe zu 40 %;
  // Pensionistenabsetzbetrag 0 (über der Einschleifgrenze).
  const pension = {
    ...BLATT,
    kz220: 0,
    kz225: 0,
    kz245: 50000,
    sozialeStellung: 6,
    tage: 365,
    avabOderAeab: false,
  };
  nah(jahressteuerNachRechenblatt(2024, pension), (50000 - 34513) * 0.4 + 5708.9); // 11.903,70
  nah(jahressteuerNachRechenblatt(2025, pension), (50000 - 35836) * 0.4 + 5927.5); // 11.593,10
  nah(jahressteuerNachRechenblatt(2026, pension), (50000 - 36458) * 0.4 + 6030.4); // 11.447,20
  // Nur sonstige Bezüge: 2.500 € liegen 2024 über der Freigrenze 2.447 €, 2025 und 2026 darunter;
  // 2.600 € liegen 2024 und 2025 darüber (Einschleifen mit 2.330 € bzw. 2.447 €), 2026 darunter.
  const sonstige = (kz220: number) => ({ ...pension, kz245: 0, kz220 });
  nah(jahressteuerNachRechenblatt(2024, sonstige(2500)), (2500 - 2330) * 0.3); // 51
  nah(jahressteuerNachRechenblatt(2025, sonstige(2500)), 0);
  nah(jahressteuerNachRechenblatt(2026, sonstige(2500)), 0);
  nah(jahressteuerNachRechenblatt(2024, sonstige(2600)), (2600 - 2330) * 0.3); // 81
  nah(jahressteuerNachRechenblatt(2025, sonstige(2600)), (2600 - 2447) * 0.3); // 45,90
  nah(jahressteuerNachRechenblatt(2026, sonstige(2600)), 0);
});

import { wanduhrzeit, ZEITZONE_STANDARD, type RohSatz } from './bestand';
import { EldaError } from './errors';
import { KINDERBLOECKE, kindfeld, VORZEICHEN_L1, type Lohnzettelversion } from './felder-e14';
import { L16_PRUEFKATALOG, l16Regel, l16Zeilen, type L16Regel } from './pruefkatalog-l16';
import { pruefeVorrat, type Feldklasse } from './zeichensatz';
import { steuernummerPruefzifferGueltig, vsnrPruefzifferGueltig } from './pruefziffer';

/**
 * Inhaltliche Prüfungen des Lohnzettels L16 nach dem Prüfkatalog des
 * Finanzministeriums (`pruefkatalog-l16.ts`, Stand 12/2026, Version 004 vom
 * 01.12.2026).
 *
 * **Umfang.** Nachgerechnet wird jede Regel, deren Bedingung der Katalog
 * eindeutig formuliert oder die sich mit einer belegten Quelle eindeutig
 * machen lässt — Format-, Vorzeichen- und Wertebereichsregeln auf dem rohen
 * Satz, Summenregeln, Plausibilitätsgrenzen, Abhängigkeiten zwischen Feldern,
 * die Lohnzettelarten-Einschränkungen, die Prüfziffern und das Rechenblatt
 * `7002u3 2024` bis `7002u3 2026`. {@link L16_GEPRUEFT} listet sie,
 * {@link L16_NICHT_GEPRUEFT} den Rest; warum jeder davon offen ist, steht bei
 * {@link L16_OFFEN}.
 *
 * Die Format- und Vorzeichenregeln stellt `erstelleLohnzettelBestand` schon
 * beim Bau sicher. Geprüft werden sie hier trotzdem, damit ein von Hand oder
 * aus einer anderen Quelle zusammengestellter Satz denselben Code bekommt, den
 * ELDA vergeben würde. Wo der Katalog ein Vorzeichen strenger oder lockerer
 * fasst als die Feldtabelle des DM-Org (`VORZEICHEN_L1`), gilt hier der
 * Katalog — er ist die Prüfung, die ELDA anwendet.
 *
 * **Feldnummern.** Der Katalog zählt die Felder anders als das DM-Org (siehe
 * `pruefkatalog-l16.ts`), nennt aber je Zeile das Element mit dem Namen des
 * DM-Org. Die Vorzeichen- und Wertregeln hängen an diesem Element: Steht ein
 * Code an zwei Elementen (`F6700` an `VABL` und `V260`), gilt je Element die
 * eigene Regel; passt das Element nicht, wird nichts nachgerechnet und der Code
 * erscheint unter {@link L16_NICHT_GEPRUEFT}. Zwei Katalogfelder führt die
 * Feldtabelle der Version 28 nur noch
 * als Reserve: das Sterbedatum (Katalog 98 = `RESE_99`, 8 Stellen numerisch)
 * und die Aushilfskräfte (Katalog 139/140 = `RESE_140`/`RESE_141`). Deren
 * Regeln greifen nur, wenn dort etwas steht.
 *
 * **Prüfziffern.**
 * - Versicherungsnummer (`F2001`, `KA20`): Anfragebeantwortung 4690/AB
 *   XXIII. GP des Bundesministers für Gesundheit, Familie und Jugend vom
 *   01.09.2008 (Stellungnahme des Hauptverbands): „Jede Stelle der Laufnummer
 *   und des Geburtsdatums wird mit einem Faktor multipliziert", Faktoren 3, 7,
 *   9 und 5, 8, 4, 2, 1, 6; „Die Prüfziffer P ist der Divisionsrest aus der
 *   Summe der Produkte geteilt durch die Zahl 11. Ergibt sich ein
 *   Divisionsrest von 10, so wird die nächsthöhere Laufnummer verwendet." Ein
 *   Rest von 10 ist also nie gültig.
 * - Steuernummer (`F9991`): STUZZA, „Finanzamtszahlung in MBS", Version
 *   7.0.07 vom 12.12.2016, Seite 8 — die Ziffern an den Stellen 2, 4, 6 und 8
 *   verdoppeln, deren Ziffernsummen und die Ziffern an den Stellen 1, 3, 5
 *   und 7 addieren, auf die nächste Dekade ergänzen.
 *
 * **Aliquotierung.** Stand 12/2026 schreibt aus, wie „auf Monate aliquotiert"
 * wird: „X / 12 * (#16 - #15 + 1)", also der Jahresbetrag durch 12 mal die
 * Kalendermonate von Beginn bis Ende, angebrochene voll (`F4802`, `F5205`,
 * `F5402`, `F7402`, `F9121` und `F8202` bei 5.434 €; die Grenze von 3.868 € in
 * `F8202` aliquotiert der Katalog nicht). `F7006` aliquotiert „auf Tage", ohne
 * den Nenner zu nennen: Dort wird nur geprüft, was unter jeder naheliegenden
 * Lesart gilt (Tage durch 360 bis Tage ohne Endtag durch 366), ebenso bei
 * `F7010`, dessen „Anzahl der Tage" Beginn und Ende ein- oder ausschließen
 * kann. Ein Befund heißt dort: Die Regel schlägt an, wie immer ELDA zählt.
 *
 * **Bezugsdatum.** Regeln, die vom „laufenden Jahr", vom „aktuellen Jahr",
 * vom „Datum ELDA Eingang" oder vom „aktuellen Datum" sprechen (`F1702`,
 * `F1705`, `F1706`, `F9680`, `F9690`), rechnen mit dem Tag aus
 * {@link LohnzettelPruefOptionen.heute}, ohne ihn mit dem Übermittlungsdatum
 * DTUE. `F1703` nennt das Übermittlungsdatum selbst („#8 + 2 Monate"; ein Tag,
 * den der Monat nicht hat, wird sein letzter).
 *
 * **Anwendbarkeit.** Angewendet wird je Code die Zeile des Katalogs, deren
 * Spanne „Von"/„Bis" das Erklärungsjahr enthält und deren Spanne
 * „Aktiv"/„Inaktiv" den Prüftag. Erklärungsjahr ist das Jahr des
 * Informationssatzes (JAHR; jedes JALZ muss ihm gleichen, `F1704`), fehlt es,
 * das JALZ. Prüftag ist der Tag aus {@link LohnzettelPruefOptionen.heute},
 * sonst das Übermittlungsdatum DTUE des Lohnzettels; ist auch das kein Datum,
 * gilt je Element die zuletzt in Kraft gesetzte der Zeilen, die der Katalog
 * nicht außer Kraft setzt. Jede Zeile gilt nur für die Lohnzettelarten ihrer Spalte
 * „Art". Zeilen mit `N` in der Spalte „Unterbrechung" entfallen, wenn ANME =
 * `J`; ist die Zelle leer, gilt die Zeile immer. Bei unzulässiger
 * Lohnzettelart meldet die Prüfung nur `F1100`; welche Regeln dann
 * anzuwenden wären, ist offen.
 *
 * **Fassungen einer Bedingung.** Ändert der Katalog für einen Code die
 * Bedingung, steht die neue Zeile mit eigenem „Aktiv". Die Regel dazu hat den
 * Schlüssel `Code@Aktiv` (`F5804@2027-01-01`); ohne eigene Regel gilt die des
 * Codes. Beim Wechsel auf einen neuen Stand ist deshalb jede Zeile neu zu
 * lesen, deren „Aktiv" nach dem bisherigen Stand liegt.
 *
 * **Version und Jahr.** Version 28 und 29 haben für Erklärungsjahre bis 2026
 * dieselben Felder (die fünf neuen Felder der Version 29 bleiben dann leer,
 * `lohnzettel.ts`), geprüft wird beide gleich. Nachgerechnet werden die
 * Erklärungsjahre 2024 bis 2026; wo der Katalog je Jahr andere Grenzen oder
 * Summen führt (`F3805`, `F4603`, `F5205`, `F5804`, `F6201`, `F9192` und das
 * Rechenblatt zu `F7002`/`F7003`), rechnet die Regel mit denen des Jahres.
 * Erklärungsjahre ab 2027 rechnet das Paket noch nicht nach: Dort ändert der
 * Katalog Bedingungen (`F6201` mit dem Aktivitätsfreibetrag, `KA62` mit 25 %,
 * 75 % und variablem Familienbonus Plus), die keine Regel hier kennt; die
 * Prüfung verweigert sie wie Jahre vor 2024, statt die falschen anzuwenden.
 */

/** Ein Befund mit dem Code, den ELDA dafür zurückmelden würde. */
export interface LohnzettelBefund {
  /** Fehlercode laut Katalog, z. B. `'F7004'`; im Kinderblock `KA…` für Kind 1, `KB…` für Kind 2 usw. */
  code: string;
  /** Nummer des Lohnzettels in der Übermittlung, ab 1. */
  lohnzettel: number;
  /** Fehlerstatus laut Katalog, ungedeutet (`N`, `P`, `G` …). */
  status: string;
  /** Fehlerindikation laut Katalog, ungedeutet. */
  indikation: string;
  /** Fehlertext laut Blatt `Fehlertexte`. */
  meldung: string;
}

/** Lesezugriff auf einen Lohnzettel. Beträge in Cent, mit Vorzeichen. */
interface Kontext {
  w: Readonly<Record<string, string | undefined>>;
  info: Readonly<Record<string, string | undefined>>;
  version: Lohnzettelversion;
  artl: number;
  /** Erklärungsjahr der Prüfung (siehe Modulkopf), `NaN`, wenn es keines gibt. */
  jahr: number;
  /** Tag des Einlangens bei ELDA als JJJJMMTT, falls der Aufrufer ihn nennt. */
  heute?: string;
  /** Prüftag als `JJJJ-MM-TT` (aus `heute`, sonst DTUE), falls es einen gibt. */
  tag?: string;
}

/** Wert des Erklärungsjahrs 2024, 2025 oder 2026; ohne Erklärungsjahr der von 2026. */
function jeJahr<T>(k: Kontext, werte: Readonly<{ 2024: T; 2025: T; 2026: T }>): T {
  return k.jahr === 2024 ? werte[2024] : k.jahr === 2025 ? werte[2025] : werte[2026];
}

/** Datumsfelder TTMM: „bei einstellig übermittelten Tages-, Monatsangaben wird blank durch "0" ersetzt". */
const TTMM_FELDER = new Set(['BELZ', 'ENLZ']);

function s(k: Kontext, name: string): string {
  const roh = k.w[name] ?? '';
  if (TTMM_FELDER.has(name) && /^[\d ]{4}$/.test(roh) && roh.trim() !== '') return roh.replace(/ /g, '0');
  return roh.trim();
}

/** Ganzzahl eines numerischen Feldes; leer = 0. */
function n(k: Kontext, name: string): number {
  const wert = s(k, name);
  return wert === '' ? 0 : Number.parseInt(wert, 10);
}

/** Betrag in Cent samt Vorzeichen. */
function b(k: Kontext, name: string): number {
  const betrag = n(k, name);
  const regel = VORZEICHEN_L1[k.version][name];
  return regel !== undefined && s(k, regel.vorzeichen) === '-' ? -betrag : betrag;
}

function ja(k: Kontext, name: string): boolean {
  return s(k, name) === 'J';
}

/** Euro in Cent — die Grenzen des Katalogs stehen in Euro. */
function euro(betrag: number): number {
  return Math.round(betrag * 100);
}

/** TTMM + Jahr als Datum, oder `undefined` bei ungültigem Kalendertag. */
function datum(ttmm: string, jahr: number): Date | undefined {
  if (!/^\d{4}$/.test(ttmm)) return undefined;
  const tag = Number(ttmm.slice(0, 2));
  const monat = Number(ttmm.slice(2, 4));
  const d = new Date(Date.UTC(jahr, monat - 1, tag));
  return d.getUTCFullYear() === jahr && d.getUTCMonth() === monat - 1 && d.getUTCDate() === tag
    ? d
    : undefined;
}

/**
 * „Prüfung auf gültigen Kalendertag" für ein Feld TTMM: Tag 1 bis 31 und, bei
 * gültigem Monat, ein Tag dieses Monats im Jahr JALZ (ohne lesbares JALZ im
 * Erklärungsjahr, ohne beides in einem Schaltjahr). Den Monat prüft `F1501`/`F1601`.
 */
function kalendertagFalsch(k: Kontext, name: string): boolean {
  const wert = s(k, name);
  const tag = /^\d{2}/.test(wert) ? Number(wert.slice(0, 2)) : Number.NaN;
  if (!(tag >= 1 && tag <= 31)) return true;
  const monat = /^\d{4}$/.test(wert) ? Number(wert.slice(2, 4)) : Number.NaN;
  if (!(monat >= 1 && monat <= 12)) return false;
  const jahr = vierstellig(s(k, 'JALZ')) ?? (Number.isFinite(k.jahr) ? k.jahr : 2024);
  return datum(wert, jahr) === undefined;
}

/**
 * „laufendes Jahr", „aktuelles Jahr", „Datum ELDA Eingang": der Tag aus
 * `heute`, ohne ihn das Übermittlungsdatum DTUE.
 */
function bezugstag(k: Kontext): Date | undefined {
  return datumJjjjmmtt(k.heute ?? s(k, 'DTUE'));
}

/** Datum plus Monate; ein Tag, den der Zielmonat nicht hat, wird sein letzter. */
function plusMonate(d: Date, monate: number): Date {
  const erster = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + monate, 1));
  const letzter = new Date(Date.UTC(erster.getUTCFullYear(), erster.getUTCMonth() + 1, 0)).getUTCDate();
  return new Date(Date.UTC(erster.getUTCFullYear(), erster.getUTCMonth(), Math.min(d.getUTCDate(), letzter)));
}

/** JJJJMMTT als Datum. */
function datumJjjjmmtt(wert: string): Date | undefined {
  if (!/^\d{8}$/.test(wert)) return undefined;
  return datum(wert.slice(6, 8) + wert.slice(4, 6), Number(wert.slice(0, 4)));
}

/** TTMMJJJJ als Datum. */
function datumTtmmjjjj(wert: string): Date | undefined {
  if (!/^\d{8}$/.test(wert)) return undefined;
  return datum(wert.slice(0, 4), Number(wert.slice(4, 8)));
}

/** Kalendertage des Lohnzahlungszeitraums, Beginn und Ende eingeschlossen. */
function tage(k: Kontext): number | undefined {
  const jahr = n(k, 'JALZ');
  const von = datum(s(k, 'BELZ'), jahr);
  const bis = datum(s(k, 'ENLZ'), jahr);
  if (von === undefined || bis === undefined || bis < von) return undefined;
  return Math.round((bis.getTime() - von.getTime()) / 86_400_000) + 1;
}

/** Zulässige Lohnzettelarten laut `F1100`. */
const LOHNZETTELARTEN = new Set([1, 2, 3, 4, 5, 6, 7, 8, 9, 11, 12, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24]);

/** Finanzamtsnummern laut `F9901`. */
const FINANZAMT = new Set(
  '03,04,05,06,07,08,09,11,12,15,16,18,22,23,29,33,38,41,46,51,52,53,54,57,59,61,65,67,68,69,71,72,81,82,83,84,90,91,93,97,98'.split(
    ',',
  ),
);

/** Eingaben der Rechenblätter `7002u3 <Jahr>`, in Euro wie im Blatt. */
export interface RechenblattEingaben {
  kz220: number;
  kz225: number;
  kz245: number;
  freibetrag105: number;
  freibetrag35: number;
  sozialeStellung: number;
  tage: number;
  avabOderAeab: boolean;
  kinder: number;
  erhoehterPab: boolean;
  pendlerpauschale: number;
  fabo: number;
}

/** Was die Rechenblätter je Jahr unterscheidet (Euro, wie im Blatt). */
interface RechenblattWerte {
  /** „WENN BMGsB > …": bis dahin keine Steuer auf sonstige Bezüge. */
  freigrenze: number;
  /** „(BMGsB - …) * 0,3": Einschleifen über der Freigrenze. */
  abzug30: number;
  /** Tarifstufen: Obergrenze, Steuersatz, Steuer an der Untergrenze. */
  stufen: readonly (readonly [number, number, number])[];
  /** Alleinverdiener- oder Alleinerzieherabsetzbetrag: ein Kind, zwei Kinder, je weiteres. */
  avab: readonly [number, number, number];
  /** Verkehrsabsetzbetrag mit Pendlerpauschale: erhöht bis, erhöhter Betrag, normal ab, normaler Betrag. */
  vab: readonly [number, number, number, number];
  /** Pensionistenabsetzbetrag: voll bis unter, Betrag, Einschleifen bis. */
  pab: readonly [number, number, number];
  /** Erhöhter Pensionistenabsetzbetrag: voll bis unter, Betrag, Einschleifen bis. */
  epab: readonly [number, number, number];
}

/** Die Zahlen der Blätter `7002u3 2024`, `7002u3 2025` und `7002u3 2026` (Stand 12/2026). */
const RECHENBLATT: Readonly<Record<2024 | 2025 | 2026, RechenblattWerte>> = {
  2024: {
    freigrenze: 2447,
    abzug30: 2330,
    stufen: [
      [12816, 0, 0],
      [20818, 0.2, 0],
      [34513, 0.3, 1600.4],
      [66612, 0.4, 5708.9],
      [99266, 0.48, 18548.5],
      [1000000, 0.5, 34222.42],
      [Infinity, 0.55, 484589.42],
    ],
    avab: [572, 774, 255],
    vab: [14106, 798, 15030, 463],
    pab: [20233, 954, 29482],
    epab: [23043, 1405, 29482],
  },
  2025: {
    freigrenze: 2570,
    abzug30: 2447,
    stufen: [
      [13308, 0, 0],
      [21617, 0.2, 0],
      [35836, 0.3, 1661.8],
      [69166, 0.4, 5927.5],
      [103072, 0.48, 19259.5],
      [1000000, 0.5, 35534.38],
      [Infinity, 0.55, 483998.38],
    ],
    avab: [601, 813, 268],
    vab: [14812, 838, 15782, 487],
    pab: [21245, 1002, 30957],
    epab: [24196, 1476, 30957],
  },
  2026: {
    freigrenze: 2615,
    abzug30: 2490,
    stufen: [
      [13539, 0, 0],
      [21992, 0.2, 0],
      [36458, 0.3, 1690.6],
      [70365, 0.4, 6030.4],
      [104859, 0.48, 19593.2],
      [1000000, 0.5, 36150.32],
      [Infinity, 0.55, 483720.82],
    ],
    avab: [612, 828, 273],
    vab: [15069, 853, 16056, 496],
    pab: [21614, 1020, 31494],
    epab: [24616, 1502, 31494],
  },
};

/** Abzug des (erhöhten) Pensionistenabsetzbetrags: voll, dann eingeschliffen bis null. */
function pensionistenabsetzbetrag(
  summeA: number,
  [vollBis, betrag, bis]: readonly [number, number, number],
): number {
  if (summeA < vollBis) return betrag;
  if (summeA < bis) return ((bis - summeA) * betrag) / (bis - vollBis);
  return 0;
}

/**
 * Rechenblatt `7002u3 <Jahr>` (2024 bis 2026): die „Jahressteuer nach Tarif"
 * (SUMME I), gegen die KZ 260 geprüft wird. Beträge in Euro, wie im Blatt.
 *
 * Bis zur Freigrenze ist die Steuer auf sonstige Bezüge 0: Die Zeilen des
 * Blatts ergeben dann 0, und das Blatt 2024 rechnet genau so ein Beispiel vor
 * („Die Steuer auf Sonstige Bezüge muss immer mitgerechnet werden").
 *
 * @returns SUMME I, oder `undefined` für ein Jahr ohne Rechenblatt im Paket.
 */
export function jahressteuerNachRechenblatt(jahr: number, e: RechenblattEingaben): number | undefined {
  const w = jahr === 2024 || jahr === 2025 || jahr === 2026 ? RECHENBLATT[jahr] : undefined;
  if (w === undefined) return undefined;
  const bmg = e.kz220 - e.kz225;
  let steuerSonstige = 0;
  let ueberhang = 0;
  if (bmg > 83333) {
    steuerSonstige = 20129.3475;
    ueberhang = bmg - 83333;
  } else if (bmg > 50000) {
    steuerSonstige = (bmg - 50000) * 0.3575 + 8212.8;
  } else if (bmg > 25000) {
    steuerSonstige = (bmg - 25000) * 0.27 + 1462.8;
  } else if (bmg > w.freigrenze) {
    steuerSonstige = Math.min((bmg - 620) * 0.06, (bmg - w.abzug30) * 0.3);
  }

  const faktor = e.tage / 365;
  const summeA = (e.kz245 + ueberhang - e.freibetrag105 - e.freibetrag35) / faktor;
  const summeB = e.sozialeStellung < 6 ? summeA - 132 : summeA;

  let summeH = 0;
  let untergrenze = 0;
  for (const [bis, satz, sockel] of w.stufen) {
    if (summeB <= bis) {
      summeH = (summeB - untergrenze) * satz + sockel;
      break;
    }
    untergrenze = bis;
  }

  // „SUMME H - FABO Plus Betrag darf nicht negativ sein"
  let steuer = Math.max(0, summeH - e.fabo);

  if (e.avabOderAeab) {
    const [einKind, zweiKinder, jeWeiteres] = w.avab;
    if (e.kinder === 1) steuer -= einKind;
    else if (e.kinder === 2) steuer -= zweiKinder;
    else if (e.kinder > 2) steuer -= zweiKinder + jeWeiteres * (e.kinder - 2);
  }

  if (e.sozialeStellung < 6) {
    const [erhoehtBis, erhoeht, normalAb, normal] = w.vab;
    if (e.pendlerpauschale > 0) {
      if (summeA <= erhoehtBis) steuer -= erhoeht;
      else if (summeA >= normalAb) steuer -= normal;
      else steuer -= ((normalAb - summeA) * (erhoeht - normal)) / (normalAb - erhoehtBis) + normal;
    } else {
      steuer -= normal;
    }
  } else {
    steuer -= pensionistenabsetzbetrag(summeA, e.erhoehterPab ? w.epab : w.pab);
  }

  // „nicht kleiner 0 und aliquot (außer Steuer sonstige Bezüge)"
  return Math.max(0, steuer) * faktor + steuerSonstige;
}

/** {@link jahressteuerNachRechenblatt} für 2026 (Blatt `7002u3 2026`). */
export function jahressteuerNachRechenblatt2026(e: RechenblattEingaben): number {
  return jahressteuerNachRechenblatt(2026, e)!;
}

/** Ergebnis des Rechenblatts für einen Lohnzettel: ob `F7002` oder `F7003` anschlägt. */
function rechenblatt(k: Kontext): { f7002: boolean; f7003: boolean } | undefined {
  const dauer = tage(k);
  if (dauer === undefined) return undefined;
  const summeI = jahressteuerNachRechenblatt(k.jahr, {
    kz220: b(k, 'B220') / 100,
    kz225: b(k, 'B225') / 100,
    kz245: b(k, 'B245') / 100,
    freibetrag105: b(k, 'BFB1') / 100,
    freibetrag35: b(k, 'BFB3') / 100,
    sozialeStellung: n(k, 'SOZS'),
    tage: dauer,
    avabOderAeab: ja(k, 'AVAB') || ja(k, 'AEAB'),
    kinder: n(k, 'ANZK'),
    erhoehterPab: ja(k, 'EPAB'),
    pendlerpauschale: b(k, 'BPEN') / 100,
    fabo: b(k, 'FABO') / 100,
  });
  if (summeI === undefined) return undefined;
  const summeF = summeI * 0.1 < 730 ? -730 : summeI * -0.1;
  const summeG = summeI * 0.25 < 730 ? 730 : summeI * 0.25;
  const differenz = b(k, 'B260') / 100 - summeI;
  return { f7002: differenz < summeF, f7003: differenz > summeG };
}

/** Leer oder ein Monat 0 bis 12 („ganze Zahl von 00 bis 12"). */
function monatOderLeer(wert: string): boolean {
  return wert === '' || (/^\d{1,2}$/.test(wert) && Number(wert) <= 12);
}

/** Leer oder nur Ziffern („unzulässiger Wert" bei numerischen Feldern). */
function numerisch(k: Kontext, name: string): boolean {
  return /^\d*$/.test(s(k, name));
}

/** Vorzeichenfeld: leer („bei 'blank' wird "+" angenommen") oder eines der erlaubten Zeichen. */
function vorzeichenFalsch(k: Kontext, name: string, erlaubt: readonly string[]): boolean {
  const v = s(k, name);
  return v !== '' && !erlaubt.includes(v);
}

/** Leer oder nur Nullen — so behandelt der Katalog unbelegte numerische Felder. */
function leer(wert: string): boolean {
  return /^0*$/.test(wert);
}

export { vsnrPruefzifferGueltig, steuernummerPruefzifferGueltig } from './pruefziffer';

/** TTMMJJ mit zweistelligem Jahr: ein gültiger Kalendertag im 20. oder 21. Jahrhundert. */
function kalendertagTtmmjj(wert: string): boolean {
  if (!/^\d{6}$/.test(wert)) return false;
  const jj = Number(wert.slice(4, 6));
  return datum(wert.slice(0, 4), 1900 + jj) !== undefined || datum(wert.slice(0, 4), 2000 + jj) !== undefined;
}

/**
 * `F2000`/`F3300`: Geburtsdatum der Versicherungsnummer. Mit einer Laufnummer
 * über 1000 sind neben einem Kalendertag die fiktiven Monate 13 bis 16 zulässig
 * („TT13JJJJ, TT14JJJJ, TT15JJJJ, TT16JJJJ" — der Katalog schreibt das Jahr
 * vierstellig, das Feld hat sechs Stellen), sonst nur ein Kalendertag.
 */
function geburtsdatumUngueltig(laufnummer: number, ttmmjj: string): boolean {
  if (kalendertagTtmmjj(ttmmjj)) return false;
  if (laufnummer <= 1000 || !/^\d{6}$/.test(ttmmjj)) return true;
  const tag = Number(ttmmjj.slice(0, 2));
  const monat = Number(ttmmjj.slice(2, 4));
  return !(monat >= 13 && monat <= 16 && tag >= 1 && tag <= 31);
}

/** Liegt jedes Zeichen im Vorrat der Feldklasse (Zeichensatz-Dokument)? */
function imVorrat(text: string, klasse: Feldklasse): boolean {
  try {
    pruefeVorrat(text, klasse, '');
    return true;
  } catch {
    return false;
  }
}

/** HHMMSS als gültige Uhrzeit. */
function uhrzeit(wert: string): boolean {
  if (!/^\d{6}$/.test(wert)) return false;
  return Number(wert.slice(0, 2)) <= 23 && Number(wert.slice(2, 4)) <= 59 && Number(wert.slice(4, 6)) <= 59;
}

/**
 * „X / 12 * (#16 - #15 + 1)" (Stand 12/2026): der Anteil des Jahres nach
 * Kalendermonaten von Beginn bis Ende, angebrochene voll.
 */
function monatsanteil(k: Kontext): number | undefined {
  const jahr = n(k, 'JALZ');
  const von = datum(s(k, 'BELZ'), jahr);
  const bis = datum(s(k, 'ENLZ'), jahr);
  if (von === undefined || bis === undefined || bis < von) return undefined;
  return (bis.getUTCMonth() - von.getUTCMonth() + 1) / 12;
}

/** Jahresbetrag in Euro „auf Monate aliquotiert", in Cent. */
function aliquot(k: Kontext, jahresbetrag: number): number | undefined {
  const a = monatsanteil(k);
  return a === undefined ? undefined : euro(jahresbetrag) * a;
}

/**
 * „aliquotiert auf Tage" (`F7006`): kleinster und größter Anteil des Jahres
 * nach den naheliegenden Lesarten (Tage ohne Endtag durch 366 bis Tage durch 360).
 */
function tagesanteil(k: Kontext): { min: number; max: number } | undefined {
  const dauer = tage(k);
  return dauer === undefined ? undefined : { min: (dauer - 1) / 366, max: dauer / 360 };
}

/** Felder 38 bis 70 des Katalogs (Kennzahlen bis KZ 260), die `F3602` beim Storno durch Nullen verlangt. */
const STORNO_BETRAEGE = [
  'B215',
  'B220',
  'BIEB',
  'B225',
  'B226',
  'B230',
  'RESE_52',
  'BAUS',
  'BPEN',
  'BEFB',
  'BSTF',
  'BSSB',
  'B243',
  'B245',
  'BIEL',
  'BABL',
  'B260',
];

/**
 * Vorzeichenregeln des Katalogs: Code, Vorzeichenfeld und die zulässigen
 * Zeichen laut Bedingung („ungleich "+"" bzw. „ungleich "+" oder "-""). Leer
 * gilt immer als „+". Steht ein Code an mehreren Elementen, trägt der
 * Schlüssel das Element (`F6700/V260`); gemeldet wird der Code davor.
 */
export const VORZEICHEN_KATALOG: Readonly<Record<string, readonly [string, readonly string[]]>> = {
  F3500: ['V210', ['+']],
  F3700: ['V215', ['+', '-']],
  F3900: ['V220', ['+', '-']],
  F4100: ['VIEB', ['+']],
  F4300: ['V225', ['+']],
  F4500: ['V226', ['+', '-']],
  // Der Katalog lässt „-" zu, die Feldtabelle der Version 28 nur „+"; es gilt der Katalog.
  F4700: ['V230', ['+', '-']],
  F5100: ['VAUS', ['+', '-']],
  F5300: ['VPEN', ['+', '-']],
  F5500: ['VEFB', ['+', '-']],
  F5700: ['VSTF', ['+', '-']],
  F5900: ['VSSB', ['+', '-']],
  F6100: ['V243', ['+', '-']],
  F6300: ['V245', ['+', '-']],
  F6500: ['VIEL', ['+', '-']],
  F6700: ['VABL', ['+', '-']],
  // Stand 12/2026 führt die Zeile als `6700`; berichtigt auf `F6900` (siehe `pruefkatalog-l16.ts`).
  F6900: ['V260', ['+', '-']],
  F7100: ['VSOB', ['+', '-']],
  F7300: ['VFB1', ['+', '-']],
  F7700: ['VFB2', ['+', '-']],
  F7900: ['VAUF', ['+', '-']],
  F8100: ['VFB3', ['+', '-']],
  F8300: ['VNEB', ['+', '-']],
  F8700: ['VPFG', ['+', '-']],
  F8900: ['VSFB', ['+', '-']],
  F1124: ['VAPK', ['+', '-']],
  F9060: ['VENT', ['+', '-']],
  F9080: ['VPRE', ['+', '-']],
  F9110: ['VPEND', ['+', '-']],
  F9170: ['VWBKB', ['+', '-']],
  F9180: ['RESE_140', ['+', '-']],
  // Vorzeichen zum Landarbeiterfreibetrag (KZ 240), im DM-Org ein Reservefeld.
  F4900: ['RESE_51', ['+', '-']],
  F9220: ['VFABO', ['+', '-']],
  F9420: ['VHOPA', ['+', '-']],
  F9440: ['VKOUN', ['+', '-']],
  F9460: ['VMAGB', ['+', '-']],
  F9540: ['VTEPR', ['+', '-']],
  F9560: ['VMAPR', ['+']],
  F9620: ['VFSVB', ['+']],
  F9640: ['VKAKL', ['+']],
  F9660: ['VZUKB', ['+']],
};

/**
 * Wertregeln des Katalogs für numerische Felder („unzulässiger Wert" bzw.
 * „ungleich ('blank' oder numerisch)"): Code und Feld.
 */
export const NUMERISCH_KATALOG: Readonly<Record<string, string>> = {
  F3600: 'B210',
  F3800: 'B215',
  F4000: 'B220',
  F4200: 'BIEB',
  F4403: 'B225',
  F4602: 'B226',
  F4801: 'B230',
  F5200: 'BAUS',
  F5400: 'BPEN',
  F5600: 'BEFB',
  F5800: 'BSTF',
  F6000: 'BSSB',
  F6200: 'B243',
  F6400: 'B245',
  F6600: 'BIEL',
  F6800: 'BABL',
  F7000: 'B260',
  F7200: 'BSOB',
  F7400: 'BFB1',
  F7800: 'BFB2',
  F8000: 'BAUF',
  F8200: 'BFB3',
  F8400: 'BNEB',
  F8800: 'BPFG',
  F9000: 'BSFB',
  F9043: 'ANZK',
  F1125: 'BAPK',
  F9070: 'ENTW',
  F9091: 'PREI',
  F9120: 'BPEND',
  F9171: 'WBKB',
  F9430: 'HOPA',
  F9450: 'KOUN',
  F9470: 'MAGB',
  F9550: 'TEPR',
  F9570: 'MAPR',
  F9580: 'STUM',
  F9590: 'STUMJ',
  F9621: 'FSVB',
  F9650: 'KAKL',
  F9670: 'ZUKB',
  F9700: 'AKZKB',
  // Neue Felder ab 2026 („Unzulässiger Wert in …"), geprüft ab 01.01.2027.
  N200: 'BSBKFZ',
  N201: 'BSBWR',
  N202: 'BSBSB',
  N203: 'SB681',
  N204: 'SB682',
  N205: 'BZUKG',
  N206: 'MAKBG',
  N207: 'MABST',
  N208: 'ZUCSG',
  N209: 'GUTSC',
  N210: 'MARAB',
  N211: 'AKKFZ',
  N212: 'KEAKFZ',
  N213: 'AGLAG',
  // Felder der Version 29, Erklärungsjahre ab 2027.
  N214: 'AKFB',
  N215: 'AKFH',
  N216: 'AKFK',
};

/** Zulässige Werte der Art der Übermittlung (`F0700`). */
const ARTEN_DER_UEBERMITTLUNG = ['', 'A', 'B', 'C', 'D', 'H', 'O', 'R', 'F'];

/**
 * `F1200` „ungültiger FC im LZ-Verfahren": Das Feld `FEHL` trägt „max. 5
 * Fehlermeldungen zu je 4 Stellen" (E.14). Gelesen wird: Jede belegte
 * Vierergruppe ist die Ziffernfolge eines `F`-Codes des Katalogs oder ein
 * Kinder-Code (`K` + Block + zwei Ziffern). In der Mitteilung liefert ELDA
 * `F6201` dagegen mit dem Erklärungsjahr (`6201_2026`, SIT KW51), was in
 * vier Stellen nicht passt; siehe `l16Regel`. Beim Senden ist das Feld
 * ohnehin leer.
 */
function fehlermeldungUngueltig(k: Kontext): boolean {
  const roh = (k.w.FEHL ?? '').padEnd(20, ' ');
  for (let i = 0; i < 20; i += 4) {
    const gruppe = roh.slice(i, i + 4).trim();
    if (gruppe === '') continue;
    const kind = /^K[A-O](\d\d)$/.exec(gruppe);
    if (kind && L16_PRUEFKATALOG.has(`KA${kind[1]}`)) continue;
    if (/^\d{4}$/.test(gruppe) && L16_PRUEFKATALOG.has(`F${gruppe}`)) continue;
    return true;
  }
  return false;
}

/** „ungleich 'blank' oder 0" bei Betragsfeldern. */
function belegt(k: Kontext, name: string): boolean {
  return b(k, name) !== 0;
}

/** Bedingungen der Regeln — wörtlich nach der Spalte „Fehler wenn". */
const REGELN: Readonly<Record<string, (k: Kontext) => boolean>> = {
  // Referenznummer: „'blank'"
  F1000: (k) => s(k, 'REFN') === '',
  // „Feld 99 ^=09 und Feld 100 ^= 5314563" — Finanzamt und Steuernummer, wörtlich mit „und"
  F1101: (k) => {
    const stnr = s(k, 'STNRA').padStart(9, '0');
    return stnr.slice(0, 2) !== '09' && stnr.slice(2) !== '5314563';
  },
  F1500: (k) => kalendertagFalsch(k, 'BELZ'),
  F1501: (k) => {
    const m = Number(s(k, 'BELZ').slice(2, 4));
    return !(m >= 1 && m <= 12);
  },
  F1600: (k) => kalendertagFalsch(k, 'ENLZ'),
  F1601: (k) => {
    const m = Number(s(k, 'ENLZ').slice(2, 4));
    return !(m >= 1 && m <= 12);
  },
  // `F1603` („Feld 15 <= Feld 16") führt Stand 12/2026 nicht mehr.
  // „#17 "Prüfung auf gültiges Jahr" = false oder < 2002": vier Ziffern.
  F1700: (k) => vierstellig(s(k, 'JALZ')) === undefined || n(k, 'JALZ') < 2002,
  F1702: (k) => {
    const bezug = bezugstag(k);
    return bezug !== undefined && n(k, 'JALZ') > bezug.getUTCFullYear();
  },
  // „Datum (Feld 16 u. Feld 17) > Datum (Feld 8) + 2 Monate (Toleranz)"
  F1703: (k) => {
    const dtue = datumJjjjmmtt(s(k, 'DTUE'));
    const ende = datum(s(k, 'ENLZ'), n(k, 'JALZ'));
    if (dtue === undefined || ende === undefined) return false;
    return ende > plusMonate(dtue, 2);
  },
  F1704: (k) => s(k, 'JALZ') !== (k.info.JAHR ?? '').trim(),
  // „Wenn Feld 17 < Vorjahr - 10"
  F1705: (k) => {
    const bezug = bezugstag(k);
    return bezug !== undefined && n(k, 'JALZ') < bezug.getUTCFullYear() - 1 - 10;
  },
  // „(Feld 17 < laufendes Jahr) und (aktuelles Datum bei ELDA Eingang > 30.04.) und (Korrekturinidkator ungleich "A")"
  F1706: (k) => {
    const bezug = bezugstag(k);
    if (bezug === undefined) return false;
    const jahr = bezug.getUTCFullYear();
    return n(k, 'JALZ') < jahr && bezug > new Date(Date.UTC(jahr, 3, 30)) && s(k, 'KORR') !== 'A';
  },
  F1800: (k) => !/^[0-8]$/.test(s(k, 'SOZS')),
  F1803: (k) => !/^[0-5]$/.test(s(k, 'SOZS')),
  F1900: (k) => {
    const lfnr = n(k, 'AVLN');
    return lfnr !== 0 && lfnr < 1000;
  },
  F2700: (k) => !['', 'J', 'N'].includes(s(k, 'GESW')),
  F2800: (k) => !['', 'J', 'N'].includes(s(k, 'GESM')),
  F2891: (k) => !['', 'J', 'N'].includes(s(k, 'GESD')),
  F2801: (k) => ['GESW', 'GESM', 'GESD'].filter((f) => ja(k, f)).length !== 1,
  F2900: (k) => !['', 'J', 'N'].includes(s(k, 'VOLL')),
  F3000: (k) => !['', 'J', 'N'].includes(s(k, 'TEIL')),
  F3001: (k) => ja(k, 'VOLL') === ja(k, 'TEIL'),
  F3100: (k) => !['', 'J', 'N'].includes(s(k, 'AVAB')),
  // „‘J’ und Feld 33 gleich ‘blank’" — Feld 33 ist PGBD
  // „(#31 = "J" und #33 = blank) oder (#31 = "N" und #33 != blank)" – den zweiten Teil gibt es
  // seit Stand 12/2026. #33 ist das Geburtsdatum des Partners (PGBD), #32 die Laufnummer.
  F3101: (k) => (ja(k, 'AVAB') && n(k, 'PGBD') === 0) || (s(k, 'AVAB') === 'N' && n(k, 'PGBD') !== 0),
  F3102: (k) => ja(k, 'AVAB') && n(k, 'ANZK') < 1,
  F3400: (k) => !['', 'J', 'N'].includes(s(k, 'AEAB')),
  F3401: (k) => ja(k, 'AEAB') && n(k, 'ANZK') < 1,
  // „Feld 36 'blank' oder 0 und Feld 64 und Feld 70 ungleich 'blank' oder 0"
  F3601: (k) => !belegt(k, 'B210') && belegt(k, 'B245') && belegt(k, 'B260'),
  F3603: (k) => b(k, 'B210') < b(k, 'BSBKFZ') + b(k, 'BSBWR') + b(k, 'BSBSB'),
  F3801: (k) => belegt(k, 'B215'),
  F3803: (k) => [6, 7, 8].includes(n(k, 'SOZS')) && belegt(k, 'B215'),
  F3804: (k) => b(k, 'B215') > 0,
  // Grenze je Erklärungsjahr: 9.600 € für 2024 und 2025, 9.300 € für 2026.
  F3805: (k) => b(k, 'B215') > euro(jeJahr(k, { 2024: 9600, 2025: 9600, 2026: 9300 })),
  F3806: (k) => b(k, 'B215') !== b(k, 'SB681') + b(k, 'SB682'),
  // „Betrag ist nicht 14,29 % der KZ 210 (Toleranz +/- € 10)"
  F4004: (k) => Math.abs(b(k, 'B220') - b(k, 'B210') * 0.1429) > euro(10),
  // „Feld 16 = '3112' und Feld 40 > (Feld 36 - Feld 40 - Feld 58 - Feld 72)/6 (Toleranz +€ 100,-)"
  F9330: (k) =>
    s(k, 'ENLZ') === '3112' &&
    b(k, 'B220') > (b(k, 'B210') - b(k, 'B220') - b(k, 'BSTF') - b(k, 'BSOB')) / 6 + euro(100),
  F4201: (k) => belegt(k, 'BIEB'),
  F4202: (k) => b(k, 'BIEB') < b(k, 'B225') + b(k, 'B226'),
  // Regeln zu Feld 44 (KZ 225) — laut Fehlertext setzen sie eine belegte KZ 225 voraus
  // („KZ 225 vorhanden und …").
  F4405: (k) => belegt(k, 'B225') && !belegt(k, 'BIEB'),
  F4402: (k) => belegt(k, 'B225'),
  F4600: (k) => belegt(k, 'B226') && !belegt(k, 'BIEB'),
  // Stand 12/2026: bis 2024 „#58 = (blank oder 0)", ab 2025 auch #158; die Mitarbeitergewinnbeteiligung
  // (#152) nennt der Katalog nicht mehr (Version 09: „Feld 58 und Feld 152 und Feld 158").
  F4603: (k) => belegt(k, 'B226') && !belegt(k, 'BSTF') && (k.jahr === 2024 || !belegt(k, 'MAPR')),
  // „ungleich Feld 42 - Feld 44 - Feld 46 (+/- 1,00 Toleranz)"
  F4800: (k) => Math.abs(b(k, 'B230') - (b(k, 'BIEB') - b(k, 'B225') - b(k, 'B226'))) > 100,
  F5201: (k) => belegt(k, 'BAUS'),
  F5202: (k) => n(k, 'SOZS') > 5 && belegt(k, 'BAUS'),
  F5401: (k) => belegt(k, 'BPEN'),
  F5403: (k) => n(k, 'SOZS') > 5 && belegt(k, 'BPEN'),
  F5404: (k) => belegt(k, 'BPEN') && !belegt(k, 'BPEND'),
  F5601: (k) => belegt(k, 'BEFB'),
  F5602: (k) => b(k, 'BEFB') > b(k, 'B210') * 0.02,
  F5801: (k) => belegt(k, 'BSTF'),
  // Bis 2024 ohne Mitarbeiterprämie in der Summe („(#58 + #152) < #46").
  F5804: (k) =>
    (belegt(k, 'BSTF') || belegt(k, 'MAGB')) &&
    b(k, 'BSTF') + b(k, 'MAGB') + (k.jahr === 2024 ? 0 : b(k, 'MAPR')) < b(k, 'B226'),
  // Ab 01.01.2027 löst auch die Mitarbeiterprämie allein die Prüfung aus.
  'F5804@2027-01-01': (k) =>
    (belegt(k, 'BSTF') || belegt(k, 'MAGB') || belegt(k, 'MAPR')) &&
    b(k, 'BSTF') + b(k, 'MAGB') + b(k, 'MAPR') < b(k, 'B226'),
  F6002: (k) => b(k, 'BSSB') !== b(k, 'B210'),
  // Summenformel je Erklärungsjahr (Blatt `6201`), Toleranz ± 0,40 €: 2024 ohne #169 und #1006–#1011,
  // 2025 ohne #1006–#1011.
  F6201: (k) =>
    Math.abs(
      [
        'BAUS',
        'BPEN',
        'BEFB',
        'BSTF',
        'BSSB',
        'ENTW',
        'PREI',
        'WBKB',
        'MAGB',
        'MAPR',
        ...jeJahr(k, {
          2024: [],
          2025: ['ZUKB'],
          2026: ['ZUKB', 'BZUKG', 'MAKBG', 'MABST', 'ZUCSG', 'GUTSC', 'MARAB'],
        }),
      ].reduce((summe, f) => summe + b(k, f), 0) - b(k, 'B243'),
    ) > 40,
  // Entwicklungshelfer*innen (Stand 12/2026): „#127 > 0 und #62 != (#36 - #38 - #40 - #48 - #54 -
  // #56 - #58 - #60)", Toleranz ± 0,30 €.
  F6202: (k) =>
    b(k, 'ENTW') > 0 &&
    Math.abs(
      b(k, 'B243') -
        (b(k, 'B210') -
          b(k, 'B215') -
          b(k, 'B220') -
          b(k, 'B230') -
          b(k, 'BPEN') -
          b(k, 'BEFB') -
          b(k, 'BSTF') -
          b(k, 'BSSB')),
    ) > 30,
  // „Feld 36 - Feld 38 - Feld 40 - Feld 48 - Feld 62 ungleich Wert Feld 64 +/- 1,00 Toleranz"
  F6401: (k) =>
    Math.abs(b(k, 'B210') - b(k, 'B215') - b(k, 'B220') - b(k, 'B230') - b(k, 'B243') - b(k, 'B245')) > 100,
  F6402: (k) => b(k, 'ENTW') > 0 && belegt(k, 'B245'),
  F6403: (k) => !belegt(k, 'B245') && belegt(k, 'B260'),
  F6404: (k) => belegt(k, 'B245'),
  F6601: (k) => belegt(k, 'BIEL'),
  F6602: (k) => b(k, 'ENTW') > 0 && belegt(k, 'BIEL'),
  F6801: (k) => belegt(k, 'BABL'),
  F6802: (k) => belegt(k, 'BABL') && !belegt(k, 'BSTF'),
  F6803: (k) => b(k, 'BIEL') < b(k, 'BABL'),
  F7001: (k) => belegt(k, 'B260'),
  F7002: (k) => rechenblatt(k)?.f7002 === true,
  F7003: (k) => rechenblatt(k)?.f7003 === true,
  // „ungleich Wert Feld 66 - Feld 68 +/- 0,20 Toleranz"
  F7004: (k) => Math.abs(b(k, 'B260') - (b(k, 'BIEL') - b(k, 'BABL'))) > 20,
  F7005: (k) => b(k, 'B260') !== b(k, 'BIEL'),
  // „ungleich 15 % von (Feld 36 - Feld 48 - Feld 52 - Feld 58) +/- 3,00 Toleranz"
  F7008: (k) =>
    Math.abs(b(k, 'B260') - (b(k, 'B210') - b(k, 'B230') - b(k, 'BAUS') - b(k, 'BSTF')) * 0.15) > 300,
  F7009: (k) => b(k, 'ENTW') > 0 && belegt(k, 'B260'),
  F7013: (k) => belegt(k, 'B260'),
  F7201: (k) => belegt(k, 'BSOB'),
  F7202: (k) => b(k, 'BSOB') > b(k, 'B210') - b(k, 'B215') - b(k, 'B220'),
  F7401: (k) => belegt(k, 'BFB1'),
  F8001: (k) => belegt(k, 'BAUF'),
  F8002: (k) => b(k, 'BAUF') > euro(500),
  F8201: (k) => belegt(k, 'BFB3'),
  // „#85 != (blank oder ganze Zahl von 00 bis 12)"
  F8500: (k) => !monatOderLeer(s(k, 'PVON')),
  F8501: (k) => n(k, 'PVON') !== 0 && (!belegt(k, 'BPFG') || n(k, 'PBIS') === 0),
  F8600: (k) => !monatOderLeer(s(k, 'PBIS')),
  F8601: (k) => n(k, 'PBIS') !== 0 && (!belegt(k, 'BPFG') || n(k, 'PVON') === 0),
  F8602: (k) => n(k, 'PBIS') < n(k, 'PVON'),
  F8801: (k) => belegt(k, 'BPFG'),
  F8802: (k) => belegt(k, 'BPFG') && (n(k, 'PVON') === 0 || n(k, 'PBIS') === 0),
  F9001: (k) => belegt(k, 'BSFB'),
  F9002: (k) => n(k, 'SOZS') > 5 && belegt(k, 'BSFB'),
  // Steuernummer: FA-Teil (erste zwei Stellen) und STNR-Teil gleich dem Informationssatz
  F9900: (k) =>
    s(k, 'STNRA').padStart(9, '0').slice(0, 2) !== (k.info.STNRA ?? '').trim().padStart(9, '0').slice(0, 2),
  F9990: (k) =>
    s(k, 'STNRA').padStart(9, '0').slice(2) !== (k.info.STNRA ?? '').trim().padStart(9, '0').slice(2),
  F9901: (k) => !FINANZAMT.has(s(k, 'STNRA').padStart(9, '0').slice(0, 2)),
  F9020: (k) => !['', 'J', 'N'].includes(s(k, 'ANME')),
  F9030: (k) => !['', 'K', 'S', 'A'].includes(s(k, 'KORR')),
  F9031: (k) => s(k, 'KORR') === 'A',
  F9042: (k) => n(k, 'ANZK') > 0 && !ja(k, 'AVAB') && !ja(k, 'AEAB'),
  F9050: (k) => !['', 'J', 'N'].includes(s(k, 'EPAB')),
  F9051: (k) => ja(k, 'EPAB') && ja(k, 'AVAB'),
  F9052: (k) => ja(k, 'EPAB') && n(k, 'PGBD') === 0,
  F9071: (k) => belegt(k, 'ENTW'),
  // „#127 != (blank oder "0") und #18 > 5" (Version 09: „Feld 127 > 0")
  F9072: (k) => belegt(k, 'ENTW') && n(k, 'SOZS') > 5,
  F9073: (k) => b(k, 'ENTW') > 0 && belegt(k, 'B245'),
  F9092: (k) => belegt(k, 'PREI'),
  F9093: (k) => b(k, 'PREI') > euro(8640),
  F9094: (k) => n(k, 'SOZS') > 5 && belegt(k, 'PREI'),
  F9100: (k) => n(k, 'WERK') > 12,
  F9101: (k) => n(k, 'SOZS') > 5 && n(k, 'WERK') !== 0,
  F9122: (k) => belegt(k, 'BPEND') && !belegt(k, 'BPEN') && !belegt(k, 'KOUN'),
  F9123: (k) => belegt(k, 'BPEND'),
  F9130: (k) => n(k, 'UEBMO') > 12,
  F9161: (k) => s(k, 'KORR') !== 'S' && /^0*$/.test(s(k, 'LDKZA')),
  F9172: (k) => b(k, 'WBKB') > euro(10000) + euro(10),
  F9173: (k) => b(k, 'WBKB') > b(k, 'B210') * 0.2 + euro(10),
  F9190: (k) => !['', 'J', 'N'].includes(s(k, 'ERVAB')),
  F9191: (k) => !['', 'N'].includes(s(k, 'ERVAB')),
  F9192: (k) => ja(k, 'ERVAB') && b(k, 'B245') > euro(jeJahr(k, { 2024: 15030, 2025: 15782, 2026: 16056 })),
  F9193: (k) => !belegt(k, 'BPEN') && ja(k, 'ERVAB'),
  F9200: (k) => !['', 'J', 'N'].includes(s(k, 'BFABO')),
  F9201: (k) => !['', 'N'].includes(s(k, 'BFABO')),
  F9202: (k) => ja(k, 'BFABO') && n(k, 'KFABO') === 0,
  F9211: (k) => n(k, 'KFABO') > 0 && !ja(k, 'BFABO'),
  F9212: (k) => n(k, 'KFABO') !== 0,
  // „Feld 143 stimmt nicht mit Anzahl der Kinderblöcke überein (Prüfung jeweils ob Feld "Kind Familienname" ausgefüllt ist)"
  F9213: (k) => n(k, 'KFABO') !== kinder(k).length,
  // „Wenn Feld 145 > FABO Kind 1 (166,68 * Anzahl Monate ganzer Fabo … + 83,34 * Anzahl Monate halber Fabo …) plus FABO weitere Kinder"
  F9230: (k) => {
    let hoechst = 0;
    for (const i of kinder(k)) {
      const ganz =
        n(k, kindfeld('KBGFP', i)) > 0 ? n(k, kindfeld('KEGFP', i)) - n(k, kindfeld('KBGFP', i)) + 1 : 0;
      const halb =
        n(k, kindfeld('KBHFP', i)) > 0 ? n(k, kindfeld('KEHFP', i)) - n(k, kindfeld('KBHFP', i)) + 1 : 0;
      hoechst += 16668 * ganz + 8334 * halb;
    }
    return b(k, 'FABO') > hoechst;
  },
  // „#146 != numerisch oder #146 > ((#16 + 1 Tag) - #15)"; zum ersten Teil siehe `pruefkatalog-l16.ts`.
  F9410: (k) => {
    if (!numerisch(k, 'HOTA')) return true;
    const dauer = tage(k);
    return dauer !== undefined && n(k, 'HOTA') > dauer;
  },
  F9431: (k) => b(k, 'HOPA') > 0 && n(k, 'HOTA') === 0,
  F9432: (k) => b(k, 'HOPA') > euro(300),
  F9433: (k) => n(k, 'HOTA') > 0 && b(k, 'HOPA') > n(k, 'HOTA') * euro(3),
  F9434: (k) => belegt(k, 'HOPA') && (n(k, 'JALZ') < 2021 || n(k, 'JALZ') > 2026),
  F9480: (k) => b(k, 'MAGB') > euro(3000),
  F9490: (k) => belegt(k, 'MAGB'),
  F9500: (k) => belegt(k, 'MAGB') && n(k, 'JALZ') < 2022,
  F9510: (k) => b(k, 'MAGB') > b(k, 'B210'),
  F9520: (k) => !['', 'J', 'N'].includes(s(k, 'FLABZ')),
  F9530: (k) => !['', 'J', 'N'].includes(s(k, 'AUEZG')),
  F9531: (k) => !['', 'N'].includes(s(k, 'AUEZG')) && ![6, 7, 8].includes(n(k, 'SOZS')),
  F9532: (k) => !['', 'N'].includes(s(k, 'AUEZG')) && n(k, 'JALZ') !== 2022,
  F9551: (k) => b(k, 'MAGB') + b(k, 'TEPR') > euro(3000),
  F9552: (k) => belegt(k, 'TEPR'),
  F9553: (k) => belegt(k, 'TEPR') && (n(k, 'JALZ') < 2022 || n(k, 'JALZ') > 2023),
  F9554: (k) => b(k, 'TEPR') > b(k, 'B210'),
  F9571: (k) => b(k, 'MAGB') + b(k, 'MAPR') > euro(3000) && b(k, 'MAGB') <= euro(3000),
  F9572: (k) => belegt(k, 'MAPR'),
  // Stand 12/2026 klärt die Jahre: bis 31.12.2026 „#17 < 2024", ab 01.01.2027 „< 2024 oder > 2026"
  // (Version 09 führte „< 2024 oder > 2024").
  F9573: (k) => belegt(k, 'MAPR') && n(k, 'JALZ') < 2024,
  'F9573@2027-01-01': (k) => belegt(k, 'MAPR') && (n(k, 'JALZ') < 2024 || n(k, 'JALZ') > 2026),
  F9574: (k) => b(k, 'MAPR') > b(k, 'B210'),
  // Nur noch für 2025 (Stand 12/2026); für 2026 gilt F9576 mit 500 €.
  F9575: (k) => b(k, 'MAPR') > euro(1000) && n(k, 'JALZ') > 2024,
  'F9575@2027-01-01': (k) => b(k, 'MAPR') > euro(1000) && n(k, 'JALZ') === 2025,
  F9576: (k) => b(k, 'MAPR') > euro(500) && n(k, 'JALZ') === 2026,
  F9581: (k) => n(k, 'STUM') !== 0,
  // Prozentfelder: „Erste zwei Stellen Vorkommastellen, letzte zwei Stellen sind Nachkommastellen"
  F9582: (k) => n(k, 'STUM') > 1000,
  F9583: (k) => n(k, 'STUM') !== 0 && n(k, 'STUMJ') === 0,
  F9591: (k) => n(k, 'STUMJ') !== 0,
  F9592: (k) => n(k, 'STUMJ') > 1000,
  F9600: (k) => !['', 'J', 'N'].includes(s(k, 'ZF673')),
  F9601: (k) => !['', 'N'].includes(s(k, 'ZF673')),
  F9602: (k) => ja(k, 'ZF673') && !belegt(k, 'FSVB') && !belegt(k, 'BSTF'),
  F9610: (k) => !['', 'J', 'N'].includes(s(k, 'BDOZ')),
  F9611: (k) => !['', 'N'].includes(s(k, 'BDOZ')),
  F9612: (k) => ja(k, 'BDOZ') && belegt(k, 'FSVB'),
  F9622: (k) => belegt(k, 'FSVB'),
  F9623: (k) => belegt(k, 'FSVB') && b(k, 'BSOB') < b(k, 'FSVB') / 3,
  F9624: (k) => belegt(k, 'FSVB') && b(k, 'BABL') < b(k, 'FSVB') * 0.275,
  F9630: (k) => !['', 'J', 'N'].includes(s(k, 'PLST')),
  F9631: (k) => !['', 'N'].includes(s(k, 'PLST')),
  F9632: (k) => ja(k, 'PLST') && b(k, 'BIEL') < b(k, 'B210') * 0.2,
  // Stand 12/2026: „#165 = "J" und (#31 = "J" oder #125 = "J" oder #142 = "J")" – ohne #34 (AEAB),
  // den Version 09 noch nannte.
  F9633: (k) => ja(k, 'PLST') && (ja(k, 'AVAB') || ja(k, 'BFABO') || ja(k, 'EPAB')),
  F9651: (k) => belegt(k, 'KAKL'),
  F9652: (k) => belegt(k, 'KAKL') && n(k, 'JALZ') !== 2025,
  F9671: (k) => b(k, 'ZUKB') > euro(2000) * n(k, 'AKZKB'),
  F9672: (k) => belegt(k, 'ZUKB'),
  F9673: (k) => b(k, 'ZUKB') > b(k, 'B210'),
  F9674: (k) => belegt(k, 'ZUKB') && n(k, 'JALZ') < 2025,
  F9680: (k) => ungueltigOderZukuenftig(k, 'GEBD'),
  F9690: (k) => ungueltigOderZukuenftig(k, 'GEBP'),
  // Bis 31.01.2026 nur „Prüfung auf gültiges Datum".
  'F9680@2024-08-01': (k) => ungueltigOderZukuenftig(k, 'GEBD', false),
  'F9690@2024-08-01': (k) => ungueltigOderZukuenftig(k, 'GEBP', false),
  // Stand 12/2026 ohne #1012 (SBK00, 0 %): Version 09 nannte ihn, aber zu 0 % gehört kein Sachbezug.
  F9705: (k) => {
    const kfz = ['SBK15', 'SBK20', 'SBKDW'];
    return (
      (b(k, 'BSBKFZ') > 0 && kfz.every((f) => !ja(k, f))) ||
      (b(k, 'BSBKFZ') === 0 && kfz.some((f) => ja(k, f)))
    );
  },
  F9710: (k) => b(k, 'SB681') > euro(7200),
  F9715: (k) => b(k, 'SB682') > euro(2100),
  F9720: (k) => b(k, 'BZUKG') > euro(300),
  F9725: (k) => b(k, 'MAKBG') > euro(3000),
  F9730: (k) => b(k, 'MABST') > euro(4500),
  F9735: (k) => b(k, 'ZUCSG') > euro(200),
  F9740: (k) => b(k, 'GUTSC') > euro(2928),
  F9743: (k) => b(k, 'MARAB') > euro(1000),
  F9745: (k) => !['', 'J', 'N'].includes(s(k, 'SBK00')),
  F9746: (k) => !['', 'N'].includes(s(k, 'SBK00')) && n(k, 'JALZ') !== 2026,
  F9750: (k) => !['', 'J', 'N'].includes(s(k, 'SBK15')),
  F9755: (k) => !['', 'J', 'N'].includes(s(k, 'SBK20')),
  F9760: (k) => !['', 'J', 'N'].includes(s(k, 'SBKDW')),
  F9765: (k) =>
    ['SBK00', 'SBK15', 'SBK20', 'SBKDW'].some((f) => ja(k, f)) &&
    !belegt(k, 'AKKFZ') &&
    s(k, 'ENLZ') === '3112',
  F9770: (k) => belegt(k, 'KEAKFZ') && !ja(k, 'SBK00') && !ja(k, 'SBKDW'),
  F9771: (k) => belegt(k, 'KEAKFZ') && n(k, 'JALZ') < 2026,
  F9775: (k) => belegt(k, 'AGLAG') && !ja(k, 'SBK00') && !ja(k, 'SBKDW'),
  F9780: (k) => b(k, 'AGLAG') > euro(2000),
  F9781: (k) => belegt(k, 'AGLAG') && n(k, 'JALZ') < 2026,
  // Sachbezug Kfz 0,375 % gibt es nur in Version 29; in Version 28 ist das Feld nie belegt.
  F9786: (k) => !['', 'N'].includes(s(k, 'SBK37')) && n(k, 'JALZ') !== 2027,

  // --- Kopf des Lohnzettels -------------------------------------------------
  // „ungleich 'L' und Infosatz Feld 10 gleich 'LZ'" — Feld 10 des Katalogs ist ARTD.
  F0100: (k) => s(k, 'FSART') !== 'L' && (k.info.ARTD ?? '').trim() === 'LZ',
  F0700: (k) => !ARTEN_DER_UEBERMITTLUNG.includes(s(k, 'ARTU')),
  // „ungültiger Kalendertag oder zukünftig" — zukünftig nur, wenn der Aufrufer den Tag des Einlangens nennt.
  F0800: (k) => {
    const dtue = s(k, 'DTUE');
    if (datumJjjjmmtt(dtue) === undefined) return true;
    return k.heute !== undefined && dtue > k.heute;
  },
  F0900: (k) => s(k, 'ZTUE') !== '' && !uhrzeit(s(k, 'ZTUE')),
  F1200: (k) => fehlermeldungUngueltig(k),
  F1502: (k) => !/^\d{4}$/.test(s(k, 'BELZ')),
  F1602: (k) => !/^\d{4}$/.test(s(k, 'ENLZ')),

  // --- Arbeitnehmer und Partner ---------------------------------------------
  F2000: (k) => geburtsdatumUngueltig(n(k, 'AVLN'), s(k, 'AGBD')),
  // „#19 > 1000 und Prüfung valide SVNR false"
  F2001: (k) => n(k, 'AVLN') > 1000 && !vsnrPruefzifferGueltig(s(k, 'AVLN') + s(k, 'AGBD')),
  F2100: (k) => !imVorrat(k.w.ANAM ?? '', 'personenname'),
  F2300: (k) => !imVorrat(k.w.AADR ?? '', 'unternehmen'),
  // „zulässig laut DM-Org: alphabetisch"
  F2400: (k) => !/^\p{L}*$/u.test(s(k, 'ALKZ')),
  F2500: (k) => !imVorrat(k.w.APLZ ?? '', 'unternehmen'),
  F2600: (k) => !imVorrat(k.w.AORT ?? '', 'unternehmen'),
  F3200: (k) => {
    const lfnr = n(k, 'PVLN');
    return lfnr !== 0 && lfnr < 1000;
  },
  // Wie F2000, für den Partner. Ohne Partnerangabe (beide Felder leer) entfällt
  // die Prüfung — sonst schlüge sie bei jedem Lohnzettel ohne Partner an.
  F3300: (k) =>
    !(leer(s(k, 'PVLN')) && leer(s(k, 'PGBD'))) && geburtsdatumUngueltig(n(k, 'PVLN'), s(k, 'PGBD')),

  // --- Beträge ----------------------------------------------------------------
  // „wenn Feld 36 'blank' oder 0 und Feld 103 = 'k' und Felder 38 … 70 ungleich 'blank' oder 0".
  // Feld 103 des Katalogs ist KORR; das DM-Org schreibt den Wert groß („K").
  F3602: (k) =>
    !belegt(k, 'B210') && s(k, 'KORR').toUpperCase() === 'K' && STORNO_BETRAEGE.some((f) => !leer(s(k, f))),
  // Vorzeichen- und Wertregeln hängen am Element der Katalogzeile (`Code/Element`).
  ...Object.fromEntries(
    Object.entries(VORZEICHEN_KATALOG).map(([schluessel, [feld, erlaubt]]) => [
      `${schluessel.split('/')[0]}/${feld}`,
      (k: Kontext) => vorzeichenFalsch(k, feld, erlaubt),
    ]),
  ),
  ...Object.fromEntries(
    Object.entries(NUMERISCH_KATALOG).map(([code, feld]) => [
      `${code}/${feld}`,
      (k: Kontext) => !numerisch(k, feld),
    ]),
  ),

  // --- Aliquotierte Grenzen (siehe Modulkopf) --------------------------------
  // „#18 > 5 und (#48 < (4500 / 12 * (#16 - #15 + 1))) und (#48 > ((#36 - #40) * 9,5%))"
  F4802: (k) => {
    const grenze = aliquot(k, 4500);
    return (
      grenze !== undefined &&
      n(k, 'SOZS') > 5 &&
      b(k, 'B230') < grenze &&
      b(k, 'B230') > (b(k, 'B210') - b(k, 'B220')) * 0.095
    );
  },
  // „#52 > (83160 / 12 * (#16 - #15 + 1))" – 2024: 72.720 €, 2025: 77.400 €.
  F5205: (k) => {
    const grenze = aliquot(k, jeJahr(k, { 2024: 72720, 2025: 77400, 2026: 83160 }));
    return grenze !== undefined && b(k, 'BAUS') > grenze;
  },
  // „#54 > (3672 / 12 * (#16 - #15 + 1)) {+ 5,00 Toleranz}"
  F5402: (k) => {
    const grenze = aliquot(k, 3672);
    return grenze !== undefined && b(k, 'BPEN') > grenze + euro(5);
  },
  // „#74 > (801 / 12 * (#16 - #15 + 1)) {+ 6,00 Toleranz}"
  F7402: (k) => {
    const grenze = aliquot(k, 801);
    return grenze !== undefined && b(k, 'BFB1') > grenze + euro(6);
  },
  // „#82 != (blank oder "0") und #18 < 6 oder #82 > 3868 oder (#31 != (blank oder "0") und
  //  #82 > (5434 / 12 * (#16 - #15 + 1)))" – 3.868 € ohne Aliquotierung.
  F8202: (k) => {
    if (n(k, 'SOZS') < 6 && belegt(k, 'BFB3')) return true;
    if (b(k, 'BFB3') > euro(3868)) return true;
    const grenzeAvab = aliquot(k, 5434);
    return grenzeAvab !== undefined && !['', '0'].includes(s(k, 'AVAB')) && b(k, 'BFB3') > grenzeAvab;
  },
  // „#132 > (3000 / 12 * (#16 - #15 + 1))"
  F9121: (k) => {
    const grenze = aliquot(k, 3000);
    return grenze !== undefined && b(k, 'BPEND') > grenze;
  },
  // „#15 != #16 und #70 != 20% von (#36 - (7300 {aliquotiert auf Tage})) {+/- 10,00 Toleranz}"
  F7006: (k) => {
    const a = tagesanteil(k);
    if (a === undefined || s(k, 'BELZ') === s(k, 'ENLZ')) return false;
    const tief = (b(k, 'B210') - euro(7300) * a.max) * 0.2;
    const hoch = (b(k, 'B210') - euro(7300) * a.min) * 0.2;
    return b(k, 'B260') < tief - euro(10) || b(k, 'B260') > hoch + euro(10);
  },
  // „Wenn Feld 15 ungleich Feld 16 und (Feld 36 / Anzahl der Tage) > 30 und Feld 70 ungleich
  //  [Feld 36 minus (30,- x Anzahl der Tage)] x 20% Toleranz +/- 10" — Tage mit und ohne Endtag.
  F7010: (k) => {
    const mit = tage(k);
    if (mit === undefined || s(k, 'BELZ') === s(k, 'ENLZ')) return false;
    const ohne = mit - 1;
    if (b(k, 'B210') / mit <= euro(30)) return false;
    const tief = (b(k, 'B210') - euro(30) * mit) * 0.2;
    const hoch = (b(k, 'B210') - euro(30) * ohne) * 0.2;
    return b(k, 'B260') < tief - euro(10) || b(k, 'B260') > hoch + euro(10);
  },
  // „#153 = "J" und Fehlercode 7002 (7003) = true" – Feld 153 ist FLABZ. Der Fehlercode gilt nur,
  // wo seine Zeile gilt (Lohnzettelarten 1, 18, 24). Gemeldet werden beide Codes; ob ELDA dann nur
  // F7011/F7012 ausgibt, sagt der Katalog nicht.
  F7011: (k) => ja(k, 'FLABZ') && giltFuer('F7002', k) && rechenblatt(k)?.f7002 === true,
  F7012: (k) => ja(k, 'FLABZ') && giltFuer('F7003', k) && rechenblatt(k)?.f7003 === true,

  // --- Sterbedatum (Katalog 98 = RESE_99) ------------------------------------
  // Leer oder nur Nullen: nichts gemeldet. „Prüfung gültige Zeichen laut DM-ORG" = false → F9800
  // (Ziffern), „Prüfung auf Datum" = false → F9802 (JJJJMMTT, ein Kalendertag), nach dem Tag des
  // Einlangens → F9801.
  F9800: (k) => !leer(s(k, 'RESE_99')) && !/^\d+$/.test(s(k, 'RESE_99')),
  F9802: (k) => !leer(s(k, 'RESE_99')) && datumJjjjmmtt(s(k, 'RESE_99')) === undefined,
  F9801: (k) =>
    !leer(s(k, 'RESE_99')) &&
    datumJjjjmmtt(s(k, 'RESE_99')) !== undefined &&
    k.heute !== undefined &&
    s(k, 'RESE_99') > k.heute,

  // --- Arbeitgeber ------------------------------------------------------------
  // „weniger als 9 Zeichen; bei 8 stelliger Steuernummer muss … die führende 0 … vorangestellt werden"
  // Eine achtstellige bekommt die führende 0, gemeldet wird also, was kürzer ist.
  F9992: (k) => s(k, 'STNRA').length < 8,
  // „Prüfung valide STNR" = false: neun Ziffern (nach der führenden 0) mit gültiger Prüfziffer.
  F9991: (k) => {
    const stnr = s(k, 'STNRA');
    if (stnr.length < 8) return false;
    return !/^\d{8,9}$/.test(stnr) || !steuernummerPruefzifferGueltig(stnr.padStart(9, '0'));
  },

  // --- Aushilfskräfte (Katalog 140 = RESE_141) --------------------------------
  F9184: (k) => n(k, 'JALZ') > 2019 && !leer(s(k, 'RESE_141')),

  // --- Landarbeiterfreibetrag (Katalog 50 = RESE_52) --------------------------
  F5004: (k) => n(k, 'RESE_52') !== 0 && n(k, 'JALZ') > 2015,
  // KZ 225 ohne KZ 220 (Stand 12/2026: „#44 != (blank oder 0) und #40 = (blank oder 0)").
  F4400: (k) => belegt(k, 'B225') && !belegt(k, 'B220'),
};

/** Nummern der Kinderblöcke, deren Familienname ausgefüllt ist (so zählt `F9213`). */
function kinder(k: Kontext): number[] {
  const nummern: number[] = [];
  for (let i = 1; i <= KINDERBLOECKE; i++) {
    if (s(k, kindfeld('KFAM', i)) !== '') nummern.push(i);
  }
  return nummern;
}

function ungueltigOderZukuenftig(k: Kontext, name: string, zukunft = true): boolean {
  const wert = s(k, name);
  if (wert === '' || /^0+$/.test(wert)) return false;
  const d = datumTtmmjjjj(wert);
  if (d === undefined) return true;
  // „> aktuelles Datum": der Tag des Einlangens, wenn der Aufrufer ihn nennt, sonst DTUE.
  const bezug = bezugstag(k);
  return zukunft && bezug !== undefined && d > bezug;
}

/**
 * Regeln des Kinderblocks, je Kind. Der Katalog führt sie für Kind 1 mit `KA…`;
 * „Die Fehlercodenummern der Kinder beginnen mit "K" gefolgt vom Kinderblock
 * "A" = Block 1, "B" = Block 2 etc."
 */
const KINDREGELN: Readonly<Record<string, (k: Kontext, f: (name: string) => string) => boolean>> = {
  // „wenn Feld 1500 'blank' und Feld 1501 bis Feld 1512 ungleich 'blank'"
  KA02: (k, f) =>
    s(k, f('KFAM')) === '' &&
    [
      'KVON',
      'KSTAAT',
      'KSTWE',
      'KVSNR',
      'KGEBD',
      'KAFBZ',
      'KAPFB',
      'KAUHZ',
      'KBGFP',
      'KEGFP',
      'KBHFP',
      'KEHFP',
    ].some((name) => !['', '0', '00', '0000000000', '00000000'].includes(s(k, f(name)))),
  KA11: (k, f) => s(k, f('KSTAAT')) === 'A' && n(k, f('KVSNR')) === 0,
  KA12: (k, f) => s(k, f('KFAM')) !== '' && s(k, f('KSTAAT')) === '',
  KA15: (k, f) => !['', 'J', 'N'].includes(s(k, f('KSTWE'))),
  KA21: (k, f) => s(k, f('KSTAAT')) === 'A' && n(k, f('KVSNR')) === 0,
  KA30: (k, f) => !['', 'J', 'N'].includes(s(k, f('KAFBZ'))),
  KA31: (k, f) => ja(k, f('KAFBZ')) && (ja(k, f('KAPFB')) || ja(k, f('KAUHZ'))),
  KA35: (k, f) => !['', 'J', 'N'].includes(s(k, f('KAPFB'))),
  KA36: (k, f) => ja(k, f('KAPFB')) && (ja(k, f('KAFBZ')) || ja(k, f('KAUHZ'))),
  KA40: (k, f) => !['', 'J', 'N'].includes(s(k, f('KAUHZ'))),
  KA41: (k, f) => ja(k, f('KAUHZ')) && (ja(k, f('KAFBZ')) || ja(k, f('KAPFB'))),
  KA42: (k, f) => s(k, f('KFAM')) !== '' && !ja(k, f('KAFBZ')) && !ja(k, f('KAPFB')) && !ja(k, f('KAUHZ')),
  KA45: (k, f) => n(k, 'JALZ') > 2018 && ja(k, 'BFABO') && n(k, f('KBGFP')) > 12,
  KA50: (k, f) => n(k, 'JALZ') > 2018 && ja(k, 'BFABO') && n(k, f('KEGFP')) > 12,
  KA51: (k, f) => n(k, f('KEGFP')) < n(k, f('KBGFP')),
  KA55: (k, f) => n(k, 'JALZ') > 2018 && ja(k, 'BFABO') && n(k, f('KBHFP')) > 12,
  KA60: (k, f) => n(k, 'JALZ') > 2018 && ja(k, 'BFABO') && n(k, f('KEHFP')) > 12,
  KA61: (k, f) => n(k, f('KEHFP')) < n(k, f('KBHFP')),
  KA62: (k, f) => {
    const ganz = n(k, f('KBGFP')) > 0 ? n(k, f('KEGFP')) - n(k, f('KBGFP')) + 1 : 0;
    const halb = n(k, f('KBHFP')) > 0 ? n(k, f('KEHFP')) - n(k, f('KBHFP')) + 1 : 0;
    return ganz + halb > 12;
  },
  KA63: (k, f) => s(k, f('KFAM')) !== '' && n(k, f('KBGFP')) === 0 && n(k, f('KBHFP')) === 0,
  KA00: (k, f) => !imVorrat(k.w[f('KFAM')] ?? '', 'personenname'),
  KA05: (k, f) => !imVorrat(k.w[f('KVON')] ?? '', 'personenname'),
  // „Ungültige SVNR Prüfziffer" — nur, wenn eine Nummer angegeben ist.
  KA20: (k, f) => !leer(s(k, f('KVSNR'))) && !vsnrPruefzifferGueltig(s(k, f('KVSNR'))),
  // „ungültiges Datum": Das DM-Org nennt für KGEBD kein Format. Gemeldet wird nur,
  // was weder als TTMMJJJJ (wie GEBD/GEBP) noch als JJJJMMTT ein Datum ist.
  KA25: (k, f) => {
    const wert = s(k, f('KGEBD'));
    return !leer(wert) && datumTtmmjjjj(wert) === undefined && datumJjjjmmtt(wert) === undefined;
  },
};

/**
 * Erklärungsjahre und Prüftage, für die das Paket den Katalog nachrechnet:
 * Version 28 gilt fachlich ab 2024, Jahre ab 2027 verweigert die Prüfung
 * (siehe Modulkopf), geprüft wird ab dem 01.01.2026.
 */
const NACHGERECHNET = { jahrVon: 2024, jahrBis: 2026, tagAb: '2026-01-01' } as const;

/** Kann die Zeile für ein nachgerechnetes Jahr an einem Prüftag ab {@link NACHGERECHNET} gelten? */
function erreichbar(regel: L16Regel): boolean {
  return (
    (regel.jahrVon === null || regel.jahrVon <= NACHGERECHNET.jahrBis) &&
    (regel.jahrBis === null || regel.jahrBis >= NACHGERECHNET.jahrVon) &&
    (regel.inaktivAb === null || regel.inaktivAb > NACHGERECHNET.tagAb) &&
    (regel.aktivAb === null || regel.inaktivAb === null || regel.aktivAb < regel.inaktivAb)
  );
}

type Bedingung = (k: Kontext) => boolean;
type Kindbedingung = (k: Kontext, f: (name: string) => string) => boolean;

/**
 * Der Schlüssel der Regel für eine Katalogzeile: zuerst die Fassung
 * (`Code@Aktiv`), dann das Element (`Code/Element`), dann der Code.
 */
function schluesselFuer(regel: L16Regel, regeln: Readonly<Record<string, unknown>>): string | undefined {
  return [`${regel.code}@${regel.aktivAb ?? ''}`, `${regel.code}/${regel.element}`, regel.code].find(
    (s) => s in regeln,
  );
}

function codeAus(schluessel: string): string {
  return schluessel.split(/[@/]/)[0]!;
}

/** Schlüssel aller Regeln (`Code`, `Code/Element`, `Code@Aktiv`); nur für Tests, nicht im Index. */
export const L16_REGELSCHLUESSEL: readonly string[] = [...Object.keys(REGELN), ...Object.keys(KINDREGELN)];

/** Codes des Katalogs, die `pruefeLohnzettel` nachrechnet. */
export const L16_GEPRUEFT: readonly string[] = [
  // `F1100` hat keine Bedingungsfunktion: `pruefeLohnzettel` prüft die Lohnzettelart vorab.
  'F1100',
  ...new Set([...Object.keys(REGELN), ...Object.keys(KINDREGELN)].map(codeAus)),
];

/**
 * Codes des Katalogs, die `pruefeLohnzettel` nicht nachrechnet: je Code mit
 * einer Zeile, die für ein nachgerechnetes Jahr gelten kann, aber keine Regel
 * hat. Codes, die nur für frühere Jahre oder nur an früheren Tagen galten,
 * zählen nicht.
 */
export const L16_NICHT_GEPRUEFT: readonly string[] = [
  ...new Set(
    [...L16_PRUEFKATALOG.values()]
      .flat()
      .filter(
        (r) =>
          r.code !== 'F1100' &&
          erreichbar(r) &&
          schluesselFuer(r, r.code.startsWith('KA') ? KINDREGELN : REGELN) === undefined,
      )
      .map((r) => r.code),
  ),
];

/**
 * Warum die übrigen Codes offen sind — je Code ein Satz. Jeder ist eine Frage
 * an ELDA bzw. ein Fall für den Kundentest.
 */
export const L16_OFFEN: Readonly<Record<string, string>> = {
  F0200:
    'Bedingung „ungleich RADAUS oder ungleich OESTAT" — die Feldtabelle E.14.1 lässt CLADR beim Senden leer; ' +
    'ob ELDA das Feld vor der Prüfung selbst setzt, ist offen. Ab 01.01.2027 prüft ELDA die Zeile nicht mehr.',
  F9160:
    'Stand 12/2026: „#136 [Länderkennung ausländische Arbeitsstätte (internationales KFZ Kennzeichen)] > 12" ' +
    '– was „größer 12" bei einem Kfz-Kennzeichen heißt, sagt der Katalog nicht.',
};

/** Ob für den Lohnzettel eine Zeile des Codes gilt (Jahr, Prüftag, Art, Unterbrechung). */
function giltFuer(code: string, k: Kontext): boolean {
  return l16Zeilen(code, { jahr: k.jahr, tag: k.tag }).some((r) => anwendbar(r, k));
}

function anwendbar(regel: L16Regel, k: Kontext): boolean {
  // Eine leere Spalte „Art" (`F0700`, `F9020`): gelesen als „unabhängig von der Lohnzettelart".
  if (regel.lzArten.length > 0 && !regel.lzArten.includes(k.artl)) return false;
  if (regel.unterbrechung === 'N' && ja(k, 'ANME')) return false;
  return true;
}

function befund(regel: L16Regel, code: string, lohnzettel: number): LohnzettelBefund {
  return {
    code,
    lohnzettel,
    status: regel.status,
    indikation: regel.indikation,
    meldung: regel.text ?? '',
  };
}

/** Optionen der Prüfung. */
export interface LohnzettelPruefOptionen {
  /**
   * Tag, an dem die Datei bei ELDA einlangt. Er bestimmt, welche Zeilen des
   * Katalogs gelten (Spalten „Aktiv"/„Inaktiv"); ohne ihn gilt das
   * Übermittlungsdatum DTUE des Lohnzettels. Nur damit lassen sich außerdem die
   * Regeln prüfen, die ein Datum „in der Zukunft" ablehnen (`F0800` für das
   * Übermittlungsdatum, `F9801` für das Sterbedatum); ohne diese Angabe
   * entfallen sie. Ausgewertet wird der Kalendertag in Wiener Ortszeit.
   */
  heute?: Date;
}

/** Vierstellige Jahreszahl, sonst `undefined`. */
function vierstellig(wert: string): number | undefined {
  return /^\d{4}$/.test(wert) ? Number(wert) : undefined;
}

/** Wirft für ein Erklärungsjahr außerhalb von {@link NACHGERECHNET}. */
function pruefbaresJahr(jahr: number | undefined, wessen: string): void {
  if (jahr === undefined || (jahr >= NACHGERECHNET.jahrVon && jahr <= NACHGERECHNET.jahrBis)) return;
  throw new EldaError(
    `Für das Erklärungsjahr ${jahr} ${wessen} rechnet das Paket den Prüfkatalog nicht nach; ` +
      `geprüft werden die Jahre ${NACHGERECHNET.jahrVon} bis ${NACHGERECHNET.jahrBis}.`,
  );
}

/** JJJJMMTT als `JJJJ-MM-TT`, wenn es ein Kalendertag ist. */
function tagAus(jjjjmmtt: string | undefined): string | undefined {
  if (jjjjmmtt === undefined || datumJjjjmmtt(jjjjmmtt) === undefined) return undefined;
  return `${jjjjmmtt.slice(0, 4)}-${jjjjmmtt.slice(4, 6)}-${jjjjmmtt.slice(6, 8)}`;
}

/**
 * Prüft Informationssatz und Lohnzettel gegen die nachgerechneten Regeln des
 * Prüfkatalogs.
 *
 * @param saetze die Satzfolge aus `lohnzettelSaetze` — ein `I1`, danach die `L1`.
 * @returns alle Befunde; ein leeres Array heißt: keine der nachgerechneten
 *   Regeln schlägt an. Das ist keine Zusage, dass ELDA den Lohnzettel annimmt.
 * @throws EldaError bei einem Erklärungsjahr vor 2024 oder ab 2027 (siehe Modulkopf), bei
 *   einer Version außer 28 und 29, wenn der erste Satz kein Informationssatz (I1) oder ein
 *   späterer kein Lohnzettel (L1) ist, und bei einem ungültigen `heute`. Ohne lesbares Jahr
 *   (weder im Informationssatz noch im JALZ) wirft sie nicht: Dann meldet sie `F1700`, das
 *   sperrt, und prüft nur, was vom Jahr nicht abhängt.
 */
export function pruefeLohnzettel(
  saetze: readonly RohSatz[],
  version: Lohnzettelversion,
  optionen: LohnzettelPruefOptionen = {},
): LohnzettelBefund[] {
  if (version !== '28' && version !== '29') {
    throw new EldaError(`Lohnzettelversion '${String(version)}' ist nicht belegt; bekannt sind 28 und 29.`);
  }
  let heute: string | undefined;
  if (optionen.heute !== undefined) {
    if (!(optionen.heute instanceof Date) || Number.isNaN(optionen.heute.getTime())) {
      throw new EldaError('`heute` ist kein gültiger Zeitpunkt.');
    }
    const t = wanduhrzeit(optionen.heute, ZEITZONE_STANDARD);
    heute = `${t.jahr}${t.monat}${t.tag}`;
  }
  const info = saetze[0];
  if (info === undefined || info.satzart !== 'I1') {
    throw new EldaError('Die Satzfolge muss mit dem Informationssatz (I1) beginnen.');
  }
  const jahrInfo = vierstellig((info.werte.JAHR ?? '').trim());
  pruefbaresJahr(jahrInfo, 'des Informationssatzes');
  const befunde: LohnzettelBefund[] = [];
  saetze.slice(1).forEach((satz, i) => {
    if (satz.satzart !== 'L1') {
      throw new EldaError(`Satz ${i + 2}: Satzart ${satz.satzart} ist kein Lohnzettel (L1).`);
    }
    const nummer = i + 1;
    const artl = Number.parseInt((satz.werte.ARTL ?? '').trim(), 10);
    const jalz = vierstellig((satz.werte.JALZ ?? '').trim());
    if (jahrInfo === undefined) pruefbaresJahr(jalz, `von Lohnzettel ${nummer}`);
    const jahr = jahrInfo ?? jalz ?? Number.NaN;
    const tag = tagAus(heute) ?? tagAus((satz.werte.DTUE ?? '').trim());
    const k: Kontext = { w: satz.werte, info: info.werte, version, artl, jahr, heute, tag };
    const wann = { jahr, tag };
    if (!LOHNZETTELARTEN.has(artl)) {
      const regel = l16Regel('F1100', wann) ?? L16_PRUEFKATALOG.get('F1100')![0]!;
      befunde.push(befund(regel, 'F1100', nummer));
      return;
    }
    // In der Reihenfolge der Regeln, je Regel die Zeilen, die ihr zufallen.
    const zeilen = new Map<string, L16Regel[]>();
    for (const code of L16_PRUEFKATALOG.keys()) {
      const kind = code.startsWith('KA');
      for (const r of l16Zeilen(code, wann)) {
        const schluessel = schluesselFuer(r, kind ? KINDREGELN : REGELN);
        if (schluessel !== undefined) zeilen.set(schluessel, [...(zeilen.get(schluessel) ?? []), r]);
      }
    }
    for (const [schluessel, wenn] of Object.entries(REGELN) as [string, Bedingung][]) {
      for (const regel of zeilen.get(schluessel) ?? []) {
        if (anwendbar(regel, k) && wenn(k)) befunde.push(befund(regel, regel.code, nummer));
      }
    }
    for (const kind of range(KINDERBLOECKE)) {
      const buchstabe = String.fromCharCode(64 + kind);
      const f = (name: string): string => kindfeld(name, kind);
      for (const [schluessel, wenn] of Object.entries(KINDREGELN) as [string, Kindbedingung][]) {
        for (const regel of zeilen.get(schluessel) ?? []) {
          if (anwendbar(regel, k) && wenn(k, f))
            befunde.push(befund(regel, `K${buchstabe}${regel.code.slice(2)}`, nummer));
        }
      }
    }
  });
  return befunde;
}

function range(bis: number): number[] {
  return Array.from({ length: bis }, (_, i) => i + 1);
}

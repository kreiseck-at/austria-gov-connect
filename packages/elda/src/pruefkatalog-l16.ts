/**
 * Prüfkatalog des Bundesministeriums für Finanzen für den Lohnzettel L16,
 * Stand 12/2026 – „L16 Prüfkatalog und Struktur", Version 004 vom 01.12.2026,
 * veröffentlicht im Downloadbereich für Dienstgeber auf elda.at
 * (`L16_Pruefkatalog_und_Struktur_V004_20261201.xlsx`, contentid 10008.812057).
 * Kapitel E.13.2 der Organisationsbeschreibung: ELDA prüft „gemäß den
 * Bestimmungen des Bundesministeriums für Finanzen" und retourniert Fehler
 * „mit den vom Bundesministerium für Finanzen festgelegten Fehlercodes".
 *
 * Reines Datenabbild des Blatts „L16 Prüfkatalog": je Zeile Element Nr.,
 * Element, Fehlercode, „Art" (Lohnzettelarten), „Unterbrechung",
 * Fehlerstatus, Indikation, Fehlertext und die Spalten „Von"/„Bis" und
 * „Aktiv"/„Inaktiv". Welche Regeln das Paket tatsächlich nachrechnet, steht in
 * `pruefung-e14.ts`.
 *
 * **Gültigkeit je Zeile.** Ein Code kann mehrere Zeilen haben. Laut Blatt
 * „Erläuterungen" nennen „Von"/„Bis" das Erklärungsjahr, für das die Prüfung
 * ausgeführt wird, „Aktiv"/„Inaktiv" den Tag, ab dem bzw. bis zu dem ELDA sie
 * ausführt. Gelesen wird „Inaktiv" als erster Tag, an dem die Zeile nicht
 * mehr gilt: Wo eine Zeile endet, beginnt die nächste am selben Tag (z. B.
 * `F0800`: Status `P` bis 2027-01-01, ab 2027-01-01 `N`). `<2015` heißt
 * „ohne Untergrenze" (`null`); „Bis" `<2015` steht als 2014.
 *
 * **Codes.** Der Katalog führt die Codes als Zahl (`800`); hier stehen sie wie
 * bisher vierstellig mit „F" (`F0800`). `KA…` (Kinderblock, Kind 1) und
 * `N2…` bleiben, wie sie sind.
 *
 * **Elemente.** Die Spalte „Element" nennt das Feld mit dem Namen des DM-Org
 * (`B243`, `HOTA`). Reservefelder heißen dort nur `RESE`; hier stehen sie mit
 * dem Namen der Feldtabelle (`RESE_51`, `RESE_52`, `RESE_99`, `RESE_140`,
 * `RESE_141`). Fünf Zeilen haben kein Element (`''`): `F0480` und `F0481`
 * (bis 2018) sowie `F9900` und zweimal `F9901` (Finanzamtsnummer). Die Spalte „Element Nr." (`feld`) zählt nach dem Blatt
 * „L16 Mitteilungssatz", nicht nach der Feldtabelle des DM-Org: KZ 210 ist
 * dort 36, im DM-Org Feld 38 (`B210`).
 *
 * **Fehlerstatus und Indikation** stehen wörtlich (`N`, `P`, `G(H)`, `P(I)` …).
 * Das Blatt „Erläuterungen" erklärt `P`, `N`, `T` und `S` (siehe
 * {@link L16_STATUS}), nicht aber `G` und `I`. Vier Zeilen führen keinen
 * Status (zwei zu `F1101`, je eine zu `F1200` und `F9020`): hier `''`.
 *
 * **Fehlertexte** aus der Spalte „Fehlertext". Für `F9080`, `F9110`, `F9213`
 * und `F9802` findet der Katalog keinen Text (`#N/A`); übernommen sind die
 * Texte aus Version 09 vom 17.02.2026. Ohne Text bleiben `F0200`, `F0480`,
 * `F0481`, `F0580`, `F0581` und `F1200`.
 *
 * **Eine Zeile berichtigt:** Beim Vorzeichen zu KZ 260 (Element 69, `V260`)
 * führt das Blatt `6700`, den Code des Vorzeichens zu „Lohnsteuer m. festen
 * Sätzen" (Element 67, `VABL`); der Fehlertext ist eine Formel auf den Code und
 * zeigt deshalb den Text von 6700. Das Blatt „L16 Fehlertexte" derselben Datei
 * führt für Element 69 den Code 6900 „Unzulässiges Vorzeichen zu KZ 260", ebenso
 * Version 09, und die Codes bilden sich sonst aus der Elementnummer. Hier steht
 * die Zeile deshalb als `F6900` mit diesem Text.
 *
 * **Auffälligkeiten des Katalogs**, so übernommen, wie sie dort stehen:
 * `F9633` gilt für die
 * Lohnzettelarten 1 und 8 (Version 09 und `F9632`: 1 und 18); die Bedingung von
 * `N202` nennt Element 1001, Zeile und Text gehören zu 1003. `F9411` hat für das
 * Erklärungsjahr 2026 eine Zeile mit Aktiv = Inaktiv = 2027-01-01, gilt also
 * nie.
 *
 * **Wörtlich anders, als Text und Version 09 sie meinen.** Hier stehen die
 * Bedingungen wörtlich; die Prüfung (`pruefung-e14.ts`) liest sie nach dem
 * Fehlertext und Version 09:
 * - `F1101` (ab 2017): „#99 = "99" und #100 = "5314563"" – Text „diese
 *   Lohnzettelart darf nur von der Bauarbeiter-Urlaubskasse verwendet werden",
 *   Version 09: Finanzamt ungleich 09 und Steuernummer ungleich 5314563; geprüft
 *   wie Version 09, Status ohnehin leer.
 * - `F8602`: „#86 > #85" – Text „Feld ‘Pflegegeld bis’ kleiner ‘Pflegegeld von’",
 *   Version 09 „< Feld 85"; geprüft „bis < von".
 * - `F9122`: „#132 = (blank oder "0") und …" – Text „Pendlereuro ohne
 *   Pendlerpauschale vorhanden"; geprüft: Pendlereuro belegt, Pendlerpauschale nicht.
 * - `F9410`: „#146 != (blank oder "0") oder #146 != numerisch oder …" – der
 *   erste Teil träfe jeden Wert; Version 09: „ungleich ('blank' oder numerisch)";
 *   geprüft: nicht numerisch oder mehr Tage als der Zeitraum.
 * - Blatt `7010`, Abschnitt „Ab 2022": Die Formel `=B20-((30*B19)*0.2)` ergibt
 *   KZ 210 − 6 € × Tage; Text, Version 09 und der Abschnitt „Bis 2018" rechnen
 *   (KZ 210 − 30 € × Tage) × 20 %, so prüft das Paket.
 */

/** Eine Zeile des Katalogs. */
export interface L16Regel {
  /** Fehlercode, z. B. `'F7004'`; im Kinderblock `'KA00'` für Kind 1 (`KB…` für Kind 2 usw.). */
  code: string;
  /** Element Nr. des Katalogs (nicht die Feldnummer des DM-Org). */
  feld: string;
  /** Element mit dem Feldnamen des DM-Org, z. B. `'B243'`; `''`, wo der Katalog keines nennt. */
  element: string;
  /** Spalte „Art" als Liste der Lohnzettelarten; leer, wenn der Katalog keine nennt. */
  lzArten: readonly number[];
  /** Spalte „Unterbrechung": `J`, `N` oder leer, wenn die Zelle leer ist. */
  unterbrechung: 'J' | 'N' | '';
  /** Fehlerstatus, wörtlich; `''`, wo der Katalog keinen führt. */
  status: string;
  /** Indikation, wörtlich. */
  indikation: string;
  /** Fehlertext; fehlt für `F0200`, `F0480`, `F0481`, `F0580`, `F0581` und `F1200`. */
  text: string | undefined;
  /** Erstes Erklärungsjahr, für das die Zeile gilt; `null`: ohne Untergrenze. */
  jahrVon: number | null;
  /** Letztes Erklärungsjahr, für das die Zeile gilt; `null`: ohne Obergrenze. */
  jahrBis: number | null;
  /** Erster Tag, an dem ELDA die Zeile anwendet (`JJJJ-MM-TT`); `null`: seit jeher. */
  aktivAb: string | null;
  /** Erster Tag, an dem ELDA die Zeile nicht mehr anwendet (`JJJJ-MM-TT`); `null`: gilt weiter. */
  inaktivAb: string | null;
}

type Zeile = readonly [
  string,
  string,
  string,
  string,
  'J' | 'N' | '',
  string,
  string,
  string | undefined,
  number | null,
  number | null,
  string | null,
  string | null,
];

function arten(spanne: string): number[] {
  if (spanne === '') return [];
  return spanne.split(',').flatMap((teil) => {
    const [von, bis] = teil.split('-').map(Number);
    if (bis === undefined) return [von!];
    return Array.from({ length: bis - von! + 1 }, (_, i) => von! + i);
  });
}

// Eine Zeile je Zeile des Katalogs, in seiner Reihenfolge:
// Code, Element Nr., Element, Art, Unterbrechung, Status, Indikation, Text, Von, Bis, Aktiv, Inaktiv.
// prettier-ignore
const ZEILEN: readonly Zeile[] = [
  ["F0100", "1", "FSART", "1-24", "J", "N", "N", "Unzulässige Satzart", null, null, null, null],
  ["F0200", "2", "CLADR", "1-24", "J", "N", "N", undefined, null, 2026, null, "2027-01-01"],
  ["F0480", "4", "", "1-24", "J", "N", "N", undefined, null, 2018, null, "2018-12-31"],
  ["F0481", "4", "", "1-24", "J", "N", "N", undefined, null, 2018, null, "2018-12-31"],
  ["F0580", "5", "STNRL", "1-24", "J", "N", "N", undefined, null, 2018, null, "2018-12-31"],
  ["F0581", "5", "STNRL", "1-24", "J", "N", "N", undefined, null, 2018, null, "2018-12-31"],
  ["F0700", "7", "ARTU", "", "J", "N", "N", "Unzulässige Übermittlungsart", null, 2026, null, "2027-01-01"],
  ["F0800", "8", "DTUE", "1-24", "J", "N", "N", "Unzulässiges Übermittlungsdatum", null, null, "2027-01-01", null],
  ["F0800", "8", "DTUE", "1-24", "J", "P", "N", "Unzulässiges Übermittlungsdatum", null, null, null, "2027-01-01"],
  ["F0900", "9", "ZTUE", "1-24", "J", "N", "N", "Unzulässige Übermittlungszeit", null, null, null, null],
  ["F1000", "10", "REFN", "1-24", "J", "N", "N", "Unzulässige Referenznummer", null, null, "2022-11-01", null],
  ["F1000", "10", "REFN", "1-24", "J", "N", "N", "Unzulässige Referenznummer", null, null, null, "2022-11-01"],
  ["F1100", "11", "ARTL", "1-24,99", "J", "N", "N", "Unzulässige Art des Lohnzettels", 2016, null, "2016-01-01", null],
  ["F1100", "11", "ARTL", "1-24,99", "J", "N", "N", "Unzulässige Art des Lohnzettels", 2015, 2015, "2015-01-01", null],
  ["F1100", "11", "ARTL", "1-24,99", "J", "N", "N", "Unzulässige Art des Lohnzettels", null, 2014, null, null],
  ["F1101", "11", "ARTL", "9,17,20-22", "J", "", "", "diese Lohnzettelart darf nur von der Bauarbeiter-Urlaubskasse verwendet werden", 2017, null, "2017-01-01", null],
  ["F1101", "11", "ARTL", "9,17,20-22", "J", "", "", "diese Lohnzettelart darf nur von der Bauarbeiter-Urlaubskasse verwendet werden", null, 2016, null, null],
  ["F1200", "12", "FEHL", "1-24", "J", "", "", undefined, 2018, null, null, null],
  ["F1500", "15", "BELZ", "1-24", "J", "N", "N", "Ungültiger Kalendertag bei Beginn des Zeitraumes", null, null, null, null],
  ["F1501", "15", "BELZ", "1-24", "J", "N", "N", "Ungültiger Monat bei Beginn des Zeitraumes", null, null, null, null],
  ["F1502", "15", "BELZ", "1-24", "J", "I", "N", "Unzulässiges Format der Datumsangabe", null, null, null, null],
  ["F1600", "16", "ENLZ", "1-24", "J", "N", "N", "Ungültiger Kalendertag bei Ende des Zeitraumes", null, null, null, null],
  ["F1601", "16", "ENLZ", "1-24", "J", "N", "N", "Ungültiger Monat bei Ende des Zeitraumes", null, null, null, null],
  ["F1602", "16", "ENLZ", "1-24", "J", "I", "N", "Unzulässiges Format der Datumsangabe", null, null, null, null],
  ["F1700", "17", "JALZ", "1-24", "J", "N", "N", "Ungültige Jahreszahl", null, null, null, null],
  ["F1702", "17", "JALZ", "1-24", "J", "N", "N", "Übermittlung für angegebenes Jahr nicht zulässig", null, null, null, null],
  ["F1703", "17", "JALZ", "1-24", "J", "N", "N", "Übermittlung vor dem Ende des Zeitraums unzulässig (Toleranz 1 Monat)", null, null, null, null],
  ["F1704", "17", "JALZ", "1-24", "J", "N", "N", "Jahr nicht ident mit Informationssatz", null, null, null, null],
  ["F1705", "17", "JALZ", "1-24", "J", "N", "N", "Übermittlung für angegebenes Jahr nicht zulässig", null, null, "2025-12-01", null],
  ["F1706", "17", "JALZ", "1-2,4-5,8-15,17-24", "J", "P", "N", "Übermittlung außerhalb des Aufrollungszeitraumes nicht zulässig", null, null, "2025-12-01", null],
  ["F1800", "18", "SOZS", "1,3-22", "J", "N", "N", "Unzulässige soziale Stellung", null, null, null, null],
  ["F1803", "18", "SOZS", "2,23-24", "J", "N", "N", "Unzulässige soziale Stellung", null, null, null, null],
  ["F1900", "19", "AVLN", "1-24", "J", "N", "N", "Unzulässige lfd. Nummer bei VNR des Arbeitnehmers", null, null, null, null],
  ["F2000", "20", "AGBD", "1-24", "J", "N", "N", "ungültiger Kalendertag bei VNR des Arbeitnehmers", null, null, null, null],
  ["F2001", "20", "AGBD", "1-24", "J", "N", "N", "Ungültige VNR des Arbeitnehmers", null, null, null, null],
  ["F2100", "21", "ANAM", "1-24", "J", "N", "N", "Unzulässiger Wert im Arbeitnehmer-Name", null, null, null, null],
  ["F2300", "23", "AADR", "1-24", "J", "N", "J", "Kein oder unzulässiger Wert in Arbeitnehmer-Adresse", null, null, "2023-01-01", null],
  ["F2300", "23", "AADR", "1-24", "J", "P(I)", "J", "Kein oder unzulässiger Wert in Arbeitnehmer-Adresse", null, null, null, "2023-01-01"],
  ["F2400", "24", "ALKZ", "1-24", "J", "N", "J", "Kein oder unzulässiger Wert in Landeskennung des Arbeitnehmers", null, null, "2023-01-01", null],
  ["F2500", "25", "APLZ", "1-24", "J", "N", "J", "Kein oder unzulässiger Wert in Postleitzahl des Arbeitnehmers", null, null, "2023-01-01", null],
  ["F2600", "26", "AORT", "1-24", "J", "P(I)", "J", "Kein oder unzulässiger Wert in Ort des Arbeitnehmers", null, null, "2023-01-01", null],
  ["F2700", "27", "GESW", "1-24", "J", "P", "N", "Unzulässiger Wert bei Art des Geschlechtes (weiblich)", null, null, null, null],
  ["F2800", "28", "GESM", "1-24", "J", "P", "N", "Unzulässiger Wert bei Art des Geschlechtes (männlich)", null, null, null, null],
  ["F2801", "28", "GESM", "1-24", "J", "P(I)", "N", "Kein oder mehr als ein Geschlecht (weiblich/männlich/divers) ausgewählt", null, null, "2023-01-01", null],
  ["F2801", "28", "GESM", "1-24", "J", "P(I)", "N", "Kein oder mehr als ein Geschlecht (weiblich/männlich/divers) ausgewählt", null, null, null, "2023-01-01"],
  ["F2891", "28a", "GESD", "1-24", "J", "P", "N", "Unzulässiger Wert bei Art des Geschlechtes (divers)", 2020, null, "2020-01-01", null],
  ["F2900", "29", "VOLL", "1-24", "J", "P", "N", "Unzulässiger Wert bei Vollbeschäftigung", null, null, null, null],
  ["F3000", "30", "TEIL", "1-24", "J", "P", "N", "Unzulässiger Wert bei Teilzeitbeschäftigung", null, null, null, null],
  ["F3001", "30", "TEIL", "1-24", "J", "P", "N", "Vollbeschäftigung und Teilzeitbeschaftigung gleich", null, null, null, null],
  ["F3100", "31", "AVAB", "1-24", "J", "N", "N", "Unzulässiger Wert in ‘AVAB’", null, null, "2024-04-01", null],
  ["F3100", "31", "AVAB", "1-24", "J", "P", "N", "Unzulässiger Wert in ‘AVAB’", null, null, null, "2024-04-01"],
  ["F3101", "31", "AVAB", "1-24", "J", "P", "N", "Wert ‘J’ und keine VNR-Partner oder Wert ‘N’ und VNR-Partner vorhanden", null, null, null, null],
  ["F3102", "31", "AVAB", "1-24", "J", "P", "N", "Wert ‘J’ und Anzahl Kinder gemäß § 106 Abs. 1 EStG 1988 nicht  vorhanden", null, null, null, null],
  ["F3200", "32", "PVLN", "1-24", "J", "P(H)", "J,F", "Unzulässige lfd. Nummer bei VNR des Partners", null, null, null, null],
  ["F3300", "33", "PGBD", "1-24", "J", "P(I)", "J", "Ungültige VNR des Partners", null, null, null, null],
  ["F3400", "34", "AEAB", "1-24", "J", "N", "N", "Unzulässiger Wert in ‘AEAB’", null, null, "2024-04-01", null],
  ["F3400", "34", "AEAB", "1-24", "J", "P", "N", "Unzulässiger Wert in ‘AEAB’", null, null, null, "2024-04-01"],
  ["F3401", "34", "AEAB", "1-24", "J", "P", "N", "Wert ‘J’ und Anzahl Kinder gemäß § 106 Abs. 1 EStG 1988 nicht  vorhanden", null, null, null, null],
  ["F3500", "35", "V210", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu KZ 210", null, null, "2022-11-01", null],
  ["F3500", "35", "V210", "1-24", "J", "P", "N", "Unzulässiges Vorzeichen zu KZ 210", null, null, null, "2022-11-01"],
  ["F3600", "36", "B210", "1-24", "J", "N", "N", "Unzulässiger Wert in KZ 210", null, null, null, null],
  ["F3601", "36", "B210", "1-2,4-24", "J", "G", "N,F", "Unzulässiger Wert in KZ 210", null, null, null, null],
  ["F3602", "36", "B210", "1-2,4-24", "J", "G(H)", "J,F", "Stornolohnzettel - Beträge dürfen nur blank oder 0 sein", null, null, null, null],
  ["F3603", "36", "B210", "1-24", "J", "N", "N", "Bruttobezüge (KZ210) dürfen nicht kleiner sein, als die Summe der darin enthaltenen Sachbezüge", 2026, null, "2025-10-01", null],
  ["F3700", "37", "V215", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu KZ 215", null, null, null, null],
  ["F3800", "38", "B215", "1-24", "J", "N", "N", "Unzulässiger Wert in KZ 215", null, null, null, null],
  ["F3801", "38", "B215", "3-7,9-17,19-22", "J", "N", "N", "KZ 215 bei dieser Lohnzettelart unzulässig", null, null, null, null],
  ["F3803", "38", "B215", "1-24", "J", "P(I)", "J", "Steuerfreie Zuschläge bei Pensionisten unzulässig", null, null, null, null],
  ["F3804", "38", "B215", "23", "J", "P", "N", "Keine steuerfreie, begünstigte Auslandstätigkeit bei Bezügen gem. § 68", null, null, null, null],
  ["F3805", "38", "B215", "1-24", "J", "G", "N", "Steuerfreie Bezüge gemäß § 68 (KZ 215) über Maximalwert", 2027, null, "2027-01-01", null],
  ["F3805", "38", "B215", "1-24", "J", "G", "N", "Steuerfreie Bezüge gemäß § 68 (KZ 215) über Maximalwert", 2026, 2026, "2026-02-01", null],
  ["F3805", "38", "B215", "1-24", "J", "G", "N", "Steuerfreie Bezüge gemäß § 68 (KZ 215) über Maximalwert", 2024, 2025, "2023-10-01", null],
  ["F3805", "38", "B215", "1-24", "J", "G", "N", "Steuerfreie Bezüge gemäß § 68 (KZ 215) über Maximalwert", 2023, 2023, "2023-10-01", null],
  ["F3806", "38", "B215", "1-24", "J", "N", "N", "Summe \"Steuerfreie Bezüge gem. § 68 Abs. 1\" und \"Steuerfreie Bezüge gem. § 68 Abs. 2\" stimmt nicht mit KZ 215 \"Steuerfreie Bezüge gem. § 68\" überein", 2026, null, "2025-10-01", null],
  ["F3900", "39", "V220", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu KZ 220", null, null, null, null],
  ["F4000", "40", "B220", "1-24", "J", "N", "N", "Unzulässiger Wert in KZ 220", null, null, null, null],
  ["F4004", "40", "B220", "3-5,15", "J", "P", "N", "Betrag bei KZ 220 ist nicht ein Siebentel der KZ 210", null, null, null, null],
  ["F9330", "40", "B220", "1-2,8,18,23-24", "", "P(I)", "J", "Kontrollsechstel geringer als berücksichtigtes Jahressechstel (§ 77 Abs. 4a EStG) - gesetzliche Ausnahmen wurden bei der Berechnung nicht berücksichtigt", 2023, null, "2023-10-01", null],
  ["F9330", "40", "B220", "1-2,8,18,23-24", "", "P(I)", "J", "Kontrollsechstel geringer als berücksichtigtes Jahressechstel (§ 77 Abs. 4a EStG) - gesetzliche Ausnahmen wurden bei der Berechnung nicht berücksichtigt", 2021, 2022, "2021-01-01", null],
  ["F9330", "40", "B220", "1-2,8,18,23-24", "", "P", "J", "Kontrollsechstel geringer als berücksichtigtes Jahressechstel (§ 77 Abs. 4a EStG) - gesetzliche Ausnahmen wurden bei der Berechnung nicht berücksichtigt", 2020, 2020, "2020-01-01", null],
  ["F4100", "41", "VIEB", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu KZ 230", null, null, null, null],
  ["F4200", "42", "BIEB", "1-24", "J", "N", "N", "Unzulässiger Wert in KZ 230", null, null, null, null],
  ["F4201", "42", "BIEB", "3-6,11-15,17,20,22", "J", "N", "N", "KZ 230 bei dieser Lohnzettelart unzulässig", null, null, null, null],
  ["F4202", "42", "BIEB", "1-24", "J", "N", "N", "Betrag bei KZ 230 kleiner Summe von Betrag KZ 225 und KZ 226", null, null, null, null],
  ["F4300", "43", "V225", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu KZ 225", null, null, null, null],
  ["F4400", "44", "B225", "1-24", "J", "P(H)", "J,F", "Betrag bei KZ 220 und KZ 225 gleich 0 oder blank", null, null, null, null],
  ["F4402", "44", "B225", "3-4", "J", "P(H)", "J,F", "KZ 225 bei dieser Lohnzettelart unzulässig", null, null, null, null],
  ["F4403", "44", "B225", "1-24", "J", "N", "N", "Unzulässiger Wert in KZ 225", null, null, null, null],
  ["F4405", "44", "B225", "1-24", "J", "N", "N", "KZ 225 vorhanden und keine insges. einbeh. SV-Beiträge", null, null, null, null],
  ["F4500", "45", "V226", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu KZ 226", null, null, null, null],
  ["F4600", "46", "B226", "1-24", "J", "N", "N", "KZ 226 vorhanden und keine insges. einbeh. SV-Beiträge", null, null, null, null],
  ["F4602", "46", "B226", "1-24", "J", "N", "N", "Unzulässiger Wert in KZ 226", null, null, null, null],
  ["F4603", "46", "B226", "1-24", "J", "P", "N", "KZ 226 vorhanden und keine Bezüge gem. § 67 Abs. 3-8, Mitarbeitergewinnbeteiligung oder Mitarbeiterprämie eingetragen", 2025, null, "2025-06-01", null],
  ["F4603", "46", "B226", "1-24", "J", "P", "N", "KZ 226 vorhanden und keine Bezüge gem. § 67 Abs. 3-8, Mitarbeitergewinnbeteiligung oder Mitarbeiterprämie eingetragen", null, 2024, null, null],
  ["F4700", "47", "V230", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu ‘Summe SV-Beiträge (KZ230)", null, null, null, null],
  ["F4800", "48", "B230", "1-24", "J", "N", "N", "Betrag KZ 230 rechnerisch unrichtig", null, null, null, null],
  ["F4801", "48", "B230", "1-24", "J", "N", "N", "Unzulässiger Wert in KZ 230", null, null, null, null],
  ["F4802", "48", "B230", "1,8,18", "J", "P", "N", "Wert in KZ 230 über Norm", null, null, null, null],
  ["F4900", "49", "RESE_51", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu KZ 240", null, null, null, null],
  ["F5004", "50", "RESE_52", "1-24", "J", "N", "N", "Landarbeiterfreibetrag ab 2016 nicht mehr zulässig", null, null, null, null],
  ["F5100", "51", "VAUS", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu ‘Auslandstätigkeit’", null, null, null, null],
  ["F5200", "52", "BAUS", "1-24", "J", "N", "N", "Unzulässiger Wert in Betrag ‘Auslandstätigkeit’", null, null, null, null],
  ["F5201", "52", "BAUS", "1-22,24", "J", "N", "N", "‘Auslandstätigkeit’ nur bei Lohnzettelart 16 und 23 zulässig", null, null, null, null],
  ["F5202", "52", "BAUS", "16,23", "J", "N", "N,F", "‘Auslandstätigkeit’ bei soialer Stellung 6 bis 8 unzulässig", null, null, null, null],
  ["F5205", "52", "BAUS", "16,23", "J", "P", "N", "Bei ‘Auslandstätigkeit’ und Lohnzettelart 23 darf die auf den Bezugszahlungszeitraum hochgerechnete monatliche SV Höchstbeitragsgrundlage nicht überschritten werden", 2027, null, "2027-01-01", null],
  ["F5205", "52", "BAUS", "16,23", "J", "P", "N", "Bei ‘Auslandstätigkeit’ und Lohnzettelart 23 darf die auf den Bezugszahlungszeitraum hochgerechnete monatliche SV Höchstbeitragsgrundlage nicht überschritten werden", 2026, 2026, "2025-09-01", null],
  ["F5205", "52", "BAUS", "16,23", "J", "P", "N", "Bei ‘Auslandstätigkeit’ und Lohnzettelart 23 darf die auf den Bezugszahlungszeitraum hochgerechnete monatliche SV Höchstbeitragsgrundlage nicht überschritten werden", 2025, 2025, "2025-10-01", null],
  ["F5205", "52", "BAUS", "16,23", "J", "P", "N", "Bei ‘Auslandstätigkeit’ und Lohnzettelart 23 darf die auf den Bezugszahlungszeitraum hochgerechnete monatliche SV Höchstbeitragsgrundlage nicht überschritten werden", 2024, 2024, "2023-10-01", null],
  ["F5205", "52", "BAUS", "16,23", "J", "P", "N", "Bei ‘Auslandstätigkeit’ und Lohnzettelart 23 darf die auf den Bezugszahlungszeitraum hochgerechnete monatliche SV Höchstbeitragsgrundlage nicht überschritten werden", 2023, 2023, "2023-11-01", null],
  ["F5205", "52", "BAUS", "16,23", "J", "P", "N", "Bei ‘Auslandstätigkeit’ und Lohnzettelart 23 darf die auf den Bezugszahlungszeitraum hochgerechnete monatliche SV Höchstbeitragsgrundlage nicht überschritten werden", 2022, 2022, "2022-01-01", null],
  ["F5205", "52", "BAUS", "23", "J", "P", "N", "Bei ‘Auslandstätigkeit’ und Lohnzettelart 23 darf die auf den Bezugszahlungszeitraum hochgerechnete monatliche SV Höchstbeitragsgrundlage nicht überschritten werden", 2021, 2021, "2021-01-01", null],
  ["F5205", "52", "BAUS", "23", "J", "P", "N", "Bei ‘Auslandstätigkeit’ und Lohnzettelart 23 darf die auf den Bezugszahlungszeitraum hochgerechnete monatliche SV Höchstbeitragsgrundlage nicht überschritten werden", 2020, 2020, "2019-01-01", null],
  ["F5205", "52", "BAUS", "23", "J", "P", "N", "Bei ‘Auslandstätigkeit’ und Lohnzettelart 23 darf die auf den Bezugszahlungszeitraum hochgerechnete monatliche SV Höchstbeitragsgrundlage nicht überschritten werden", 2019, 2019, "2019-01-01", null],
  ["F5300", "53", "VPEN", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu ‘Pendlerpauschale’", null, null, null, null],
  ["F5400", "54", "BPEN", "1-24", "J", "N", "N", "Unzulässiger Wert in Betrag ‘Pendlerpauschale’", null, null, null, null],
  ["F5401", "54", "BPEN", "3-7,9-12,15-17,19-22", "J", "G", "N", "‘Pendlerpauschale’ bei dieser Lohnzettelart unzulässig", null, null, null, null],
  ["F5402", "54", "BPEN", "1-2,8,18,23-24", "N", "N", "N", "‘Pendlerpauschale’ über Maximalwert", 2024, null, "2023-10-01", null],
  ["F5402", "54", "BPEN", "1-2,8,18,23-24", "N", "N", "N", "‘Pendlerpauschale’ über Maximalwert", 2022, 2023, "2022-04-01", null],
  ["F5402", "54", "BPEN", "1-2,8,18,23-24", "N", "N", "N", "‘Pendlerpauschale’ über Maximalwert", null, 2021, null, null],
  ["F5403", "54", "BPEN", "1-2,8,18,23-24", "J", "P", "N", "‘Pendlerpauschale’ bei soz. Stellung 6 bis 8 unzulässig", null, null, null, null],
  ["F5404", "54", "BPEN", "1-2,8,18,23-24", "J", "P", "N", "Pendlerpauschale vorhanden kein Eintrag in Feld Pendlereuro", 2019, null, "2019-01-01", null],
  ["F5500", "55", "VEFB", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu ‘freiwillige Beiträge’", null, null, null, null],
  ["F5600", "56", "BEFB", "1-24", "J", "N", "N", "Unzulässiger Wert in Betrag ‘freiwillige Beiträge’", null, null, null, null],
  ["F5601", "56", "BEFB", "3-7,9-12,15-17,19-22", "J", "P", "J", "‘freiw. Beiträge’ bei dieser Lohnzettelart unzulässig", null, null, null, null],
  ["F5602", "56", "BEFB", "1-2,8,18,23-24", "J", "P", "J", "‘freiw. Beiträge’ nicht im Normbereich", null, null, null, null],
  ["F5700", "57", "VSTF", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu ‘Bezüge mit festen Sätzen’", null, null, null, null],
  ["F5800", "58", "BSTF", "1-24", "J", "N", "N", "Unzulässiger Wert in Betrag ‘Bezüge mit festen Sätzen’", null, null, null, null],
  ["F5801", "58", "BSTF", "3-6,9,11,15,19", "J", "N", "N", "‘Bezüge mit festen Sätzen’ bei dieser Lohnzettelart unzulässig", null, null, null, null],
  ["F5804", "58", "BSTF", "1-24", "J", "P", "N", "Summe aus 'Bezüge gem. § 67 Abs. 3-8’, 'Mitarbeitergewinnbeteiligung' und 'Mitarbeiterprämie (ab 2025)' ist kleiner als KZ 226", 2025, null, "2027-01-01", null],
  ["F5804", "58", "BSTF", "1-24", "J", "P", "N", "Summe aus 'Bezüge gem. § 67 Abs. 3-8’, 'Mitarbeitergewinnbeteiligung' und 'Mitarbeiterprämie (ab 2025)' ist kleiner als KZ 226", 2025, null, "2025-06-01", "2027-01-01"],
  ["F5804", "58", "BSTF", "1-24", "J", "P", "N", "Summe aus 'Bezüge gem. § 67 Abs. 3-8’, 'Mitarbeitergewinnbeteiligung' und 'Mitarbeiterprämie (ab 2025)' ist kleiner als KZ 226", 2022, 2024, "2023-12-01", null],
  ["F5804", "58", "BSTF", "1-24", "J", "P", "N", "Summe aus 'Bezüge gem. § 67 Abs. 3-8’, 'Mitarbeitergewinnbeteiligung' und 'Mitarbeiterprämie (ab 2025)' ist kleiner als KZ 226", 2022, null, "2022-11-01", "2023-12-01"],
  ["F5804", "58", "BSTF", "1-24", "J", "P", "N", "Summe aus 'Bezüge gem. § 67 Abs. 3-8’, 'Mitarbeitergewinnbeteiligung' und 'Mitarbeiterprämie (ab 2025)' ist kleiner als KZ 226", null, 2021, null, null],
  ["F5900", "59", "VSSB", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu ‘Sonstige steuerfreie Bezüge`", null, null, null, null],
  ["F6000", "60", "BSSB", "1-24", "J", "N", "N", "Unzulässiger Wert in Betrag Sonstige steuerfreie Bezüge", null, null, null, null],
  ["F6002", "60", "BSSB", "6", "J", "P", "J", "Unzulässiger Wert in Betrag Sonstige steuerfreie Bezüge", null, null, null, null],
  ["F6100", "61", "V243", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu KZ 243", null, null, null, null],
  ["F6200", "62", "B243", "1-24", "J", "N", "N", "Unzulässiger Wert in KZ 243", null, null, null, null],
  ["F6201", "62", "B243", "1-24", "J", "N", "N", "Betrag KZ 243 rechnerisch unrichtig", 2027, null, "2027-01-01", null],
  ["F6201", "62", "B243", "1-24", "J", "N", "N", "Betrag KZ 243 rechnerisch unrichtig", 2026, 2026, "2026-06-02", null],
  ["F6201", "62", "B243", "1-24", "J", "N", "N", "Betrag KZ 243 rechnerisch unrichtig", 2025, 2025, "2026-06-02", null],
  ["F6201", "62", "B243", "1-24", "J", "N", "N", "Betrag KZ 243 rechnerisch unrichtig", 2024, 2024, "2024-03-01", null],
  ["F6201", "62", "B243", "1-24", "J", "N", "N", "Betrag KZ 243 rechnerisch unrichtig", 2022, 2023, "2022-08-01", null],
  ["F6201", "62", "B243", "1-24", "J", "N", "N", "Betrag KZ 243 rechnerisch unrichtig", null, 2021, "2020-01-01", null],
  ["F6201", "62", "B243", "1-24", "J", "N", "N", "Betrag KZ 243 rechnerisch unrichtig", 2017, 2019, null, "2020-01-01"],
  ["F6201", "62", "B243", "1-24", "J", "N", "N", "Betrag KZ 243 rechnerisch unrichtig", 2016, 2016, "2017-01-01", "2020-01-01"],
  ["F6201", "62", "B243", "1-24", "J", "N", "N", "Betrag KZ 243 rechnerisch unrichtig", null, 2016, null, null],
  ["F6202", "62", "B243", "2,16", "J", "P", "N", "Betrag rechnerisch unrichtig", null, null, null, null],
  ["F6300", "63", "V245", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen KZ 245", null, null, null, null],
  ["F6400", "64", "B245", "1-24", "J", "N", "N", "Unzulässiger Wert in KZ 245", null, null, null, null],
  ["F6401", "64", "B245", "1-24", "J", "N", "N", "Betrag KZ 245 rechnerisch unrichtig", null, null, null, null],
  ["F6402", "64", "B245", "2,16", "J", "P", "J", "KZ 245 muß bei Lohnzettelart 2 und 16 ‘Null’ sein", null, null, null, null],
  ["F6403", "64", "B245", "1,18,23-24", "J", "G", "J,F", "KZ 245 gleich 0 und anrechenbare Lohnsteuer (KZ 260) größer 0", null, null, "2020-01-01", null],
  ["F6403", "64", "B245", "1,18,23-24", "J", "P(H)", "J,F", "KZ 245 gleich 0 und anrechenbare Lohnsteuer (KZ 260) größer 0", null, null, null, "2020-01-01"],
  ["F6404", "64", "B245", "6,11-12,22", "J", "N", "N", "KZ 245 muß bei Lohnzettelart 6, 11, 12 und 22 ‘Null’ sein", null, null, null, null],
  ["F6500", "65", "VIEL", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu ‘insg. einbeh. Lohnsteuer’", null, null, null, null],
  ["F6600", "66", "BIEL", "1-24", "J", "N", "N", "Unzulässiger Wert in Betrag ‘insg. einbeh. Lohnsteuer’", null, null, null, null],
  ["F6601", "66", "BIEL", "5-6,11,15,19", "J", "P", "N", "‘insg. einbeh. Lohnsteuer’ bei dieser Lohnzettelart unzulässig", null, null, "2022-11-01", null],
  ["F6601", "66", "BIEL", "5-6,8,11,15,19", "J", "P", "N", "‘insg. einbeh. Lohnsteuer’ bei dieser Lohnzettelart unzulässig", null, null, null, "2022-11-01"],
  ["F6602", "66", "BIEL", "2,16", "J", "P", "N", "Bei Entwicklungshelfer/innen gem. § 3 Abs 1 Zi 11 EStG lit.b muss das Feld ‘insg. einbeh. Lohnsteuer’ blank oder 0 sein.", null, null, null, null],
  ["F6700", "67", "VABL", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu ‘Lohnsteuer m. festen Sätzen’", null, null, null, null],
  ["F6800", "68", "BABL", "1-24", "J", "N", "N", "Unzulässiger Wert in Betrag ‘Lohnsteuer m. festen Sätzen’", null, null, null, null],
  ["F6801", "68", "BABL", "3-6,9,11,15,19", "J", "N", "N", "‘Lohnst. m. festen Sätzen’ bei dieser Lohnzettelart unzulässig", null, null, null, null],
  ["F6802", "68", "BABL", "1-2,7-8,12,16-18,20-24", "J", "P", "N", "Keine Angabe von Bezügen zu ‘Lohnst. m. festen Sätzen’", null, null, "2027-01-01", null],
  ["F6802", "68", "BABL", "1-24", "J", "P", "N", "Keine Angabe von Bezügen zu ‘Lohnst. m. festen Sätzen’", null, null, null, "2027-01-01"],
  ["F6803", "68", "BABL", "1-24", "J", "G", "N", "\"insg. einbeh. Lohnsteuer\" darf nicht geringer sein als \"Lohnst. m. festen Sätzen\"", null, null, "2025-01-01", null],
  ["F6900", "69", "V260", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu KZ 260", null, null, null, null],
  ["F7000", "70", "B260", "1-24", "J", "N", "N", "Unzulässiger Wert in KZ 260", null, null, null, null],
  ["F7001", "70", "B260", "5-6,11-12,15,19,22", "J", "N", "N", "KZ 260 bei dieser Lohnzettelart unzulässig", null, null, null, null],
  ["F7002", "70", "B260", "1,18,24", "N", "P(F)", "N", "Lohnsteuer zur Bem. Grundlage zu gering (Normverhältnis)", 2027, 2027, "2027-01-01", null],
  ["F7002", "70", "B260", "1,18,24", "N", "P(F)", "N", "Lohnsteuer zur Bem. Grundlage zu gering (Normverhältnis)", 2026, 2026, "2026-01-01", null],
  ["F7002", "70", "B260", "1,18,24", "N", "P(F)", "N", "Lohnsteuer zur Bem. Grundlage zu gering (Normverhältnis)", 2025, 2025, "2025-01-01", null],
  ["F7002", "70", "B260", "1,18,24", "N", "P(F)", "N", "Lohnsteuer zur Bem. Grundlage zu gering (Normverhältnis)", 2024, 2024, "2024-01-01", null],
  ["F7002", "70", "B260", "1,18,24", "N", "P(F)", "N", "Lohnsteuer zur Bem. Grundlage zu gering (Normverhältnis)", 2023, 2023, "2023-01-01", null],
  ["F7002", "70", "B260", "1,18,24", "N", "P(F)", "N", "Lohnsteuer zur Bem. Grundlage zu gering (Normverhältnis)", 2022, 2022, "2022-01-01", null],
  ["F7002", "70", "B260", "1,18,24", "N", "P(F)", "N", "Lohnsteuer zur Bem. Grundlage zu gering (Normverhältnis)", 2020, 2021, "2020-01-01", null],
  ["F7002", "70", "B260", "1,18,24", "N", "P(F)", "N", "Lohnsteuer zur Bem. Grundlage zu gering (Normverhältnis)", 2019, 2019, "2019-01-01", null],
  ["F7002", "70", "B260", "1,18,24", "N", "P(F)", "N", "Lohnsteuer zur Bem. Grundlage zu gering (Normverhältnis)", 2016, 2018, "2016-01-01", null],
  ["F7002", "70", "B260", "1,18,24", "N", "P(F)", "N", "Lohnsteuer zur Bem. Grundlage zu gering (Normverhältnis)", null, 2015, null, null],
  ["F7003", "70", "B260", "1,18,24", "N", "P", "N", "Lohnsteuer zur Bem. Grundlage zu hoch (Normverhältnis)", 2027, 2027, "2027-01-01", null],
  ["F7003", "70", "B260", "1,18,24", "N", "P", "N", "Lohnsteuer zur Bem. Grundlage zu hoch (Normverhältnis)", 2026, 2026, "2026-01-01", null],
  ["F7003", "70", "B260", "1,18,24", "N", "P", "N", "Lohnsteuer zur Bem. Grundlage zu hoch (Normverhältnis)", 2025, 2025, "2025-01-01", null],
  ["F7003", "70", "B260", "1,18,24", "N", "P", "N", "Lohnsteuer zur Bem. Grundlage zu hoch (Normverhältnis)", 2024, 2024, "2024-01-01", null],
  ["F7003", "70", "B260", "1,18,24", "N", "P", "N", "Lohnsteuer zur Bem. Grundlage zu hoch (Normverhältnis)", 2023, 2023, "2023-01-01", null],
  ["F7003", "70", "B260", "1,18,24", "N", "P", "N", "Lohnsteuer zur Bem. Grundlage zu hoch (Normverhältnis)", 2022, 2022, "2022-01-01", null],
  ["F7003", "70", "B260", "1,18,24", "N", "P", "N", "Lohnsteuer zur Bem. Grundlage zu hoch (Normverhältnis)", 2020, 2021, "2020-01-01", null],
  ["F7003", "70", "B260", "1,18,24", "N", "P", "N", "Lohnsteuer zur Bem. Grundlage zu hoch (Normverhältnis)", 2019, 2019, "2019-01-01", null],
  ["F7003", "70", "B260", "1,18,24", "N", "P", "N", "Lohnsteuer zur Bem. Grundlage zu hoch (Normverhältnis)", 2016, 2018, "2016-01-01", null],
  ["F7003", "70", "B260", "1,18,24", "N", "P", "N", "Lohnsteuer zur Bem. Grundlage zu hoch (Normverhältnis)", null, 2015, null, null],
  ["F7004", "70", "B260", "1-24", "J", "N", "N", "KZ 260 aus den beiden Vorfeldern rechnerisch unrichtig", null, null, "2024-09-01", null],
  ["F7004", "70", "B260", "1-24", "J", "N", "N", "KZ 260 aus den beiden Vorfeldern rechnerisch unrichtig", null, null, null, "2024-09-01"],
  ["F7005", "70", "B260", "3-6,9,11,15,19", "J", "P", "N", "Bei dieser Lohnzettelart muss der Betrag der KZ 260 gleich der ‘insg. einb. LSt’ sein", null, null, "2024-09-01", null],
  ["F7005", "70", "B260", "3-6,9,11,15,19", "J", "P", "N", "Bei dieser Lohnzettelart muss der Betrag der KZ 260 gleich der ‘insg. einb. LSt’ sein", null, null, null, "2024-09-01"],
  ["F7006", "70", "B260", "4", "N", "P", "N", "Lohnsteuer weicht zu stark ab (Normverhältnis)", 2024, null, "2024-04-23", null],
  ["F7006", "70", "B260", "4", "N", "P", "N", "Lohnsteuer weicht zu stark ab (Normverhältnis)", 2017, 2023, "2017-01-01", null],
  ["F7006", "70", "B260", "3-4", "N", "I(F)", "N", "Lohnsteuer weicht zu stark ab (Normverhältnis)", null, 2016, null, null],
  ["F7008", "70", "B260", "7", "J", "P", "N", "Lohnsteuer weicht zu stark ab (Normverhältnis)", null, null, null, null],
  ["F7009", "70", "B260", "2,16", "J", "P", "N", "KZ 260 bei Entwicklungshelfer/innen gem. § 3 Abs 1 Zi 11 lit.b EStG unzulässig", null, null, null, null],
  ["F7010", "70", "B260", "3", "N", "P", "N", "Lohnsteuer weicht zu stark ab (Normverhältnis)", 2022, null, "2012-01-01", null],
  ["F7010", "70", "B260", "3", "N", "P", "N", "Lohnsteuer weicht zu stark ab (Normverhältnis)", 2019, 2021, "2019-01-01", null],
  ["F7010", "70", "B260", "3", "N", "P", "N", "Lohnsteuer weicht zu stark ab (Normverhältnis)", 2017, 2018, "2017-01-01", null],
  ["F7011", "70", "B260", "1-24", "N", "P", "N", "Ausländischer Arbeitgeber - Lohnsteuer zur Bem. Grundlage zu gering (Normverhältnis)", null, null, "2023-10-01", null],
  ["F7011", "70", "B260", "1-24", "N", "G", "N", "Ausländischer Arbeitgeber - Lohnsteuer zur Bem. Grundlage zu gering (Normverhältnis)", null, null, "2022-08-01", "2023-10-01"],
  ["F7012", "70", "B260", "1-24", "N", "G(H)", "J,F", "Ausländischer Arbeitgeber - Lohnsteuer zur Bem. Grundlage zu hoch (Normverhältnis)", 2023, null, "2024-04-01", null],
  ["F7012", "70", "B260", "1-24", "N", "G", "N", "Ausländischer Arbeitgeber - Lohnsteuer zur Bem. Grundlage zu hoch (Normverhältnis)", 2023, null, "2022-11-01", "2024-04-01"],
  ["F7013", "70", "B260", "8", "J", "N", "N", "KZ 260 bei dieser Lohnzettelart unzulässig", null, null, "2024-04-01", null],
  ["F7100", "71", "VSOB", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu ‘Sonst. Bezüge lt. LSt-Tarif’", null, null, null, null],
  ["F7200", "72", "BSOB", "1-24", "J", "N", "N", "Unzulässiger Wert in Betrag ‘Sonst. Bezüge lt. LSt-Tarif’", null, null, null, null],
  ["F7201", "72", "BSOB", "4-7,9-15,19,21-22", "J", "P", "N", "‘Sonst. Bez. lt. LSt-Tarif’ bei dieser Lohnzettelart unzulässig", null, null, null, null],
  ["F7202", "72", "BSOB", "1-2,18,23-24", "J", "P(F)", "J", "‘Sonst. Bezüge lt. LSt-Tarif’ über Maximalwert", null, null, null, null],
  ["F7300", "73", "VFB1", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu ‘Freibetrag § 105’", null, null, null, null],
  ["F7400", "74", "BFB1", "1-24", "J", "N", "N", "Unzulässiger Wert in Betrag ‘Freibetrag § 105’", null, null, null, null],
  ["F7401", "74", "BFB1", "3-7,9-17,19-22", "J", "N", "N", "‘Freibetrag § 105’ bei dieser Lohnzettelart unzulässig", null, null, null, null],
  ["F7402", "74", "BFB1", "1-2,8,18,23-24", "N", "P", "N", "‘Freibetrag § 105’ über Maximalwert", null, null, null, null],
  ["F7700", "77", "VFB2", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu ‘Freibetrag § 63’", null, null, null, null],
  ["F7800", "78", "BFB2", "1-24", "J", "N", "N", "Unzulässiger Wert in Betrag ‘Freibetrag § 63’", null, null, null, null],
  ["F7900", "79", "VAUF", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zur Aufrollung ÖGB-Beitrag", null, null, null, null],
  ["F8000", "80", "BAUF", "1-24", "J", "N", "N", "Unzulässiger Wert zur Aufrollung ÖGB-Beitrag", null, null, null, null],
  ["F8001", "80", "BAUF", "3-7,9-17,19-22", "J", "P", "N", "Aufrollung ÖGB-Beitrag bei dieser Lohnzettelart unzulässig", null, null, null, null],
  ["F8002", "80", "BAUF", "1-2,8,18,23-24", "J", "P", "N", "Aufrollung ÖGB-Beitrag nicht im Normbereich", null, null, null, null],
  ["F8100", "81", "VFB3", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu ‘Freibetrag § 35’", null, null, null, null],
  ["F8200", "82", "BFB3", "1-24", "J", "N", "N", "Unzulässiger Wert in Betrag ‘Freibetrag § 35’", null, null, null, null],
  ["F8201", "82", "BFB3", "3-7,9-17,19-22", "J", "N", "N", "‘Freibetrag § 35’ bei dieser Lohnzettelart unzulässig", null, null, null, null],
  ["F8202", "82", "BFB3", "1-2,8,18,23-24", "J", "P", "N", "‘Freibetrag § 35’ über Maximalwert", null, null, null, null],
  ["F8300", "83", "VNEB", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu ‘Nicht zu erfassende Bezüge’", null, null, null, null],
  ["F8400", "84", "BNEB", "1-24", "J", "N", "N", "Unzulässiger Wert in Betrag ‘Nicht zu erfassende Bezüge’", null, null, null, null],
  ["F8500", "85", "PVON", "1-24", "J", "N", "N", "Ungültige Monatsangabe bei ‘Pflegegeld von’", null, null, null, null],
  ["F8501", "85", "PVON", "1-24", "J", "N", "N", "Betrag ´Pflegegeld´ oder ´Pflegegeld bis´ nicht angegeben", null, null, null, null],
  ["F8600", "86", "PBIS", "1-24", "J", "N", "N", "Ungültige Monatsangabe bei 'Pflegegeld bis'", null, null, null, null],
  ["F8601", "86", "PBIS", "1-24", "J", "N", "N", "Betrag ´Pflegegeld´ oder ´Pflegegeld von´ nicht angegeben", null, null, null, null],
  ["F8602", "86", "PBIS", "1-24", "J", "N", "N", "Feld ‘Pflegegeld bis’ kleiner ‘Pflegegeld von’", null, null, null, null],
  ["F8700", "87", "VPFG", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu ‘Bundespflegegeld’", null, null, null, null],
  ["F8800", "88", "BPFG", "1-24", "J", "N", "N", "Unzulässiger Wert in Betrag ‘Bundespflegegeld’", null, null, null, null],
  ["F8801", "88", "BPFG", "2,4-7,9,15-16", "J", "N", "N,F", "‘Bundespflegegeld’ bei dieser Lohnzettelart unzulässig", null, null, null, null],
  ["F8802", "88", "BPFG", "1-24", "J", "P", "N", "Betrag ´Pflegegeld´ vorhanden - ohne Zeitraum", null, null, null, null],
  ["F8900", "89", "VSFB", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu ‘Steuerfreie Bezüge § 26’", null, null, null, null],
  ["F9000", "90", "BSFB", "1-24", "J", "N", "N", "Unzulässiger Wert in Betrag ‘Steuerfreie Bezüge § 26’", null, null, null, null],
  ["F9001", "90", "BSFB", "3-6,9-17,19-22", "J", "P", "N", "‘Steuerfreie Bezüge § 26’ bei dieser Lohnzettelart unzulässig", null, null, null, null],
  ["F9002", "90", "BSFB", "1-24", "J", "P", "J", "‘Steuerfreie Bezüge § 26’ bei soz. Stellung 6 bis 8 unzulässig", null, null, null, null],
  ["F9800", "98", "RESE_99", "1-24", "J", "P", "N", "Unzulässige Datumsangabe bei Sterbedatum", null, null, null, null],
  ["F9801", "98", "RESE_99", "1-24", "J", "I(F)", "J", "Unzulässige Datumsangabe bei Sterbedatum", null, null, null, null],
  ["F9802", "98", "RESE_99", "1-24", "J", "N", "N", "Unzulässige Datumsangabe bei Sterbedatum", null, null, null, null],
  ["F9900", "99", "", "1-24", "J", "N", "N", "FA-Teil des Arbeitgebers ungleich Info-Satz", null, null, null, null],
  ["F9901", "99", "", "1-24", "J", "N", "N", "Ungültiger FA-Teil des Arbeitgebers", null, null, "2023-10-01", null],
  ["F9901", "99", "", "1-24", "J", "N", "N", "Ungültiger FA-Teil des Arbeitgebers", null, null, null, "2023-10-01"],
  ["F9990", "100", "STNRA", "1-24", "J", "N", "N", "STNR-Teil des Arbeitgebers ungleich Info-Satz", null, null, null, null],
  ["F9991", "100", "STNRA", "1-24", "J", "N", "N", "Ungültiger STNR-Teil des Arbeitgebers", null, null, null, null],
  ["F9992", "100", "STNRA", "1-24", "J", "N", "N", "Ungültige Steuernummer des Arbeitgebers", null, null, "2022-10-01", null],
  ["F9020", "102", "ANME", "", "", "", "", "Unzulässiger Wert in 'Anmerkung Unterbrechung Lohnz. ZR'", null, null, null, null],
  ["F9030", "103", "KORR", "1-24", "J", "N", "N", "Unzulässiger Wert in ‘Korrekturindikation", null, null, "2025-12-01", null],
  ["F9030", "103", "KORR", "1-24", "J", "N", "N", "Unzulässiger Wert in ‘Korrekturindikation", null, null, "2021-01-01", "2025-12-01"],
  ["F9030", "103", "KORR", "1-24", "J", "N", "N", "Unzulässiger Wert in ‘Korrekturindikation", null, null, null, "2020-12-31"],
  ["F9031", "103", "KORR", "2-17,19-24", "J", "N", "N", "Korrekturindikation \"A\" bei dieser Lohnzettelart unzulässig", null, null, "2025-12-01", null],
  ["F9043", "110", "ANZK", "1-24", "J", "N", "N", "Unzulässiger Wert in ‘Anzahl der Kinder gemäß § 106 Abs. 1 EStG 1988'", null, null, null, null],
  ["F9042", "110", "ANZK", "1-24", "J", "P", "N", "Wert vorhanden und AVAB/AEAB nicht vorhanden", null, null, null, null],
  ["F1124", "123", "VAPK", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu ‘Arbeitgeberbeiträge an ausländische Pensionskassen’", null, null, null, null],
  ["F1125", "124", "BAPK", "1-24", "J", "N", "", "Unzulässiger Wert in ‘Arbeitgeberbeiträge an ausländische Pensionskassen'", null, null, null, null],
  ["F9050", "125", "EPAB", "1-24", "J", "N", "N", "Unzulässiger Wert beim erhöhten PAB", null, null, null, null],
  ["F9051", "125", "EPAB", "1-24", "J", "P", "N", "erhöhter PAB vorhanden und AVAB ebenfalls beantragt", null, null, "2021-01-01", null],
  ["F9051", "125", "EPAB", "1-24", "J", "P", "N", "erhöhter PAB vorhanden und AVAB ebenfalls beantragt", null, null, null, "2020-12-31"],
  ["F9052", "125", "EPAB", "1-24", "J", "P", "N", "erhöhter PAB vorhanden und keine Versicherungsnummer Ehepartner vorhanden", null, null, "2021-01-01", null],
  ["F9052", "125", "EPAB", "1-24", "J", "P", "N", "erhöhter PAB vorhanden und keine Versicherungsnummer Ehepartner vorhanden", null, null, null, "2020-12-31"],
  ["F9060", "126", "VENT", "1-24", "J", "N", "", "unzulässiges Vorzeichen zu 'Entwicklungshelfer/innen gem § 3 Abs 1 Zi 11 EStG'", null, null, null, null],
  ["F9070", "127", "ENTW", "1-24", "J", "N", "N", "Unzulässiger Wert in ‘Entwicklungshelfer/innen gem § 3 Abs 1 Zi 11 EStG'", null, null, null, null],
  ["F9071", "127", "ENTW", "1,3-15,17-24", "J", "N", "N", "bei LZ-Arten 1,3-7,9-13,15 darf der Betrag nicht größer 0 sein", null, null, null, "2020-12-31"],
  ["F9072", "127", "ENTW", "2,16", "J", "N", "N", "Entwicklungshelfer > 0 und soziale Stellung > 5", null, null, "2021-01-01", null],
  ["F9073", "127", "ENTW", "2,16", "J", "N", "N", "steuerpflichtige Bezüge (KZ 245) vorhanden", null, null, null, "2020-12-31"],
  ["F9080", "128", "VPRE", "1-24", "J", "N", "", "Unzulässiges Vorzeichen in steuerfrei gem § 3 Abs 1 Z 16c EStG", null, null, null, null],
  ["F9091", "129", "PREI", "1-24", "J", "N", "N", "Unzulässiger Wert in 'steuerfrei gem § 3 Abs 1 Z 16c EStG ('Sportlererlass')'", null, null, null, null],
  ["F9092", "129", "PREI", "2-7,9-17,19-24", "J", "P", "N", "Bei LZ-Arten 2-6,7,9-12,14-17,19-23 darf der Betrag nicht größer 0 sein", null, null, null, "2020-12-31"],
  ["F9093", "129", "PREI", "1,8,18,24", "J", "P", "N", "Betrag > gesetzlicher Vorschriften", 2023, null, "2023-10-01", null],
  ["F9093", "129", "PREI", "1,8,18,24", "J", "P", "N", "Betrag > gesetzlicher Vorschriften", null, 2022, "2021-01-01", null],
  ["F9094", "129", "PREI", "1,8,18,24", "J", "N", "N", "soziale Stellung > 5 und Feld 'steuerfrei gem § 3 Abs 1 Z 16c EStG ('Sportlererlass')' vorhanden", null, null, null, "2020-12-31"],
  ["F9100", "130", "WERK", "1-24", "J", "P", "N", "Anzahl Monate > 12", null, null, null, null],
  ["F9101", "130", "WERK", "1-24", "J", "P", "N", "soziale Stellung > 5 und Feld Werkverkehr, Anzahl Kalendermonate' vorhanden", null, null, null, null],
  ["F9110", "131", "VPEND", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen in Pendlereuro", null, null, null, null],
  ["F9120", "132", "BPEND", "1-24", "J", "N", "N", "unzulässiger Wert", null, null, null, null],
  ["F9121", "132", "BPEND", "1-24", "J", "P", "N", "Pendlereuro in ungewöhnlicher Höhe", 2026, null, "2025-10-01", null],
  ["F9121", "132", "BPEND", "1-24", "J", "P", "N", "Pendlereuro in ungewöhnlicher Höhe", 2022, 2025, "2022-04-01", "2025-10-01"],
  ["F9121", "132", "BPEND", "1-24", "J", "P", "N", "Pendlereuro in ungewöhnlicher Höhe", null, 2021, null, "2022-04-01"],
  ["F9122", "132", "BPEND", "1-24", "J", "P", "N", "Pendlereuro ohne Pendlerpauschale vorhanden", 2024, null, "2024-01-01", null],
  ["F9122", "132", "BPEND", "1-24", "J", "N", "N", "Pendlereuro ohne Pendlerpauschale vorhanden", null, 2023, null, null],
  ["F9123", "132", "BPEND", "3-7,9-12,15-17,19-22", "J", "G", "N", "‘Pendlereuro’ bei dieser Lohnzettelart unzulässig", null, null, null, null],
  ["F9130", "133", "UEBMO", "1-24", "J", "N", "N", "Monate > 12", null, null, null, null],
  ["F9160", "136", "LDKZA", "1-24", "J", "N", "N", "unzulässiger Wert", null, null, null, null],
  ["F9161", "136", "LDKZA", "24", "J", "N", "N", "Länderkennung (int. KFZ Kennzeichen) bei LZArt 24 erforderlich", null, null, "2022-03-02", null],
  ["F9161", "136", "LDKZA", "24", "J", "N", "N", "Länderkennung (int. KFZ Kennzeichen) bei LZArt 24 erforderlich", null, null, "2021-06-01", "2022-03-02"],
  ["F9161", "136", "LDKZA", "8,24", "J", "N", "N", "Länderkennung (int. KFZ Kennzeichen) bei LZArt 24 erforderlich", null, null, "2020-01-01", "2021-06-01"],
  ["F9161", "136", "LDKZA", "24", "J", "N", "N", "Länderkennung (int. KFZ Kennzeichen) bei LZArt 24 erforderlich", null, null, null, "2020-01-01"],
  ["F9170", "137", "VWBKB", "1-24", "J", "N", "N", "unzulässiges Vorzeichen zu Werbungskostenpauschale Expatriates", null, null, null, null],
  ["F9171", "138", "WBKB", "1-24", "J", "N", "N", "unzulässiger Wert", null, null, null, null],
  ["F9172", "138", "WBKB", "1-24", "J", "N", "N", "Betrag Werbungskostenpauschale Expatriates über Höchstbetrag", null, null, null, null],
  ["F9173", "138", "WBKB", "1-24", "J", "N", "N", "Betrag Werbungskostenpauschale Expatriates über Höchstbetrag", null, null, null, null],
  ["F9180", "139", "RESE_140", "1-24", "J", "N", "N", "unzulässiges Vorzeichen zu Aushilfskräfte", null, 2019, null, "2020-01-01"],
  ["F9184", "140", "RESE_141", "1-24", "J", "N", "N", "Aushilfskräfte ab 2020 nicht mehr zulässig", null, null, "2020-01-01", null],
  ["F9190", "141", "ERVAB", "1-2,8,18,23-24", "J", "N", "N", "Unzulässiger Wert in 'erhöhter VAB wurde berücksichtigt'", 2019, null, "2019-01-01", null],
  ["F9191", "141", "ERVAB", "3-7,9-17,19-21", "J", "N", "N", "Erhöhter VAB' bei dieser Lohnzettelart nicht zulässig", 2019, null, "2019-01-01", null],
  ["F9192", "141", "ERVAB", "1-2,8,18,23-24", "J", "P", "N", "erhöhter VAB bei KZ 245 über Maximalwert vorhanden", 2026, null, "2025-10-01", null],
  ["F9192", "141", "ERVAB", "1-2,8,18,23-24", "J", "P", "N", "erhöhter VAB bei KZ 245 über Maximalwert vorhanden", 2025, 2025, "2024-09-01", null],
  ["F9192", "141", "ERVAB", "1-2,8,18,23-24", "J", "P", "N", "erhöhter VAB bei KZ 245 über Maximalwert vorhanden", 2024, 2024, "2023-10-01", null],
  ["F9192", "141", "ERVAB", "1-2,8,18,23-24", "J", "P", "N", "erhöhter VAB bei KZ 245 über Maximalwert vorhanden", 2023, 2023, "2022-11-01", null],
  ["F9192", "141", "ERVAB", "1-2,8,18,23-24", "J", "P", "N", "erhöhter VAB bei KZ 245 über Maximalwert vorhanden", 2016, 2022, "2019-01-01", null],
  ["F9193", "141", "ERVAB", "1-2,8,18,23-24", "J", "P", "N", "erhöhter VAB' nur in Kombination mit Pendlerpauschale möglich", 2019, null, "2019-01-01", null],
  ["F9200", "142", "BFABO", "1-2,8,18,23-24", "J", "N", "N", "Unzulässiger Wert in Betrag 'Härteausgleich'", 2019, null, "2019-01-01", null],
  ["F9201", "142", "BFABO", "3-7,9-17,19-21", "J", "N", "N", "Unzulässiger Wert in Betrag 'Härteausgleich'", 2019, null, "2019-01-01", null],
  ["F9202", "142", "BFABO", "1-2,8,18,23-24", "J", "N", "N", "Härteausgleich' bei LZ-Art 2 und 4 - unzulässig", 2019, null, "2019-01-01", null],
  ["F9211", "143", "KFABO", "1-24", "J", "N", "N", "Familienbonus Plus' berücksichtigt und keine Angabe der Anzahl der Kinder", 2019, null, "2020-01-10", null],
  ["F9212", "143", "KFABO", "3-7,9-17,19-21", "J", "N", "N", "Anzahl der Kinder' bei dieser Lohnzettelart nicht zulässig", 2019, null, "2019-01-01", null],
  ["F9213", "143", "KFABO", "1-24", "J", "N", "N", "Anzahl der Kinder stimmt nicht mit Anzahl der Kinderblöcke überein", 2019, null, "2019-11-29", null],
  ["F9220", "144", "VFABO", "1-24", "J", "N", "N", "unzulässiges Vorzeichen zu \"Betrag Fabo+\"", 2019, null, "2027-01-01", null],
  ["F9220", "144", "VFABO", "1-2,8,18,23-24", "J", "N", "N", "unzulässiges Vorzeichen zu \"Betrag Fabo+\"", 2019, null, "2019-01-01", "2027-01-01"],
  ["F9230", "145", "FABO", "1-2,8,18,23-24", "J", "P(I)", "N", "Familienbonus Plus Betrag rechnerisch unrichtig", 2027, null, "2027-01-01", null],
  ["F9230", "145", "FABO", "1-2,8,18,23-24", "J", "P(I)", "N", "Familienbonus Plus Betrag rechnerisch unrichtig", 2019, 2026, "2019-01-01", null],
  ["F9410", "146", "HOTA", "1-2,8,18,23-24", "J", "N", "N", "unzulässiger Wert in \"Telearbeitstage\"", 2021, null, "2027-01-01", null],
  ["F9410", "146", "HOTA", "1-2,8,18,23-24", "J", "N", "N", "unzulässiger Wert in \"Telearbeitstage\"", 2021, 2026, "2022-03-02", "2027-01-01"],
  ["F9410", "146", "HOTA", "1-2,8,18,23-24", "J", "N", "N", "unzulässiger Wert in \"Telearbeitstage\"", 2021, 2026, "2021-12-07", "2022-03-02"],
  ["F9411", "146", "HOTA", "1-2,8,18,23-24", "J", "G", "N", "Telearbeitstage aber Telearbeitsvereinbarung liegt nicht vor", 2027, null, "2027-01-01", null],
  ["F9411", "146", "HOTA", "1-2,8,18,23-24", "J", "G", "N", "Telearbeitstage aber Telearbeitsvereinbarung liegt nicht vor", 2026, null, "2027-01-01", "2027-01-01"],
  ["F9420", "147", "VHOPA", "1-2,8,18,23-24", "J", "N", "N", "Unzulässiges Vorzeichen zu \"Telearbeitspauschale (§ 26 Z 9 lit. a)\"", 2021, null, "2021-12-07", null],
  ["F9430", "148", "HOPA", "1-2,8,18,23-24", "J", "N", "N", "unzulässiger Wert in \"Telearbeitspauschale (§ 26 Z 9 lit. a)\"", 2021, 2026, "2021-12-07", null],
  ["F9431", "148", "HOPA", "1-2,8,18,23-24", "J", "N", "N", "Bei Eingabe eines Betrages Telearbeitspauschale müssen auch Homeofficetage angegeben werden", 2021, 2026, "2021-12-07", null],
  ["F9432", "148", "HOPA", "1-2,8,18,23-24", "J", "P", "N", "\"Telearbeitspauschale (§ 26 Z 9 lit. a)\" über absolutem Maximalwert", 2021, 2026, "2021-12-07", null],
  ["F9433", "148", "HOPA", "1-2,8,18,23-24", "J", "P", "N", "\"Telearbeitspauschale (§ 26 Z 9 lit. a)\" über Tagesmaximalwert", 2021, 2026, "2021-12-07", null],
  ["F9434", "148", "HOPA", "1-24", "J", "N", "N", "\"Telearbeitspauschale (§ 26 Z 9 lit. a)\" in diesem Jahr nicht zulässig", null, null, "2027-01-01", null],
  ["F9440", "149", "VKOUN", "1-2,8,18,23-24", "J", "N", "N", "Unzulässiges Vorzeichen zu Kostenübernahme gem § 26 Z 5 lit. B", 2021, null, "2021-12-07", null],
  ["F9450", "150", "KOUN", "1-2,8,18,23-24", "J", "N", "N", "unzulässiger Wert in \"Kostenübernahme gem § 26 Z 5 lit. B\"", 2021, null, "2021-12-07", null],
  ["F9460", "151", "VMAGB", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu Mitarbeitergewinnbeteiligung gemäß § 3 Abs. 1 Z 35", 2022, null, "2022-04-01", null],
  ["F9470", "152", "MAGB", "1-2,8,18,23-24", "J", "N", "N", "unzulässiger Wert in Mitarbeitergewinnbeteiligung gemäß § 3 Abs. 1 Z 35", 2022, null, "2022-04-01", null],
  ["F9480", "152", "MAGB", "1-2,8,18,23-24", "J", "P", "N", "Mitarbeitergewinnbeteiligung gemäß § 3 Abs. 1 Z 35 größer 3000", 2024, null, "2024-04-01", null],
  ["F9480", "152", "MAGB", "1-2,8,18,23-24", "J", "N", "N", "Mitarbeitergewinnbeteiligung gemäß § 3 Abs. 1 Z 35 größer 3000", 2024, null, "2023-10-01", "2024-04-01"],
  ["F9480", "152", "MAGB", "1-2,8,18,23-24", "J", "N", "N", "Mitarbeitergewinnbeteiligung gemäß § 3 Abs. 1 Z 35 größer 3000", 2022, 2022, "2022-04-01", "2022-11-01"],
  ["F9490", "152", "MAGB", "3-7,9-17,19-22", "J", "N", "N", "Mitarbeitergewinnbeteiligung gemäß § 3 Abs. 1 Z 35 bei dieser Lohnzettelart nicht zulässig", 2022, null, "2022-04-01", null],
  ["F9500", "152", "MAGB", "1-2,8,18,23-24", "J", "N", "N", "Mitarbeitergewinnbeteiligung gemäß § 3 Abs. 1 Z 35 vor 2022", null, null, "2022-04-01", null],
  ["F9510", "152", "MAGB", "1-2,8,18,23-24", "J", "N", "N", "Mitarbeitergewinnbeteiligung größer Bruttobezüge (KZ210)", 2022, null, "2022-04-01", null],
  ["F9520", "153", "FLABZ", "1-24", "J", "N", "N", "Unzulässiger Wert in 'Freiwilliger Lohnsteuerabzug'", 2022, null, "2022-08-01", null],
  ["F9530", "154", "AUEZG", "1-24", "J", "N", "N", "Unzulässiger Wert in 'Außerordentliche Einmalzahlung'", 2022, 2022, "2022-08-01", null],
  ["F9531", "154", "AUEZG", "1-24", "J", "P", "N", "Außerordentliche Einmalzahlung nur bei Pensionisten zulässig", 2022, 2022, "2022-11-01", null],
  ["F9532", "154", "AUEZG", "1-24", "J", "N", "N", "Außerordentliche Einmalzahlung in diesem Jahr nicht zulässig", null, null, "2023-01-01", null],
  ["F9540", "155", "VTEPR", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu Teuerungsprämie gemäß § 124b Z 408", 2022, null, "2022-08-01", null],
  ["F9550", "156", "TEPR", "1-2,8,18,23-24", "J", "N", "N", "Unzulässiger Wert in Teuerungsprämie gemäß § 124b Z 408", 2022, 2023, "2022-08-01", null],
  ["F9551", "156", "TEPR", "1-2,8,18,23-24", "J", "P", "N", "Summe Mitarbeitergewinnbeteiligung gemäß § 3 Abs. 1 Z 35 und Teuerungsprämie gemäß § 124b Z 408 größer 3000", 2022, 2023, "2022-11-01", null],
  ["F9552", "156", "TEPR", "3-7,9-17,19-22", "J", "N", "N", "Teuerungsprämie gemäß § 124b Z 408 bei dieser Lohnzettelart nicht zulässig", null, null, "2022-08-01", null],
  ["F9553", "156", "TEPR", "1-2,8,18,23-24", "J", "N", "N", "Teuerungsprämie gemäß § 124b Z 408 in diesem Jahr nicht zulässig, für 2024 nur \"Mitarbeiterprämie gemäß § 124b Z 447\" zulässig", null, null, "2024-04-01", null],
  ["F9553", "156", "TEPR", "1-2,8,18,23-24", "J", "G", "N", "Teuerungsprämie gemäß § 124b Z 408 in diesem Jahr nicht zulässig, für 2024 nur \"Mitarbeiterprämie gemäß § 124b Z 447\" zulässig", null, null, "2023-10-01", "2024-04-01"],
  ["F9553", "156", "TEPR", "1-2,8,18,23-24", "J", "N", "N", "Teuerungsprämie gemäß § 124b Z 408 in diesem Jahr nicht zulässig, für 2024 nur \"Mitarbeiterprämie gemäß § 124b Z 447\" zulässig", null, null, "2022-08-01", "2023-10-01"],
  ["F9554", "156", "TEPR", "1-2,8,18,23-24", "J", "N", "N", "Teuerungsprämie gemäß § 124b Z 408 größer Bruttobezüge (KZ210)", 2022, 2023, "2022-08-01", null],
  ["F9560", "157", "VMAPR", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu \"Mitarbeiterprämie gemäß § 124b Z 447\" (2024) bzw. \"Mitarbeiterprämie gemäß § 124b Z 478\" (2025)", 2024, null, "2024-01-01", null],
  ["F9570", "158", "MAPR", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Mitarbeiterprämie gemäß § 124b Z 447\" (2024) bzw. \"Mitarbeiterprämie gemäß § 124b Z 478\" (2025)", 2024, null, "2024-01-01", null],
  ["F9571", "158", "MAPR", "1-2,8,18,23-24", "J", "P", "N", "Summe \"Mitarbeitergewinnbeteiligung gemäß § 3 Abs. 1 Z 35\" und \"Mitarbeiterprämie gemäß § 124b Z 447\" (2024) bzw. \"Mitarbeiterprämie gemäß § 124b Z 478\" (2025) größer 3000", 2024, null, "2024-01-01", null],
  ["F9572", "158", "MAPR", "3-7,9-17,19-22", "J", "N", "N", "\"Mitarbeiterprämie gemäß § 124b Z 447\" (2024) bzw. \"Mitarbeiterprämie gemäß § 124b Z 478\" (2025) bei dieser Lohnzettelart nicht zulässig", 2024, null, "2024-01-01", null],
  ["F9573", "158", "MAPR", "1-2,8,18,23-24", "J", "N", "N", "\"Mitarbeiterprämie gemäß § 124b Z 447\" (2024) bzw. \"Mitarbeiterprämie gemäß § 124b Z 478\" (2025) in diesem Jahr nicht zulässig", null, null, "2027-01-01", null],
  ["F9573", "158", "MAPR", "1-2,8,18,23-24", "J", "N", "N", "\"Mitarbeiterprämie gemäß § 124b Z 447\" (2024) bzw. \"Mitarbeiterprämie gemäß § 124b Z 478\" (2025) in diesem Jahr nicht zulässig", null, null, "2024-09-01", "2027-01-01"],
  ["F9573", "158", "MAPR", "1-2,8,18,23-24", "J", "G", "N", "\"Mitarbeiterprämie gemäß § 124b Z 447\" (2024) bzw. \"Mitarbeiterprämie gemäß § 124b Z 478\" (2025) in diesem Jahr nicht zulässig", null, null, "2024-01-01", "2024-09-01"],
  ["F9574", "158", "MAPR", "1-2,8,18,23-24", "J", "N", "N", "\"Mitarbeiterprämie gemäß § 124b Z 447\" (2024) bzw. \"Mitarbeiterprämie gemäß § 124b Z 478\" (2025) größer Bruttobezüge (KZ210)", 2024, null, "2024-01-01", null],
  ["F9575", "158", "MAPR", "1-2,8,18,23-24", "J", "P", "N", "\"Mitarbeiterprämie gemäß § 124b Z 478\" größer 1000", 2025, 2025, "2027-01-01", null],
  ["F9575", "158", "MAPR", "1-2,8,18,23-24", "J", "P", "N", "\"Mitarbeiterprämie gemäß § 124b Z 478\" größer 1000", 2025, 2025, "2025-06-01", "2027-01-01"],
  ["F9576", "158", "MAPR", "1-2,8,18,23-24", "J", "P", "N", "\"Mitarbeiterprämie gemäß § 124b Z 478\" größer 500", 2026, 2026, "2027-01-01", null],
  ["F9580", "159", "STUM", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Gewährung Start-Up-Mitarbeiterbeteiligung im Kalenderjahr in %\"", 2024, null, "2024-01-01", null],
  ["F9581", "159", "STUM", "2-7,9-17,19-22", "J", "N", "N", "\"Gewährung Start-Up-Mitarbeiterbeteiligung im Kalenderjahr in %\" bei dieser Lohnzettelart nicht zulässig", 2024, null, "2024-01-01", null],
  ["F9582", "159", "STUM", "1,8,18,23-24", "J", "N", "N", "\"Gewährung Start-Up-Mitarbeiterbeteiligung im Kalenderjahr in %\" über Maximalwert", 2024, null, "2024-01-01", null],
  ["F9583", "159", "STUM", "1,8,18,23-24", "J", "N", "N", "Gewährung Start-Up-Mitarbeiterbeteiligung vorhanden und \"Gesamte Höhe der Beteiligung zum 31.12. in %\" nicht vorhanden", 2024, null, "2024-01-01", null],
  ["F9590", "160", "STUMJ", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Gesamte Höhe der Beteiligung zum 31.12. in %\"", 2024, null, "2024-01-01", null],
  ["F9591", "160", "STUMJ", "2-7,9-17,19-22", "J", "N", "N", "\"Gesamte Höhe der Beteiligung zum 31.12. in %\" bei dieser Lohnzettelart nicht zulässig", 2024, null, "2024-01-01", null],
  ["F9592", "160", "STUMJ", "1,8,18,23-24", "J", "N", "N", "\"Gesamte Höhe der Beteiligung zum 31.12. in %\" über Maximalwert", 2024, null, "2024-01-01", null],
  ["F9600", "161", "ZF673", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Zufluss nach § 67a Abs. 3\"", 2024, null, "2024-01-01", null],
  ["F9601", "161", "ZF673", "2-7,9-17,19-22", "J", "N", "N", "\"Zufluss nach § 67a Abs. 3\" bei dieser Lohnzettelart nicht zulässig", 2024, null, "2024-01-01", null],
  ["F9602", "161", "ZF673", "1,8,18,23-24", "J", "N", "N", "\"Zufluss nach § 67a Abs. 3 vorhanden\" und weder \"Mit festen Sätzen versteuerte Bezüge gemäß § 67a Abs. 4 Z 2\" noch \"Steuerfreie bzw. mit festen Sätzen versteuerte Bezüge gemäß § 67 Abs. 3 bis 8 (ausgen. § 67 Abs. 5 zweiter TS) und § 67a Abs. 4 Z 2 vor Abzug der SV-Beiträge\" vorhanden", 2024, null, "2024-01-01", null],
  ["F9610", "162", "BDOZ", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Beendigung Dienstverhältnis ohne Zufluss § 67a Abs. 3 Z 2\"", 2024, null, "2024-01-01", null],
  ["F9611", "162", "BDOZ", "2-7,9-17,19-22", "J", "N", "N", "\"Beendigung Dienstverhältnis ohne Zufluss § 67a Abs. 3 Z 2\" bei dieser Lohnzettelart nicht zulässig", 2024, null, "2024-01-01", null],
  ["F9612", "162", "BDOZ", "1,8,18,23-24", "J", "N", "N", "\"Beendigung Dienstverhältnis ohne Zufluss § 67a Abs. 3 Z 2\" vorhanden und \"Mit festen Sätzen versteuerte Bezüge gemäß § 67a Abs. 4 Z 2\" ebenfalls vorhanden", 2024, null, "2024-01-01", null],
  ["F9620", "163", "VFSVB", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu \"Mit festen Sätzen versteuerte Bezüge gemäß § 67a Abs. 4 Z 2 \"", 2024, null, "2024-01-01", null],
  ["F9621", "164", "FSVB", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Mit festen Sätzen versteuerte Bezüge gemäß § 67a Abs. 4 Z 2\"", 2024, null, "2024-01-01", null],
  ["F9622", "164", "FSVB", "2-7,9-17,19-22", "J", "N", "N", "\"Mit festen Sätzen versteuerte Bezüge gemäß § 67a Abs. 4 Z 2\" bei dieser Lohnzettelart nicht zulässig", 2024, null, "2024-01-01", null],
  ["F9623", "164", "FSVB", "1,8,18,23-24", "J", "N", "N", "\"Mit festen Sätzen versteuerte Bezüge gemäß § 67a Abs. 4 Z 2\" vorhanden und \"Nach dem Tarif versteuerte sonstige Bezüge (§ 67 Abs. 2, 5 zweiter TS, 6, 10)\" kleiner 25% der zugeflossenen Start-Up-Mitarbeiterbeteiligung", 2024, null, "2024-01-01", null],
  ["F9624", "164", "FSVB", "1,8,18,23-24", "J", "P", "N", "\"Lohnsteuer mit festen Sätzen gemäß § 67 Abs. 3 bis 8 u. § 67a Abs.4 Z 2 (ausgenommen § 67 Abs. 5 zweiter Teilstrich)\" kleiner 27,5% \"Mit festen Sätzen versteuerte Bezüge gemäß § 67a Abs. 4 Z 2\"", 2024, null, "2024-01-01", null],
  ["F9630", "165", "PLST", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Pauschale Lohnsteuer § 70 Abs. 2 Z 2\"", 2024, null, "2024-01-01", null],
  ["F9631", "165", "PLST", "2-17,19-24", "J", "N", "N", "\"Pauschale Lohnsteuer § 70 Abs. 2 Z 2\" bei dieser Lohnzettelart nicht zulässig", 2024, null, "2024-01-01", null],
  ["F9632", "165", "PLST", "1,18", "J", "P", "N", "Einbehaltene Pauschale Lohnsteuer § 70 Abs. 2 Z 2 kleiner 20% der \"Bruttobezüge gemäß § 25 (ohne § 26 und ohne § 3 Abs. 1 Z 16b)\" (KZ210)", 2024, null, "2024-01-01", null],
  ["F9633", "165", "PLST", "1,8", "J", "N", "N", "Berücksichtigung Alleinverdiener/Alleinerzieherabsetzbetrag und Familienbonus Plus sowie Erhöhter Pensionistenabsetzbetrag bei beschränkter Steuerpflicht nicht zulässig", 2024, null, "2024-01-01", null],
  ["F9640", "166", "VKAKL", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu \"Kostenersatz Aufladen E-Kfz/Anschaffung einer Ladeeinrichtung\"", 2025, null, "2024-08-01", null],
  ["F9650", "167", "KAKL", "1-2,8,18,23-24", "J", "N", "N", "Unzulässiger Wert in \"Kostenersatz Aufladen E-Kfz/Anschaffung einer Ladeeinrichtung\"", 2025, null, "2024-08-01", null],
  ["F9651", "167", "KAKL", "3-7,9-17,19-22", "J", "N", "N", "\"Kostenersatz Aufladen E-Kfz/Anschaffung einer Ladeeinrichtung\" bei dieser Lohnzettelart nicht zulässig", 2025, null, "2024-08-01", null],
  ["F9652", "167", "KAKL", "1-2,8,18,23-24", "J", "N", "N", "\"Kostenersatz Aufladen E-Kfz/Anschaffung einer Ladeeinrichtung\" in diesem Jahr nicht zulässig", null, null, "2025-10-01", null],
  ["F9652", "167", "KAKL", "1-2,8,18,23-24", "J", "N", "N", "\"Kostenersatz Aufladen E-Kfz/Anschaffung einer Ladeeinrichtung\" in diesem Jahr nicht zulässig", null, null, "2025-01-01", "2025-10-01"],
  ["F9660", "168", "VZUKB", "1-24", "J", "N", "N", "Unzulässiges Vorzeichen zu \"Zuschuss zur Kinderbetreuung § 3 Abs. 1 Z 13 lit. b\"", 2025, null, "2024-08-01", null],
  ["F9670", "169", "ZUKB", "1-2,8,18,23-24", "J", "N", "N", "Unzulässiger Wert in \"Zuschuss zur Kinderbetreuung § 3 Abs. 1 Z 13 lit. b\"", 2025, null, "2024-08-01", null],
  ["F9671", "169", "ZUKB", "1-2,8,18,23-24", "J", "N", "N", "\"Zuschuss zur Kinderbetreuung § 3 Abs. 1 Z 13 lit. b\" größer 2000 * \"Anzahl der Kinder mit Zuschuss zur Kinderbetreuung\"", 2025, null, "2024-12-01", null],
  ["F9671", "169", "ZUKB", "1-2,8,18,23-24", "J", "N", "N", "\"Zuschuss zur Kinderbetreuung § 3 Abs. 1 Z 13 lit. b\" größer 2000 * \"Anzahl der Kinder mit Zuschuss zur Kinderbetreuung\"", 2025, null, "2024-08-01", "2024-12-01"],
  ["F9672", "169", "ZUKB", "3-7,9-17,19-22", "J", "N", "N", "\"Zuschuss zur Kinderbetreuung § 3 Abs. 1 Z 13 lit. b\" bei dieser Lohnzettelart nicht zulässig", 2025, null, "2024-08-01", null],
  ["F9673", "169", "ZUKB", "1-2,8,18,23-24", "J", "N", "N", "\"Zuschuss zur Kinderbetreuung § 3 Abs. 1 Z 13 lit. b\" größer Bruttobezüge (KZ210)", 2025, null, "2024-08-01", null],
  ["F9674", "169", "ZUKB", "1-2,8,18,23-24", "J", "N", "N", "\"Zuschuss zur Kinderbetreuung § 3 Abs. 1 Z 13 lit. b\" in diesem Jahr nicht zulässig", null, null, "2025-01-01", null],
  ["F9680", "170", "GEBD", "1-24", "J", "N", "N", "ungültiger oder zukünftiger Kalendertag in Geburtsdatum der*des Arbeitnehmer*in", 2025, null, "2026-02-01", null],
  ["F9680", "170", "GEBD", "1-24", "J", "N", "N", "ungültiger oder zukünftiger Kalendertag in Geburtsdatum der*des Arbeitnehmer*in", 2025, null, "2024-08-01", "2026-02-01"],
  ["F9690", "171", "GEBP", "1-24", "J", "N", "N", "ungültiger oder zukünftiger Kalendertag in Geburtsdatum der*des Partners*in", 2025, null, "2026-02-01", null],
  ["F9690", "171", "GEBP", "1-24", "J", "N", "N", "ungültiger oder zukünftiger Kalendertag in Geburtsdatum der*des Partners*in", 2025, null, "2024-08-01", "2026-02-01"],
  ["F9700", "172", "AKZKB", "1-24", "J", "N", "N", "Unzulässiger Wert in ‘Anzahl der Kinder mit Zuschuss zur Kinderbetreuung'", 2025, null, "2024-12-01", null],
  ["N200", "1001", "BSBKFZ", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Bruttobezüge - Darin enthaltene Sachbezüge Kfz\"", 2026, null, "2027-01-01", null],
  ["F9705", "1001", "BSBKFZ", "1-24", "J", "P", "N", "\"Bruttobezüge - Darin enthaltene Sachbezüge Kfz\" und \"Sachbezug Kfz 0,375%, 1,5%, 2% oder Durchschnittswert\" nur gemeinsam zulässig", 2027, null, "2027-01-01", null],
  ["F9705", "1001", "BSBKFZ", "1-24", "J", "P", "N", "\"Bruttobezüge - Darin enthaltene Sachbezüge Kfz\" und \"Sachbezug Kfz 0,375%, 1,5%, 2% oder Durchschnittswert\" nur gemeinsam zulässig", 2026, 2026, "2026-01-01", null],
  ["F9705", "1001", "BSBKFZ", "1-24", "J", "N", "N", "\"Bruttobezüge - Darin enthaltene Sachbezüge Kfz\" und \"Sachbezug Kfz 0,375%, 1,5%, 2% oder Durchschnittswert\" nur gemeinsam zulässig", 2026, 2026, "2025-10-01", "2026-01-01"],
  ["N201", "1002", "BSBWR", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Bruttobezüge - Darin enthaltene Sachbezüge Wohnraum\"", 2026, null, "2027-01-01", null],
  ["N202", "1003", "BSBSB", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Bruttobezüge - Darin enthaltene sonstige Sachbezüge\"", 2026, null, "2027-01-01", null],
  ["N203", "1004", "SB681", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Steuerfreie Bezüge gem. § 68 Abs. 1\"", 2026, null, "2027-01-01", null],
  ["F9710", "1004", "SB681", "1-24", "J", "G", "N", "\"Steuerfreie Bezüge gem. § 68 Abs. 1\" über Maximalwert", 2026, null, "2025-10-01", null],
  ["N204", "1005", "SB682", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Steuerfreie Bezüge gem. § 68 Abs. 2\"", 2026, null, "2027-01-01", null],
  ["F9715", "1005", "SB682", "1-24", "J", "G", "N", "\"Steuerfreie Bezüge gem. § 68 Abs. 2\" über Maximalwert", 2027, null, "2027-01-01", null],
  ["F9715", "1005", "SB682", "1-24", "J", "G", "N", "\"Steuerfreie Bezüge gem. § 68 Abs. 2\" über Maximalwert", 2026, 2026, "2026-01-01", null],
  ["F9715", "1005", "SB682", "1-24", "J", "G", "N", "\"Steuerfreie Bezüge gem. § 68 Abs. 2\" über Maximalwert", 2026, 2026, "2025-10-01", "2026-01-01"],
  ["N205", "1006", "BZUKG", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Beiträge zur Zukunftssicherung gemäß § 3 Abs. 1 Z 15 lit. a\"", 2026, null, "2027-01-01", null],
  ["F9720", "1006", "BZUKG", "1-24", "J", "P", "N", "\"Beiträge zur Zukunftssicherung gemäß § 3 Abs. 1 Z 15 lit. a\" über Maximalwert", 2026, null, "2025-10-01", null],
  ["N206", "1007", "MAKBG", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Mitarbeiterkapitalbeteiligung gemäß § 3 Abs. 1 Z 15 lit. b\"", 2026, null, "2027-01-01", null],
  ["F9725", "1007", "MAKBG", "1-24", "J", "P", "N", "\"Mitarbeiterkapitalbeteiligung gemäß § 3 Abs. 1 Z 15 lit. b\" über Maximalwert", 2026, null, "2025-10-01", null],
  ["N207", "1008", "MABST", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Mitarbeiterbeteiligungsstiftung gemäß § 3 Abs. 1 Z 15 lit. c und d\"", 2026, null, "2027-01-01", null],
  ["F9730", "1008", "MABST", "1-24", "J", "P", "N", "\"Mitarbeiterbeteiligungsstiftung gemäß § 3 Abs. 1 Z 15 lit. c und d\" über Maximalwert", 2026, null, "2025-10-01", null],
  ["N208", "1009", "ZUCSG", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Zuschüsse zu Carsharing gemäß § 3 Abs. 1 Z 16d\"", 2026, null, "2027-01-01", null],
  ["F9735", "1009", "ZUCSG", "1-24", "J", "P", "N", "\"Zuschüsse zu Carsharing gemäß § 3 Abs. 1 Z 16d\" über Maximalwert", 2026, null, "2025-10-01", null],
  ["N209", "1010", "GUTSC", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Gutscheine gemäß § 3 Abs. 1 Z 17 lit. b\"", 2026, null, "2027-01-01", null],
  ["F9740", "1010", "GUTSC", "1-24", "J", "P", "N", "\"Gutscheine gemäß § 3 Abs. 1 Z 17 lit. b\" über Maximalwert", 2026, null, "2025-10-01", null],
  ["N210", "1011", "MARAB", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Mitarbeiterrabatte gemäß § 3 Abs. 1 Z 21\"", 2026, null, "2027-01-01", null],
  ["F9743", "1011", "MARAB", "1-24", "J", "P", "N", "\"Mitarbeiterrabatte gemäß § 3 Abs. 1 Z 21\" die im Einzelfall 20% übersteigen über Maximalwert", 2026, null, "2025-10-01", null],
  ["F9745", "1012", "SBK00", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Sachbezug Kfz 0%\" nur \"J\", \"N\" oder 'blank' erlaubt", 2026, 2026, "2025-10-01", null],
  ["F9746", "1012", "SBK00", "1-24", "J", "N", "N", "\"Sachbezug Kfz 0%\" in diesem Jahr nicht zulässig", null, null, "2027-01-01", null],
  ["F9750", "1013", "SBK15", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Sachbezug Kfz 1,5%\" nur \"J\", \"N\" oder 'blank' erlaubt", 2026, null, "2025-10-01", null],
  ["F9755", "1014", "SBK20", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Sachbezug Kfz 2%\" nur \"J\", \"N\" oder 'blank' erlaubt", 2026, null, "2025-10-01", null],
  ["F9760", "1015", "SBKDW", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Sachbezug Kfz Durchschnittswert\" nur \"J\", \"N\" oder 'blank' erlaubt", 2026, null, "2025-10-01", null],
  ["N211", "1016", "AKKFZ", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Anschaffungskosten Kfz zum 31.12.\"", 2026, null, "2027-01-01", null],
  ["F9765", "1016", "AKKFZ", "1-24", "J", "P", "N", "\"Sachbezug Kfz\" nur in Kombination mit \"Anschaffungskosten Kfz zum 31.12.\" zulässig", 2027, null, "2027-01-01", null],
  ["F9765", "1016", "AKKFZ", "1-24", "J", "P", "N", "\"Sachbezug Kfz\" nur in Kombination mit \"Anschaffungskosten Kfz zum 31.12.\" zulässig", 2026, 2026, "2026-01-01", null],
  ["F9765", "1016", "AKKFZ", "1-24", "J", "P", "N", "\"Sachbezug Kfz\" nur in Kombination mit \"Anschaffungskosten Kfz zum 31.12.\" zulässig", 2026, 2026, "2025-10-01", "2026-01-01"],
  ["N212", "1017", "KEAKFZ", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Kostenersatz Aufladen E-Kfz\"", 2026, null, "2027-01-01", null],
  ["F9770", "1017", "KEAKFZ", "1-24", "J", "P", "N", "\"Kostenersatz Aufladen E-Kfz\" nur zulässig wenn zumindest eines der Felder \"Sachbezug Kfz 0%\" (2026) oder \"Sachbezug Kfz 0,375%\" (2027) oder \"Sachbezug Kfz Durchschnittswert\" = \"J\"", 2027, null, "2027-01-01", null],
  ["F9770", "1017", "KEAKFZ", "1-24", "J", "P", "N", "\"Kostenersatz Aufladen E-Kfz\" nur zulässig wenn zumindest eines der Felder \"Sachbezug Kfz 0%\" (2026) oder \"Sachbezug Kfz 0,375%\" (2027) oder \"Sachbezug Kfz Durchschnittswert\" = \"J\"", 2026, 2026, "2025-12-01", null],
  ["F9771", "1017", "KEAKFZ", "1-24", "J", "N", "N", "\"Kostenersatz Aufladen E-Kfz\" in diesem Jahr nicht zulässig", null, null, "2025-12-01", null],
  ["N213", "1018", "AGLAG", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Anschaffung einer Ladeeinrichtung\"", 2026, null, "2027-01-01", null],
  ["F9775", "1018", "AGLAG", "1-24", "J", "P", "N", "\"Anschaffung einer Ladeeinrichtung\" nur zulässig wenn zumindest eines der Felder \"Sachbezug Kfz 0%\" (2026) oder \"Sachbezug Kfz 0,375%\" (2027) oder \"Sachbezug Kfz Durchschnittswert\" = \"J\"", 2027, null, "2027-01-01", null],
  ["F9775", "1018", "AGLAG", "1-24", "J", "P", "N", "\"Anschaffung einer Ladeeinrichtung\" nur zulässig wenn zumindest eines der Felder \"Sachbezug Kfz 0%\" (2026) oder \"Sachbezug Kfz 0,375%\" (2027) oder \"Sachbezug Kfz Durchschnittswert\" = \"J\"", 2026, 2026, "2025-12-01", null],
  ["F9780", "1018", "AGLAG", "1-24", "J", "P", "N", "\"Anschaffung einer Ladeeinrichtung\" über Maximalwert", 2026, null, "2025-10-01", null],
  ["F9781", "1018", "AGLAG", "1-24", "J", "N", "N", "\"Anschaffung einer Ladeeinrichtung\" in diesem Jahr nicht zulässig", null, null, "2025-12-01", null],
  ["F9785", "1019", "SBK37", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Sachbezug Kfz 0,375%\" nur \"J\", \"N\" oder 'blank' erlaubt", 2027, null, "2027-01-01", null],
  ["F9786", "1019", "SBK37", "1-24", "J", "N", "N", "\"Sachbezug Kfz 0,375%\" in diesem Jahr nicht zulässig", null, null, "2027-01-01", null],
  ["F9790", "1020", "TALV", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Telearbeitsvereinbarung liegt vor\" nur \"J\", \"N\" oder 'blank' erlaubt", 2027, null, "2027-01-01", null],
  ["N214", "1021", "AKFB", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Aktivitätsfreibetrag gemäß § 105a\"", 2027, null, "2027-01-01", null],
  ["F9795", "1021", "AKFB", "1-24", "J", "G", "N", "\"Aktivitätsfreibetrag gemäß § 105a\" über Maximalwert", 2027, null, "2027-01-01", null],
  ["N215", "1022", "AKFH", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Höhe der begünstigten Einkünfte gem. § 105a\"", 2027, null, "2027-01-01", null],
  ["F9810", "1022", "AKFH", "1-24", "J", "N", "N", "\"Höhe der begünstigten Einkünfte gem. § 105a\" niedriger als \"Aktivitätsfreibetrag gemäß § 105a\"", 2027, null, "2027-01-01", null],
  ["F9811", "1022", "AKFH", "1-24", "J", "N", "N", "\"Aktivitätsfreibetrag gemäß § 105a\" vorhanden, aber keine Angabe in \"Höhe der begünstigten Einkünfte gem. § 105a\"", 2027, null, "2027-01-01", null],
  ["N216", "1023", "AKFK", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Aktivitätsfreibetrag (§105a), Anzahl der Kalendermonate\"", 2027, null, "2027-01-01", null],
  ["F9815", "1023", "AKFK", "1-24", "J", "N", "N", "\"Aktivitätsfreibetrag gemäß § 105a\" vorhanden, aber keine Angabe in \"Aktivitätsfreibetrag (§105a), Anzahl der Kalendermonate\"", 2027, null, "2027-01-01", null],
  ["KA00", "1500", "KFAM", "1-24", "J", "N", "N", "Unzulässiger Wert in 'Kind Familienname'", 2019, null, "2022-11-01", null],
  ["KA00", "1500", "KFAM", "1-24", "J", "P", "N", "Unzulässiger Wert in 'Kind Familienname'", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA00", "1500", "KFAM", "1-24", "J", "N", "N", "Unzulässiger Wert in 'Kind Familienname'", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA01", "1500", "KFAM", "1-24", "J", "N", "N", "Eintrag in Feld 'Familienname Kind' und kein Eintrag in Feld 'Anzahl der Kinder für die der Familienbonus Plus berücksichtigt wurde'", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA02", "1500", "KFAM", "1-24", "J", "N", "N", "Kein Eintrag in Feld 'Familienname Kind' und Einträge in den weiteren Kinderdaten", 2027, null, "2027-01-01", null],
  ["KA02", "1500", "KFAM", "1-24", "J", "N", "N", "Kein Eintrag in Feld 'Familienname Kind' und Einträge in den weiteren Kinderdaten", 2019, 2026, "2022-11-01", null],
  ["KA02", "1500", "KFAM", "1-24", "J", "P", "N", "Kein Eintrag in Feld 'Familienname Kind' und Einträge in den weiteren Kinderdaten", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA02", "1500", "KFAM", "1-24", "J", "N", "N", "Kein Eintrag in Feld 'Familienname Kind' und Einträge in den weiteren Kinderdaten", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA05", "1501", "KVON", "1-24", "J", "N", "N", "Unzulässiger Wert in 'Kind Vorname'", 2019, null, "2022-11-01", null],
  ["KA05", "1501", "KVON", "1-24", "J", "P", "N", "Unzulässiger Wert in 'Kind Vorname'", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA05", "1501", "KVON", "1-24", "J", "N", "N", "Unzulässiger Wert in 'Kind Vorname'", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA10", "1502", "KSTAAT", "1-24", "J", "P", "N", "Es muss ein internationales KFZ Kennzeichen angegeben sein", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA10", "1502", "KSTAAT", "1-24", "J", "N", "N", "Es muss ein internationales KFZ Kennzeichen angegeben sein", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA11", "1502", "KSTAAT", "1-24", "J", "P", "N", "Wohnsitzstaat des Kindes ist 'A' und keine SV Nummer des Kindes angegeben", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA11", "1502", "KSTAAT", "1-24", "J", "N", "N", "Wohnsitzstaat des Kindes ist 'A' und keine SV Nummer des Kindes angegeben", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA12", "1502", "KSTAAT", "1-24", "J", "P", "N", "Familienname Kind angegeben und kein Wohnsitzstaat angeführt", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA12", "1502", "KSTAAT", "1-24", "J", "N", "N", "Familienname Kind angegeben und kein Wohnsitzstaat angeführt", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA15", "1503", "KSTWE", "1-24", "J", "P", "N", "Unzulässiger Wert im Feld 'Wohnsitzstaatwechsel'", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA15", "1503", "KSTWE", "1-24", "J", "N", "N", "Unzulässiger Wert im Feld 'Wohnsitzstaatwechsel'", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA20", "1504", "KVSNR", "1-24", "J", "N", "N", "Ungültige Sozialversicherungsnummer", 2019, null, "2022-11-01", null],
  ["KA20", "1504", "KVSNR", "1-24", "J", "P", "N", "Ungültige Sozialversicherungsnummer", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA20", "1504", "KVSNR", "1-24", "J", "N", "N", "Ungültige Sozialversicherungsnummer", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA21", "1504", "KVSNR", "1-24", "J", "P", "N", "Wohnsitzstaat des Kindes ist 'A' und keine SV Nummer des Kindes angegeben", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA21", "1504", "KVSNR", "1-24", "J", "N", "N", "Wohnsitzstaat des Kindes ist 'A' und keine SV Nummer des Kindes angegeben", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA25", "1505", "KGEBD", "1-24", "J", "N", "N", "ungültiger Kalendertag in Geburtsdatum des Kindes", 2019, null, "2022-11-01", null],
  ["KA25", "1505", "KGEBD", "1-24", "J", "P", "N", "ungültiger Kalendertag in Geburtsdatum des Kindes", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA25", "1505", "KGEBD", "1-24", "J", "N", "N", "ungültiger Kalendertag in Geburtsdatum des Kindes", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA30", "1506", "KAFBZ", "1-24", "J", "N", "N", "unzulässiger Wert in Feld 'Familienbeihilfen Bezieher", 2019, null, "2022-11-01", null],
  ["KA30", "1506", "KAFBZ", "1-24", "J", "P", "N", "unzulässiger Wert in Feld 'Familienbeihilfen Bezieher", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA30", "1506", "KAFBZ", "1-24", "J", "N", "N", "unzulässiger Wert in Feld 'Familienbeihilfen Bezieher", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA31", "1506", "KAFBZ", "1-24", "J", "N", "N", "Feld 'Familienbeihilfenbezieher 'J' und Feld 'Partner Familienbeihilfenbezieher' oder Feld 'Unterhaltszahler ist 'J'", 2019, null, "2022-11-01", null],
  ["KA31", "1506", "KAFBZ", "1-24", "J", "P", "N", "Feld 'Familienbeihilfenbezieher 'J' und Feld 'Partner Familienbeihilfenbezieher' oder Feld 'Unterhaltszahler ist 'J'", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA31", "1506", "KAFBZ", "1-24", "J", "N", "N", "Feld 'Familienbeihilfenbezieher 'J' und Feld 'Partner Familienbeihilfenbezieher' oder Feld 'Unterhaltszahler ist 'J'", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA35", "1507", "KAPFB", "1-24", "J", "N", "N", "unzulässiger Wert in Feld 'Partner des Familienbeihilfen-Beziehers", 2019, null, "2022-11-01", null],
  ["KA35", "1507", "KAPFB", "1-24", "J", "P", "N", "unzulässiger Wert in Feld 'Partner des Familienbeihilfen-Beziehers", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA35", "1507", "KAPFB", "1-24", "J", "N", "N", "unzulässiger Wert in Feld 'Partner des Familienbeihilfen-Beziehers", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA36", "1507", "KAPFB", "1-24", "J", "N", "N", "Feld 'Partner Familienbeihilfenbezieher' 'J' und Feld 'Familienbeihilfenbezieher' oder Feld 'Unterhaltszahler 'J'", 2019, null, "2022-11-01", null],
  ["KA36", "1507", "KAPFB", "1-24", "J", "P", "N", "Feld 'Partner Familienbeihilfenbezieher' 'J' und Feld 'Familienbeihilfenbezieher' oder Feld 'Unterhaltszahler 'J'", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA36", "1507", "KAPFB", "1-24", "J", "N", "N", "Feld 'Partner Familienbeihilfenbezieher' 'J' und Feld 'Familienbeihilfenbezieher' oder Feld 'Unterhaltszahler 'J'", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA40", "1508", "KAUHZ", "1-24", "J", "N", "N", "unzulässiger Wert im Feld 'Unterhaltszahler'", 2019, null, "2022-11-01", null],
  ["KA40", "1508", "KAUHZ", "1-24", "J", "P", "N", "unzulässiger Wert im Feld 'Unterhaltszahler'", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA40", "1508", "KAUHZ", "1-24", "J", "N", "N", "unzulässiger Wert im Feld 'Unterhaltszahler'", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA41", "1508", "KAUHZ", "1-24", "J", "N", "N", "Feld 'Unterhaltszahler' 'J' und Feld 'Familienbeihilfenbezieher' oder Feld 'Partner Familienbeihilfenbezieher' ist 'J'", 2019, null, "2022-11-01", null],
  ["KA41", "1508", "KAUHZ", "1-24", "J", "P", "N", "Feld 'Unterhaltszahler' 'J' und Feld 'Familienbeihilfenbezieher' oder Feld 'Partner Familienbeihilfenbezieher' ist 'J'", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA41", "1508", "KAUHZ", "1-24", "J", "N", "N", "Feld 'Unterhaltszahler' 'J' und Feld 'Familienbeihilfenbezieher' oder Feld 'Partner Familienbeihilfenbezieher' ist 'J'", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA42", "1508", "KAUHZ", "1-24", "J", "N", "N", "Feld 'Familienname Kind' befüllt und kein Eitrag in Feld 'Familienbeihilfenbezieher' oder in Feld 'Partner Familienbeihilfenbezieher' oder in Feld 'Unterhaltszahler'", 2019, null, "2022-11-01", null],
  ["KA42", "1508", "KAUHZ", "1-24", "J", "P", "N", "Feld 'Familienname Kind' befüllt und kein Eitrag in Feld 'Familienbeihilfenbezieher' oder in Feld 'Partner Familienbeihilfenbezieher' oder in Feld 'Unterhaltszahler'", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA42", "1508", "KAUHZ", "1-24", "J", "N", "N", "Feld 'Familienname Kind' befüllt und kein Eitrag in Feld 'Familienbeihilfenbezieher' oder in Feld 'Partner Familienbeihilfenbezieher' oder in Feld 'Unterhaltszahler'", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA45", "1509", "KBGFP", "1-24", "J", "N", "N", "Unzulässiger Eintrag in \"Kind Beginn 100% FABO Plus\"", 2019, null, "2022-11-01", null],
  ["KA45", "1509", "KBGFP", "1-24", "J", "P", "N", "Unzulässiger Eintrag in \"Kind Beginn 100% FABO Plus\"", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA45", "1509", "KBGFP", "1-24", "J", "N", "N", "Unzulässiger Eintrag in \"Kind Beginn 100% FABO Plus\"", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA50", "1510", "KEGFP", "1-24", "J", "N", "N", "Unzulässiger Eintrag in \"Kind Ende 100% FABO Plus\"", 2019, null, "2022-11-01", null],
  ["KA50", "1510", "KEGFP", "1-24", "J", "P", "N", "Unzulässiger Eintrag in \"Kind Ende 100% FABO Plus\"", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA50", "1510", "KEGFP", "1-24", "J", "N", "N", "Unzulässiger Eintrag in \"Kind Ende 100% FABO Plus\"", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA51", "1510", "KEGFP", "1-24", "J", "N", "N", "Beginn und Ende des Zeitraumes \"Kind 100% FABO Plus\" unvereinbar", 2019, null, "2022-11-01", null],
  ["KA51", "1510", "KEGFP", "1-24", "J", "P", "N", "Beginn und Ende des Zeitraumes \"Kind 100% FABO Plus\" unvereinbar", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA51", "1510", "KEGFP", "1-24", "J", "N", "N", "Beginn und Ende des Zeitraumes \"Kind 100% FABO Plus\" unvereinbar", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA55", "1511", "KBHFP", "1-24", "J", "N", "N", "Unzulässiger Eintrag in \"Kind Ende 50% FABO Plus\"", 2019, null, "2022-11-01", null],
  ["KA55", "1511", "KBHFP", "1-24", "J", "P", "N", "Unzulässiger Eintrag in \"Kind Ende 50% FABO Plus\"", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA55", "1511", "KBHFP", "1-24", "J", "N", "N", "Unzulässiger Eintrag in \"Kind Ende 50% FABO Plus\"", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA60", "1512", "KEHFP", "1-24", "J", "N", "N", "Unzulässiger Eintrag in \"Kind Ende 50% FABO Plus\"", 2019, null, "2022-11-01", null],
  ["KA60", "1512", "KEHFP", "1-24", "J", "P", "N", "Unzulässiger Eintrag in \"Kind Ende 50% FABO Plus\"", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA60", "1512", "KEHFP", "1-24", "J", "N", "N", "Unzulässiger Eintrag in \"Kind Ende 50% FABO Plus\"", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA61", "1512", "KEHFP", "1-24", "J", "N", "N", "Beginn und Ende des Zeitraumes \"Kind 50% FABO Plus\" unvereinbar", 2019, null, "2022-11-01", null],
  ["KA61", "1512", "KEHFP", "1-24", "J", "P", "N", "Beginn und Ende des Zeitraumes \"Kind 50% FABO Plus\" unvereinbar", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA61", "1512", "KEHFP", "1-24", "J", "N", "N", "Beginn und Ende des Zeitraumes \"Kind 50% FABO Plus\" unvereinbar", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA62", "1512", "KEHFP", "1-24", "J", "N", "N", "Der Gesamtzeitraum des FABO Plus ist größer als 12 Monate", 2027, null, "2027-01-01", null],
  ["KA62", "1512", "KEHFP", "1-24", "J", "N", "N", "Der Gesamtzeitraum des FABO Plus ist größer als 12 Monate", 2019, 2026, "2027-01-01", null],
  ["KA62", "1512", "KEHFP", "1-24", "J", "N", "N", "Der Gesamtzeitraum des FABO Plus ist größer als 12 Monate", 2019, null, "2022-11-01", "2027-01-01"],
  ["KA62", "1512", "KEHFP", "1-24", "J", "P", "N", "Der Gesamtzeitraum des FABO Plus ist größer als 12 Monate", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA62", "1512", "KEHFP", "1-24", "J", "N", "N", "Der Gesamtzeitraum des FABO Plus ist größer als 12 Monate", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA63", "1512", "KEHFP", "1-24", "J", "N", "N", "'Familienname Kind' angegeben und keine Angabe des Zeitraumes für den der Familienbonus Plus berücksichtigt wurde", 2019, null, "2022-11-01", null],
  ["KA63", "1512", "KEHFP", "1-24", "J", "P", "N", "'Familienname Kind' angegeben und keine Angabe des Zeitraumes für den der Familienbonus Plus berücksichtigt wurde", 2019, null, "2019-11-29", "2022-11-01"],
  ["KA63", "1512", "KEHFP", "1-24", "J", "P", "N", "'Familienname Kind' angegeben und keine Angabe des Zeitraumes für den der Familienbonus Plus berücksichtigt wurde", 2019, null, "2019-01-01", "2019-11-29"],
  ["KA65", "1513", "KBVFP", "1-24", "J", "N", "N", "Unzulässiger Eintrag in \"Kind Beginn 25% FABO Plus\"", 2027, null, "2027-01-01", null],
  ["KA67", "1514", "KEVFP", "1-24", "J", "N", "N", "Unzulässiger Eintrag in \"Kind Ende 25% FABO Plus\"", 2027, null, "2027-01-01", null],
  ["KA68", "1514", "KEVFP", "1-24", "J", "N", "N", "Beginn und Ende des Zeitraumes \"Kind 25% FABO Plus\" unvereinbar", 2027, null, "2027-01-01", null],
  ["KA70", "1515", "KBDFP", "1-24", "J", "N", "N", "Unzulässiger Eintrag in \"Kind Beginn 75% FABO Plus\"", 2027, null, "2027-01-01", null],
  ["KA72", "1516", "KEDFP", "1-24", "J", "N", "N", "Unzulässiger Eintrag in \"Kind Ende 75% FABO Plus\"", 2027, null, "2027-01-01", null],
  ["KA73", "1516", "KEDFP", "1-24", "J", "N", "N", "Beginn und Ende des Zeitraumes \"Kind 75% FABO Plus\" unvereinbar", 2027, null, "2027-01-01", null],
  ["KA75", "1517", "KVRFP", "1-24", "J", "N", "N", "Unzulässiger Wert in \"Kind Variabler FABO Plus (Angabe in %)\"", 2027, null, "2027-01-01", null],
  ["KA80", "1518", "KBRFP", "1-24", "J", "N", "N", "Unzulässiger Eintrag in \"Kind Beginn Variabler FABO Plus\"", 2027, null, "2027-01-01", null],
  ["KA82", "1519", "KERFP", "1-24", "J", "N", "N", "Unzulässiger Eintrag in \"Kind Ende Variabler FABO Plus\"", 2027, null, "2027-01-01", null],
  ["KA83", "1519", "KERFP", "1-24", "J", "N", "N", "Beginn und Ende des Zeitraumes \"Kind Variabler FABO Plus\" unvereinbar", 2027, null, "2027-01-01", null],
];

/** Alle Zeilen des Katalogs, in seiner Reihenfolge. */
export const L16_PRUEFKATALOG_ZEILEN: readonly L16Regel[] = ZEILEN.map(
  ([
    code,
    feld,
    element,
    lz,
    unterbrechung,
    status,
    indikation,
    text,
    jahrVon,
    jahrBis,
    aktivAb,
    inaktivAb,
  ]) => ({
    code,
    feld,
    element,
    lzArten: arten(lz),
    unterbrechung,
    status,
    indikation,
    text,
    jahrVon,
    jahrBis,
    aktivAb,
    inaktivAb,
  }),
);

/** Die Zeilen des Katalogs je Fehlercode, in der Reihenfolge des Katalogs. */
export const L16_PRUEFKATALOG: ReadonlyMap<string, readonly L16Regel[]> = (() => {
  const m = new Map<string, L16Regel[]>();
  for (const r of L16_PRUEFKATALOG_ZEILEN) m.set(r.code, [...(m.get(r.code) ?? []), r]);
  return m;
})();

/** Gilt die Zeile für dieses Erklärungsjahr? Ein ungültiges Jahr erfüllt nur Zeilen ohne Grenzen. */
export function l16RegelGiltFuerJahr(regel: L16Regel, jahr: number): boolean {
  return (
    (regel.jahrVon === null || jahr >= regel.jahrVon) && (regel.jahrBis === null || jahr <= regel.jahrBis)
  );
}

/** Wendet ELDA die Zeile an diesem Tag (`JJJJ-MM-TT`) an? */
export function l16RegelGiltAmTag(regel: L16Regel, tag: string): boolean {
  return (
    (regel.aktivAb === null || tag >= regel.aktivAb) && (regel.inaktivAb === null || tag < regel.inaktivAb)
  );
}

/** Wann eine Regel gesucht wird. */
export interface L16Zeitpunkt {
  /** Erklärungsjahr des Lohnzettels (JALZ). */
  jahr?: number;
  /** Tag, an dem ELDA prüft, als `JJJJ-MM-TT` (Wiener Kalendertag). */
  tag?: string;
}

/**
 * Die Zeilen eines Codes, die für Jahr und Tag gelten, je Element höchstens
 * eine. Ohne Tag gelten nur Zeilen, die der Katalog nicht außer Kraft setzt
 * (ohne „Inaktiv"). Passen zu einem Element mehrere, gilt die zuletzt in Kraft
 * gesetzte: Ohne Tag ist das die Regel, und der Katalog setzt eine ältere Zeile
 * nicht immer inaktiv (`F6201` für Jahre bis 2016 hat zwei Zeilen, die zugleich
 * gelten). Für die Jahre ab 2017 kommt das in Stand 12/2026 nicht vor.
 */
export function l16Zeilen(code: string, wann: L16Zeitpunkt = {}): L16Regel[] {
  const tag = wann.tag;
  const alle = (L16_PRUEFKATALOG.get(code) ?? []).filter(
    (r) =>
      (wann.jahr === undefined || l16RegelGiltFuerJahr(r, wann.jahr)) &&
      (tag === undefined ? r.inaktivAb === null : l16RegelGiltAmTag(r, tag)),
  );
  const jeElement = new Map<string, L16Regel>();
  for (const r of alle) {
    const bisher = jeElement.get(r.element);
    if (bisher === undefined || (r.aktivAb ?? '') > (bisher.aktivAb ?? '')) jeElement.set(r.element, r);
  }
  return [...jeElement.values()];
}

/**
 * Die Katalogzeile zu einem Fehlercode, wie ihn die Mitteilung zum Bestand `LF`
 * liefert. Dort fehlt das „F" des Katalogs: Auf der SIT-Plattform kamen am
 * 13.10.2026 `1706`, `9991` und `7003` (Katalog: `F1706`, `F9991`, `F7003`).
 * Den Code `F6201` führt ELDA mit dem Erklärungsjahr: In der SIT kam
 * `6201_2026` als Fehler; das Jahr gilt dann als `wann.jahr`, wenn keines
 * angegeben ist. Ein Code, der schon so im Katalog steht (`F1706`, `KA20`),
 * wird unverändert gesucht.
 *
 * @param wann Erklärungsjahr und Tag der Prüfung; je genauer, desto sicherer
 *   die Zeile, die ELDA angewendet hat. Ohne Tag die zuletzt in Kraft gesetzte.
 * @returns die Zeile, oder `undefined`, wenn der Katalog den Code für Jahr und
 *   Tag nicht kennt. Ohne Tag auch eine außer Kraft gesetzte Zeile, wenn keine
 *   andere passt: Eine Mitteilung kann einen Code nennen, den ELDA heute nicht
 *   mehr prüft (`F0200` ab 2027).
 */
export function l16Regel(code: string, wann: L16Zeitpunkt = {}): L16Regel | undefined {
  const c = code.trim();
  const mitJahr = /^F?(\d{4})_(\d{4})$/.exec(c);
  const schluessel = mitJahr ? `F${mitJahr[1]}` : /^\d{4}$/.test(c) ? `F${c}` : c;
  const genau: L16Zeitpunkt = {
    jahr: wann.jahr ?? (mitJahr ? Number(mitJahr[2]) : undefined),
    tag: wann.tag,
  };
  const treffer = l16Zeilen(schluessel, genau)[0];
  if (treffer !== undefined || genau.tag !== undefined) return treffer;
  return (L16_PRUEFKATALOG.get(schluessel) ?? [])
    .filter((r) => (genau.jahr === undefined || l16RegelGiltFuerJahr(r, genau.jahr)) && !leereSpanne(r))
    .reduce<L16Regel | undefined>(
      (best, r) => (best === undefined || (r.inaktivAb ?? '') > (best.inaktivAb ?? '') ? r : best),
      undefined,
    );
}

/** Zeile mit Aktiv = Inaktiv (oder später): gilt an keinem Tag. */
function leereSpanne(r: L16Regel): boolean {
  return r.aktivAb !== null && r.inaktivAb !== null && r.aktivAb >= r.inaktivAb;
}

/**
 * Fehlerstatus laut Blatt „Erläuterungen" des Katalogs. `G` und `I` erklärt
 * der Katalog nicht; in der SIT kamen `P`, `P (I)`, `P (H)` und `G` als
 * Warnung (übernommen), `N` als Fehler.
 */
export const L16_STATUS: Readonly<Record<'P' | 'N' | 'T' | 'S', string>> = {
  P: 'Prüfhinweis (Übermittlung ist möglich)',
  N: 'Nichtübernahme (Übermittlung ist nicht möglich)',
  T: 'Technischer Fehler (Übermittlung ist nicht möglich)',
  S: 'Durch Schemavalidierung abgedeckt (Übermittlung ist nicht möglich)',
};

/** Quelle des Katalogs, für Doku und Befunde. */
export const L16_PRUEFKATALOG_QUELLE =
  'L16 Prüfkatalog und Struktur, Version 004 vom 01.12.2026 (Stand 12/2026, elda.at)';

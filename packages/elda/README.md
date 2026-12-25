# @kreiseck/elda

Anbindung an den ELDA Transfer-Webservice v4 (österreichische Sozialversicherung,
Übermittlung von Lohnverrechnungsmeldungen). Selbstgeschriebener SOAP-1.1-Layer auf
Basis von [`@kreiseck/finanzonline-core`](https://www.npmjs.com/package/@kreiseck/finanzonline-core)
(Transport, XML-Parsing) — **keine** eigene Laufzeitabhängigkeit über das hinaus.

Dieses Paket deckt zwei Stufen ab. **Transport:** die drei Methoden des
Transfer-Webservice (`senden`, `ruecksendungenAuflisten`, `empfangen`) samt
Security-Parametern (`securityParameters`, SHA-512-Hash) und Envelope-Bau.
**Meldungsbau:** seit Version 0.3.0 zusätzlich die Sätze der **Versichertenmeldung
reduziert** (Kapitel E.29 der Organisationsbeschreibung) — Anmeldung, Abmeldung,
Änderungsmeldung, Richtigstellungen und Stornos — als fertigen, ISO-8859-15-kodierten
Datenbestand, siehe „Meldungen erzeugen" unten. Die monatliche
Beitragsgrundlagenmeldung (mBGM) ist seit 0.6.0 als Satzschicht enthalten —
Feldtabellen, Pflichtmatrix, Codekataloge und der Zusammenbau für beide
Verfahren (Selbstabrechnung und Vorschreibung). Dazu kommen die
**VSNR-Anforderung** (Kapitel E.30), die **Adresse Versicherter** (Kapitel
E.31), die **Familienhospizkarenz/Pflegekarenz** (Kapitel E.12, Bestand `FH`),
die **Schwerarbeitsmeldung** (Kapitel E.22, Bestand `SM`), der **Antrag auf
zwischenstaatliche Bescheinigung** (Entsendung, PD A1; Kapitel E.27, Bestand
`ES`) und der **Lohnzettel Finanz** (L16, Kapitel E.13/E.14, Bestand `LF`)
samt den Regeln des Prüfkatalogs L16. Seit 0.18.0 außerdem die
**Abrechnung von Krankentransporten** nach der eigenen Organisationsbeschreibung
DKT 2.2 (Fachgebiet 65, Projekt `TK`) — Datei bauen und Retourdatenträger lesen,
siehe „Krankentransport-Abrechnung (DKT)".

## Reifegrad

Der **Transport ist seit 0.5.0 gegen die echte Gegenstelle verifiziert**:
`online-test.elda.at` und `online.elda.at` beantworten einen Aufruf mit
ungültigem API-Key mit einem sauberen `EldaStatusError 557`. Damit stehen
Endpunkte, Envelope, `securityParameters`, SOAPAction und das Auspacken der
Antwort fest.

Zwei Annahmen waren dabei falsch und sind korrigiert:

- **SOAPAction ist leer.** Die WSDL gibt bei allen drei Operationen
  `soapAction=""` vor. Mit dem Methodennamen antwortet ELDA mit einem
  SOAP-Fault („does not match an operation").
- **Die Antwort ist immer MTOM** — `multipart/related; type="application/xop+xml"`,
  auch bei Fehlern und auch ohne Binärdaten. Der ungeöffnete Körper ließ jeden
  XML-Parser mit „Unterminated element(s) in XML" abbrechen.

**Seit 05.08.2026 ist der gesamte Weg live verifiziert** — eine echte
monatliche Beitragsgrundlagenmeldung wurde von der ÖGK übernommen (`status: uebernommen`,
7 von 7 Sätzen). Vier Anläufe waren nötig; alle
drei Abweisungen kamen als Status `403` mit `nicht_uebernommen` und haben
**nichts gebucht**. Beanstandet war nie der Inhalt, sondern immer der Umschlag:

| Code | ELDA-Text | Ursache |
|------|-----------|---------|
| `E6` | Datenuebernehmender Versicherungstraeger (UVST) nicht ED | `UVST` trug den zuständigen Träger statt `ED` (D.2) |
| `E31` | Unbekannte Version (03) der Satzstrukturen für Projekt DM, Bestand MB | `VERS` war die Version aus E.29 statt der aus E.32 |
| `E2` | Falsche Satzlaenge! 1747 anstatt 326 Zeichen | keine Satztrenner — ELDA las die ganze Datei als **eine** Zeile |
| `E2` | Falsche Satzlaenge! 326 anstatt 42 Zeichen | alle Sätze auf das Maximum aufgefüllt statt jeder auf seine eigene Länge |

Daraus das **Bestandsformat, wie es tatsächlich erwartet wird**:

- Die Sätze sind durch **CRLF** getrennt, **ohne** Trenner nach dem letzten.
  Das Dokument sagt es nirgends; der Beleg steht im Fehlerkatalog (Kapitel H.25):
  `W4` lautet „Leerzeile gefunden" — eine Leerzeile setzt zeilenweises Lesen
  voraus. Damit ist auch „Die Übermittlung erfolgt in variabler Satzlänge"
  (C.1) aufgelöst: variabel **innerhalb** eines Bestands.
- **Vorlauf- und Schlusssatz** tragen die größte im Bestand vorkommende
  Satzlänge, **jeder Datensatz seine eigene**. ELDA hat das Satz für Satz
  bestätigt und die erwarteten Längen wörtlich genannt (mBGM: `PS`/`PE` 305,
  `G1` 326, `T1` 42, `BS` 33, `V1` 42) — sie stimmen mit den Feldtabellen
  dieses Pakets überein.
- Encoding **ISO-8859-15**: Kapitel C.2 führt es als Standard für Eingabedaten
  („Fixlängen-Dateien"). Der Dateiheader (C.1.1) ist damit entbehrlich.

**Kapitel H.25 „ELDA-FC" ist die Fundstelle für alle `E`- und `W`-Codes der
Datenübernahme** — im DM-ORG selbst stehen sie nicht, sondern in einem eigenen
PDF (Kapitel H) auf elda.at. Wer eine Abweisung deuten muss, findet dort
`E1`–`E38` und `W1`–`W13` im Klartext.

Ebenfalls live beantwortet:

- Eine **leere Rücksendungsliste** kommt als leeres Array — kein Sonderfall auf
  dem Draht.
- `senden` liefert die **Protokollnummer bei jedem Ausgang** mit, auch bei
  Status `403`; bei `000` zusätzlich `dateiId` und `eldaZeitstempel`.
- Zu **einer** angenommenen mBGM stellt ELDA **zwei** Rücksendungen ein: ein
  `mitteilung_<protokollnummer>.xml` (Status je Satz, Schema
  `elda_mitteilung-3.0.xsd`) und ein Klartext-Protokoll `mbd_<protokollnummer>_<bknr>`
  mit Beträgen, Beschäftigtengruppe und Verrechnungsbasis. Wer nach der ersten
  aufhört, verliert die zweite — beide tragen die Protokollnummer der Sendung im
  Dateinamen.
- Die `md5`-Prüfung gegen die **dekodierten Bytes** hält: drei abgeholte
  Rücksendungen sind ohne `MD5-Abweichung` durchgelaufen.

Auf der SIT-Plattform beantwortet (Oktober 2026, siehe „Was die SIT-Plattform
gezeigt hat"): `<messages>` kommt **mehrfach** vor — eine Fehlerantwort trägt
den Text und daneben `requestId:<Base64>`; `LF` als Satztrenner wird dort
**genauso angenommen** wie `CRLF`. Offen bleibt, ob `datei.dateiTyp` numerisch
kommt (so die Tabelle in Abschnitt 4.2) oder als Text wie `XML` (so die
Beispiel-Ausgabe in Abschnitt 7.4.3.3 desselben Dokuments — das Dokument
widerspricht sich hier selbst, deshalb reicht dieses Paket den Wert unverändert
als `string` durch).

Status `404` bei `empfangen` ist **keine** offene Frage mehr: Die Status-Tabelle
in Abschnitt 6 führt den Code für `EmpfangenResult` ausdrücklich als nicht
zutreffend, und Abschnitt 3.6 listet ihn dort ebenfalls nicht. Er wird deshalb
geworfen, nicht als `nochInArbeit` durchgereicht. Sollte der Kundentest zeigen,
dass ELDA ihn bei `empfangen` doch schickt, gehört er mitsamt seiner dann
belegten Bedeutung wieder in die Karte — bis dahin wäre ein stilles
`nochInArbeit` genau die Falle, vor der der Rest dieses Abschnitts warnt: Der
Aufrufer pollte endlos, statt laut zu scheitern.

An all diesen Stellen schlägt der Client bewusst laut fehl, statt stillschweigend
leere oder halb geparste Daten zu liefern — eine falsche Annahme fällt damit beim
ersten echten Aufruf auf und nicht erst in den Daten.

Der **Meldungsbau** (Abschnitt „Meldungen erzeugen" unten) ist je Meldungsart
unterschiedlich weit belegt:

| Meldungsart | Bestand | Gegen ELDA gelaufen |
| ----------- | ------- | ------------------- |
| Versichertenmeldung reduziert (E.29) | `VR` | SIT-Plattform, Oktober 2026 |
| Monatliche Beitragsgrundlagenmeldung (E.32) | `MB` | Produktion seit 05.08.2026, SIT-Plattform |
| VSNR-Anforderung (E.30), Adresse Versicherter (E.31) | `VS`, `AV` | SIT-Plattform, Oktober 2026 |
| Familienhospizkarenz/Pflegekarenz (E.12), Schwerarbeitsmeldung (E.22) | `FH`, `SM` | SIT-Plattform, Oktober 2026 (Meldung und Storno) |
| Antrag auf zwischenstaatliche Bescheinigung (E.27) | `ES` | SIT-Plattform, Oktober 2026 (E1–E5, EA, Storno) |
| Lohnzettel Finanz (E.13/E.14) | `LF` | SIT-Plattform, Oktober 2026 |
| Krankentransport-Abrechnung (DKT 2.2, eigenes Dokument) | Projekt `TK`, Bestand `TK`/`T1` | nie gesendet |

Was nicht gelaufen ist, stützt sich auf die Feldtabellen, Pflichtmatrizen und
Prüfkataloge — und, wo das Dokument welche abdruckt, auf dessen Beispiele. Bei
E.29 sind das die 28 durchgerechneten Beispiele aus Kapitel E.29.2 der
Organisationsbeschreibung (`beispiele-e29.test.ts`) — jede dort abgedruckte
Wert-Tabelle ist als Test erfasst und ausschließlich mit den im Dokument
genannten Werten bestückt. Eine Fehldeutung der Spezifikation, die bereits im
Dokument selbst durchgerechnet ist, würde also auffallen; eine Fehldeutung an
einer Stelle, die keines der 28 Beispiele berührt, bliebe dagegen unentdeckt.

Die früher offenste Stelle — ob die Sätze eines Bestands ohne Trenner
aneinandergereiht erwartet werden — ist seit August 2026 beantwortet (siehe
„Reifegrad"): Sätze werden durch `CRLF` getrennt, jeder in seiner eigenen
Länge; die SIT-Plattform nimmt auch `LF` an. Weiter ungeklärt: ob
MTOM/XOP-Fragen
aus der Transport-Schicht (siehe oben) sich auf einen Meldungsbestand als
Anhang genauso auswirken; und ob die in diesem Paket ergänzte Regel zu `REFV`
(fehlt die VSNR bei Abmeldung, Änderungsmeldung oder Richtigstellung Anmeldung,
muss neben dem Geburtsdatum auch `REFV` belegt sein, siehe unten) tatsächlich
so von ELDA durchgesetzt wird — sie ist aus Kapitel E.30.2 abgeleitet, aber in
keinem der 28 Beispiele belegt: Alle 28 geben durchweg die VSNR an, keines
prüft den Fall „VSNR fehlt" durch.

### Der Live-Check gegen den Kundentest

Für genau diese offenen Punkte liegt im Repository ein Live-Check
(`test/live/live-check.js`, `npm run test:live` — **nicht** Teil von
`npm test`). Er läuft gegen den echten ELDA-Kundentest, wird ausschließlich über
Umgebungsvariablen gesteuert und übersprungen, solange keine Zugangsdaten
gesetzt sind. Standardmäßig ruft er nur `ruecksendungenAuflisten` auf, weil das
nichts verändert; `senden` (legt echte Daten im Konto an) und `empfangen`
(verbraucht die Rücksendung endgültig) laufen je nur nach einer eigenen,
ausdrücklichen Freigabe. `empfangen` holt dabei ausschließlich die Rücksendung
zur eigenen Sendung aus demselben Lauf oder eine ausdrücklich genannte
Protokollnummer — nie einen Eintrag aus der abgefragten Liste, denn der wäre
fast sicher ein fremdes Verarbeitungsprotokoll und nach dem Abholen für dessen
Empfänger verloren. Ein Befund gilt zudem nur dann als beantwortet, wenn der
zugehörige Aufruf wirklich gelungen ist; sonst steht dort „Frage offen" samt
Status. Der Kopf des Skripts nennt alle Variablen.

## Installation

```bash
npm install @kreiseck/elda
```

Node ≥ 20.18.

## Zugangsdaten und Umgebungen

Für `createEldaTransfer` werden drei Zugangsdaten benötigt:

- **Seriennummer** — vergeben bei der ELDA-Registrierung.
- **Kundenpasswort** — entweder als `kundenpasswort` im Klartext (wird intern zu
  SHA-512 hex lowercase gehasht, wie von ELDA gefordert) **oder** als fertiger
  Hash `kundenpasswortHash`. Genau eines von beiden, siehe unten.
- **API-Key** — separat **bei ELDA anfordern**, unabhängig von Seriennummer/Kundenpasswort.

Diese Felder sind Pflicht: Fehlt eines oder ist es leer, wirft
`createEldaTransfer` bereits beim Bauen einen `EldaError` — ohne diese Prüfung
würde ELDA jeden Aufruf nur mit einem kryptischen Status `558` beantworten.

### Nur den Hash speichern, nicht das Passwort

Auf die Leitung geht ausschließlich der SHA-512-Hash des Kundenpassworts; das
Klartextpasswort wird nach der Eingabe nie wieder gebraucht. Wer Zugangsdaten
dauerhaft ablegt — etwa ein Mandantensystem, in dem der Kunde seine ELDA-Daten
einmal einträgt —, sollte deshalb **nur den Hash** ablegen und ihn als
`kundenpasswortHash` übergeben. Bei einem Einbruch in den Datenbestand ist dann
zwar der ELDA-Zugang kompromittiert, nicht aber das Passwort des Kunden selbst,
das erfahrungsgemäß anderswo wiederverwendet ist.

Gehasht wird an der Eingabestelle mit `hashKundenpasswort` — dieselbe Regel, die
der Client intern anwendet:

```ts
import { createEldaTransfer, hashKundenpasswort } from '@kreiseck/elda';

// einmal bei der Eingabe: nur das Ergebnis speichern, nicht das Passwort
const kundenpasswortHash = hashKundenpasswort(eingabeAusDemFormular);

// später bei jedem Aufruf
const elda = createEldaTransfer({
  seriennummer,
  kundenpasswortHash, // statt kundenpasswort
  apiKey,
  umgebung: 'produktion',
});
```

`kundenpasswort` und `kundenpasswortHash` schließen einander aus: Genau eines von
beiden muss gesetzt sein, sonst wirft `createEldaTransfer` (auch aus JavaScript
heraus, nicht nur beim Übersetzen). Der Hash wird zudem auf seine Form geprüft —
genau 128 Hexziffern in Kleinschreibung. Ein abgeschnittener oder
großgeschriebener Digest fällt damit sofort auf und nicht erst als ELDA-Status
`558`, der von einem echten Passwortfehler nicht zu unterscheiden wäre.

`umgebung` bestimmt zusätzlich den Endpoint (`ELDA_ENDPOINTS`) und ist ebenfalls
**Pflicht** — bewusst **ohne** Produktions-Default: ein vergessenes Feld darf
nicht versehentlich echte Meldungen in den Echtbetrieb schicken.

| Umgebung     | Zweck                                  |
| ------------ | --------------------------------------- |
| `produktion` | Echtbetrieb                             |
| `kundentest` | ELDA-Kundentestsystem                   |
| `sit`        | ELDA-Systemintegrationstest              |

Alternativ kann `endpoint` explizit gesetzt werden (hat Vorrang vor `umgebung`,
z. B. für einen abweichenden Proxy) — dann ist `umgebung` optional.

## End-to-End-Beispiel

```ts
import { createEldaTransfer, findeRuecksendung } from '@kreiseck/elda';

const elda = createEldaTransfer({
  seriennummer: 'DEINE_SERIENNUMMER',
  kundenpasswort: 'DEIN_KUNDENPASSWORT', // Klartext; wird intern SHA-512-gehasht
  apiKey: 'DEIN_API_KEY',                // bei ELDA anfordern
  umgebung: 'kundentest',                // Pflicht: 'produktion' | 'kundentest' | 'sit'
});

// 1) Meldung senden. Falsche Zugangsdaten oder ein ungültiger Dateiname werfen —
//    ein vergessener Statuscheck ist damit nicht mehr möglich.
const gesendet = await elda.senden({ dateiName: 'mbgm.xml', inhalt: meldungsXml });
if (gesendet.zustand === 'duplikat') {
  // ELDA hatte die Datei schon (z. B. Wiederholung nach Timeout) — kein Fehler.
}
const meineNr = gesendet.protokollnummer; // persistieren!

// 2) später: Warteschlange der Rücksendungen leeren
for (const rs of await elda.ruecksendungenAuflisten()) {
  const erg = await elda.empfangen(rs.protokollnummer); // einmalig, unwiderruflich
  if (erg.zustand === 'datei') {
    speichere(erg.datei.inhalt); // Buffer mit dem Protokoll-XML — erst sichern, dann parsen
  }
}

// 3) gezielt die Rücksendung zu einer eigenen Sendung suchen
const meine = findeRuecksendung(meineNr!, await elda.ruecksendungenAuflisten());
```

**Zu `findeRuecksendung`:** Der Vergleich ist ziffernscharf — die Protokollnummer
darf im `dateiName` weder links noch rechts von einer weiteren Ziffer stehen.
ELDA vergibt fortlaufende Nummern, `1557643` ist damit Präfix von `15576431`; ein
reiner Teilstring-Vergleich würde die falsche Rücksendung liefern, und die wäre
nach dem `empfangen` unwiederbringlich verbraucht. Eine leere Protokollnummer
wirft einen `EldaError`, statt irgendeine fremde Rücksendung zu liefern.

## `senden` mit `zustand: 'angenommen'` heißt „empfangen", nicht „verarbeitet"

`senden` kehrt nur zurück, wenn ELDA die Datei entgegengenommen hat — dafür gibt
es kein `ok`-Feld mehr, sondern `zustand`. `'angenommen'` (Status `000`) bedeutet
nur, dass ELDA die Datei **entgegengenommen** hat. Die **fachliche Verarbeitung**
läuft asynchron und das Ergebnis kommt erst später — abrufbar über
`ruecksendungenAuflisten` (+ `findeRuecksendung`) und `empfangen`. Ein technisch
angenommener Sendevorgang kann fachlich trotzdem scheitern (z. B. Status `403`,
siehe Tabelle unten — der wirft dann allerdings als `EldaStatusError`, weil er
kein von `senden` behandelbarer Zustand ist).

## Status-Codes (`ELDA_STATUS`)

Alle Antworten tragen einen `statusCode` aus `serviceResult.statusCode`. Die
folgende Tabelle ist die vollständige Liste aus der Spec; die Spalte „Zustand"
zeigt, wo ein Code bei `senden`/`empfangen`/`ruecksendungenAuflisten` als
`zustand` zurückkommt — überall sonst wirft die Methode einen `EldaStatusError`.

| Code  | Bedeutung                                                          | Zustand bei          |
| ----- | ------------------------------------------------------------------- | --------------------- |
| `000` | OK                                                                   | `senden`: `angenommen`, `empfangen`: `datei`, `ruecksendungenAuflisten`: Liste |
| `500` | Interner Verarbeitungsfehler                                         | wirft überall |
| `551` | Request abgelaufen (created älter als 60 Sekunden)                   | wirft überall |
| `552` | Nonce wurde bereits verwendet                                        | wirft überall |
| `553` | Seriennummer für dieses Service nicht berechtigt                     | wirft überall |
| `554` | Nonce nicht gesetzt                                                  | wirft überall |
| `555` | created nicht gesetzt                                                | wirft überall |
| `557` | API-Key ungültig                                                     | wirft überall |
| `558` | Seriennummer und/oder Kundenpasswort falsch                          | wirft überall |
| `559` | Unerlaubter Content-Type                                             | wirft überall |
| `401` | dateiName zu lang (max 255)                                          | wirft (nur bei `senden` relevant) |
| `402` | dateiName nicht gesetzt                                              | wirft (nur bei `senden` relevant) |
| `403` | Datei nicht verarbeitet (auslösender Fehlercode in der Meldung)      | wirft (nur bei `senden` relevant) |
| `404` | Datei wird noch verarbeitet (Verarbeitung > 40 Sekunden)              | `senden`: `nochInArbeit`; bei `empfangen` laut Spec nicht vorgesehen → wirft |
| `405` | Datei ist Duplikat (Protokollnummer des Originals in der Meldung)     | `senden`: `duplikat` |
| `406` | Datei mit Protokollnummer nicht vorhanden                             | `empfangen`: `nichtVorhanden` |
| `407` | Keine Berechtigung, Datei zu empfangen (Seriennummer stimmt nicht überein) | wirft (nur bei `empfangen` relevant) |
| `408` | Datei laut Protokollnummer wurde bereits empfangen                   | `empfangen`: `bereitsEmpfangen` |

Beobachtet auf der SIT-Plattform (Oktober 2026):

- `551` heißt wörtlich „created älter als **60 Sekunden**". Geht die Uhr des
  Rechners mehr als eine Minute falsch, scheitert jeder Aufruf damit — der
  Zeitstempel wird bei jedem Aufruf neu gesetzt, das Problem ist die Uhr.
- Ein leeres `created` beantwortet ELDA nicht mit `555`, sondern mit einem
  SOAP-Fault „Ungueltiger Request: java.lang.IllegalArgumentException"
  (`FonSoapFaultError`).
- `500` kam dort bei `ruecksendungenAuflisten` mit **leerer** Outbox — laut
  ELDA ein Fehler der SIT, behoben mit der Testversion Oktober 2026, in
  Produktion nicht vorhanden. Seit dem 12.10.2026 antwortet die SIT dort mit
  `000`. Die Antwort trug neben dem Text eine zweite
  `<messages>` mit `requestId:<Base64>`; darin stehen eine UUID, die
  Seriennummer und eine Zahl — wer Mitschnitte speichert, schwärzt sie.
- `405` (Duplikat) kam **nie**: Dieselbe Datei, byte-gleich mit derselben
  Datenträgernummer und denselben Referenzwerten, wurde zweimal mit `000`
  angenommen (07.10. und erneut 12.10.2026), und auch das Clearing meldete
  nichts — ebenso am 14.10.2026, als das Original schon verarbeitet war. Die
  ELDA-FAQ für Dienstgeber nennt für die Produktion `E17` „Datei … ist bereits
  vorhanden" (identischer Inhalt, bereits erfolgreich verarbeitet). Gegen
  Doppelversand schützt sich der Absender selbst.
- `559` kam nie: ELDA nimmt die Anfrage auch mit `Content-Type: application/xml`
  an (zuletzt 12.10.2026). Ebenso blieb ein leeres `created` am 12.10.2026 beim
  SOAP-Fault statt `555`.

## Fehler oder Zustand?

Nur die Codes, die ein Aufrufer sinnvoll und ohne Rückfrage weiterverarbeiten
kann, kommen als `zustand` zurück (siehe Tabelle oben) — dafür gibt es dann kein
`ok`-Feld, sondern eine über `zustand` verengbare Vereinigung (`Gesendet`,
`Empfangen`). Erwartete Zustände wie `'duplikat'` oder `'nochInArbeit'` sind kein
Kontrollfluss über Ausnahmen: Sie treten im Normalbetrieb regelmäßig auf und
sollen nicht per `try/catch` behandelt werden müssen.

Alle übrigen Status-Codes — falsche Zugangsdaten, abgelaufener Request,
ungültiger Dateiname, interner Fehler — wirft die Methode als `EldaStatusError`.
Das ist bewusst so: Ein nicht vorgesehener Status-Code an der Aufrufstelle zu
übersehen (weil niemand ihn behandelt hat) wäre ein stiller Fehler; als Ausnahme
lässt er sich nicht überzeugend ignorieren. `EldaStatusError` trägt `statusCode`,
die Klartext-`meldung` von ELDA und das vollständige rohe `ergebnis` — es geht
nichts verloren.

## Volle Kontrolle: `elda.roh`

Wer lieber jede Entscheidung selbst trifft — z. B. um einen Status-Code
loggen, aber trotzdem weiterlaufen zu lassen, den die Komfortschicht werfen
würde — greift auf die rohe Variante zu. Sie nutzt denselben Transport und
dieselbe Konfiguration wie `elda`, wirft aber nie bei fachlichen Status-Codes:

```ts
const erg = await elda.roh.senden({ dateiName: 'mbgm.xml', inhalt: meldungsXml });
if (!erg.ok) {
  // erg.statusCode, erg.meldung — nichts wird geworfen, alles selbst entscheiden
}
```

`elda.roh` ist vom Typ `EldaTransferRoh` und lässt sich auch unabhängig von
`createEldaTransfer` direkt über `createEldaTransferRoh(config)` erzeugen.

## `empfangen` ist unwiderruflich

`empfangen` holt eine Rücksendung **einmalig** — danach gilt sie bei ELDA als
abgeholt und ist über ihre Protokollnummer nicht mehr abrufbar. Der Inhalt muss
deshalb gesichert sein, bevor mit ihm weitergearbeitet wird (z. B. bevor er
geparst wird und das Parsen scheitern könnte).

Daraus folgen zwei Dinge, die in diesem Paket bewusst anders sind als bei den
übrigen Methoden: `transport.retries` gilt hier nicht (siehe „`retries` gilt für
`empfangen` nicht"), und eine leere oder fehlende Protokollnummer wirft einen
`EldaError`, statt einen sinnlosen Request abzusetzen — ELDA beantwortete den mit
`406` („nicht vorhanden"), was von einer echten Fehladressierung nicht zu
unterscheiden wäre.

Drei Fehlerfälle rund um `empfangen` sind absichtlich **kein** stilles
Wegwerfen von Inhalt:

- Meldet die Antwort `zustand: 'datei'` (Status `000`), aber ohne `<datei>`,
  wirft `empfangen` einen `EldaProtocolError` — die Rücksendung gilt bei ELDA
  bereits als abgeholt, ohne dass ein Inhalt vorläge, und das wird nicht als
  leeres Ergebnis durchgereicht.
- Liefert ELDA umgekehrt eine `<datei>` zu einem Status-Code, der dafür gar
  nicht vorgesehen ist, wirft `empfangen` einen Fehler, statt den
  mitgelieferten Inhalt kommentarlos zu verwerfen — welche Fehlerklasse das
  ist, hängt vom Status-Code ab: Ist der Code selbst ein von `empfangen`
  behandelter Zustand ohne vorgesehene `<datei>` (z. B. `408`, „bereits
  empfangen"), meldet `empfangen` einen `EldaProtocolError`. Ist der Code
  dagegen ohnehin kein behandelbarer Zustand (z. B. `407`, „keine
  Berechtigung"), wirft bereits die Zustandsprüfung zuerst einen
  `EldaStatusError` — auch der trägt die widersprüchliche `<datei>` über
  `ergebnis.datei` weiter.
- Ist das `<serviceResult>` unbrauchbar (fehlender oder leerer `<statusCode>`),
  wird die `<datei>` trotzdem **zuerst** gelesen und hängt am Fehler. Ohne
  Status-Code lässt sich Erfolg nicht von Fehlschlag unterscheiden — die
  Zustellung ist aber verbraucht, und die Bytes liegen bereits in der Antwort.

In **allen** Fällen hängt das bereits von ELDA ausgelieferte rohe
Ergebnisobjekt am Fehler (`err.ergebnis`, ggf. mit `ergebnis.datei`) — der
Inhalt ist damit aus dem Fehler selbst wiederherstellbar. Ein erneuter Aufruf
von `empfangen` ist dagegen **kein** verlässlicher Weg, den Inhalt zu holen:
`empfangen` ist einmalig, die Rücksendung gilt bereits als abgeholt, und ein
zweiter Versuch liefert nur noch `bereitsEmpfangen` — ohne die Datei. Auf der
SIT-Plattform belegt (07.10.2026): Ein zweites `empfangen` derselben
Protokollnummer antwortet mit `408` „Rücksendung … wurde bereits abgeholt."
Wer eine Rücksendung verliert, findet sie danach nur noch in ELDA-Online.

## Rücksendungen lesen

Zu jeder angenommenen Sendung stellt ELDA **nach wenigen Sekunden** zwei
Rücksendungen ein, eine je Sendung, nicht je Meldung:

| Datei | Art | Inhalt |
|---|---|---|
| `mitteilung_<Protokollnummer>.xml` | `mitteilung` | ob ELDA die Meldungen **formal** übernommen hat — je Bestand und je Meldung (Referenznummer, Zeile) |
| `mbd_<Protokollnummer>_<Beitragskontonummer>` | `protokoll` | dasselbe als Klartext-Protokoll (ISO-8859-15) mit Beträgen, Beschäftigtengruppe, Verrechnungsbasis; bei der Versichertenmeldung zusätzlich eine Bestätigung für Dienstgeber und Dienstnehmer |
| `cm_<Nummer>.xml` | `clearing` | **erst nach der fachlichen Verarbeitung** beim Träger, wenn etwas zu klären ist: Clearing-Datensatz 2.0 |
| `es_<UIDM>_<Nummer>.pdf` | `bescheinigung` | zu einem Antrag auf zwischenstaatliche Bescheinigung (Kapitel E.27): die amtssignierte PDF-Ausfertigung, etwa PD A1; zugeordnet über die UIDM des Antrags (`art.uidm`). Auf der SIT kam sie zu übernommenen Anträgen am nächsten Testtag (13.10.2026). Nach einem Storno kommt eine zweite PDF **mit derselben UIDM** — die Storno-Bestätigung („… ziehen die … ausgestellte Bescheinigung PD A1 zurück"); am Dateinamen ist sie von der Bescheinigung nicht zu unterscheiden, nur am Inhalt |

```ts
import { artDerRuecksendung, liesMitteilung, liesClearing, MELDUNG_STATUS } from '@kreiseck/elda';

const art = artDerRuecksendung(eintrag.dateiName);
const datei = (await elda.empfangen(eintrag.protokollnummer)).datei; // vorher sichern!

if (art.art === 'mitteilung') {
  const m = liesMitteilung(datei.inhalt);
  // m.status 'uebernommen' | 'teilweise_uebernommen' | 'nicht_uebernommen' | 'offen'
  for (const meldung of m.meldungen) {
    for (const c of meldung.codes) console.log(meldung.referenznummer, c.typ, c.code, c.text);
  }
}
if (art.art === 'clearing') {
  for (const fall of liesClearing(datei.inhalt)) {
    const status = fall.meldung.inhalt?.meldungStatus; // 'VA' → MELDUNG_STATUS.VA = 'verarbeitet'
    for (const info of fall.meldung.inhalt?.informationen ?? []) {
      console.log(fall.referenzwert, info.code, info.text); // z. B. VW1942 „Die Abmeldung wurde nicht verarbeitet …"
    }
  }
}
```

**`uebernommen` heißt nicht „verarbeitet".** Die Mitteilung sagt nur, dass ELDA
die Meldung formal angenommen hat. Ob der Träger sie fachlich verarbeitet hat,
steht allein im Clearing — eine Abmeldung kam auf der SIT als `uebernommen`
zurück und einen Tag später als Clearingfall `VW1942` „nicht verarbeitet".
Wer nur Mitteilungen auswertet, zeigt Meldungen als erledigt an, die es nicht
sind.

**Zuordnung.** Mitteilung und Protokoll tragen die Protokollnummer der eigenen
Sendung im Dateinamen — dafür ist `findeRuecksendung` da. Ein Clearing-Datensatz
trägt dagegen seine **eigene** Nummer; er gehört über `Dialogfall.referenzwert`
zu einer Meldung (dem `REFW`, mit dem sie gesendet wurde). Clearingfälle, die
der Träger selbst anlegt (Mahnung, mBGM von Amts wegen), tragen einen internen
Referenzwert und keinen der eigenen Meldungen.

**Clearing-Datensatz 2.0.** Je Datei eine `dialogfallListe` mit bis zu 1000
Dialogfällen; jeder trägt die Meldungsinfo und einen Base64-kodierten Inhalt
(`MVB_CLEARING_2_0_0`) mit Status und einer oder mehreren
Clearing-Informationen. `liesClearing` dekodiert ihn; eine andere
Inhaltsversion bleibt roh in `meldung.inhaltRoh`. Die Bedeutungen:

| Feld | Werte |
|---|---|
| `zustellungsgrund` | `M` gemeldet, `U` urgiert, `O` obsolet gesetzt |
| `dringlichkeit` | `D` dringend, Handlung nötig · `K` Kontrollfall, Meldung kontrollieren · `N` nicht dringend |
| `meldungStatus` | `NV` nicht verarbeitet · `IA` in Arbeit · `VA` verarbeitet · `ST` storniert |
| `meldungStatusZusatz` | Selbstabrechnung: `NB` nicht verbucht, `OB` noch nicht verbucht, `VB` verbucht, `TB` teilweise verbucht · Vorschreibung: `NV`, `OV`, `VV` (Verrechnung nicht / noch nicht / möglich) |

Den Rückfragetext liefert der Datensatz selbst (`informationTextFachsystem`),
die eingesetzten Werte stehen in `daten`. Die vollständige Liste aller Codes
samt Dringlichkeit und empfohlener Handlung führt die ÖGK als Excel-Datei
(„SV-Clearing-Rückmeldungen"); dieses Paket liefert sie nicht mit, weil sie
sich ändert. Quellen: ÖGK, [SV-Clearingsystem:
Clearing-Datensatz](https://www.gesundheitskasse.at/cdscontent/?contentid=10007.905521&portal=oegkdgportal)
(XML-Schemas, Beispiele, Code-Liste); DM-Org Kapitel J.

**Mitteilung.** `liesMitteilung` folgt dem Schema `elda_mitteilung-3.0.xsd`
(ELDA, Downloads für Dienstgeber, „Mitteilungsfiles"; die `schemaLocation` in
der Datei selbst ist nicht abrufbar). Das Schema kennt vier Werte für den
Status der Sendung (`MITTEILUNG_STATUS`):

| `status` | Bedeutung laut Schema |
|---|---|
| `uebernommen` | alle Meldungen übernommen |
| `teilweise_uebernommen` | mindestens eine Meldung nicht übernommen — die nicht übernommenen korrigiert neu senden |
| `nicht_uebernommen` | keine Meldung übernommen, etwa weil der Projektcode nicht erkannt wird oder der Bestand in einer ungültigen Version kommt |
| `offen` | ELDA hat die Datei empfangen, die Verarbeitung ist aber noch nicht abgeschlossen — **eine weitere Mitteilung folgt** |

Je Meldung stehen `status` (`uebernommen` / `nicht_uebernommen`),
Referenznummer, Zeilennummer (Leerzeilen zählt ELDA nicht mit) und die `codes`
mit `code` (z. B. `E17`), `text` (der fertige Fehlertext), `typ` (`fehler` /
`warnung`) und `zeilennummer`. Codes, die keiner Meldung zuzuordnen sind — das
Schema nennt `E17`, Mehrfachübermittlung einer Datei —, stehen in
`Mitteilung.codes`. Den Klartext aller `E`-/`W`-Codes führt Kapitel H.25
„ELDA-FC". Elemente außerhalb des Schemas landen in `weitere`. Auf der SIT kam
bisher nur `uebernommen`; Codes und die anderen Status sind nach dem Schema
gelesen, nicht beobachtet.

## Was die SIT-Plattform gezeigt hat

Die Systemintegrationstest-Plattform der Sozialversicherung (SIT) verarbeitet
Meldungen wie die Produktion, mit synthetischen Testdaten und einer
„Zeitreise" über simulierte Monate. Ein Testzyklus vom 05. bis 07.10.2026 mit
Versichertenmeldungen und mBGM und ein zweiter ab dem 12.10.2026 haben Folgendes
gezeigt — was dort beobachtet ist,
muss für die Produktion nicht ebenso gelten:

- **Rücksendungen kommen sofort**, nicht erst nach der Verarbeitung: Mitteilung
  und Protokoll lagen nach unter einer Minute bereit. Clearing kam erst nach
  der Sammelverarbeitung (in der Produktion: dem täglichen Datenpaket an den
  Träger).
- **Fehlt die mBGM**, mahnt der Träger je Beitragskonto und Monat (`BW1930`,
  dringend) und erstellt die mBGM **von Amts wegen** — nur für den Bereich SV
  (`BW1916`). Eine Betriebliche Vorsorge legt die amtswegige mBGM nicht an.
- Eine **Abmeldung mit BV-Ende**, zu der keine BV-Zeit gespeichert ist, kommt
  als `VW1942` (dringend, Status `IA` in Arbeit) zurück; die Code-Liste der ÖGK
  nennt als Handlung „Richtigstellung der Abmeldung". Die Ursache ist seit dem
  13.10.2026 geklärt: Alle so beantworteten Abmeldungen betrafen Personen, die
  **ohne `BVAB`** angemeldet worden waren (siehe den Punkt zu `BVAB` unten).
- Eine **mBGM für Monate vor der Anmeldung** wird übernommen und verbucht; der
  BV-Teil aber nicht: `BW1871` (dringend) „keine entsprechende
  Versicherungszeit BV vorhanden. Die Grundlage … wurde nicht gespeichert."
  Andere Codes zur fehlenden Versicherungszeit kamen nicht.
- **Die BV-Zeit entsteht über `BVAB` in der Anmeldung** (13.10.2026). Eine
  frühere Fassung dieses Abschnitts behauptete, `BVAB` gehöre nur in die
  Anmeldung zur BV ohne SV-Zeit; das war falsch. Die Beispiele in E.29.2
  (43. Ergänzung, Seiten 321–322) zeigen gewöhnliche Anmeldungen „mit BV ab"
  = Eintritt plus ein Monat, die Pflichtmatrix (E.29.1, Seite 314) führt
  `BVAB` bei der Anmeldung als `Z1`. Auf der SIT:
  - Jede Abmeldung mit BV-Ende einer Person, die **ohne `BVAB`** angemeldet
    war, kam als `VW1942` („keine Zeit der Betrieblichen Vorsorge
    gespeichert").
  - Eine mBGM mit BV-Basis für so eine Person kam als `BW1871` („keine
    entsprechende Versicherungszeit BV … nicht gespeichert").
  - Mit **`BVAB` = Eintrittstag** kam zur mBGM des Eintrittsmonats ohne BV
    `BW1874` „Für die Beschäftigung von 07.02.2025 - laufend wurde im
    Beitragszeitraum 02/2025 für den Bereich BV keine entsprechende
    Beitragsgrundlage gemeldet" — die ÖGK erwartet BV dann ab dem ersten Tag.
  - Mit **`BVAB` = Eintritt + 1 Monat** kam weder zum Eintrittsmonat (ohne BV)
    noch zum Folgemonat (mit BV) ein Clearing, und die Abmeldung mit `BVEN`
    wurde verarbeitet (14.10.2026). Ebenso beim freien Dienstnehmer
    (Beschäftigtengruppe `B053`).
  - Endet das Dienstverhältnis **vor** dem BV-Beginn (Austritt im ersten
    Monat), kam die Abmeldung mit `BVEN` als `VW1942`; ohne `BVEN` wurde sie
    verarbeitet.
  - **Nachtragen:** Eine Richtigstellung der Anmeldung (`M8`), die nur `BVAB`
    ergänzt, legt die BV-Zeit nachträglich an — eine mBGM mit BV-Basis für
    einen Monat danach kam ohne `BW1871` (14.10.2026). Ohne `REFU` weist ELDA
    die `M8` ab (`F7041` „Feld REFERENZWERT DER URSPRUENGLICHEN MELDUNG ist zu
    befuellen"). Ein `REFU`, der zu keiner unserer Meldungen gehört, wurde
    übernommen und hat die BV-Zeit ebenso angelegt: Zugeordnet wird offenbar
    über Versicherungsnummer, Beitragskonto und Beginn, der `REFU` muss nur
    befüllt sein. Die Änderungsmeldung (`M6`) führt `BVAB` nicht.
  - Steht die BV-Zeit, kommt für jeden Monat ohne BV-Basis `BW2032` „Für die
    Beschäftigung von 01.01.2025 - laufend wurde im Beitragszeitraum 05/2025
    für den Bereich BV keine entsprechende Beitragsgrundlage gemeldet" — auch
    rückwirkend für die Monate vor dem Nachtragen.
  - **Liegengebliebene Abmeldung reparieren** (nach `VW1942` nicht
    verarbeitet): Eine neue Abmeldung (`M4`) ohne `BVEN` wurde verarbeitet,
    ebenso Storno (`S4`) plus neue `M4`. Eine Richtigstellung der Abmeldung
    (`M9`) dagegen kam als `VW1560` „Die Richtigstellung der Abmeldung kann
    keiner Abmeldung zugeordnet werden" — es gibt ja keine verarbeitete.

  Folge: In der Anmeldung `BVAB` mit dem Beginn der BV-Pflicht mitschicken
  (siehe „Was geprüft wird — und was nicht").
- **Prüfziffer der Versicherungsnummer:** Eine Anmeldung mit verfälschter
  vierter Stelle (12.10.2026) kam als `nicht_uebernommen` zurück, `F7020`
  „Ungueltige Angabe im Feld VERSICHERUNGSNUMMER". ELDA rechnet die Prüfziffer
  also nach (Verfahren: Anfragebeantwortung 4690/AB XXIII. GP, siehe Quellen).
  Die Versichertenmeldung prüft sie seither selbst (`F7020`). Die
  Beispielnummer aus Kapitel D.43 (`1234 010180`) besteht diese Prüfung nicht;
  die Tests nutzen dieselbe Nummer mit richtiger Prüfziffer.
- **Geschlecht in der VSNR-Anforderung:** `3` (divers) wurde angenommen, `5`
  mit `F6562` abgewiesen — Wortlaut „Ungueltige Angabe im Feld GESCHLECHT
  (1 = maennlich, 2 = weiblich, 3 = divers, 4 = offen, 6= inter, 7= keine
  Angabe)". Die Katalogzeile `F6561` („gültig 1,2") kam nicht.
- **Abweisungen kommen als Mitteilung:** Beide abgewiesenen Meldungen meldete
  ELDA mit `000` beim Senden und danach in `mitteilung_<prot>.xml` mit Status
  `nicht_uebernommen`, Code, Zeilennummer und Text je Meldung — genau so, wie
  `liesMitteilung` es nach dem Schema liest.
- **Neue Anmeldung bei noch offenem Dienstverhältnis** (14.10.2026, Befund,
  Gegenprobe läuft): Zwei Anmeldungen auf einem Beitragskonto, auf dem für
  dieselbe Person noch ein Dienstverhältnis offen war (dessen Abmeldung nie
  verarbeitet wurde bzw. storniert war), kamen formal `uebernommen` und ohne
  Clearing zurück — gespeichert wurden sie nicht: Die mBGM danach kam als
  `BW1862` „Die mBGM wurde nicht verarbeitet, da für den Zeitraum 01.03.2026 -
  31.03.2026 keine Versicherungszeit SV gespeichert ist", die Abmeldung mit
  `BVEN` als `VW1942` (sie traf das alte Dienstverhältnis ohne BV-Zeit). Vor
  einem Wiedereintritt also prüfen, ob die letzte Abmeldung verarbeitet wurde.
- **Lehrlinge** mit der allgemeinen AV-Minderung `A01`–`A03`: `BW1838`
  (Kontrollfall) und `BW1850` (Beitragssumme weicht ab) — die Meldung wird
  verarbeitet und verbucht, aber zu niedrig; Handlung „ggf. Storno und
  Neumeldung". Richtig sind `A04`/`A05`. Dazu kommt `BW1842` (nicht dringend):
  „Der Abschlag Minderung AV auf 0% (Lg.) wäre für die gemeldete
  Verrechnungsbasis … möglich". `pruefeMbgmPaket` meldet die falsche Minderung
  seither als Fehler `BW1838` (siehe „Prüfung der mBGM"). Mit `A04` auf
  Beitragsgrundlage (Lehrlingssatz 28,45 %) kamen weder `BW1838` noch `BW1850`
  (14.10.2026).
- **Rundung auf den Cent:** `BW1917` (nicht dringend) „Zur Verrechnungsposition
  Standard-Tarifgruppenverrechnung (T01) wurde im Unterschied zum gemeldeten
  Beitrag € 270,27 der Beitrag in der Höhe von € 270,28 verbucht." Gemeldet war
  eine Beitragsgrundlage von € 950,00 bei 28,45 %, also genau € 270,275. Der
  Träger rundet kaufmännisch auf — so verlangt es D.62 („kaufmännisch gerundet
  auf zwei Nachkommastellen"). In JavaScript ergibt `0.2845 * 95000`
  `27027.499999999996`, und `Math.round` macht daraus 27027 Cent. Wer Beiträge
  berechnet, muss in ganzen Zahlen rechnen (Tausendstelprozent × Cent) und erst
  dann runden: `berechneBeitragCent(95000, 28.45)` liefert 27028.
  `pruefeMbgmPaket` meldet solche Abweichungen seither als Warnung `DM-D.62`.
- Eine **verspätete mBGM** (nach dem 15. des Folgemonats) wurde angenommen und
  verarbeitet; einen eigenen Clearing-Code für die Verspätung gab es nicht.
- **Formale Abweisung einer mBGM** (13.10.2026): Bestätigt sind `F9000`
  (Referenzwert leer), `F9040` („Beitragszeitraum darf nicht vor dem 01.01.2019
  liegen"), `F9051` (Gesamtsumme), `F9031` (JAGB) und `F9010` (Beitragskonto
  leer) — jeweils das ganze Paket `nicht_uebernommen`, gezählt werden dabei die
  Sätze des Pakets (z. B. „MB 0/8"). Vertauschte Satzfolge (T1 vor G1, Satznummern
  stimmig): `F9070` je betroffener Zeile, dazu `F9060` (Anzahl der mBGM) und
  `F9071` „Fehlerhafte Abfolge an dieser Position" — ein Code, den das Blatt
  „mBGM Paket" des Prüfkatalogs nicht führt; `pruefeAbfolge` meldet dieselben
  Stellen als `F9070`. Fehlt der Ende-Satz `PE`, weist ELDA schon den Umschlag
  ab (`403`, `E19` „Die laufende Satznummer ist falsch"), bevor eine
  Paketprüfung greift.
- **Die Versicherungsnummer in der mBGM prüft ELDA formal nicht:** Ein Paket
  mit einer zweiten mBGM, deren VSNR den Monat 20 trägt, wurde als Ganzes
  übernommen (13.10.2026); eine mBGM mit falscher Prüfziffer ebenso (12.10.,
  im Clearing dann `BW1837`, nicht verbucht). `pruefeMbgmPaket` bleibt bei
  seiner Strukturprüfung.
- **Sonderzeichen im Namen:** `ş` als UTF-8-Bytes kam im Vornamen als Fehler
  `F7038`, im Familiennamen als Fehler `F7036` zurück (SIT auf dem Stand der
  42. Ergänzung; laut 43. sind beide nur noch Warnungen). `é` im Vornamen wurde
  formal übernommen, obwohl das Zeichensatz-Dokument es für Personennamen nicht
  vorsieht — das Paket bleibt beim Dokument.
- **mBGM im falschen Verfahren:** Ein Paket für Vorschreibebetriebe (`PV`) auf
  einem Beitragskonto der Selbstabrechnung wurde formal übernommen; im
  Clearing kam `BW1834` (nicht verarbeitet): „Das übermittelte mBGM Paket ist
  für Vorschreibebetriebe vorgesehen. Sie werden als selbstabrechnender Betrieb
  geführt … Das übermittelte mBGM Paket wird von der ÖGK storniert"
  (14.10.2026).
- **Clearing ohne eigenen Referenzwert:** Die amtswegigen mBGM (`BW1916`,
  dazu `BW2032`) kamen mit Satzart `X1` und Referenzwerten der ÖGK
  (`EXS-G1/<JJJJMM>/<Nummer>`), die Mahnungen `BW1930`/`BW1922` mit
  `<Träger>-Intern-D-<Nummer>`. Wer Clearing den eigenen Meldungen zuordnet,
  braucht für diese Fälle einen Weg über Beitragskonto, Versicherungsnummer
  und Beitragszeitraum.
- **Datenträgernummer:** Eine zweite Datei mit derselben Datenträgernummer wurde
  angenommen (13.10.2026); ELDA prüft sie auf der SIT nicht.
- **Adressmeldung:** Eine verfälschte Prüfziffer kam als `F8031`, `WKFZ` = `A`
  an die ÖGK als `F8039` (nicht `F8041`) zurück, dazu `F8051`, weil die
  Postleitzahl nicht zu `A` passte (13.10.2026).
- **Storno eines Antrags auf zwischenstaatliche Bescheinigung:** Der reduzierte
  Satz der 43. Ergänzung (nur `MART`, `UIDM`, `UIDU`) wurde abgewiesen (`F0010`,
  `F0020`, `F0030`, `F0060`, `F0070`), mit Konto und Person ebenso (`F0082`,
  `F0090`, `F7500`–`F7502`); übernommen wurde der vollständige Antrag mit
  `MART 02` und `UIDU` (13.10.2026) — siehe `stornoAntragVollstaendig`.
- **Formal nicht geprüft** wurden dort: der Projektcode (`DM` statt `TM` wurde
  angenommen), das Erstellungsdatum gegen das simulierte Datum, der
  Content-Type und Duplikate (siehe „Status-Codes") — im zweiten Testzyklus am
  12.10.2026 unverändert. **Verarbeitet wurden die Anmeldungen mit `DM` bzw.
  echtem Erstellungsdatum aber nicht:** Die Abmeldung derselben Person kam
  danach mit `VW1960` „Die Abmeldung wurde nicht verarbeitet, da keine
  Anmeldung vorliegt" zurück (13.10.2026). Ein falscher Projektcode oder ein
  Erstellungsdatum außerhalb des simulierten Tages verschwindet auf der SIT
  also lautlos.
- **Lohnzettel Finanz (`LF`) wird auf der SIT verarbeitet** (13.10.2026), anders
  als die ÖGK-Unterlage „LSWH-Test – Regelbetrieb" (10/2023) es aufzählt —
  siehe „Lohnzettel Finanz (L16)".
- **Antrag auf zwischenstaatliche Bescheinigung:** E1, E2, E3, E4, E5 und EA
  (Telearbeit, Träger `99`) werden verarbeitet. `F7665` „ANTRAGSZEITRAUM,VON
  liegt laenger als 3 Monate in der Vergangenheit" (EA) misst ELDA am **echten**
  Datum, nicht am simulierten: Ein EA mit Beginn im simulierten 2025 wurde
  abgewiesen, derselbe mit Beginn nach dem echten Tag übernommen. Der Storno
  über `stornoAntragVollstaendig` wurde auch bei E5 übernommen.
- **Weitere Clearing-Codes:** `BW1922` (für eine Person fehlt im Monat die
  mBGM mit Verrechnung — die Mahnung je Versichertem, neben `BW1930` je
  Beitragskonto) und `BW1874` (siehe `BVAB`).

## Fehlerbehandlung

Fachliche Status-Codes, die als `zustand` behandelbar sind, werden **nie**
geworfen (siehe „Fehler oder Zustand?" oben). Geworfen wird in folgenden Fällen:

- **`FonSoapFaultError`** (aus `@kreiseck/finanzonline-core`) — ein echter SOAP-Fault.
- **`FonTransportError`** (aus `@kreiseck/finanzonline-core`) — die Anfrage kam
  nicht durch (Netzfehler, Zeitüberschreitung). Siehe „Wiederholungen" unten.
- **`FonProtocolError`** (aus `@kreiseck/finanzonline-core`) — die Antwort ist
  kein gültiges XML (u. a. bei einer echten MTOM-Antwort, siehe unten) oder trägt
  einen HTTP-Fehlerstatus ohne SOAP-Fault. Trägt `err.httpStatus` und
  `err.rohantwort` (den ungeparsten Body, siehe „Hinweis zu MTOM/XOP").
- **`EldaProtocolError`** (aus diesem Paket, Basis `EldaError`) — die Antwort ist
  XML, aber inhaltlich nicht auswertbar: kein `<return>`-Element, kein
  `<serviceResult><statusCode>`, eine `<ruecksendungen>` ohne Protokollnummer,
  ein `<payload>`, der XOP-referenziert (`<xop:Include>`) bzw. trotz Status `000`
  leer ist, ein Payload, der kein wohlgeformtes Base64 ist oder nicht zur
  mitgelieferten `md5` passt, oder einer der Fälle aus „`empfangen` ist
  unwiderruflich" oben (bei einer widersprüchlichen `<datei>` wirft je nach
  Status-Code stattdessen ein `EldaStatusError`, siehe dort). Trägt optional das
  rohe Ergebnis als `err.ergebnis`.
- **`EldaError`** selbst — die Argumente eines Aufrufs sind unbrauchbar, bevor
  überhaupt ein Request abgeht: unvollständige Zugangsdaten, unbekannte
  `umgebung`, leere Protokollnummer bei `empfangen` bzw. `findeRuecksendung`.
- **`EldaStatusError`** (aus diesem Paket, Basis `EldaError`) — ein Status-Code,
  der keinen behandelbaren Zustand beschreibt (siehe Tabelle oben). Trägt
  `statusCode`, `meldung` und das vollständige rohe `ergebnis`.

```ts
import { EldaError, EldaProtocolError, EldaStatusError } from '@kreiseck/elda';
import { FonProtocolError } from '@kreiseck/finanzonline-core';

try {
  await elda.empfangen(protokollnummer);
} catch (err) {
  if (err instanceof EldaStatusError) {
    // nicht behandelbarer Status-Code — err.statusCode, err.meldung, err.ergebnis
  } else if (err instanceof EldaProtocolError) {
    // Antwort ist XML, aber inhaltlich nicht auswertbar (fehlendes <return>,
    // fehlender statusCode, XOP-Referenz statt Base64, widersprüchliche <datei> …)
    // — err.ergebnis trägt ggf. den bereits ausgelieferten Inhalt
  } else if (err instanceof EldaError) {
    // reserviert für künftige elda-spezifische Fehlerarten
  } else if (err instanceof FonProtocolError) {
    // Antwort war gar kein XML — z. B. eine echte MTOM-Nachricht
  }
  throw err;
}
```

## Wiederholungen (`transport.retries`)

`transport.retries` ist die Anzahl **zusätzlicher** Versuche nach einem
Transportfehler (Standard `0`). Dieses Paket wiederholt selbst und baut dabei für
jeden Versuch **frische `securityParameters`** (neuer `nonce`, neues `created`)
und einen neuen Envelope — ein identisch wiederholter Request liefe bei ELDA
sonst zwangsläufig in Status `552` (Nonce bereits verwendet) bzw. `551` (`created`
älter als 60 Sekunden). Wiederholt wird **ausschließlich** bei Transportfehlern;
SOAP-Faults, Protokollfehler und fachliche Status-Codes werden unverändert
durchgereicht.

Zu beachten: ein Timeout heißt nicht, dass ELDA die Datei nicht bekommen hat. Ein
wiederholtes `senden` kann daher fachlich als `zustand: 'duplikat'` (Status `405`,
mit der Protokollnummer des Originals in der Meldung) beantwortet werden — das
ist der gewollte, auswertbare Ausgang, kein Datenverlust.

### `retries` gilt für `empfangen` nicht

`empfangen` wird **nie** automatisch wiederholt, unabhängig vom eingestellten
Wert. Der Grund ist die Einmaligkeit der Zustellung (FAQ 8.2): ELDA verbucht die
Rücksendung als abgeholt, sobald sie ausgeliefert wird, und liefert sie danach
kein zweites Mal.

Ein Transportfehler beweist nicht, dass die Anfrage den Server nie erreicht hat.
`timeoutMs` (Standard 30 000 ms) umfasst nicht nur den Verbindungsaufbau, sondern
den **gesamten Body-Download**; bricht das Herunterladen eines großen Protokolls
ab, sieht das exakt aus wie ein gewöhnlicher Netzfehler. Ein automatischer
zweiter Versuch bekäme dann `408` („bereits empfangen") — und weil FAQ 8.2 genau
diesen Code als typische Folge *gleichzeitiger Aufrufe mehrerer Clients*
beschreibt, läse der Aufrufer den selbst verursachten Verlust als fremden Abruf.
Ein normaler, behandelter `zustand: 'bereitsEmpfangen'`, hinter dem ein
unwiederbringlich verlorenes Verarbeitungsprotokoll steckt. Deshalb: keine
automatische Wiederholung.

**Was das für Aufrufer heißt:** Ein `FonTransportError` aus `empfangen` heißt
nicht „nichts passiert". Die Rücksendung kann bereits als abgeholt gelten. Vor
einem eigenen zweiten Versuch prüfen, ob die Protokollnummer überhaupt noch in
`ruecksendungenAuflisten` steht — und wenn `empfangen` unmittelbar danach `408`
meldet, ist der wahrscheinlichere Grund der eigene abgebrochene Aufruf, nicht ein
fremder Client. Bei einem Abbruch mitten im Body ist die letzte Kopie der Daten
der rohe Antwort-Body; siehe „Hinweis zu MTOM/XOP" unten zu `err.rohantwort`.

Für `senden` und `ruecksendungenAuflisten` ist die Wiederholung dagegen
unbedenklich: `ruecksendungenAuflisten` verändert nichts, und eine doppelt
angekommene Sendung beantwortet ELDA mit `405` (siehe oben).

## Der Inhalt wird geprüft, nicht blind dekodiert

`Buffer.from(x, 'base64')` überspringt ungültige Zeichen stillschweigend und
akzeptiert abgeschnittene Eingaben ohne Fehler. Bei einer einmaligen Zustellung
wäre das fatal: Ein unterwegs verstümmeltes Protokoll käme als geglückte Abholung
mit falschen Bytes an, und einen zweiten Blick darauf gibt es nicht. `empfangen`
prüft deshalb, bevor es ein Ergebnis liefert:

- Der `<payload>` muss **wohlgeformtes Base64** sein (Zeilenumbrüche sind
  erlaubt). Die Schnittstellenbeschreibung liefert selbst den Anschauungsfall:
  In Abschnitt 7.4.1.2 stellt SoapUI eine Attachment-Referenz als
  `<payload>cid:1526066113758</payload>` dar — `c`, `i` und `d` sind gültige
  Base64-Zeichen, der Doppelpunkt würde übersprungen und das Ergebnis als Erfolg
  gemeldet.
- Liefert ELDA eine `md5` (Abschnitt 4.2), wird sie gegen den dekodierten Inhalt
  geprüft — das ist die Lesart dieses Clients, siehe Vorbehalt oben, wonach die
  Schnittstellenbeschreibung offenlässt, worüber die Prüfsumme tatsächlich
  gebildet wird.

Schlägt eine der beiden Prüfungen fehl, wirft `empfangen` einen
`EldaProtocolError`. Der Inhalt geht dabei **nicht** verloren: `err.ergebnis`
trägt die Metadaten, `err.ergebnis.rohPayload` den Payload im Rohzustand und —
bei einer MD5-Abweichung — `err.ergebnis.datei.inhalt` die dekodierten Bytes.

## Hinweis zu MTOM/XOP

Dieser Client sendet und erwartet den Datei-Payload **inline als Base64**
(`base64Binary`), nicht als MTOM/multipart-Nachricht. MTOM ist **nicht**
implementiert. Antwortet ELDA trotzdem MTOM, äußert sich das in zwei
verschiedenen Fehlern — je nachdem, wie die Antwort auf der Leitung aussieht:

- **Echte MTOM-Antwort** (`multipart/related` mit MIME-Teilen): Der Body ist kein
  XML. Das Parsing scheitert bereits im Transport von
  `@kreiseck/finanzonline-core`, der Aufrufer bekommt einen **`FonProtocolError`**
  („Antwort ist kein gültiges XML"). Weil `empfangen` einmalig ist, ist der
  ungeparste Body an dieser Stelle die **letzte existierende Kopie** der
  Rücksendung — die Protokoll-Bytes stecken darin als MIME-Teil. Er hängt deshalb
  am Fehler: `err.rohantwort` (dazu `err.httpStatus`). Bewusst nicht in der
  Fehlermeldung und weder über `console.error(err)` noch über
  `JSON.stringify(err)` sichtbar, denn er kann personenbezogene Daten enthalten;
  wer ihn braucht, greift ihn gezielt ab und schreibt ihn selbst weg:

  ```ts
  import { FonProtocolError } from '@kreiseck/finanzonline-core';

  try {
    await elda.empfangen(protokollnummer);
  } catch (err) {
    if (err instanceof FonProtocolError && err.rohantwort) {
      await fs.writeFile(`rohantwort-${protokollnummer}.bin`, err.rohantwort);
    }
    throw err;
  }
  ```
- **Reguläre XML-Antwort mit XOP-Referenz** (`<payload><xop:Include href="cid:…"/></payload>`,
  z. B. wenn das Attachment fehlt oder von einer Zwischenstelle abgetrennt wurde):
  Das erkennt `empfangen` und wirft einen **`EldaProtocolError`** — statt still
  eine leere Datei vorzutäuschen.

Seit 0.5.0 ist belegt, dass ELDA **immer** MTOM antwortet. Der Client packt die
mehrteilige Antwort aus (`src/mtom.ts`) und löst `<xop:Include>` gegen den
zugehörigen Teil auf; inline-Base64 bleibt daneben unterstützt, weil beide
Formen im selben Feld stehen können. Der Sendepfad selbst — ob ELDA eine
inline-Base64-Sendung annimmt — ist mangels gültigem Zugang noch nicht gegen die
echte Gegenstelle verifiziert.

## Meldungen erzeugen

Seit Version 0.3.0 baut dieses Paket zusätzlich zur Transport-Schicht auch die
eigentlichen Meldungssätze der **Versichertenmeldung reduziert** (Kapitel E.29
der Organisationsbeschreibung, Satzstruktur-Version 03, zwingend ab
01.02.2026): An-/Abmeldung, Änderungsmeldung, Richtigstellungen und Stornos.
Ein Builder liefert einen `RohSatz`; `erstelleBestand` klammert beliebig viele
`RohSatz` zu einem vollständigen, ISO-8859-15-kodierten Datenbestand
(Vorlaufsatz, Meldungssätze, Schlusssatz), der unverändert als `inhalt` an
`senden` geht.

Die monatliche Beitragsgrundlagenmeldung hat dafür eine eigene Funktion:
`erstelleMbgmPaket` baut die Satzfolge, `erstelleMbgmBestand` klammert sie.
Beide Klammer-Funktionen setzen die **Bestandsbezeichnung** (Feld `BEST`)
selbst — `VR` für die Versichertenmeldung, `MB` für die mBGM. Kapitel B.3 führt
jede Verarbeitung unter eigener Bezeichnung, und Kapitel C.1 hält fest, dass ein
Datenbestand Daten „zu einer Verarbeitung" enthält: Die Bezeichnung ist keine
Aufschrift, sondern die Adresse. Sie ist deshalb kein Aufrufer-Parameter, und
die beiden Meldungsarten lassen sich nicht im selben Bestand mischen.

### Durchgehendes Beispiel

```ts
import {
  createEldaTransfer,
  anmeldung,
  erstelleBestand,
  wochenarbeitszeit,
} from '@kreiseck/elda';

const elda = createEldaTransfer({
  seriennummer: 'DEINE_SERIENNUMMER',
  kundenpasswort: 'DEIN_KUNDENPASSWORT',
  apiKey: 'DEIN_API_KEY',
  umgebung: 'kundentest',
});

// 1) Meldungssatz bauen. Wirft einen EldaError, wenn die Pflichtmatrix aus
//    E.29.1 oder eine entscheidbare Regel des Prüfkatalogs verletzt ist
//    (siehe „Was geprüft wird" unten) — nicht erst beim Senden.
const meldung = anmeldung({
  REFW: 'REF-2026-000123', // eigener, eindeutiger Referenzwert dieser Meldung
  BKNR: '1234567', // Beitragskontonummer beim zuständigen Träger
  DGNA: 'Muster GmbH',
  VSNR: '1237010180',
  FANA: 'Muster',
  VONA: 'Maria',
  ADAT: '01022026', // Anmeldedatum TTMMJJJJ
  BBER: '01', // Beschäftigungsbereich „Arbeiter" (Kapitel D.39)
  GERF: 'N',
  FRDV: 'N',
  VWAZ: wochenarbeitszeit(15, 40), // '1567' — hier zwingend, siehe unten
});

// 2) Einen oder mehrere Meldungssätze zu einem Bestand klammern.
const bestand = erstelleBestand([meldung], {
  seriennummer: '1234567', // Seriennummer zum Datensammelsystem (Feld OBUS)
  versicherungstraeger: '11',
  datentraegernummer: '000001',
  erstellt: new Date(), // echter Zeitpunkt — kein selbst vorverschobenes Datum, siehe unten
  testdaten: true, // PROJ = 'TM'; für den Echtbetrieb false
  hersteller: {
    name: 'Muster Software',
    kfz: 'A',
    plz: '1010',
    ort: 'Wien',
    strasse: 'Musterstraße 1',
    mail: 'edv@muster-gmbh.at',
  },
});

// 3) Bestand unverändert an senden übergeben.
await elda.senden({ dateiName: 'meldung.dat', inhalt: bestand });
```

**Immer den `Buffer` übergeben, nie einen String.** `senden` kodiert einen
`string` als **UTF-8**; ein E.29-Bestand ist dagegen ISO-8859-15. Bei einem von
Hand zusammengesetzten String mit Umlauten (ä, ö, ü, ß) oder dem Euro-Zeichen
ginge jedes betroffene Zeichen still als Mehrbyte-Sequenz auf die Leitung und
verschöbe alle Fixlängenfelder dahinter. `erstelleBestand` liefert genau deshalb
einen fertig kodierten `Buffer`.

### Die sieben Satzarten

| Code | Satzart (`SATZART_TEXT`)  | Anmerkung                                                        |
| ---- | -------------------------- | ----------------------------------------------------------------- |
| `M3` | Anmeldung                  | Vor Arbeitsantritt zu übermitteln                                  |
| `M4` | Abmeldung                  |                                                                     |
| `M6` | Änderungsmeldung           | Ändert ausschließlich `BBER`, `GERF` und `FRDV`                    |
| `M8` | Richtigstellung Anmeldung  |                                                                     |
| `M9` | Richtigstellung Abmeldung  |                                                                     |
| `S3` | Storno Anmeldung           |                                                                     |
| `S4` | Storno Abmeldung           |                                                                     |

Jeder Code entspricht genau einer Builder-Funktion (`anmeldung` → `M3`,
`abmeldung` → `M4`, `aenderungsmeldung` → `M6`, `richtigstellungAnmeldung` →
`M8`, `richtigstellungAbmeldung` → `M9`, `stornoAnmeldung` → `S3`,
`stornoAbmeldung` → `S4`). Alle sieben teilen sich dieselbe Feldtabelle
(`MeldungsFelder`) — welche Felder bei welcher Satzart zwingend, verboten oder
optional sind, steht in `PFLICHT_E29`.

### `wochenarbeitszeit`

Das Feld `VWAZ` erwartet das Ausmaß der vereinbarten wöchentlichen Arbeitszeit
als vier Ziffern ohne Dezimaltrenner, kaufmännisch auf zwei Nachkommastellen
gerundete Stunden. `wochenarbeitszeit` übernimmt diese Umrechnung. Das
Dokument nennt selbst 15 Stunden und 40 Minuten als Beispiel:

```ts
wochenarbeitszeit(15, 40); // '1567'
```

`stunden` und `minuten` müssen ganze Zahlen sein (Minuten 0–59) — Dezimal-
stunden rechnet der Aufrufer selbst in Stunden und Minuten um, weil eine
Rundung auf Basis von Dezimalstunden bei bestimmten Werten hauchdünn falsch
landen könnte (siehe Kommentar im Quelltext).

`VWAZ` ist nur in einem einzigen, eng umrissenen Fall zwingend (Prüfkatalog
`F7115`): bei einer **Anmeldung** (`M3`) mit Meldedatum (`ADAT`) **nach dem
31.12.2025**, wenn der Beschäftigungsbereich (`BBER`) `01`, `02`, `03`, `04`
oder `11` ist **und** kein freier Dienstvertrag vorliegt (`FRDV` = `'N'`).
Außerhalb dieser Kombination bleibt `VWAZ` optional (Pflichtstufe `Z1` bei
`M3`/`M8`, `-` bei allen übrigen Satzarten).

### Zeichensatz: ISO-8859-15, mit engem Vorrat für Personennamen

ELDA erwartet Fixlängen-Dateien in ISO-8859-15. Dieses Paket kodiert selbst
(Node kennt nativ nur `latin1` = ISO-8859-1) und prüft dabei zwei Dinge:

1. **Darstellbarkeit.** Jedes Zeichen muss überhaupt einen Codepunkt in
   ISO-8859-15 haben. Acht Positionen weichen dabei von ISO-8859-1 ab (u. a.
   `€` statt `¤`); alle anderen Positionen sind identisch.
2. **Zeichenvorrat je Feldklasse**, laut dem Abschnitt `ISO8859-15` des
   separaten Zeichensatz-Dokuments (nicht dem `CP850`-Abschnitt darüber):
   - **Personennamen** (`FANA`, `VONA`): nur Leerzeichen, Apostroph,
     Bindestrich, Punkt, Ziffern, Groß- und Kleinbuchstaben sowie
     `Ä Ö Ü ß ä ö ü` — sonst nichts. Ein `é`, `ñ` oder `č` im Namen ist damit
     zulässiges ISO-8859-15, aber **nicht** im engeren Personennamen-Vorrat.
   - **Unternehmensnamen und Adressen** (`DGNA`, `DTEL`, `MAIL`, `SAGR`):
     deutlich weiter gefasst, nahezu der volle ISO-8859-15-Bereich.
   - Alle übrigen Felder (Referenzwerte, Codes, freie Informationsfelder)
     tragen keine Feldklasse und werden nur auf Darstellbarkeit geprüft.

Ein Name, der aus dem zulässigen Vorrat fällt, **wirft** einen `EldaError` —
er wird nicht automatisch transliteriert oder ersetzt. Das ist Absicht: Ob aus
„Muñoz" korrekt „Munoz" oder „Munhoz" wird, ist eine fachliche Entscheidung,
die nur der Dienstgeber treffen kann, keine Ersetzungstabelle im Code treffen
sollte. Wer Namen mit einem breiteren Zeichensatz führt (z. B. aus einem
bestehenden Personalsystem), muss diese Fälle selbst abfangen und vorab eine
zulässige Schreibweise festlegen, bevor der Wert an einen Builder geht.

### Was geprüft wird — und was nicht

Jeder Builder prüft mehrstufig, bevor er einen `RohSatz` liefert:

**1. Pflichtmatrix (Kapitel E.29.1, `PFLICHT_E29`).** Jedes Feld trägt je
Satzart eine von fünf Pflichtstufen (`Z` zwingend, `Z1` zwingend wenn
zutreffend, `Z3` freigestellt, `V` zwingend bei Veränderung, `-` Grundstellung,
keine Angabe zulässig). Erzwungen werden nur die beiden objektiv
entscheidbaren Stufen: `Z` muss belegt sein, `-` muss leer bleiben. `Z1` und
`V` hängen an einer fachlichen Bedingung, die aus der Feldtabelle allein nicht
hervorgeht (bei `VSNR`/`GEBD`/`REFV` z. B. eine Alternativbedingung über
mehrere Felder hinweg, siehe `ALTERNATIVGRUPPEN`) — sie werden hier nicht
strukturell erzwungen, sondern so weit wie möglich über den Prüfkatalog
abgedeckt (siehe unten). `Z3` ist ohnehin freigestellt.

**2. Prüfkatalog (Blatt `VR`), soweit ohne fachliche Zusatzkenntnis
entscheidbar.** Umgesetzt sind:

| Code | Prüft | Satzarten |
| ---- | ----- | --------- |
| `F7000` | `BKNR` darf nicht leer sein | alle |
| `F7020` | Struktur `VSNR` (`LLLPTTMMJJ`, Tag `01`–`31`, Monat `01`–`12` bzw. `13`–`15` beim fingierten Datum, Kapitel D.6) und Prüfziffer (`vsnrPruefzifferGueltig`; ELDA weist eine falsche Prüfziffer unter `F7020` ab, SIT 12.10.2026) | alle, wenn belegt |
| `F7030` | Format `GEBD` (`TTMMJJJJ`, `00MMJJJJ` oder `0000JJJJ`, echte Monatslänge inkl. Schaltjahr) | alle, wenn belegt |
| `F7050` | Ist `REFV` belegt, muss `GEBD` belegt sein | `M3`, `M4`, `M6` |
| `F7051` | `VSNR` oder `GEBD` muss belegt sein; zusätzlich (eigene, aus Kapitel E.30.2 abgeleitete Ergänzung ohne eigenen Katalog-Code): fehlt die `VSNR`, muss neben `GEBD` auch `REFV` belegt sein | alle bzw. `M4`/`M6`/`M8` |
| `F7060` | `ADAT` darf nicht leer sein | `M4`, `M6`, `M8`, `M9`, `S3`, `S4` |
| `F7061` | Format `ADAT` (`TTMMJJJJ`) | `M3`, `M4`, `M6`, `S3`, `S4` |
| `F7062` | `ADAT` nicht vor 01.01.2019 | alle, wenn belegt |
| `F7065` | `RDAT` darf nicht leer sein | `M8`, `M9` |
| `F7066` | Format `RDAT` | `M8`, `M9` |
| `F7067` | `RDAT` nicht vor 01.01.2019 | `M8`, `M9` |
| `F7069` | `BBER` gegen die Codeliste aus Kapitel D.39 (`01` bis `13`) | `M3`, `M6` (siehe unten) |
| `F7096` | `AGRD` gegen die Codeliste aus Kapitel D.22 | `M4`, `M9` |
| `F7104` | Format `UMDA` | `M4`, `M9`, `S4` |
| `F7105` | Ist `UMDA` belegt, muss `AGRD` `12` sein | nur `M4` (Begründung für `M9` siehe unten) |
| `F7106` | Format `RUMD` | `M9` |
| `F7107` | `SOUM` nur `'J'` oder leer | `M4`, `M9` |
| `F7108` | Ist `UMDA` belegt, muss `ZTUM` belegt sein | `M4`, `M9` |
| `F7109` | Ist `UMDA` belegt, muss `ZKUM` belegt sein | `M4`, `M9` |
| `F7111` | Bei `AGRD` `07`, `08`, `09`, `11`, `12`, `15`, `19`, `23`, `29`, `31`, `32`, `33` muss `EBSV` leer bleiben | `M4`, `M9` |
| `F7112` | Ist `UMDA` leer, dürfen `SOUM`/`ZTUM`/`ZKUM` nicht belegt sein | `M4` |
| `F7113` | wie `F7112`, zusätzlich `RUMD` | `M9` |
| `F7114` | `ZTUM` zwischen `11` und `19` | `M4`, `M9` |
| `F7115` | `VWAZ` zwingend (siehe oben) | `M3` |
| `F7116` | Format `VWAZ` (vierstellig) | `M3`, `M8` |

**Zusätzlich: Regeln aus der Organisationsbeschreibung, für die der
Prüfkatalog keinen Code führt.** Sie sind alle allein aus Feldwerten
entscheidbar, und ihre Verletzung erzeugt jeweils einen strukturell
einwandfreien, fachlich falschen Satz — ELDAs formale Prüfung nimmt ihn an.
Weil es dafür keinen Fehlercode gibt, tragen diese Meldungen das
**Quellkapitel** statt eines `F`-Codes:

| Marker | Prüft | Satzarten |
| ------ | ----- | --------- |
| `E.29` | `GERF` nur `'J'` oder `'N'` (Feldtabelle E.29, Feld Nr. 19) | `M3`, `M4`, `M6`, `M9` |
| `D.41` | `FRDV` nur `'J'` oder `'N'` (Kapitel D.41) | `M3`, `M6` |
| `D.47` | `BVJN` nur `'J'` oder `'N'` (Kapitel D.47) | `M6` |
| `E.29` | `BDAT`, `EBSV`, `KEAB`, `KEBI`, `UEAB`, `UEBI`, `BVAB`, `BVEN` sind gültige Kalenderdaten (`TTMMJJJJ`, echte Monatslänge inkl. Schaltjahr) | alle, wenn belegt |
| `D.22` | Bei 19 Abmeldegründen mit `Z` in der Spalte EBSV (Seite 96) ist `EBSV` zwingend | `M4`, `M9` |
| `D.22` | Bei `AGRD` `00` ist der Grund im Klartext in `SAGR` anzugeben (Seite 95) | `M4`, `M9` |
| `D.22` | Bei `AGRD` `08`, `09`, `15`, `20` muss `BVEN` in Grundstellung bleiben | `M4`, `M9` |
| `D.22` | Bei fünfzehn Abmeldegründen mit `-` in der Spalte KE/UE müssen `KEAB`/`KEBI`/`UEAB`/`UEBI` in Grundstellung bleiben | `M4`, `M9` |
| `E.29.2` | `UEBI` muss mit `ADAT` übereinstimmen; `KEBI` ebenso, solange keine Urlaubsersatzleistung anfällt (Seite 307, Fußnote 60) | `M4` |
| `D.43` | Der Referenzwert `REFW` kommt je Beitragskontonummer nur einmal im Bestand vor (geprüft in `erstelleBestand`) | alle |

Die drei Kennzeichenfelder werden **nicht** stillschweigend groß­geschrieben:
Ein `'n'` statt `'N'` geht als Byte unverändert auf die Leitung, und welche
Schreibweise gemeint war, entscheidet der Aufrufer. Bei `FRDV` hing daran
zusätzlich `F7115` — die Bedingung vergleicht zeichengenau gegen `'N'`, wie
der Katalog sie formuliert; ein `'n'` hätte also zugleich die VWAZ-Pflicht
ausgehebelt. Die Wertebereichsprüfungen laufen deshalb **vor** `F7115`.

`F7069` prüft `BBER` überall, wo die Pflichtmatrix das Feld belegen lässt —
also auch bei `M6`, wo der Katalog die Zeile nicht führt. Ein Code gehört
zum Feld (Kapitel D.39), nicht zur Satzart.

Nicht erzwungen bleiben aus der Abhängigkeitstabelle in Kapitel D.22 alle
**bedingten** Zellen: `Z1` („zwingend wenn zutreffend", u. a. `EBSV` beim
Abmeldegrund `13`), `Z3` („Angabe möglich", `BVEN` bei `07` und `29`) und
das `Z` beim Abmeldegrund `00` — dessen Fußnote 32 nimmt Meldungen zur
Sozialhilfe aus, und ob eine Meldung eine solche ist, sagen die Feldwerte
nicht. Die Identität von `KEBI`/`UEBI` mit `ADAT` gilt nur für `M4`: Der
Satz steht im `M4`-Abschnitt des Kapitels E.29.2, und Seite 97 dehnt
ausdrücklich nur die Abhängigkeiten vom Abmeldegrund auf `M9` aus.

Verletzt ein Satz mehrere dieser Regeln gleichzeitig, wirft die Prüfung beim
**ersten** verletzten Code — in der Reihenfolge, in der die Prüfungen in
`pruefung-e29.ts` stehen (die Tabellen oben ordnen nach Fehlercode, nicht
nach Auswertungsreihenfolge). Das ist eine Umsetzungsentscheidung dieses
Pakets, keine Vorgabe des Katalogs. ELDA kann
serverseitig deshalb bei einem mehrfach fehlerhaften Satz einen anderen Code
melden als den, der hier zuerst geworfen wird.

`F7105` ist für `M9` bewusst **nicht** umgesetzt: Ein dokumentiertes Beispiel
in Kapitel E.29.2 zeigt eine Richtigstellung mit belegtem `UMDA` und einem
Abmeldegrund ungleich `12` — die wörtliche Regel würde dieses belegte
Verhalten fälschlich ablehnen.

**3. Format und Grundstellung numerischer Felder — beim Schreiben.** Numerische
Felder sind laut Kapitel E.1 rechtsbündig mit führenden Nullen aufzufüllen. Für
die dreizehn Datumsfelder (`GEBD`, `ADAT`, `BDAT`, `RDAT`, `EBSV`, `KEAB`,
`KEBI`, `UEAB`, `UEBI`, `BVAB`, `BVEN`, `UMDA`, `RUMD`) und für die
Versicherungsnummer wäre das falsch: Die Feldtabelle druckt dort eine
stellenscharfe Vorgabe ab (`TTMMJJJJ` bzw. `LLLPTTMMJJ`), und ein Auffüllen
machte aus `'1032026'` (10.03.2026, Monat ohne führende Null) klammheimlich
`'01032026'` — den 01.03.2026. Für acht dieser Felder führt der Prüfkatalog
überhaupt keine Formatzeile; der Fehler fiele also auch bei ELDA nicht auf.
Deshalb gilt: ein belegter Wert muss dort die volle Stellenzahl haben, sonst
**wirft** `erstelleBestand`. Genau diese acht Felder (`BDAT`, `EBSV`,
`KEAB`, `KEBI`, `UEAB`, `UEBI`, `BVAB`, `BVEN`) prüft der Builder
zusätzlich gegen den Kalender — acht Ziffern allein machen aus `'31112026'`
noch keinen 31. November.

Umgekehrt ist ein numerischer Wert aus lauter Nullen — `''`, `'0'`, `'00000000'`
— immer die **Grundstellung** des Feldes, also „leer". Ein `String(row.vsnr ?? 0)`
aus einer Datenbank-Spalte gilt damit nicht als belegte Versicherungsnummer, und
ein aus einer Datei zurückgelesenes `UMDA = '00000000'` nicht als ungültiges
Datum. Führende und nachgestellte Leerzeichen werden bei numerischen Feldern
abgeschnitten. Die Regel gilt auf **allen drei Ebenen gleich** — Pflichtmatrix,
Prüfkatalog und Serialisierung: Ein vollständig zurückgelesener 772-Byte-Satz
läuft deshalb unverändert erneut durch einen Builder, ohne an seiner eigenen
Grundstellung zu scheitern. Bei **alphanumerischen** Feldern gilt sie
ausdrücklich nicht: Dort ist die Grundstellung blank, `AGRD = '00'` also ein
echter Abmeldegrund („sonstiger Grund").

> **Achtung bei `VWAZ`:** `'0000'` ist nach dieser Regel die Grundstellung, nicht
> die Angabe „null Wochenstunden" — und `wochenarbeitszeit(0)` liefert genau
> diesen Wert. Wo `F7115` das Feld verlangt, wirft der Builder deshalb, statt
> eine vereinbarte Arbeitszeit von 0,00 Stunden zu melden.

**Danach ist der Satz unveränderlich.** Die Builder liefern ihren `RohSatz`
eingefroren (`Object.freeze`, samt `werte`): Was nach den Prüfungen im Satz
steht, steht dort auch beim Schreiben. Ein nachträgliches
`satz.werte.AGRD = '99'` — aus JavaScript heraus oder nach einem `as`-Bruch —
wirft, statt beide Prüfstufen zu umgehen.

**Und beim Klammern:** `erstelleBestand` verlangt, dass kein Referenzwert
(`REFW`) zu derselben Beitragskontonummer zweimal vorkommt (Kapitel D.43). Ein
doppelter Referenzwert ließe eine spätere Richtigstellung oder ein Storno auf
zwei Meldungen zugleich zeigen. Kapitel C.1.2 nennt Satzlängen und Satzanzahl
als die ersten Prüfungen, die ELDA bei der Übernahme fährt; ein Fehler dort
weist die gesamte Sendung zurück.

**Satzlängen dürfen sich innerhalb eines Bestands unterscheiden.** Kapitel E.2
(Seite 175): „Die Satzlänge des Vorlaufsatzes entspricht der Satzlänge der
nachfolgenden Datensätze. Hinweis: Bei Beständen mit Datensätzen
unterschiedlicher Satzlängen kommt die Satzlänge jenes Datensatzes zur
Anwendung der die maximal mögliche Satzlänge im Bestand aufweist."
`erstelleBestand` setzt das genau so um: Vorlauf- und Schlusssatz werden über
ihr Reserve-Feld auf die größte im Bestand vorkommende Satzlänge aufgefüllt,
jeder Datensatz behält seine eigene. Bei der Versichertenmeldung (Kapitel E.29)
fällt das nicht auf, weil dort alle Sätze 772 lang sind; beim Lohnzettel Finanz
ist es der Regelfall — ein Informationssatz (Satzart `I1`, Satzlänge 1100) vor
Mitteilungssätzen (Satzart `L1`, Satzlänge 3500).

**Ausdrücklich nicht umgesetzt** — ELDA prüft diese serverseitig:

- Die **trägerabhängige Länge der Beitragskontonummer** — im Prüfkatalog nur
  als Warnung geführt, nicht als harter Fehler.
- Die inhaltliche **Schreibweise von Namen** (`F7036`/`F7038`) — sie verlangt
  eine manuelle fachliche Durchsicht, die sich nicht allein aus den Feldwerten
  entscheiden lässt. Seit dem Prüfkatalog zur 43. Ergänzung sind beide nur noch
  Warnungen (Status `W`).
- Die **Formalprüfung der Beitragskontonummer** selbst (`F7001`/`F7002` und,
  wortgleich „Formalprüfung analog Feld BKNR", `F7110` für `ZKUM`) — welche Form
  gültig ist, sagt der Katalog nur über die trägerabhängigen Längenwarnungen.
- Die als **Warnungen** (Status `W`) geführten Zeilen — etwa `F7101`/`F7102`/
  `F7103` (Beschäftigungsbereich, Geringfügigkeit und freier Dienstvertrag nur
  teilweise belegt) oder die Längenwarnungen zur Beitragskontonummer. Sie weisen
  eine Meldung nicht zurück.

Diese Aufzählung ist nicht abschließend; maßgeblich ist die Tabelle oben.

Unabhängig vom Prüfkatalog enthält Kapitel E.29.2 selbst fachliche Regeln,
deren Verletzung eine **strukturell einwandfreie, aber inhaltlich falsche**
Meldung erzeugt — kein `EldaError`, denn es gibt formal nichts zu beanstanden.
Beispiel: Bleibt bei einer Richtigstellung (`M8`) das Feld „Betriebliche
Vorsorge AB" (`BVAB`) unbelegt, **storniert** das laut Dokument die Zeit der
betrieblichen Vorsorge (E.29.2, 43. Ergänzung, Seiten 324–325) — ein leeres
`BVAB` ist dort also keine „keine Änderung", sondern eine aktive Löschung. Wer
eine Anmeldung richtigstellt, schickt den Beginn der BV deshalb immer mit.

**Ohne `BVAB` entsteht keine BV-Zeit.** Auf der SIT bekam jede Abmeldung mit
BV-Ende einer Person, die ohne `BVAB` angemeldet war, `VW1942`, und eine mBGM
mit BV-Basis für sie `BW1871` (siehe „Was die SIT-Plattform gezeigt hat"). Die
Anmeldung (`M3`) trägt deshalb `BVAB` = Beginn der Beitragspflicht nach § 6
Abs. 1 BMSVG: nach dem beitragsfreien ersten Monat, also Eintritt plus ein
Monat; bei einem neuen Arbeitsverhältnis zum selben Arbeitgeber binnen zwölf
Monaten der Eintrittstag. `BVAB` = Eintrittstag ohne diesen Grund führte zu
`BW1874`, weil die ÖGK dann schon für den ersten Monat eine BV-Grundlage
erwartet. Der Builder erzwingt `BVAB` nicht — die Pflichtmatrix führt es als
`Z1`, und die Fälle ohne BV (etwa ein Arbeitsverhältnis bis zu einem Monat)
gibt es.

### Prüfung der mBGM

`erstelleMbgmPaket` wirft bei allem, was sich beim Bau entscheiden lässt
(Pflichtfelder, zulässige Verrechnungspositionen je Basis nach D.60,
Höchstanzahlen). `pruefeMbgmPaket(saetze)` prüft das fertige Paket und liefert
Befunde mit `schwere: 'fehler' | 'warnung'` — ein Fehler heißt: so nicht
senden.

| Code | Prüft |
| ---- | ----- |
| `F9000`, `F9070` | Aufbau des Pakets (Kopf, Ende, Satzfolge; Abfolgeregeln aus E.32.2.2.6, auch einzeln als `pruefeAbfolge`) |
| `F9010`, `F9020` | Beitragskontonummer und Dienstgebername belegt |
| `F9030`, `F9031`, `F9040`, `F9050`, `F9051`, `F9060` | Felder des Pakets laut Prüfkatalog |
| `F9072` | Höchstanzahl der Sätze je Art (Warnung) |
| `FAK-3.1.11` | mehr als ein Tarifblock bei regelmäßiger Beschäftigung (Warnung) |
| `BW1838` | Lehrlinge (`B044`, `B045`) mit der allgemeinen AV-Minderung `A01`–`A03` statt `A04`/`A05` (Fehler; Tarifsystem, Clearing auf der SIT) |
| `DM-D.62` | Beitrag jeder Verrechnungsposition `V1` = Verrechnungsbasis × Prozentsatz, kaufmännisch auf den Cent gerundet (Warnung; nur Selbstabrechnung) |

**Beiträge nachrechnen (D.61, D.62, E.32.2.2.5).** Der Beitrag einer Position
ergibt sich „durch Multiplikation des Verrechnungsbasis-Betrags … mit dem
Prozentsatz … unter Berücksichtigung des Vorzeichens (Datenfeld VPVZ),
kaufmännisch gerundet auf zwei Nachkommastellen" — je Position, nicht über eine
Summe. `berechneBeitragCent(basisCent, prozentsatz)` rechnet das in ganzen
Zahlen. Die Prüfung rechnet nur nach, was in der Meldung steht; ob der
Prozentsatz zur Tarifgruppe passt, weiß sie nicht (`BW1850`), denn die Sätze
des Tarifsystems liefert das Paket nicht mit. Alle 40 Beispiele des Kapitels
E.32.2 bestehen die Nachrechnung.

**AV-Minderung ab 2027 (43. Ergänzung, D.60, Seite 152).** Für die Minderung
der AV bei geringem Einkommen zählt ab 01.01.2027 der Beginn des
Dienstverhältnisses: Für zum 31.12.2026 aufrechte Dienstverhältnisse gelten
die Abschläge „Mind. AV (ALT)" (`A01`–`A04`, bisher „Minderung AV auf 2 % / 1 %
/ 0 % / 0 % (Lg.)"), für danach beginnende „Mind. AV (NEU)" (`A25` Bereich 1,
`A26` Bereich 2, `A27` Bereich 1 (Lg.)). `A05` gilt nur bis 31.12.2026. Alle
tragen laut Dokument ein Gültigkeitsende (`VPTY_CODES[…].einschraenkung`). Den
Beginn des Dienstverhältnisses enthält die mBGM nicht; die Wahl zwischen ALT
und NEU trifft der Aufrufer, das Paket prüft sie nicht. Die Einkommensgrenzen
der Bereiche stehen nicht in der DM-Org.

`pruefeBeitragskontonummer(bknr, traeger)` prüft die Länge der
Beitragskontonummer gegen den zuständigen Träger (`F9012`–`F9019`,
`F9080`–`F9082`); der Träger geht aus der Meldung nicht hervor. Seit der 43.
Ergänzung ist bei allen ÖGK-Landesstellen auch die 10-stellige Form gültig
(D.5); ab 01.02.2027 vergibt die ÖGK nur mehr 10-stellige Nummern. Den Katalog der
Tarifgruppen liefert das Paket bewusst nicht mit — er ändert sich laufend
(siehe `codes-e32.ts`).

### VSNR-Anforderung und Adresse Versicherter

Zwei Meldungen mit je einer Satzart und einem eigenen Bestand:

| Builder | Satzart | Bestand | Kapitel | Satzlänge |
| ------- | ------- | ------- | ------- | --------- |
| `vsnrAnforderung` → `erstelleVsnrAnforderungBestand` | `VS` | `VS`, Version `01` | E.30 | 688 |
| `adresseVersicherter` → `erstelleAdressmeldungBestand` | `AV` | `AV`, Version `01` | E.31 | 416 |

Beide Kapitel sind in der 42. und 43. Ergänzung wortgleich (Seiten 329–336
bzw. 340–347). Die Builder prüfen die Pflichtstufen aus E.30.1/E.31.1 — ein
leeres Pflichtfeld trägt den Code, mit dem der Prüfkatalog es abweist — und die
Katalogregeln mit Status `N`, die sich aus den Feldwerten entscheiden lassen.
Ein Bestand nimmt nur Sätze seiner eigenen Satzart auf (Kapitel C.1).

**VSNR-Anforderung (E.30.2, Seite 343).** Hat eine anzumeldende Person noch
keine Versicherungsnummer, fordert der Dienstgeber eine an — vorab oder
spätestens zeitgleich mit der Anmeldung. Die Anmeldung geht als eigener
`VR`-Bestand, mit Geburtsdatum statt VSNR und dem Referenzwert der Anforderung
in `REFV`:

```ts
const vs = vsnrAnforderung({
  REFW: 'VS-2026-0001',
  BKNR: '4711815',
  DGNA: 'Bäckerei Kornblum',
  GEBD: '14031998',
  FANA: 'Weinzierl',
  VONA: 'Mirela',
  GESL: '2',
  STSL: 'AUT',
  WKFZ: 'A',
  PLZL: '5020',
  WORT: 'Salzburg',
  WSTR: 'Musterweg',
  WHNR: '1',
});
const m3 = anmeldung({
  REFW: 'M3-2026-0001',
  BKNR: '4711815',
  DGNA: 'Bäckerei Kornblum',
  GEBD: '14031998',
  REFV: 'VS-2026-0001',
  FANA: 'Weinzierl',
  VONA: 'Mirela',
  ADAT: '12102026',
  BBER: '02',
  GERF: 'N',
  FRDV: 'N',
  VWAZ: wochenarbeitszeit(40),
});
await elda.senden({ dateiName: 'vs.dat', inhalt: erstelleVsnrAnforderungBestand([vs], opt) });
await elda.senden({ dateiName: 'vr.dat', inhalt: erstelleBestand([m3], opt) });
```

Die vergebene Nummer kommt laut E.30.2 „über das externe Clearingsystem mit dem
Referenzwert der VSNR – Anforderung" zurück (`liesClearing`); danach gilt für
alle weiteren Meldungen die VSNR (D.45). Ist die Nummer nur unbekannt, aber
vergeben, kann sie im WEB-BE-Kunden-Portal abgefragt werden.

Geprüft werden:

| Code | Prüft |
| ---- | ----- |
| `F6500`–`F6586` (leer) | Pflichtfelder laut E.30.1; `F6520` (Dienstgebername) steht nur auf dem Blatt `FC-Texte` |
| `F6531` | Geburtsdatum `TTMMJJJJ`, `00MMJJJJ` oder `0000JJJJ` |
| `F6541`, `F6551` | Familien- und Vorname gegen die „Prüfvorschriften" aus D.8/D.9: zulässige Zeichen, vor jedem Sonderzeichen ein Buchstabe, nach Bindestrich (und beim Familiennamen Hochkomma) ein Buchstabe, Punkt im Familiennamen nur an letzter oder vorletzter Stelle |
| `D.8` | dieselben Regeln für den früheren Familiennamen `FNA1`; der Katalog prüft ihn nicht |
| `F6562` | Geschlecht 1, 2, 3, 4, 6 oder 7 (Feldtabelle E.30) |
| `F6571` | Staatsangehörigkeit als ISOA3-Code der Staatencode-Tabelle (`STAATEN`, Stand 22.04.2026) |
| `F6512` | beim Träger ÖGK-V keine Beitragskontonummer mit führendem Leerzeichen (beim Bau des Bestands) |

Die Groß- und Kleinschreibung der Namen prüft das Paket nicht: D.8 nennt
Ausnahmen (Vorsilben, nachgewiesene Großschrift), die sich aus dem Namen nicht
entscheiden lassen.

**Adresse Versicherter (E.31.2.1, Seite 346).** An die ÖGK geht die Meldung
**nur für einen ausländischen Hauptwohnsitz** — inländische Adressen holt die ÖGK
aus dem zentralen Melderegister. Pflicht ist sie bei der ersten Beschäftigung mit
bekannter VSNR, bei einer Wiederanmeldung mit neuem Wohnsitz im Ausland und bei
einem Umzug ins Ausland während des Dienstverhältnisses; nicht nötig, wenn eine
VSNR-Anforderung die Adresse schon trägt.

| Code | Prüft |
| ---- | ----- |
| `F8000`–`F8070` (leer) | Pflichtfelder laut E.31.1 |
| `F8031` | Versicherungsnummer in der Form `LLLPTTMMJJ` und ihre Prüfziffer (SIT 13.10.2026) |
| `F8039` | `WKFZ` ist nicht `A` (so meldet ELDA es bei der ÖGK; `F8041` kam nicht) |
| `F8012` | wie `F6512` |

`STAATEN` und `STAATSANGEHOERIGKEITEN` geben die Staatencode-Tabelle der ÖGK
(elda.at, Downloads) als Daten heraus. Das KFZ-Kennzeichen des Wohnorts wird
nicht gegen sie geprüft: D.12 nennt „weitere KFZ-Kennzeichen" in einem
Verzeichnis, das nur den Versicherungsträgern zugänglich ist.

### Familienhospizkarenz/Pflegekarenz (Kapitel E.12)

Sieben Satzarten, Bestand `FH`, Version 03, Satzlänge 850 — als eigene
Builder, weil die Felder mit gleichem Namen andere Positionen haben als in der
Versichertenmeldung:

| Funktion | SART |
| -------- | ---- |
| `familienhospizAnmeldung` | 80 |
| `familienhospizAbmeldung` | 81 (bei Wiederantritt bzw. Ende der Karenzierung) |
| `familienhospizAenderungsmeldung` | 82 (berichtigt die Karenzart) |
| `familienhospizStornoAnmeldung` / `familienhospizStornoAbmeldung` | 83 / 84 |
| `familienhospizRichtigstellungAnmeldung` / `…Abmeldung` | 85 / 86 (`ADAT` alt, `RDAT` richtig) |

```ts
import { familienhospizAnmeldung, erstelleFamilienhospizBestand, KARENZART } from '@kreiseck/elda';

const satz = familienhospizAnmeldung({
  BKNR: '4711815',
  DGNA: 'Melisse Nails e.U.',
  VSNR: '7890030990',
  FANA: 'Lindmayr',
  VONA: 'Livia',
  GESL: '2',
  STSL: 'AUT',
  WKFZ: 'A',
  PLZL: '5020',
  WORT: 'Salzburg',
  STRA: 'Rosengasse 3/2',
  ADAT: '01032026', // Beginn der Karenz
  KART: KARENZART.PFLEGEKARENZ, // '04'
});
const inhalt = erstelleFamilienhospizBestand([satz], bestandOptionen);
```

Welche Meldung wann (E.12.2): Bei **Freistellung gegen Entfall des Entgelts**
nur Anmeldung (Karenzart 03, 04 oder 07) und bei Wiederantritt die Abmeldung —
alles Weitere am Versicherungsverlauf übernimmt der Krankenversicherungsträger.
Bei **Herabsetzung der Arbeitszeit** nur dann, wenn das reduzierte Entgelt
unter der Geringfügigkeitsgrenze liegt (Karenzart 05 oder 06); die Beiträge
laufen in beiden Teilzeit-Fällen unverändert über die mBGM. Für
**geringfügig Beschäftigte** gibt es keine Familienhospiz-Meldung. Eine
Referenz wie `REFU` kennt die Satzart nicht; Storno und Richtigstellung
nennen laut D.13 das `ADAT` der Meldung, auf die sie sich beziehen.

Geprüft wird beim Bau mit den Codes des Prüfkatalogs (Blatt `Allgemein` und
`FH`, nur Status N), danach die Pflichtmatrix aus E.12.1:

| Code | Prüft |
| ---- | ----- |
| `F0010`, `F0011` | Beitragskontonummer belegt, nur Buchstaben und Ziffern, nicht `NEU` |
| `F0020` | Dienstgebername belegt |
| `F0030`, `F0040`, `F0050` | Versicherungsnummer oder Geburtsdatum; Stellenfolge (D.6) bzw. Datum |
| `F0060`, `F0070` | Familien- und Vorname belegt |
| `F0080`, `F0082`, `F0090` | bei 80: Geschlecht (1, 2, 3, 4, 6, 7) und Staatsangehörigkeit belegt |
| `F0140`, `F0141`, `F0160`, `F0161` | `ADAT` und bei 85/86 `RDAT` belegt und gültig |
| `F3000`, `F3001` | Karenzart belegt und `01`–`07` (`KARENZART`) |
| `F3010`, `F3020` | bei 80: Entgelt vor der Karenz bei Karenzart 01/02, Entgelt während bei 02 |

Drei Zellen der Matrix fassen mehrere Felder zusammen (`FELDGRUPPEN_E12`):
`BKNR`/`DGNA` (beide einzeln zwingend, F0010 und F0020), `VSNR`/`GEBD` (eines
genügt, F0030) und bei der Anmeldung die Wohnanschrift `WKFZ`/`PLZL`/`WORT`/
`STRA`. Für die Anschrift prüft der Katalog nur mit Warnungen (F0100–F0130);
erzwungen wird sie deshalb nicht.

### Schwerarbeitsmeldung (Kapitel E.22)

`schwerarbeitsmeldung` (SART 65) und `stornoSchwerarbeitsmeldung` (66), Bestand
`SM`, Version 02, Satzlänge 800. Ein Satz trägt die Tätigkeiten **eines
Kalenderjahres** für eine Person in bis zu 26 Blöcken (`TART`, `TVON`,
`TBIS`); das Paket verteilt die Liste `taetigkeiten` der Reihe nach.

```ts
import { schwerarbeitsmeldung, erstelleSchwerarbeitBestand, TAETIGKEIT } from '@kreiseck/elda';

const satz = schwerarbeitsmeldung({
  BKNR: '4711815',
  DGNA: 'Bäckerei Kornblum',
  DKFZ: 'A',
  DPLZ: '5020',
  DORT: 'Salzburg',
  DSTR: 'Mühlgasse 7',
  VSNR: '4563120581',
  GEBD: '12051981',
  FANA: 'Weinzierl',
  VONA: 'Mirela',
  JAHR: '2026',
  taetigkeiten: [{ art: TAETIGKEIT.SCHICHT_ODER_WECHSELDIENST, von: '0101', bis: '3006' }],
});
const inhalt = erstelleSchwerarbeitBestand([satz], bestandOptionen);
```

Die Tätigkeitsart ist die Ziffer von § 1 Abs. 1 der Schwerarbeitsverordnung
(`TAETIGKEIT`: 1, 2, 4, 5, 6). Zu melden ist laut E.22.2: Schicht- oder
Wechseldienst (Z 1) erst ab sechs Arbeitstagen im Monat mit Nachtarbeit
(6 Stunden zwischen 22 und 6 Uhr), Z 2, 4 und 5 erst ab 15 Arbeitstagen im
Monat; Z 3 nie, Z 6 freiwillig; bei geringfügiger Beschäftigung nichts. Laut
§ 5 Abs. 1 der Schwerarbeitsverordnung (BGBl. II Nr. 413/2019) gilt die
Meldepflicht für Männer ab dem vollendeten 40. und Frauen ab dem vollendeten
35. Lebensjahr, Frist ist **Ende Februar des Folgejahres**. Diese Bedingungen
kennt das Paket nicht — es baut, was es bekommt.

| Code | Prüft |
| ---- | ----- |
| `F0010`–`F0070` | wie bei der Familienhospiz-Meldung (ohne Geschlecht, Staatsangehörigkeit, Datum) |
| `F5500`, `F5501` | Tätigkeitsjahr belegt, `JJJJ` |
| `F5511_n`, `F5521_n` | Beginn bzw. Ende in Block `n` ist ein Tag (`TTMM`) im Tätigkeitsjahr |
| `F5530_n` | Block `n` unvollständig (nur ein Feld, nur Beginn oder nur Ende) oder Beginn nach Ende |
| `F5580_n` | Tätigkeitsart nicht 1, 2, 4, 5 oder 6 |

Auf der SIT (14.10.2026) wurden Meldung und Storno übernommen; Tätigkeitsart 3
kam als `F5580` zurück — ohne die Blocknummer, die der Prüfkatalog und das Paket
anhängen (`F5580_1`). Eine falsche Prüfziffer der Versicherungsnummer kam als
`F0040`. Die Tätigkeitsart zweistellig als `01` statt `1 ` wurde übernommen; das
Paket bleibt bei der abgedruckten Schreibweise und weist `01` ab.

Strenger als der Prüfkatalog, weil die Matrix (E.22.1) es so verlangt:
Versicherungsnummer **und** Geburtsdatum sind beide zwingend, ebenso die
Anschrift des Dienstgebers (`DKFZ`, `DPLZ`, `DORT`, `DSTR`; im Katalog nur
Warnungen). Nicht geprüft werden Warnungen: Tätigkeitsart leer (`F5579`) und
überschneidende Zeiträume gleicher Tätigkeit (`F5581`).

### Antrag auf zwischenstaatliche Bescheinigung (Kapitel E.27)

Anträge auf Entsendung und auf Feststellung der anzuwendenden
Rechtsvorschriften gehen laut ÖGK ausschließlich über ELDA. Die ÖGK (bzw. die
BVAEB, bei der Telearbeit der Dachverband) entscheidet und stellt
gegebenenfalls die Bescheinigung PD A1 aus (E.27.3, Seite 304).

| Satzart | Antrag | Zuständig (VSTR) |
| ------- | ------ | ---------------- |
| `E1` | Entsendung in einen anderen Staat (EU/EWR/CH/GB) | ÖGK `11`–`19`, BVAEB-EB `05` |
| `E2` | Beschäftigung für einen Arbeitgeber in mehreren Staaten | ÖGK |
| `E3` | Beschäftigung für mehrere Arbeitgeber in mehreren Staaten | ÖGK |
| `E4` | Selbständige und unselbständige Tätigkeit in verschiedenen Staaten | ÖGK |
| `E5` | Entsendung in einen Staat mit bilateralem Abkommen | ÖGK |
| `EA` | Ausnahmevereinbarung grenzüberschreitende Telearbeit | Dachverband `99` |

```ts
import { randomUUID } from 'node:crypto';
import { antragZwischenstaatlich, erstelleEsBestand } from '@kreiseck/elda';

const antrag = antragZwischenstaatlich('E1', {
  UIDM: randomUUID(),
  VONA: 'Mirela', FANA: 'Weinzierl', GESL: '2', GEBD: '01011980', VSNR: '1237010180',
  STSL: 'AT', STRA: 'Musterstraße 1', WKFZ: 'AT', PLZL: '5020', WORT: 'Salzburg',
  dienstgeber: [{
    DGNA: 'Max Hollerer GmbH', BKNR: '4711815', VTBK: '15',
    DGSTR: 'Hauptplatz 3', DGKFZ: 'AT', DGPLZ: '8010', DGORT: 'Graz',
    DGWS: '04', BBEG: '01032027', BEND: '30062027',
  }],
  DGPS: 'J', AGSTAAT: 'DE', BFEST: 'N', ANABL: 'N', BUEL: 'N', ANFL: 'N',
});
const inhalt = erstelleEsBestand([antrag], { ...bestandOptionen, versicherungstraeger: '15' });
```

Der Satz ist 9028 Zeichen lang (Version 08, zwingend ab 01.02.2025) und hat
drei Wiederholungsblöcke: bis zu 5 Dienstgeber (`dienstgeber`), bis zu 3
selbständige Tätigkeiten (`selbstaendig`, nur E4) und bis zu 32 Arbeitsorte
(`arbeitsorte`, E2–E4 und EA). Im Satz heißen ihre Felder `DGNA_1`…`DGNA_5`
usw. — dieselbe Zählung wie in den Fehlercodes des Prüfkatalogs (`F7500_1`).
Statt eines Referenzwerts trägt der Antrag eine UUID (`UIDM`, Kapitel D.68);
ein Storno (Meldeart `02`) verweist über `UIDU` auf den Antrag.

**Storno: den vollständigen Satz schicken.** Die 43. Ergänzung (wirksam ab
01.12.2026) druckt für das Storno eine eigene Matrix ab, nach der außer `MART`,
`UIDM`, `UIDU` und ggf. den Beitragskontonummern alles in Grundstellung bleibt
(`stornoAntragZwischenstaatlich`). Die SIT-Plattform, die nach der 42. Ergänzung
prüft, hat genau diesen Satz am 13.10.2026 abgewiesen; übernommen hat sie den
vollständigen Antrag mit `MART 02` und `UIDU`. Dafür gibt es
`stornoAntragVollstaendig(satzart, { ...antragsfelder, UIDM: neu, UIDU: alt })`
— geprüft wie der Antrag selbst. Ob ELDA ab der 43. Ergänzung den reduzierten
Storno annimmt, ist nicht beobachtet; bis dahin ist der vollständige Satz der
belegte Weg.

Geprüft wird beim Bau:

- die Pflichtmatrix je Satzart (E.27.1/E.27.2) samt Blockanzahl: Dienstgeber
  bei E1, E2, E5 und EA genau einmal, bei E3 zwei- bis fünfmal; selbständige
  Tätigkeit nur bei E4; Arbeitsorte bei E2–E4 und EA mindestens einmal;
- die Regeln mit Status `N` aus dem Prüfkatalog 43.1.0.0, Blatt `ES` und
  `Allgemein`, mit ihrem Fehlercode in der Meldung — u. a. Staatenlisten aus
  Kapitel D.36 (`STAATEN_E1_BIS_E4`, `STAATEN_E5`; bei E1 nicht `AT`,
  F7611), Japan erst ab Beginn 01.12.2025 (F7527), `ANATJ = J` verlangt einen
  Arbeitsort in Österreich (F7650), Länge der Beitragskontonummer je
  beitragskontoführendem Träger (F0162–F0171), `NEU` als Beitragskontonummer
  nur bei E1, E2, E5 (F0011), `VTBK` 05 nur bei E1 (F7660/F7661), Pflicht von
  Beitragskontonummer und Träger bei Sitz in Österreich (F0183, F7661, F7664),
  Geschlecht 1, 2, 3, 4, 6, 7 (F0082), UUID-Form (F7662), Ländercodes von
  Wohnort, Dienstgeber und selbständiger Tätigkeit gegen die ISOA2-Spalte der
  Staatencode-Tabelle (`STAATEN`; F7616, F7506, F7562);
- im Bestand: der zuständige Träger passt zur Satzart (`99` nur und immer bei
  EA, Kapitel D.4; `05` nur bei E1, Fußnote 69) und keine UIDM kommt doppelt
  vor (F7634).

Nicht geprüft werden Regeln mit Status `W`, F7665 (EA-Antragsbeginn höchstens
drei Monate zurück — hängt vom Prüftag ab; ELDA misst ihn am echten Datum, siehe
„Was die SIT-Plattform gezeigt hat") und die Zeilen des Prüfkatalogs zu Feldern, die die
Version 08 nicht mehr hat (DGP, BKFZ, AGKFZ, BFRIST, BBEGIN, BZEIT, ANAT,
BSTAAT, STAB, STSTAAT, STEND, BART). Ein abgedrucktes Beispiel für E.27 gibt es
weder in der Organisationsbeschreibung noch auf den Seiten von ÖGK und ELDA;
die Tests arbeiten mit erfundenen Daten gegen Feldtabelle und Prüfkatalog.

### Lohnzettel Finanz (L16)

Der Jahreslohnzettel L16 geht über ELDA als Bestand `LF`: ein
**Informationssatz** (`I1`, Kapitel E.13, 1100 Zeichen) für den Arbeitgeber,
danach je Lohnzettel ein **Mitteilungssatz** (`L1`, Kapitel E.14, 3500
Zeichen). ELDA prüft die Sätze nach den Regeln des Finanzministeriums und
leitet sie weiter; Fehler kommen mit dessen Fehlercodes zurück (E.13.2). Die
Lohnzettel eines Jahres sind bis Ende Februar des Folgejahres zu übermitteln
(§ 84 Abs. 1 Z 2 EStG).

```ts
import { erstelleLohnzettelBestand, lohnzettelSaetze, pruefeLohnzettel } from '@kreiseck/elda';

const uebermittlung = {
  version: '28' as const, // Lohnzettel 2026
  jahr: 2026,
  arbeitgeber: {
    STNRA: '911234565', // Steuernummer samt Finanzamt, 9 Stellen
    ANAM: 'Bäckerei Kornblum',
    AADR: 'Musterweg 1',
    ALKZ: 'A',
    APLZ: '5020',
    AORT: 'Salzburg',
    GESA: 1, // Gesamtanzahl der Lohnzettel des Jahres
  },
  lohnzettel: [
    {
      felder: {
        REFN: 'DV-2026-0001', // je Arbeitgeber, Jahr und Dienstverhältnis eindeutig
        ARTL: '01', BELZ: '0101', ENLZ: '3112', SOZS: '3',
        AVLN: '1237', AGBD: '010180', // erfunden, prüfziffernrichtig
        ANAM: 'Weinzierl Mirela', AADR: 'Musterweg 1', ALKZ: 'A', APLZ: '5020', AORT: 'Salzburg',
        GESW: 'J', VOLL: 'J',
      },
      // Cent, ganzzahlig, mit Vorzeichen; das Vorzeichenfeld setzt der Bau
      betraege: {
        B210: 4_200_000, B220: 600_000, BIEB: 790_000, B225: 105_000, B230: 685_000,
        B245: 2_915_000, BIEL: 356_220, B260: 356_220,
      },
    },
  ],
};

const befunde = pruefeLohnzettel(lohnzettelSaetze(uebermittlung, new Date()), '28', { heute: new Date() });
const datei = erstelleLohnzettelBestand(uebermittlung, bestandOptionen); // ohne versicherungstraeger
```

**Geschlecht.** `l16Geschlecht(code)` liefert aus den Werten des Personenstands
(`m`, `f`, `d`, `i`, `o` – wie `Gender` in `@kreiseck/validator`) genau eines der
Felder `GESW`/`GESM`/`GESD` mit `J`. Das BMF-Formular L 16 hat die Kästchen
„weiblich“, „männlich“ und „inter/divers/offen“, deshalb gehen inter und offen in
`GESD`. Ein fehlender oder unbekannter Wert wirft – sonst ginge der Lohnzettel
still mit W 2801 hinaus. Für die SV-Meldungen mit `GESL` (E.30, E.18, E.12, E.27)
liefert `geschlechtCodeElda(code)` den Code (1 männlich, 2 weiblich, 3 divers,
4 offen, 6 inter). „Keine Angabe“ (7) ist bewusst kein Wert: für den L16 gibt es
keine amtliche Zuordnung.

```ts
import { l16Geschlecht } from '@kreiseck/elda';

felder: { ...felder, ...l16Geschlecht('i') } // { GESD: 'J' }
```

Was der Bau selbst setzt:

- **Zuständiger Versicherungsträger `94`** (Bundesrechenzentrum) im
  Identifikationsteil — D.4 lässt ihn nur für die Finanzsatzarten zu, der
  ELDA-Fehlerkatalog verlangt ihn (`W8`: „Wert muss 94 ( = BRZ) statt <v2>
  sein").
- **Lohnzettelversion** im Vorlaufsatz (Feld VERS). Sie ist für alle
  Finanzsatzarten eines Bestands einheitlich (B.3).
- `FSART`, `ARTD = LZ`, `STVE = 03`, `JAHR`, `ANZA`, und in jedem Lohnzettel
  `JALZ` und `STNRA` aus dem Informationssatz — der Prüfkatalog verlangt
  Gleichheit (`F1704`, `F9900`, `F9990`).
- `DTUE`/`ZTUE` aus dem Erstellungszeitpunkt, in Wiener Ortszeit und in allen
  Sätzen gleich (E.13: „Datum und Uhrzeit in den Mitteilungssätzen … müssen
  gleich dem Datum und der Uhrzeit im zugehörigen Informationssatz sein").
- Die **Vorzeichenfelder**: blank bei 0, sonst `+` oder `-` — `-` nur, wo die
  Feldtabelle es zulässt; sonst wirft der Bau.

**Zwei Versionen.** Version 28 (42. Ergänzung) gilt fachlich für Zeiträume ab
2024, Version 29 (43. Ergänzung) für Zeiträume ab 2027, zwingend ab
01.03.2027. Version 29 lässt bei `VIEL`, `VABL` und `V260` auch „-" zu, bringt
Felder für Sachbezug Kfz 0,375 %, Telearbeitsvereinbarung und
Aktivitätsfreibetrag (§ 105a) und teilt den Familienbonus Plus im Kinderblock in
100/50/25/75 % und variabel.

Welche Version eine Übermittlung trägt, richtet sich nach ihrem Tag: Es gelten
„jeweils die aktuellen Datensatzformate", die alten nur während einer
Übergangsfrist (B.3). Ein Lohnzettel 2026, der ab dem 01.03.2027 übermittelt,
berichtigt oder storniert wird, geht deshalb in Version 29. Seit 0.23.0 baut
das Paket Version 29 für jedes Jahr ab 2024; für Jahre vor 2027 bleiben die
Felder leer, die es erst ab 2027 gibt (`NUR_AB_2027`: `SBK37`, `TALV`, `AKFB`,
`AKFH`, `AKFK` und im Kinderblock der Familienbonus Plus zu 25 %, 75 % und
variabel), sonst wirft der Bau.

**Feldnamen** sind die der Feldtabelle. Wo das Dokument einen Namen mehrfach
vergibt, steht die Feldnummer dahinter: `REFN` ist Feld 11 (Referenznummer
Finanz), `REFN_175` die Referenznummer des Softwareherstellers, die in der
Rückantwort zurückkommt; Reservefelder heißen `RESE_51` usw. Die 15 Kinder
werden als Liste übergeben (`kinder: [{ KFAM, KVON, KSTAAT, KVSNR, … }]`) und
im Satz zu `KFAM_K1` bis `KFAM_K15`.

**Pflichtangaben.** Der Bau weist leere Pflichtfelder (`REFN`, `ARTL`, `BELZ`,
`ENLZ`, `AGBD`, Name und Anschrift) und belegte „keine Angabe"-Felder zurück.
Einige `Z`-Angaben der Tabelle E.14.1 lassen sich nicht durchsetzen: `FIND`
(das Feld erklärt einen Lohnzettel trotz Hinweis für richtig — „kann", nicht
„muss"), die Versicherungsnummer des Partners (nur bei
Alleinverdienerabsetzbetrag nötig, `F3101`) und numerische Felder, bei denen 0
ein gültiger Wert ist. Die Tabelle E.14.1 selbst schreibt sechs Feldnamen
anders als die Feldtabelle (`PGDB`, `BVSV`, `HTOA` …); maßgeblich ist hier die
Feldnummer.

**Prüfkatalog.** `pruefeLohnzettel` rechnet die Regeln des Prüfkatalogs L16
nach (Finanzministerium, „L16 Prüfkatalog und Struktur", Stand 12/2026,
Version 004 vom 01.12.2026, elda.at). Seit 0.23.0 bildet `pruefkatalog-l16.ts`
den Katalog vollständig ab: **532 Zeilen zu 377 Codes**, je Zeile mit dem
Element des DM-Org, den Erklärungsjahren (Spalten „Von"/„Bis") und den Tagen,
an denen ELDA sie anwendet („Aktiv"/„Inaktiv", gelesen als erster Tag ohne
die Zeile). Angewendet wird je Code die Zeile, die zum Erklärungsjahr (Jahr
des Informationssatzes) und zum Prüftag passt; Prüftag ist der Tag aus
`heute`, sonst das Übermittlungsdatum `DTUE`. Ist auch das kein Kalendertag,
gelten nur Zeilen, die der Katalog nicht außer Kraft setzt. So prüft das Paket einen Lohnzettel 2026 im
Dezember 2026 anders als im Februar 2027, wie ELDA: Ab 01.01.2027 sperrt etwa
ein unzulässiges Übermittlungsdatum (`F0800` N statt P), die
Mitarbeiterprämie 2026 über 500 € wird angemerkt (`F9576`), und `F5804` prüft
auch eine Mitarbeiterprämie allein.

Erklärungsjahr ist das Jahr des Informationssatzes. Von den **337 Codes** mit
einer Zeile, die für ein Erklärungsjahr 2024 bis 2026 an einem Prüftag ab
01.01.2026 gelten kann, rechnet das Paket **335** nach;
die zwei übrigen stehen mit Begründung in `L16_OFFEN`. (`L16_GEPRUEFT` listet
alle Codes mit Regel, auch solche, die nur für frühere Jahre gelten.) Wo der
Katalog je Jahr andere Grenzen oder Summen führt (`F3805`, `F4603`, `F5205`,
`F5804`, `F6201`, `F9192`, das Rechenblatt zu `F7002`/`F7003`), rechnet die
Regel mit denen des Jahres. Erklärungsjahre vor 2024 und ab 2027 prüft
`pruefeLohnzettel` nicht: Ab 2027 ändert der Katalog Bedingungen (`F6201` mit
dem Aktivitätsfreibetrag, `KA62` mit 25 %, 75 % und variablem Familienbonus
Plus), die das Paket noch nicht kennt; es wirft statt falsch zu prüfen. Ohne
lesbares Jahr (weder im Informationssatz noch im JALZ) meldet es `F1700`, das
sperrt, und prüft nur, was vom Jahr nicht abhängt. Darunter:

- die Format-, Vorzeichen- und Wertregeln auf dem rohen Satz („Unzulässiges
  Vorzeichen", „unzulässiger Wert", Datum, Uhrzeit, `TTMM`) — der Bau stellt
  sie schon sicher, geprüft werden sie trotzdem, damit ein anders
  zusammengestellter Satz denselben Code bekommt wie bei ELDA. Wo der Katalog
  ein Vorzeichen anders fasst als die Feldtabelle, gilt der Katalog: Er lässt
  etwa bei KZ 215 auch „-" zu, bei den insgesamt einbehaltenen Beiträgen
  (`VIEB`) dagegen nur „+" (`F4100`);
- Namen und Anschrift gegen den Zeichenvorrat des Zeichensatz-Dokuments
  (`F2100`, `F2300`–`F2600`, `KA00`, `KA05`);
- die **Prüfziffern** der Versicherungsnummer (`F2001`, `KA20`;
  `vsnrPruefzifferGueltig`) und der Steuernummer (`F9991`;
  `steuernummerPruefzifferGueltig`), Quellen unten;
- die Summenregeln (`F4800` KZ 230, `F6201` KZ 243, `F6401` KZ 245, `F7004`
  KZ 260), die Einschränkungen je Lohnzettelart, Höchstbeträge, die
  Kinderblöcke (`KA…` für Kind 1, `KB…` für Kind 2 usw.);
- die Rechenblätter `7002u3 2024` bis `7002u3 2026` (das Blatt 2026 hieß in
  Version 09 `FC 7002, 7003 für KJ 2026`, inhaltlich gleich), die die Lohnsteuer
  gegen eine „Jahressteuer nach Tarif" halten (`jahressteuerNachRechenblatt(jahr,
  …)`, getestet mit den Beispielen der Blätter). Bis zur Freigrenze ist die
  Steuer auf sonstige Bezüge 0 €, und geprüft wird trotzdem, wie das Blatt 2024
  es vorrechnet; bis 0.22.0 entfiel die Prüfung dort. Dazu `F7011`/`F7012` beim freiwilligen
  Lohnsteuerabzug ausländischer Arbeitgeber (gemeldet zusätzlich zu
  `F7002`/`F7003` — ob ELDA dann nur einen Code ausgibt, sagt der Katalog
  nicht).

| Befundfeld | Inhalt |
| ---------- | ------ |
| `code` | Fehlercode des Katalogs; ELDA meldet ihn ohne `F`, `F6201` mit dem Erklärungsjahr (`6201_2026`) |
| `status`, `indikation` | Fehlerstatus und Fehlerindikation der angewendeten Zeile, wörtlich (`N`, `P`, `G`, `P(H)` …) |
| `meldung` | Fehlertext der Zeile |

Den Fehlerstatus erklärt Stand 12/2026 im Blatt „Erläuterungen" (`L16_STATUS`):
`P` Prüfhinweis, Übermittlung möglich; `N`, `T` und `S` sperren die
Übermittlung. `G` und `I` erklärt der Katalog nicht, das DM-Org nur `G` (D.32:
übernommen, aber „mit dem Fehlerstatus „G" gekennzeichnet"); die Fehlerindikation
erklärt keines. Das Paket deutet diese Buchstaben nicht.

**Katalogzeilen nachschlagen.** `l16Regel(code, { jahr, tag })` liefert die Zeile,
die ELDA für Jahr und Prüftag angewendet hat, auch zum Rohcode der Mitteilung
(`1706`, `6201_2026`), ohne Tag notfalls eine außer Kraft gesetzte;
`l16Zeilen` liefert je Element eine Zeile, ohne Tag nur solche, die der Katalog
nicht außer Kraft setzt. `L16_PRUEFKATALOG` ordnet jedem Code seine Zeilen zu,
seit 0.23.0 als Liste statt einer Zeile.

**Eine Zeile berichtigt.** Beim Vorzeichen zu KZ 260 (Element 69) führt das
Blatt den Code `6700`, der dem Vorzeichen zu „Lohnsteuer m. festen Sätzen"
(Element 67) gehört; das Blatt „L16 Fehlertexte" derselben Datei und Version 09
führen für Element 69 `6900` „Unzulässiges Vorzeichen zu KZ 260". Das Paket
übernimmt `F6900`.

**„Auf Monate aliquotiert".** Seit Stand 12/2026 sagt der Katalog, wie:
„X / 12 * (#16 - #15 + 1)", der Jahresbetrag durch 12 mal die Kalendermonate
von Beginn bis Ende, angebrochene voll (`F4802`, `F5205`, `F5402`, `F7402`,
`F9121`, `F8202` bei 5.434 €; die 3.868 € in `F8202` aliquotiert er nicht).
Ein Pendlereuro (`F9121`) vom 15.01. bis 10.03. darf also 3.000 € × 3/12 = 750 €
betragen. Bis 0.22.0 prüfte das Paket nur, was unter jeder Lesart galt.
`F7006` aliquotiert „auf Tage", ohne den Nenner zu nennen; dort und bei
`F7010` („Anzahl der Tage" mit oder ohne Endtag) gilt das weiter: Ein Befund
heißt, die Regel schlägt an, wie immer ELDA zählt.

**Stand 12/2026 gegenüber Version 09.** Wo beide auseinandergehen, folgt das
Paket Stand 12/2026. Für Lohnzettel 2026 ändert das:

- Bedingungen: `F3101` auch bei Alleinverdiener „N" mit Partnerdaten, `F4603`
  ohne Mitarbeitergewinnbeteiligung, `F9072` bei jedem Betrag außer 0 (bisher
  nur über 0), `F9161` auch bei „0", `F9633` ohne Alleinerzieher (#34), `F9705`
  ohne Sachbezug 0 % (`SBK00`), `F9901` mit Finanzamt 05, die Aliquotierung
  (oben), `F4400` und `F6202` jetzt eindeutig; ab 01.02.2026 `F9680`/`F9690`
  auch bei einem Geburtsdatum in der Zukunft; ab 01.01.2027 `F5804` auch bei
  einer Mitarbeiterprämie allein, `F9573` auch für Jahre nach 2026, `F9575` nur
  bei JALZ 2025.
- Fehlerstatus: `F5403`, `F6202` und `F7009` `P` statt `N`; `F3001` `P` statt
  `P (I)`; `F7012` `G(H)` statt `G (P)`; `F1101`, `F1200` und `F9020` ohne
  Status (`''`); ab 01.01.2027 `F0800` `N` statt `P`. Die Schreibweise folgt dem
  Katalog (`P(I)`, `P(H)`, `P(F)`, `I(F)` statt `P (I)` usw.).
- Indikation: `F2801`, `F3001` und `F9230` `N` statt `J`; `F1101`, `F1125`,
  `F1200`, `F9020`, `F9060` und `F9080` ohne (`''` statt `N`); Schreibweise
  `J,F` statt `J, F`.
- Unterbrechung: `J` bei `F0900`, `F2891`, `F5404`, `F9031`, `F9560`, `F9583`
  und `F9620`, die Version 09 ohne Angabe führte; `F9020` ohne Unterbrechung
  und ohne Lohnzettelart.
- Lohnzettelarten: `F2900`, `F3000` und `F3001` für alle Arten, `F5201` auch
  für Art 16, `F6601` nicht mehr für Art 8, `F9633` für Art 1 und 8 (Version 09:
  1 und 18); ab 01.01.2027 `F6802` eingeschränkt und `F9220` für alle.
- Neu: `F4900` und `F5004`; ab 01.01.2027 `F9434`, `F9576`, `F9746`,
  `F9786` und `N200` bis `N213` (`N214` bis `N216` erst für spätere Jahre).
  Weg: `F1603`; `F0200` und `F0700` ab 01.01.2027; `F9575` gilt nur noch für
  2025; `KA10`, `KA11`, `KA12`, `KA15` und `KA21` seit 01.11.2022; weitere
  Codes, die vor 2026 außer Kraft traten (`F9071`, `F9073`, `F9092`, `F9094`
  seit 31.12.2020) oder nur für Jahre vor 2024 gelten (`F9180`, `F9550` …).

**Genauer seit 0.23.0**, unabhängig vom Katalogstand: `F1500`/`F1600` prüfen
den Kalendertag im Monat und Jahr (30.02. und 29.02.2026 sind Befunde, bisher
nur Tage über 31); `F1700`, `F8500`, `F8600` und `F9410` melden auch Werte,
die keine Zahl sind (bisher las `parseInt` aus „2O26" eine 2 und aus „AB"
nichts); `F7011`/`F7012` kommen nur bei Lohnzettelarten, für die
`F7002`/`F7003` gelten (1, 18, 24); `F1703` rechnet „+ 2 Monate" vom 31.12.
bis zum 28.02. (bisher 03.03.). `F1502`/`F1602` lesen ein Leerzeichen in Tag
oder Monat als 0, wie ELDA („ 101" ist der 01.01.). Beim Sterbedatum meldet
`F9800` (Hinweis) falsche Zeichen und `F9802` (sperrt) ein Datum, das keines
ist; bisher umgekehrt. `F9992` meldet nur eine zu kurze Steuernummer, eine
mit Buchstaben ist `F9991`. Das Vorzeichen zu KZ 230 darf „-" sein (`F4700`;
die Feldtabelle der Version 28 lässt beim Bauen weiter nur „+" zu).

**Wörtlich anders gemeint.** Bei `F1101`, `F8602`, `F9122`, `F9410` und im
Blatt `7010` („Ab 2022") steht im Katalog eine Bedingung, die dem Fehlertext,
Version 09 und den übrigen Abschnitten widerspricht. Das Paket prüft nach Text
und Version 09; die Einzelheiten stehen im Kopf von `pruefkatalog-l16.ts`.

**Lesarten, die im Code begründet sind:** Das Sterbedatum (Katalog Feld 98)
und die Aushilfskräfte (Feld 139/140) führt die Feldtabelle der Version 28 nur
noch als Reserve (`RESE_99`, `RESE_140`/`RESE_141`); deren Regeln greifen nur,
wenn dort etwas steht. `F3300` (Geburtsdatum des Partners) entfällt ohne
Partnerangabe. `F3602` vergleicht den Korrekturindikator mit „K" (der Katalog
schreibt „k"). `F9230` zählt einen Zeitraum des Familienbonus Plus nur, wenn
sein Beginn belegt ist: Wörtlich ergäbe ein leerer Zeitraum „00 bis 00" einen
Monat (83,34 € mehr beim halben Betrag), `KA62` im selben Katalog rechnet aber
„WENN #1509 > 0"; ob ELDA so zählt, ist ein Fall für den Kundentest. Für `KA25` nennt das DM-Org kein Format; gemeldet wird nur, was
weder als `TTMMJJJJ` noch als `JJJJMMTT` ein Datum ist. Die Spalte „Prfg. nur
bei LZ-Art" führt bei `F0700` ein „-", Stand 12/2026 bei `F0700` und `F9020`
keine Art – gelesen als „für jede Lohnzettelart".

**Tag des Einlangens.** „Zukünftig" (`F0800` Übermittlungsdatum, `F9801`
Sterbedatum) misst sich am Tag, an dem die Datei bei ELDA einlangt. Den kennt
nur der Aufrufer: `pruefeLohnzettel(saetze, '28', { heute: new Date() })`.
Ohne `heute` entfällt bei diesen zwei Regeln der Teil „in der Zukunft" (ein
ungültiges Datum meldet `F0800` trotzdem), und die Katalogzeilen wählt das
Übermittlungsdatum `DTUE`. Das kann eine Prüfung verschieben: `F6201` gilt für
2025 und 2026 erst ab dem Prüftag 02.06.2026, ohne `heute` also nur bei einem
Übermittlungsdatum ab dann. Auch Regeln zum „laufenden Jahr", zum „aktuellen
Jahr", zum „Datum ELDA Eingang" und zum „aktuellen Datum" (`F1702`, `F1705`,
`F1706`, `F9680`, `F9690`) rechnen mit `heute`, ohne ihn mit `DTUE`; `F1703`
nennt `DTUE` selbst.

**Offen** (`L16_OFFEN`) — Fragen an ELDA bzw. Fälle für den Kundentest:

| Code | Frage |
| ---- | ----- |
| `F0200` | Die Bedingung verlangt `RADAUS` oder `OESTAT` in `CLADR`, die Feldtabelle E.14.1 lässt das Feld beim Senden leer. Setzt ELDA es vor der Prüfung selbst? Ab 01.01.2027 prüft ELDA die Zeile nicht mehr. |
| `F9160` | „Länderkennung ausländische Arbeitsstätte (internationales KFZ Kennzeichen) > 12": Was heißt „größer 12" bei einem Kennzeichen? |

Stand 12/2026 hat vier Fragen der Version 09 beantwortet: `F4400` (KZ 225
belegt, KZ 220 leer), `F6202` (bei Entwicklungshelfer*innen KZ 243 gegen KZ 210
abzüglich der Abzüge, Toleranz 0,30 €), `F9573` (bis 31.12.2026 nur Jahre vor
2024, danach auch nach 2026) und `KA10` (seit 01.11.2022 nicht mehr geprüft).

Version 28 und 29 prüft `pruefeLohnzettel` für Erklärungsjahre bis 2026
gleich.

**Auf der SIT-Plattform** (13.10.2026; anders als die ÖGK-Unterlage „LSWH-Test
– Regelbetrieb", 10/2023, aufzählt, verarbeitet sie den Bestand `LF`):

- Ein gültiger Lohnzettel 2025 wurde übernommen, mit der Warnung `1706`
  „Uebermittlung ausserhalb des Aufrollungszeitraumes nicht zulaessig". ELDA
  misst sie am echten Datum (Jahr 2025, Eingang nach dem 30.04.2026); mit
  Korrekturindikation `A` blieb sie aus — genau die Bedingung des Katalogs.
- Eine Steuernummer mit falscher Prüfziffer → `nicht_uebernommen`, `9991`. Die
  Ersatz-Steuernummer der Tests (prüfziffernrichtig, aber keinem Arbeitgeber
  zugeordnet) wurde angenommen — geprüft wird nur die Prüfziffer.
- Eine viel zu hohe Lohnsteuer → Warnung `7003` „Lohnsteuer zur Bem.
  Grundlage zu hoch (Normverhaeltnis)": ELDA rechnet das Rechenblatt auch für
  2025.
- Berichtigung (`KORR` `K`), Storno (`KORR` `S`) und der Storno in der älteren
  Form aus D.31/D.32 (KZ 210 = 0 mit `K`) wurden übernommen, ebenso ein
  Lohnzettel mit Kinderblock und Familienbonus Plus.
- **Kein Duplikatschutz:** Derselbe Lohnzettel mit gleicher Referenznummer und
  ohne Korrekturindikation ein zweites Mal gesendet wurde übernommen. Den
  Doppelversand muss der Absender verhindern.
- Zwei Lohnzettel unter einem Informationssatz → „LF 2/2", Codes je Zeile.
- **Die Codes kommen ohne „F"**: `1706`, `9991`, `7003`. `l16Regel(code)` sucht
  die Katalogzeile auch zu diesem Rohcode (`l16Regel('1706')` = Zeile `F1706`).
  `F6201` kam mit dem Erklärungsjahr als `6201_2026` (KW51); `l16Regel` nimmt das
  Jahr daraus.

### Krankentransport-Abrechnung (DKT)

Taxi- und Rettungsunternehmen rechnen Krankentransporte mit ÖGK, BVAEB, SVS,
KFA und AUVA monatlich als Datei ab. Grundlage ist nicht die DM-Org, sondern
die **Organisationsbeschreibung „Datenaustausch Krankentransporte (DKT)",
Version 2.2, Stand 20.06.2025** des Dachverbands (Fachgebiet 65). Sie hat eigene
Satzarten zu je **128 Zeichen**, einen eigenen Vorlauf- und Schlusssatz für
ELDA, das Projekt `TK` und die Bestände `TK` (echt), `T1` (Test) und `TR`
(Rückmeldung).

```ts
import { erstelleDktAbrechnung, liesDktBestand } from '@kreiseck/elda';

const datei = erstelleDktAbrechnung({
  traeger: '17', // VSTR: ÖGK-S (D.62)
  abrechnungsstelle: '17', // VSTRA
  bundeslandAbrechnungsstelle: '7', // BLNDA (D.15)
  datentraegernummer: 7, // DTNR, laufend je Sender und Träger
  erstellt: new Date(),
  testdaten: true, // BEST T1
  uebermittler: { name: 'Max Hollerer GmbH', staat: 'AUT', plz: '5020', vpnr: '123450' },
  vertragspartner: { vpnr: '123450', adresscode: 1, bundesland: '7', fachgebietUnterteilung: '57', uid: 'ATU12345675' },
  abrechnungsjahr: 2026,
  abrechnungsmonat: 10,
  abrechnungsart: 'normal',
  rechnungsnummer: 'R2026-0042',
  rechnungsdatum: '2026-11-03',
  iban: 'AT611904300234573201',
  faelle: [
    {
      versicherter: { traeger: '17', familienname: 'Weinzierl', vorname: 'Mirela', vsnr: '1237010180' },
      belegnummer: 1,
      verordner: { vpnr: '600033', familienname: 'Grabner', fachgebiet: '01' },
      antragsdatum: '2026-10-01',
      transport: {
        datum: '2026-10-14', beginn: '07:30', ankunft: '08:05', ende: '08:10',
        von: { staat: 'AUT', plz: '5020' }, nach: { vpnr: '543210' },
        grund: '26', art: '03', fahrzeug: '05', zeitkritisch: false, befoerderung: '1',
      },
      rechnungsnummer: 'T2026-0815',
      leistungen: [{ position: '050', tarifCent: 186, anzahl: 20, ustProzent: 10 }],
      diagnose: { icd10: [{ code: 'N18', untergliederung1: '5' }] },
    },
  ],
});

const zurueck = liesDktBestand(datei); // ebenso ein abgeholter Retourdatenträger (BEST TR)
```

Gesendet wird über denselben Transferweg wie die übrigen Meldungen
(`elda.senden({ dateiName, inhalt: datei })`, Seriennummer des Betriebs; so von
ELDA bestätigt und am Kundentest gelaufen). Zuerst kommt das
Übernahmeprotokoll von ELDA als Text (`mb_<Protokollnummer>`). Was der Träger
zurückschickt, holt `empfangen` ebenfalls ab; `liesDktBestand` liest es.

**Eingaben vorab prüfen.** `pruefeDktEingabe(feld, wert)` wendet auf eine
Texteingabe dieselbe Regel an wie der Satzbau — Zeichenvorrat und Länge des
Zielfelds —, damit ein unzulässiger Name beim Erfassen auffällt und nicht erst
bei der Monatsabrechnung:

```ts
import { pruefeDktEingabe, DKT_EINGABEFELDER } from '@kreiseck/elda';

pruefeDktEingabe('familienname', 'Weinzierl'); // { zulaessig: true }
pruefeDktEingabe('familienname', 'Müller'); // { zulaessig: false, meldung: 'Feld ZUNVS: Zeichen …' }
pruefeDktEingabe('begruendung', 'Gehunfähig'); // { zulaessig: true } – Freitext in ISO 8859-15
pruefeDktEingabe('vorname', 'Maximiliana-Theresia'); // abgewiesen: Bindestrich
DKT_EINGABEFELDER.transportOrt.laenge; // 16
```

Felder: `familienname`, `vorname`, `verordnerName`, `strasse`, `ort`,
`transportOrt`, `uebermittlerName`, `begruendung`, `text`, `diagnosetext`,
`rechnungsnummer`, `kennzeichen`, `transportnummer`, `bewilligungsnummer`. Zu
lange Namen des Versicherten und des Verordners sind zulässig; das Ergebnis
nennt dann unter `gekuerzt`, was im Satz landet (F.7.1: „werden diese im
Datensatz der Satzart 01 abgeschnitten angegeben"). Alle anderen Felder werden
bei Überlänge abgewiesen.

**Fachgebiet des Verordners.** Für FACHU nennt die DKT nur „2 Stellen
numerisch" (D.25) und keine Codeliste. `FACHGEBIET` führt den Katalog aus der
Organisationsbeschreibung DVP des Dachverbands (Version 3.9, Stand 06/2026,
D.33) — für Auswahllisten; der Satzbau prüft FACHU weiter nur auf zwei Ziffern,
weil die DKT nicht ausdrücklich auf diese Liste verweist.

**Testhilfe für Rückmeldungen.** `erstelleDktTestRuecksendung(gesendet,
ergebnisse)` baut aus einer gesendeten Abrechnung einen Retourdatenträger (BEST
`TR`) mit wählbarem Ergebnis je Belegnummer — für Tests, die eine Rückmeldung
den gesendeten Fahrten zuordnen:

```ts
import { erstelleDktTestRuecksendung, liesDktBestand } from '@kreiseck/elda';

const zurueck = erstelleDktTestRuecksendung(datei, {
  2: { art: 'gekuerzt', anerkanntCent: 3348, ablehnungsgrund: '76' },
  3: { art: 'abgelehnt', ablehnungsgrund: '03' },
}); // nicht genannte Fälle gelten als angenommen
liesDktBestand(zurueck).faelle[1].leistungen[0].ablehnungsgrund; // { code: '76', … }
```

Der Aufbau folgt allein der Beschreibung (E.2.2: SART 22 mit dem „anerkannten
Betrag" und Ablehnungsgrund, SART 24 mit neu gerechneten Summen und Status).
**Ein echter Retourdatenträger eines Trägers lag bei der Entwicklung nicht
vor**; Korrektursätze des Trägers (41/60/62/64), Pauschalen (85) und Hinweise
bildet die Hilfe nicht nach. Zugeordnet wird eine Rückmeldung über den Satzkopf
(Vertragspartnernummer, Jahr, Zeitraum), die Rechnungsnummer des Summensatzes
und je Fall über Belegnummer (BSNR) und Rechnungsnummer des Transportes.

**Golden-Test.** Das „Praxisbezogene Muster-Abrechnungsbeispiel" (E.3, Seite
51) steht im PDF nur als Bild. Es ist zeichengenau abgeschrieben
(`dkt-beispiele.test.ts`) und wird vollständig gelesen. Der Satzbau erzeugt es
Byte für Byte nach — bis auf vier begründete Stellen: ELDAS/ELDAÜ füllt ELDA
(D.23); UIDV ist heute `ATU74552637` statt der früheren UID der Tiroler
Gebietskrankenkasse (D.56); auf den Stellen 90–96 der SART 00 steht im Muster
noch die frühere DVR-Nummer (Feld „RES DVR" der Fassung vom 15.11.2023), heute
blank (D.42); die VSNR des Musters `1234567890` hat eine falsche Prüfziffer.
Dazu kommen als Tests die übrigen Beispiele des Dokuments: Prüfziffern der
Vertragspartnernummer (D.63) und der Versicherungsnummer (D.61), Transport nach
dem Abrechnungszeitraum (D.4), `AUT 2500` (D.38), Pauschale über 999,99 €
(F.10.1), UV-Aktenzeichen (D.58) und der Aufbau der ICD-10-Diagnose (D.17).

**Gerechnet und geprüft** wird nur, was in den Quellen steht:

- Abfolge E.2.1: Vorlauf, SART 00, je Fall 01 / 11 / 39 / 02 / 06 / 07 / 20 /
  21, je USt-Satz eine 23, Textsätze, 99, Schluss; SATNR lückenlos, Zähler in
  SART 99 und SANZ; mehr Sätze als der Zähler fasst → Abrechnung teilen (F.14).
- Ein Bestand ist eine Rechnung, ein Vertragspartner, ein Zeitraum, ein Träger
  (B.3, C.1) — die Eingabe lässt nichts anderes zu; bei der AUVA ein Transport
  je Bestand (B.3).
- Beträge in ganzen Cent: BETR = TAR × ANZKM (D.11), SUM, ZSUM = SUM − KOBE,
  REBE = ZSUM + UBE − KOBEUST (D.41, D.50); Pauschale über 999,99 € als TAR
  `00000`, ANZKM 1 (F.10.1).
- Codetabellen aus Kapitel D, Prüfziffern von VPNR, VPNRU, VPNUW und
  Vertragspartnern in PLZV/PLZN (D.63) und von Versicherungsnummern (D.61).
- Transport nicht nach dem Abrechnungszeitraum (D.4) und nicht nach dem
  Erstellungstag (Ablehnungsgrund 42); Transportnummer nur beim Taxi leer
  (D.53); Transportart 99 nur mit Begründung (D.52); NACA beim NAW-Einsatz
  (D.32); PLZV/PLZN je Transportart (D.38); FACHU, wenn VPNUW keine
  Sammelnummer ist (D.25).
- UIDV aus der Tabelle in D.56; UID zwingend, sobald Umsatzsteuer verrechnet
  wird (D.56); IBAN als SART 39 „IBAN:…" nach den Summensätzen, ab 2026
  zwingend (F.12), mit Prüfsumme nach ISO 13616.
- Zeichensatz ISO 8859-15 (Auskunft ELDA); Namen nur Buchstaben, Adressen und
  Firmennamen ohne diakritische Zeichen (F.1), Freitext im vollen Zeichensatz; Namen in SART 01 werden auf Feldlänge gekürzt (F.7.1, Muster E.3),
  alle anderen Felder nie.
- Aus den Schreiben der ÖGK an den Fachverband (16.12.2024) und der
  Klarstellung des Fachverbands zu Mehrfachtransporten (ab 1.6.2025):
  Abrechnungszeitraum nur als Kalendermonat; bei einer Sammelnummer eine
  Begründung; beim Mehrfachtransport „MF" und die Versicherungsnummern aller
  Patienten in GRUN oder SART 39; Transporte zweier Kalenderjahre getrennt
  abrechnen (für die ÖGK; das Schreiben nennt nur 2024/2025, hier
  verallgemeinert — unschädlich, weil mehrere Abrechnungen je Zeitraum zulässig
  sind).

**Retourdatenträger.** `liesDktBestand` liest SART 22/24 mit anerkannten
Beträgen und Ablehnungsgründen (D.1, mit Gruppe und Klartext), die Korrekturen
des Trägers (41/11/42/60/62 mit Blöcken „A" Abzug und „N" Nachverrechnung),
deren Summensätze 64 mit Vorzeichen (D.65 — die Beträge kommen vorzeichenrichtig
zurück), Pauschalsätze 85 und Hinweise. Datumsangaben bleiben `TTMMJJ`: Das
Jahrhundert steht nicht im Satz.

**Offene Punkte** — ohne Beleg wird nichts davon geraten:

1. **USt-Rundung.** UBE ist die Umsatzsteuer „von SUM" (D.50); eine
   Rundungsregel nennt die DKT nicht. Das Paket rundet kaufmännisch auf ganze
   Cent, je Summensatz einmal aus der Nettosumme. Ob die Träger genauso
   rechnen, zeigt erst ein Test (Ablehnungsgrund 33 „USt. falsch").
2. **PLZL (SART 06).** D.38 verlangt „rechtsbündig mit führenden blank", das
   Muster E.3 schreibt linksbündig. Das Paket folgt dem Text.
3. **Namen.** Namen und Adressen sind ohne diakritische Zeichen zu schreiben
   (F.1). Ob Bindestrich, Apostroph und Punkt in Namen (Typ `a`) zulässig sind
   und wie EKVK-Namen mit diakritischen Zeichen (Karte nach EN 1387) zu
   schreiben sind, ist offen — beides wird abgewiesen.
4. *(geklärt)* **Zeichensatz und VSTRU.** Auskunft des ELDA Service Support vom
   11.11.2026: DKT-Bestände in ISO 8859-15, VSTRU immer `14`. Freitext
   (Begründung, Textsatz, Diagnosetext) darf damit Umlaute tragen; das Paket
   setzt VSTRU selbst.
5. **Negative Korrekturen** durch den Vertragspartner (VORZ 1, D.65): wie die
   Summensätze dann aussehen, sagt Kapitel E/F nicht — nicht gebaut.
6. **Textformat bei „MF".** Belegt ist nur der Inhalt: „bei jedem Patienten
   das Begründungsfeld gleich zu befüllen: VSNR erster Patient / VSNR zweiter
   Patient / VSNR dritter Patient", und zwar „egal bei welchem
   Sozialversicherungsträger der Patient versichert ist" (WKO-Fachverband,
   Klarstellung ab 1.6.2025). Trennzeichen und Stellung von „MF" stehen
   nirgends; der Aufrufer schreibt den Text, das Paket prüft nur „MF" und die
   Nummern.
7. **Wann SART 07 zwingend ist** (F.7: „ab Versichertenkategorie 28,
   ausgenommen KAT 29" bei „EU/EWR-Schweiz-Betreuungsfällen", die Tabelle führt
   aber auch Drittstaaten) — nicht erzwungen.
8. **ZUNUW** widerspricht sich: D.67 „im Anlassfall zwingend, außer wenn VPNUW
   eine Sammelnummer ist", F.4 „zwingend, wenn VPNUW eine Sammelnummer ist" —
   nicht erzwungen.
9. **Skonto, Sammelabrechnungen** mehrerer Leistungserbringer, **Wochen-,
   Quartals- und Jahreszeiträume** — nicht gebaut.
10. *(geklärt)* **Satztrenner, Dateiname und was ELDA prüft.** Am 11.11.2026
    sind zehn Testbestände (BEST `T1`, erfundene Daten) an die
    ELDA-Kundentestumgebung gegangen. Laut ELDA lassen sich Bestände dort schon
    vor der Freigabe der Software übertragen.

    | Bestand | Ergebnis von `senden` | Rücksendung |
    | --- | --- | --- |
    | wie vom Paket gebaut (CRLF, kein Trenner am Ende) | `000` | `mb_<Nr>` |
    | zwei Fälle, Mehrfachtransport, Umlaute im Freitext | `000` | `mb_<Nr>` |
    | nur `LF` als Satztrenner | `000` | `mb_<Nr>` |
    | CRLF auch nach dem letzten Satz | `000` | `mb_<Nr>` |
    | ein Satz mit 127 Zeichen | `000` | `mb_<Nr>` und `warnung_<Nr>`: „Zeile 4, Satzlaenge nicht korrekt. 127 anstatt 128 Zeichen. (W3)" |
    | SANZ im Schlusssatz falsch | `403`, „fehlerCode: E4" | `fehler_<Nr>`: „Zeile 9, falsche Satzanzahl! (E4)" |
    | dieselbe Datei ein zweites Mal | `405`, „duplikatVon: …" | `fehler_<Nr>` (E17, erkannt an Größe und MD5) |
    | VSTR `07` bzw. `47` | `000` | `mb_<Nr>` mit „BVAEB-OEB" bzw. „SVS-GW SBG" |
    | Dateiname ohne Endung | `000` | `mb_<Nr>` |

    Das Übernahmeprotokoll `mb_<Nr>` ist Text. Es nennt Vertragspartnernummer,
    Fachgruppe, Versicherungsträger und Abrechnungszeitraum aus der Datei und
    schließt mit „Der Erhalt dieser Meldung wird bestaetigt. Die inhaltliche
    Pruefung erfolgt zu einem spaeteren Zeitpunkt." ELDA prüft also den Rahmen
    (Träger, Satzanzahl; die Satzlänge nur als Warnung). Fälle, Beträge und
    Codes prüft erst der Träger; eine falsche Satzlänge fällt bei ELDA nicht
    als Fehler auf.

### Taxitarif der Krankenbeförderung (ÖGK-Gesamtvertrag)

Aus den Kilometern einer Fahrt wird die Leistungszeile der Abrechnung — Position,
Tarif und Anzahl nach der „Tarifliste Krankenbeförderung durch Vertragstaxi,
gültig ab 01.01.2025" (Anlage 2 der gesamtvertraglichen Vereinbarung vom
12.12.2023 zwischen dem WKO-Fachverband für die Beförderungsgewerbe mit
Personenkraftwagen und der ÖGK, § 9):

```ts
import { taxiEinzelfahrt, taxiMehrfachtransport, alsMehrfachtransportAbzurechnen } from '@kreiseck/elda';

taxiEinzelfahrt({ datum: '2026-10-14', kilometer: 20 });
// { position: '050', bezeichnung: 'km-Tarif', tarifCent: 186, anzahl: 20, betragCent: 3720 }

taxiEinzelfahrt({ datum: '2026-10-14', kilometer: 5 }); // 054 Mindestpauschale, 10,35 €
taxiEinzelfahrt({ datum: '2026-10-14', kilometer: 4, ortspauschale: 'Salzburg' }); // 060, 12,42 €
taxiEinzelfahrt({ datum: '2026-10-14', kilometer: 20, rollstuhl: true }); // 051, 2,14 €/km

taxiMehrfachtransport({ datum: '2026-10-14', kilometer: 30, versicherte: [{}, {}] });
// erster 050 (100 %), zweiter 052 (50 %), beide über die ganze Strecke

alsMehrfachtransportAbzurechnen(100, [90]); // true — sonst Einzeltransporte
```

`position`, `tarifCent` und `anzahl` gehen unverändert in `DktLeistung` ein; den
Umsatzsteuersatz ergänzt der Aufrufer.

- **Je Fahrt in eine Richtung.** Hin- und Rückfahrt sind zwei Aufrufe. Bezahlt
  werden nur Kilometer mit dem Versicherten an Bord, keine Leerkilometer und
  keine Wartezeiten (§ 9 Abs. 4 und 7, ÖGK-Informationsblatt).
- **Kilometer** sind ganze Kilometer laut Distanzanzeiger (§ 9 Abs. 5; siehe
  `@kreiseck/distanzanzeiger`).
- **Mindestpauschale** greift, solange Kilometer × km-Tarif darunter liegt. Das
  Rundschreiben des Fachverbands vom 01.01.2025 nennt dieselbe Grenze als
  Strecke: „bis 5,5km – darüber kommt der KM-Tarif zur Anwendung".
- **Ortspauschale** gilt, wenn Ausgangs- und Zielort innerhalb des Stadtgebiets
  einer Landeshauptstadt liegen (Ortstafel) — das gibt der Aufrufer an. Wien
  steht ohne Betrag in der Tarifliste.
- **Mehrfachtransport:** keine Pauschalen; liegt die Summe aller Versicherten
  unter der Mindestpauschale, wird sie einmal verrechnet (beim ersten
  Versicherten), die übrigen sind `null`.
- **Tarifstand nach Fahrtdatum.** Hinterlegt ist 01.01.2025 bis 31.12.2026 (2026
  ohne Valorisierung, Fachverband-Rundschreiben vom 15.12.2025). Für andere
  Tage bricht die Rechnung ab.

**Für welche Träger die Liste gilt** (Stand der Quellen: 11.11.2026, SVS 17.11.2026):

| Träger | Grundlage | Stand |
| --- | --- | --- |
| ÖGK, alle Länder außer Wien | Vereinbarung vom 12.12.2023, Anlage 2 | Positionen 050–071 hinterlegt |
| BVAEB, alle Länder außer Wien | dem ÖGK-Vertrag „rückwirkend mit 1.1.2024 österreichweit … beigetreten" (WKO Niederösterreich; Anlage 1 des Vertrags) | dieselbe Liste; der Verzicht auf die Valorisierung 2026 gilt „für alle Krankenversicherungsträger, die dem ÖGK-Gesamtvertrag beigetreten sind" |
| SVS, alle Länder außer Wien | eigene Vereinbarung vom 17.12.2024, befristet bis 31.12.2026; Anlage 1 „Tarifvereinbarung"; Tarifliste der SVS „Taxi Tarife ab 01.01.2025" | dieselbe Liste: Die Tarifliste der SVS führt 050–071 mit denselben Beträgen, auch für Rollstuhl und Mehrfachtransport; die Positionsnummern sind laut Auskunft der SVS (17.11.2026) „identisch mit denen der ÖGK", 2026 „keine Tariferhöhung". Träger: gewerblich Versicherte VSTR `40` mit der Landesstelle `41`–`49` als VSTRA, bäuerlich Versicherte `50`; BLNDA nach dem Sitz des Vertragspartners |
| Wien (BVAEB, SVS, KFA) | eigene Tarifblätter der Fachgruppe Wien | nicht hinterlegt |

**Ab 2027.** § 9 Abs. 3 sieht die jährliche Valorisierung „mit dem endgültigen
rollierenden Durchschnitts-VPI des Zeitraumes von November des
zweitvorangegangenen Jahres bis Oktober des vorangegangenen Jahres" vor. Rundung
und Ausgangsbasis nennt der Vertrag nicht, und eine Tarifliste für 2027 war am
11.11.2026 weder beim Fachverband noch bei den Landes-Fachgruppen
veröffentlicht. Die Beträge werden deshalb nicht errechnet, sondern aus der
Liste übernommen, sobald sie vorliegt (das Rundschreiben für 2026 erschien am
15.12.2025). Die Vereinbarung der SVS endet mit 31.12.2026; die Tarife 2027 sind
laut SVS „derzeit noch in Verhandlung" (17.11.2026).

**Kostenanteil des Versicherten.** Das Taxi hebt nichts ein: „Die Forderung oder
Entgegennahme von Zuzahlungen … von Versicherten sind aus keinen, wie auch immer
gearteten Gründen … zulässig" (§ 3 Abs. 2). Die ÖGK schreibt den Kostenanteil im
Nachhinein selbst vor (Satzung § 47 Abs. 3a; seit 01.07.2025). Bei der BVAEB
gilt seit 01.06.2026 ein Kostenanteil je Wegstrecke (Satzung § 26 Abs. 5): „Die
Einhebung der Kostenbeteiligung erfolgt direkt durch die BVAEB" (Fachgruppe
Oberösterreich, Mai 2026). Die SVS verrechnet ihre 20 Prozent ebenfalls selbst. Für die Vorschreibung verlangt die ÖGK den Transportgrund:
„GRU: ‚26' für Dialyse, ‚30' Strahlen-/Chemotherapie" (Schreiben vom
23.05.2025).

Offen: bei wem die Mindestpauschale im Mehrfachtransport zu verrechnen ist; ob
die SVS den Transportgrund wie die ÖGK gekennzeichnet haben will (die BVAEB
will es: 26, 30 und 40 Immuntherapie, Auskunft vom 16.11.2026). Nicht geprüft wird, dass ein
Mehrfachtransport nicht teurer sein darf als die Einzeltransporte — dafür wären
die Einzelstrecken nötig.

### Zeitstempel im Bestand: Wiener Ortszeit

`BestandOptionen.erstellt` ist ein echter Zeitpunkt (typischerweise das
Ergebnis von `new Date()`). `erstelleBestand` rechnet ihn intern in die
Wanduhrzeit der Zeitzone `Europe/Vienna` um (Sommerzeit inklusive) und trägt
das Ergebnis in `EDAT`/`EZEI` des Vorlaufsatzes ein. Das Dokument kennt kein
eigenes Zeitzonenfeld und erwähnt an keiner Stelle UTC — für ein rein
österreichisches System ist die Wiener Ortszeit die einzig sinnvolle
Konvention. Ein Aufrufer sollte deshalb ein unverändertes `Date`-Objekt
übergeben und **nicht** selbst vorverschieben; die Zeitzone lässt sich über
`BestandOptionen.zeitzone` überschreiben, das ist aber nur für Sonderfälle
gedacht.

### Quellen

- Organisationsbeschreibung „Datenaustausch mit Dienstgebern", 43. Ergänzung,
  Version 43.1.0 (09/2026, wirksam ab 01.12.2026), abgeglichen gegen die 42.
  Ergänzung (Version 42.7.0, 07/2026): Kapitel E.1 (Identifikationsteil), E.2
  (Vorlaufsatz), E.3 (Schlusssatz), E.29 (Versichertenmeldung reduziert:
  Feldtabelle, Pflichtmatrix, Erstellvorschriften mit Beispielen), D.22
  (Abmeldegrund-Codeliste samt Abhängigkeitstabelle auf Seite 96), D.6
  (Aufbau der Versicherungsnummer), D.39 (Beschäftigungsbereich-Codeliste),
  D.41 (freier Dienstvertrag), D.43 (Referenzwert), D.45 (Referenzwert der
  VSNR-Anforderung), D.47 (betriebliche Vorsorge), D.7–D.12 (Geburtsdatum,
  Namen, akademischer Grad, Staatenschlüssel, Wohnort), D.13/D.14 (An-/Abmelde-
  und richtiges Datum bei Familienhospiz-Meldungen), E.12
  (Familienhospizkarenz/Pflegekarenz), E.22 (Schwerarbeitsmeldung), E.30
  (VSNR-Anforderung), E.31 (Adresse Versicherter), D.31–D.33 (Art des Lohnzettels,
  Lohnzahlungszeitraum, soziale Stellung), E.13/E.14 (Lohnzettel Finanz) in
  Version 28 (42. Ergänzung) und 29 (43. Ergänzung).
- Prüfkatalog zur 43. Ergänzung (Version 43.1.0.0), Blätter `VR`, `VS`, `AV`,
  `FH` (H.7), `SM` (H.12), `Allgemein` (H.1), `FC-Texte` und `mBGM Paket`
  (Kapitel H.23).
- Schwerarbeitsverordnung, § 5 (Meldepflicht, Frist).
- Für E.12 und E.22 druckt die DM-Org keine Beispiele ab, und öffentliche
  Beispieldateien von ÖGK oder ELDA gibt es nicht; die Tests prüfen deshalb
  Feld für Feld gegen die Feldtabellen. Beide Kapitel sind in der 42. und 43.
  Ergänzung wortgleich; die Seitenangaben im Code nennen beide.

  `ES`, `Allgemein`, `FC-Texte` und `mBGM Paket` (Kapitel H.23).
- Staatencode-Tabelle der ÖGK, Stand 22.04.2026 (elda.at, Downloads
  Dienstgeber).
- Antrag auf zwischenstaatliche Bescheinigung: Kapitel E.27 (Seiten 290–306
  der 43. Ergänzung — `felder-e27.ts`, `pflicht-e27.ts` und `pruefung-e27.ts`
  zitieren diese Seiten), D.4, D.12, D.36, D.65, D.68, D.69; ÖGK
  „Zwischenstaatliche Anträge: Rasches Service via ELDA"; ÖGK-Präsentation zum
  6. ELDA-LSWH-Online-Event am 09.10.2025 (Seite 24: Erweiterung des LSWH-Tests
  um E1–E5).
- Prüfkatalog L16 des Finanzministeriums, „L16 Prüfkatalog und Struktur",
  Stand 12/2026, Version 004 vom 01.12.2026 (elda.at, Downloads Dienstgeber),
  mit den Blättern `L16 Prüfkatalog`, `6201`, `7002u3 2026`, `7010` und
  `Erläuterungen`; zum Vergleich Stand 11/2026 (Version 003 vom 05.11.2026,
  dieselben Zeilen bis auf `F9410`, `F9411`, `KA62`) und die Version 09 vom
  17.02.2026 („für Lohnzettel mit Zeitraum ab 1.1.2026"), aus der die Texte
  von `F9080`, `F9110`, `F9213` und `F9802` stammen (Stand 12/2026: `#N/A`).
- Prüfziffer der Versicherungsnummer: Anfragebeantwortung 4690/AB XXIII. GP
  des Bundesministers für Gesundheit, Familie und Jugend vom 01.09.2008
  (parlament.gv.at), mit der Stellungnahme des Hauptverbands der
  österreichischen Sozialversicherungsträger: Aufbau `LLL P TT MM JJ`,
  Faktoren 3, 7, 9 und 5, 8, 4, 2, 1, 6, Prüfziffer = Summe modulo 11, „Ergibt
  sich ein Divisionsrest von 10, so wird die nächsthöhere Laufnummer
  verwendet."
- Prüfziffer der Steuernummer: STUZZA, „Finanzamtszahlung in MBS", Version
  7.0.07 vom 12.12.2016, Seite 8 (Verfahren und Beispiel 26–913572–9).
- Organisationsbeschreibung „Datenaustausch Krankentransporte (DKT)", Version
  2.2, Stand 20.06.2025, wirksam ab 07/2025 (Dachverband, sozialversicherung.at);
  zum Vergleich die Fassung vom 15.11.2023. Das PDF enthält Reste der
  Änderungsverfolgung (alt und neu ineinander, z. B. „GÜLTIG AB: 087/20235");
  maßgeblich ist jeweils die neue Lesart, belegt durch das Änderungsprotokoll.
- ÖGK an den Fachverband für die Beförderungsgewerbe mit PKW,
  „Administrationsvereinfachungen im Bereich Krankenbeförderung & Tarifliste
  2025" vom 16.12.2024, und „Kostenanteile bei Krankenbeförderungen" vom
  23.05.2025; WKO-Fachverband, „Krankenbeförderung mit Taxis", Klarstellung
  „Mehrfachtransporte" (ab 1.6.2025).
- Gesamtvertragliche Vereinbarung über die Krankenbeförderung mit Taxis, § 9;
  „Tarifliste Krankenbeförderung durch Vertragstaxi, gültig ab 01.01.2025";
  Fachverband-Rundschreiben „Krankenbeförderungs-Tarife 2026" vom 15.12.2025;
  ÖGK-Informationsblatt „Krankenbeförderung ab 01.01.2024" (Stand 27.02.2026).

**Seitenangaben.** Gegenüber der 42. Ergänzung hat die 43. Inhalt nur in
D.5 (10-stellige ÖGK-Beitragskontonummer), D.54 (Verrechnungsgrundlage bei
Verrechnung mit und ohne Zeit), D.60 (Abschläge ALT/NEU, `Z15`/`Z16` bei
Sonderzahlungen), E.27 (Code `05` für die BVAEB-EB im Feld `VTBK`, eigene
Pflichtmatrix für das Storno) sowie in Kapiteln geändert, die dieses Paket
nicht abbildet (E.10, E.16, E.24, E.26) oder als eigene Version führt
(E.13/E.14: Lohnzettelversion 29). E.1–E.3, E.12, E.22, E.29, E.30, E.31 und
E.32 sind inhaltlich gleich geblieben. Die Seiten der 43. Ergänzung zitieren
`codes-e32.ts` und die Dateien zu E.27, E.30 und E.31; die Dateien zu E.12,
E.22 und E.13/E.14 nennen die Seiten beider Ergänzungen; die übrigen Seiten-
und Fußnotenangaben im Code beziehen sich auf die 42. In der 43. liegen D.61
bis E.10 zwei Seiten später, E.28 bis G.10 — also E.29 und E.32 — elf Seiten
später; die Fußnoten ab D.61 sind um neun bis zehn verschoben.
- Das separate Zeichensatz-Dokument (Zeichenvorrat Personennamen bzw.
  Unternehmensnamen/Adressen in ISO-8859-15).
- Rücksendungen: `elda_mitteilung-3.0.xsd` (ELDA, „Mitteilungsfiles") und
  „Änderungen im Mitteilungsfile Version 3.0"; die XML-Schemas, Beispiele und
  die Code-Liste des Clearing-Datensatzes 2.0 (ÖGK, „SV-Clearingsystem:
  Clearing-Datensatz"); das Tarifsystem (Stand 19.09.2025) für die
  Lehrlings-Abschläge.

## Ausblick

Abgedeckt sind die Versichertenmeldung reduziert (Kapitel E.29), die
monatliche Beitragsgrundlagenmeldung (Kapitel E.32), die VSNR-Anforderung
(Kapitel E.30), die Adresse Versicherter (Kapitel E.31),
Familienhospizkarenz/Pflegekarenz (Kapitel E.12), die Schwerarbeitsmeldung
(Kapitel E.22), der Antrag auf zwischenstaatliche Bescheinigung (Kapitel E.27),
der Lohnzettel Finanz (Kapitel E.13/E.14), das Lesen der Rücksendungen (Mitteilung, Clearing-Datensatz 2.0) und die
Krankentransport-Abrechnung (DKT 2.2; offene Punkte dort). Noch offen — ohne Beleg
wird nichts davon geraten:

- **Lohnzettel Finanz:** nach DM-Org und Prüfkatalog gebaut und auf der
  SIT-Plattform gesendet (siehe „Lohnzettel Finanz (L16)"), in Produktion noch
  nie.
  Offen: ob ELDA einen Lohnzettel 2026 in Version 29 annimmt (B.3 spricht
  dafür, gesendet wurde er noch nie); ob ein eintägiger Lohnzahlungszeitraum
  zulässig ist (D.32 verlangt ein Ende „größer" als den Beginn, Stand 12/2026
  führt `F1603` nicht mehr); was das Feld `CLADR` tragen muss (E.14.1: keine
  Angabe, der Katalog prüft bis 31.12.2026 `F0200` „ungleich RADAUS oder
  OESTAT"); die Bedeutung der Fehlerstatus `G` und `I` und der
  Fehlerindikation; die übrigen Finanzsatzarten des Bestands (`W1`, `A1`, `B1`)
  und die Prüfung für Erklärungsjahre ab 2027.
- **Familienhospiz und Schwerarbeit** sind gebaut, aber noch nie gesendet
  worden (SIT-Fälle S30–S33, S40–S43). Offen bis dahin:
  - Die Erstellvorschriften aus E.12.2 ohne eigene Katalogzeile (bei der
    Anmeldung zur Freistellung nur 03, 04, 07, zur Teilzeit nur 05, 06; 07 erst
    ab 01.11.2023; Entgelte nur bei 01/02) werden nicht geprüft.
  - Für das Geschlecht bei SART 80 führt der Prüfkatalog zwei Zeilen mit
    Status N, die sich widersprechen: `F0081` „gültig 1,2" und `F0082`
    „gültig 1,2,3,4,6,7". Das Paket folgt der Feldtabelle (wie `F0082`). Bei
    der VSNR-Anforderung wandte ELDA die entsprechende weite Zeile an (`F6562`,
    SIT 12.10.2026); für Familienhospiz ist das naheliegend, aber noch nicht
    beobachtet.
  - Die Tätigkeitsart ist zweistellig, die Codes sind einstellig abgedruckt.
    Das Paket sendet `1 ` und weist `01` ab; ob ELDA `01` annimmt, klärt S43.
  - Die Version der Schwerarbeitsmeldung ist laut Kapitelkopf `02`, die
    Fehlertexte nennen „SM01".
  - Wie ELDA einen Storno (66) der ursprünglichen Schwerarbeitsmeldung
    zuordnet und was bei mehr als 26 Tätigkeiten im Jahr gilt, sagt E.22
    nicht; mehr als 26 weist das Paket ab.
- **VSNR-Anforderung und Adressmeldung:** nach DM-Org und Prüfkatalog gebaut,
  die VSNR-Anforderung ist auf der SIT übernommen worden (12.10.2026), beim
  Geschlecht gilt `F6562` (siehe „Was die SIT-Plattform gezeigt hat"). Offen
  ist: ob `WKFZ = A` an einen anderen Träger als
  die ÖGK zulässig ist (an die ÖGK kam `F8039`, die Feldtabelle schränkt nur
  die ÖGK ein); woran ELDA eine „ungültige" Beitragskontonummer (`F6511`, `F8011`) und
  Postleitzahl (`F6583`, `F8051`) erkennt; welche Regel hinter der Groß- und
  Kleinschreibung von Ort und Straße steht (`F6585`, `F6587`, `F8061`,
  `F8071`); und wie der Clearingfall mit der vergebenen VSNR aussieht.
- **Klartext-Protokoll** (`mbd_…`) wird nicht ausgewertet. Die Mitteilung bei
  Abweisung ist seit dem 12.10.2026 beobachtet und entspricht dem Schema.
- **Prüfziffer der Versicherungsnummer außerhalb der Versichertenmeldung**
  (SIT-Proben vom 12.10.2026): Familienhospiz und Antrag auf zwischenstaatliche
  Bescheinigung wies ELDA mit `F0040` „Versicherungsnummer ungueltig" ab — beim
  Antrag also nicht mit `F7589`. Das Paket prüft deshalb dort und bei der
  Schwerarbeit (dieselbe Regel `F0040` aus dem Blatt `Allgemein`) die Prüfziffer
  mit. Eine mBGM mit verfälschter Prüfziffer wurde dagegen formal übernommen;
  das Clearing verbuchte sie nicht (`BW1837`, für diesen Zeitraum kein
  Versicherter gemeldet). Die mBGM prüft deshalb weiter nur die Stellenfolge.
  Die Adressmeldung wies eine falsche Prüfziffer mit `F8031` ab (13.10.2026);
  das Paket prüft sie dort seither. Offen: Schwerarbeit — Probe `S44`.
- **Beitragssätze:** Die Rundung je Position wird nachgerechnet (`DM-D.62`),
  der Prozentsatz selbst nicht — falsche Sätze (`BW1850`) erkennt erst der
  Träger. Wie er auf Abweichungen über die Rundung hinaus reagiert, ist nicht
  beobachtet.
- **Lehrlingsregel:** belegt nur für die Beschäftigtengruppen `B044`/`B045`
  und die Abschläge `A01`–`A03`. Ob `A04`/`A05`/`A27` umgekehrt bei anderen
  Gruppen unzulässig sind und ob `A25`/`A26` bei Lehrlingen ebenso `BW1838`
  auslösen, steht nicht in den Quellen und wird nicht geprüft.
- **ALT oder NEU:** ob ein Dienstverhältnis am 31.12.2026 aufrecht war, kann das
  Paket nicht wissen; es prüft die Wahl zwischen `A01`–`A04` und `A25`–`A27`
  nicht, ebenso wenig die Gültigkeitsenden der Abschläge.
- **`VW1942` nach einem Monat Beschäftigung:** ob die BV-Zeit am ersten Monat
  oder an der fehlenden mBGM scheiterte, ist offen (siehe „Was die
  SIT-Plattform gezeigt hat"). Das Paket prüft Abmeldungen nicht gegen den
  BV-Beginn.
- **Status `206`** („Limit an Rücksendungen erreicht", Schnittstellenbeschreibung
  09/2026) ist noch nie aufgetreten und nicht eingeordnet.
- **Antrag auf zwischenstaatliche Bescheinigung (`ES`):** nie gegen ELDA
  gesendet. Ob die SIT-Plattform `ES` verarbeitet, ist offen — angekündigt war
  es für Ende 2025 (E1–E5, ohne EA). Ebenfalls offen: Der Prüfkatalog führt
  `VSNA`, `APNR` und `AAKT` bei E5 als „leer" = Fehler (F7595–F7597), die
  Matrix auf Seite 298 als optional, und D.65 lässt es vom Abkommen abhängen —
  das Paket verlangt sie nicht. Beim Storno nennt der Prüfkatalog keine
  Ausnahme von F7610 („Block 1 leer"), die Storno-Matrix lässt den
  Dienstgeber-Block aber leer; das Paket folgt der Matrix. Die Matrix verlangt
  `VSNR` bei allen Satzarten, der Prüfkatalog nur bei E1 und E5 (F0031) —
  das Paket folgt der Matrix. Welcher Staat bei E1 bzw. E5 für Dänemark und
  die Schweiz je nach Staatsangehörigkeit gilt (D.36, Fußnoten 35/36/38/39),
  prüft das Paket nicht.

## Lizenz

Apache-2.0 © Kreiseck. Teil von
[austria-gov-connect](https://github.com/kreiseck-at/austria-gov-connect).

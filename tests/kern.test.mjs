// Aufruf: node --test tests/*.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
const html = readFileSync(new URL("../sitzplaetze.html", import.meta.url), "utf8");
const kern = html.match(/<script id="kern">([\s\S]*?)<\/script>/)[1];
const { verlose, verletzungen, kurznamen, leseName, leseTabelle, leseCsv, aufdeckFolge, ganzHinten, alphabetischeSitze, planWord, versetze } =
  new Function(kern + ";return {verlose,verletzungen,kurznamen,leseName,leseTabelle,leseCsv,aufdeckFolge,ganzHinten,alphabetischeSitze,planWord,versetze}")();

const raum = z => ({ reihen: z.length, spalten: z[0].length, plaetze: [...z.join("")].map(c => c === "x") });
const gang = raum(Array(4).fill("xxxx.xxxx"));
const klasse = (n, brillen = 0) => Array.from({ length: n }, (_, i) => ({ id: "s" + i, vorname: "V" + i, nachname: "N" + i, brille: i < brillen }));
const id = x => x;
const vollstaendig = (sitze, s) => assert.deepEqual(sitze.filter(Boolean).sort(), s.map(x => x.id).sort());

test("30 Ferien hintereinander, volle Klasse, alle Regeln", () => {
  const schueler = klasse(32, 6);
  const regeln = [{ typ: "nie", a: "s1", b: "s2" }, { typ: "nie", a: "s9", b: "s10" }, { typ: "immer", a: "s20", b: "s21" }, { typ: "immer", a: "s21", b: "s22" }];
  let vorher;
  for (let i = 0; i < 30; i++) {
    const sitze = verlose({ raum: gang, schueler, regeln, vorher });
    vollstaendig(sitze, schueler);
    assert.deepEqual(verletzungen({ raum: gang, sitze, schueler, regeln, vorher }, id), []);
    vorher = { raum: gang, sitze };
  }
});
test("kleine Klasse: freie Plätze nur hinten", () => {
  const schueler = klasse(21); let vorher;
  for (let i = 0; i < 10; i++) {
    const sitze = verlose({ raum: gang, schueler, regeln: [], vorher });
    vollstaendig(sitze, schueler);
    assert.equal(sitze.slice(0, 18).filter(Boolean).length, 16);
    assert.deepEqual(verletzungen({ raum: gang, sitze, schueler, regeln: [], vorher }, id), []);
    vorher = { raum: gang, sitze };
  }
});
test("mehr Brillen als Plätze vorne: Rest in Reihe 2", () => {
  const schueler = klasse(32, 11), sitze = verlose({ raum: gang, schueler, regeln: [] });
  const reihe = s => Math.floor(sitze.indexOf(s.id) / 9);
  assert.equal(schueler.filter(s => s.brille && reihe(s) === 0).length, 8);
  assert.equal(schueler.filter(s => s.brille && reihe(s) === 1).length, 3);
  assert.equal(verletzungen({ raum: gang, sitze, schueler, regeln: [] }, id).length, 1);
});
test("alle mit Brille geht auch", () => vollstaendig(verlose({ raum: gang, schueler: klasse(32, 32), regeln: [] }), klasse(32)));
test("unlösbar wird gemeldet statt verschwiegen", () => {
  const r = raum(["xx"]), schueler = klasse(2), regeln = [{ typ: "nie", a: "s0", b: "s1" }];
  const sitze = verlose({ raum: r, schueler, regeln });
  assert.equal(verletzungen({ raum: r, sitze, schueler, regeln }, id).length, 1);
});
test("zu wenig Plätze", () => assert.throws(() => verlose({ raum: gang, schueler: klasse(33), regeln: [] }), /32 Plätze/));
test("Raumwechsel", () => {
  const schueler = klasse(28), neu = raum(Array(7).fill("xx.xx"));
  const vorher = { raum: gang, sitze: verlose({ raum: gang, schueler, regeln: [] }) };
  const sitze = verlose({ raum: neu, schueler, regeln: [], vorher });
  assert.deepEqual(verletzungen({ raum: neu, sitze, schueler, regeln: [], vorher }, id), []);
});
test("jeder Platz ist etwa gleich wahrscheinlich", () => {
  const schueler = klasse(32), z = Array(4).fill(0);
  for (let i = 0; i < 2000; i++) z[Math.floor(verlose({ raum: gang, schueler, regeln: [] }).indexOf("s0") / 9)]++;
  for (const x of z) assert.ok(x > 400 && x < 600, z.join());
});
test("Aufdecken beginnt hinten", () => {
  const sitze = verlose({ raum: gang, schueler: klasse(32), regeln: [] }), f = aufdeckFolge(gang, sitze);
  assert.equal(f.length, 32); assert.ok(f.slice(0, 8).every(i => i >= 27));
  assert.equal(ganzHinten({ raum: gang, sitze }).size, 8);
});
test("Namen", () => {
  assert.deepEqual(leseName("Klein, Noah"), { nachname: "Klein", vorname: "Noah" });
  assert.deepEqual(leseName("Klein\tNoah"), { nachname: "Klein", vorname: "Noah" });
  assert.deepEqual(leseName(" Mia von  Berg "), { vorname: "Mia", nachname: "von Berg" });
  const k = kurznamen([{ id: "a", vorname: "Max", nachname: "Müller" }, { id: "b", vorname: "Max", nachname: "Maier" }, { id: "c", vorname: "Lea", nachname: "Koch" }]);
  assert.deepEqual([...k.values()], ["Max Mü.", "Max Ma.", "Lea"]);
});
test("CSV wie aus der Schulkonsole", () => {
  const l = leseTabelle(leseCsv('Schülerliste\r\n\r\nNr.;Benutzername;Nachname;Vorname;Klasse\r\n1;aydineli;Aydin;Elif;5a\r\n2;x;"Be;cker";Jonas;5a\r\n'));
  assert.deepEqual(l, [{ nachname: "Aydin", vorname: "Elif", klasse: "5a" }, { nachname: "Be;cker", vorname: "Jonas", klasse: "5a" }]);
});
test("Ausgangsordnung: alphabetisch ab vorne rechts aus Lehrersicht", () => {
  const s = ["Zahn", "Özer", "Adam", "Otto"].map(n => ({ id: n, vorname: "X", nachname: n }));
  assert.deepEqual(alphabetischeSitze(raum(["x.x", "x.x"]), s), ["Adam", null, "Otto", "Özer", null, "Zahn"]);
});

test("Word-Datei: gültiges Archiv, ein Fotofeld je Person, Namen sicher eingesetzt, gedreht gespiegelt", () => {
  const r = raum(["xx.x", "xx.x"]), sitze = ["a", "b", null, "c", null, null, null, "d"], namen = new Map([["a", "Anna <1> & \"x\""], ["b", "Ben"], ["c", "Cem"], ["d", "Jörg-Ünal"]]);
  const lies = gedreht => { const b = Buffer.from(planWord({ titel: "9b", raum: r, sitze, namen, gedreht, mass: t => t.length * .6, bild: new Uint8Array([1, 2, 3]) })), i = b.readUInt32LE(b.lastIndexOf("word/document.xml") - 4) + 30; assert.equal(b.readUInt32LE(0), 0x04034b50); assert.equal(b.readUInt16LE(b.length - 12), 7); return b.toString("utf8", i + 17, i + 17 + b.readUInt32LE(i - 12)); };
  const x = lies(false), y = lies(true);
  assert.equal(x.match(/<w:picture\/>/g).length, 4); assert.ok(x.includes("Anna &#60;1&#62; &#38; &#34;x&#34;")); assert.ok(x.endsWith("</w:document>"));
  sitze.splice(4, 4, null, null, null, null); assert.equal(lies(false).match(/<w:trHeight/g).length, 2); sitze[7] = "d"; // leere Reihe hinten fällt weg
  const ort = (t, ...n) => n.map(m => t.indexOf(">" + m)); let o = ort(x, "Tafel", "Anna", "Ben", "Cem", "Jörg"); assert.deepEqual(o, [...o].sort((a, b) => a - b));
  o = ort(y, "Jörg", "Cem", "Ben", "Anna", "Tafel"); assert.ok(o[0] > 0); assert.deepEqual(o, [...o].sort((a, b) => a - b));
});

test("Namen versetzen: setzen, tauschen, verdrängen, wegnehmen", () => {
  const s = ["a", "b", null];
  assert.deepEqual(versetze(s, "sc", "p2"), ["a", "b", "c"]);
  assert.deepEqual(versetze(s, "p0", "p1"), ["b", "a", null]);
  assert.deepEqual(versetze(s, "p0", "p2"), [null, "b", "a"]);
  assert.deepEqual(versetze(s, "sc", "p0"), ["c", "b", null]);
  assert.deepEqual(versetze(s, "p1", "weg"), ["a", null, null]);
  assert.deepEqual(versetze(s, "sc", "weg"), s);
  assert.deepEqual(s, ["a", "b", null]);
});
test('Version steht genau einmal als Datum in der Fußzeile', () => assert.equal(html.match(/<span class="version">Version \d\d\.\d\d\.\d{4}(-\d+)?<\/span>/g)?.length, 1));

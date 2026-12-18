// ============================================================
// MADE2MEANT — Finanzen: frühere Rechnung (PDF) auslesen
// Liest den Text einer Rechnungs-PDF im Browser. Die Datei wird
// nirgends hochgeladen. Ergebnis: Nummer, Daten, Kunde, Positionen.
// Erkennt Rechnungen im eigenen Rechnungsdesign; was nicht erkannt
// wird, bleibt leer und wird von Hand ergänzt.
// ============================================================
'use strict';
(function () {
  const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/';
  let laden;
  function bibliothek() {
    if (window.pdfjsLib) return Promise.resolve(window.pdfjsLib);
    return laden = laden || new Promise((gut, schlecht) => {
      const s = document.createElement('script'); s.src = PDFJS + 'pdf.min.js';
      s.onload = () => { window.pdfjsLib.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.js'; gut(window.pdfjsLib); };
      s.onerror = () => { laden = null; schlecht(new Error('Die PDF-Lesehilfe konnte nicht geladen werden. Bitte Internetverbindung prüfen.')); };
      document.head.appendChild(s);
    });
  }

  const zahl = s => Number(String(s).replace(/\./g, '').replace(',', '.')) || 0;
  const datum = s => { const m = /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(s || ''); return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : ''; };

  // Text der Seiten in Zeilen ordnen; jede Zeile zusätzlich in linke und rechte Blatthälfte geteilt
  async function zeilen(file) {
    const lib = await bibliothek();
    const pdf = await lib.getDocument({ data: new Uint8Array(await file.arrayBuffer()), isEvalSupported: false }).promise;
    const out = [];
    for (let p = 1; p <= Math.min(pdf.numPages, 5); p++) {
      const seite = await pdf.getPage(p), breite = seite.getViewport({ scale: 1 }).width;
      const teile = (await seite.getTextContent()).items.filter(t => t.str && t.str.trim()).map(t => ({ s: t.str.trim(), x: t.transform[4], y: t.transform[5] }));
      teile.sort((a, b) => b.y - a.y || a.x - b.x);
      let reihe = null;
      teile.forEach(t => {
        if (!reihe || Math.abs(reihe.y - t.y) > 3) { reihe = { y: t.y, t: [] }; out.push(reihe); }
        reihe.t.push(t);
      });
      out.forEach(r => {
        if (r.text !== undefined) return;
        r.t.sort((a, b) => a.x - b.x);
        const text = l => l.map(t => t.s).join(' ').replace(/\s+/g, ' ').trim();
        r.text = text(r.t); r.links = text(r.t.filter(t => t.x < breite * .5)); r.rechts = text(r.t.filter(t => t.x >= breite * .5));
      });
    }
    return out;
  }

  function lesen(Z) {
    const alles = Z.map(z => z.text).join('\n');
    const such = re => { const m = re.exec(alles); return m ? m[1].trim() : ''; };
    const d = {
      number: such(/Rechnungsnummer:?\s+(\S+)/i) || such(/Rechnung(?:\s+Nr\.?)?\s+((?:RE|R)[-\w/]*\d[-\w/]*)/i),
      issue_date: datum(such(/Rechnungsdatum:?\s+([\d.]+)/i)),
      delivery_date: datum(such(/(?:Liefer-?\s*\/?\s*)?Leistungsdatum:?\s+([\d.]+)/i)),
      due_date: datum(such(/(?:bis zum|Zahlbar bis:?)\s+([\d.]+)/i)),
      net: zahl(such(/(?:Gesamtbetrag|Summe) netto\s+(-?[\d.]+,\d{2})/i)),
      gross: zahl(such(/Gesamtbetrag brutto\s+(-?[\d.]+,\d{2})/i)),
      customer: { uid_number: such(/Kunden-UID:?\s+(\S+)/i) || such(/\nUID:?\s+([A-Z]{2}U?\d{6,})/) },
      items: [],
    };
    const ust = /Umsatzsteuer\s+(\d+(?:,\d+)?)\s*%/i.exec(alles) || /(\d+(?:,\d+)?)\s*%\s*USt/i.exec(alles);
    const satz = ust ? zahl(ust[1]) : 20;

    // Positionen: "1 Beschreibung 6 8,25 € 49,50 €"
    Z.forEach(z => {
      const m = /^(\d{1,3})\s+(.+?)\s+(-?[\d.]*\d(?:,\d+)?)(?:\s+([^\d\s€][^\s€]{0,9}))?\s+(-?[\d.]+,\d{2})\s*€(?:\s+\d+(?:,\d+)?\s*%)?\s+(-?[\d.]+,\d{2})\s*€$/.exec(z.text);
      if (m) d.items.push({ description: m[2].trim(), quantity: zahl(m[3]), unit: m[4] || 'Stk.', unit_price: zahl(m[5]), tax_rate: satz, price_is_gross: false });
    });

    // Empfänger: linke Spalte zwischen Absenderzeile und dem Rechnungsbalken
    const von = Z.findIndex(z => z.text.includes(' · ')), bis = Z.findIndex((z, i) => i > von && /^(Storno)?[Rr]echnung\b/.test(z.links));
    const adr = (von >= 0 ? Z.slice(von + 1, bis > von ? bis : von + 8) : []).map(z => z.links).filter(Boolean).filter(t => !/^UID/i.test(t));
    const ort = adr.findIndex(t => /^(?:[A-Z]{1,2}-)?\d{4,5}\s+\S/.test(t));
    if (ort > 0) {
      const o = /^(?:[A-Z]{1,2}-)?(\d{4,5})\s+(.+)$/.exec(adr[ort]);
      const davor = adr.slice(0, ort), zh = davor.findIndex(t => /^z\.\s*H(?:d)?\.?\s/i.test(t));
      if (zh >= 0) { const n = davor.splice(zh, 1)[0].replace(/^z\.\s*H(?:d)?\.?\s*/i, '').split(' '); d.customer.last_name = n.pop(); d.customer.first_name = n.join(' '); }
      d.customer.company = davor[0] || '';
      d.customer.street = davor.slice(1).join(', ');
      d.customer.zip = o[1]; d.customer.city = o[2];
      d.customer.country = adr[ort + 1] || 'Österreich';
    }
    return d;
  }

  window.M2MRechnungLesen = async file => lesen(await zeilen(file));
  window.M2MRechnungLesen.ausZeilen = lesen;
})();

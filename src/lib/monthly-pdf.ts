/**
 * Relevé du mois en PDF (A4), fabriqué dans le téléphone : aucune donnée
 * n'est envoyée à un serveur. Les bibliothèques PDF ne sont chargées qu'au
 * moment où on demande le PDF (l'app reste légère au démarrage).
 * Mêmes couleurs que l'app : chaque partie garde la couleur de sa carte du menu.
 */
import { pdfSafe, statementFileName, type Statement } from "./monthly-statement";
import { THEMES, type ThemeName } from "./themes";

type RGB = [number, number, number];
const rgb = (hex: string): RGB => {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
};
const INK = rgb("#4A3F55");
const SOFT = rgb("#6B6070");
const CREAM = rgb("#F7F2E7");
const BROWN = rgb("#8D704A");
const LINE = rgb("#E0D0AE");

export async function renderStatementPdf(st: Statement, opts: { autoPrint?: boolean } = {}): Promise<Blob> {
  const [{ jsPDF }, { autoTable }] = await Promise.all([import("jspdf"), import("jspdf-autotable")]);
  const doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
  doc.setProperties({ title: pdfSafe(`Relevé ${st.title} – Petit Futé Budget`), subject: "Relevé du mois", creator: "Petit Futé Budget" });
  const W = 210, H = 297, M = 14, CW = W - 2 * M;
  const t = (s: string) => pdfSafe(s);
  const color = (c: RGB) => doc.setTextColor(c[0], c[1], c[2]);
  let y = 0;

  const ensure = (needed: number) => {
    if (y + needed > H - 20) { doc.addPage(); y = 16; }
  };
  const label = (s: string, x: number, yy: number, c: RGB = SOFT) => {
    doc.setFont("helvetica", "bold"); doc.setFontSize(7.5); color(c);
    doc.text(t(s.toUpperCase()), x, yy, { charSpace: 0.35 });
  };

  /* ---------- En-tête ---------- */
  doc.setFillColor(...CREAM); doc.rect(0, 0, W, 34, "F");
  doc.setFillColor(...BROWN); doc.roundedRect(M, 9.5, 14, 14, 3.5, 3.5, "F");
  doc.setFillColor(255, 255, 255); doc.circle(M + 7, 16.5, 4.6, "F");
  doc.setFont("helvetica", "bold"); doc.setFontSize(10); color(BROWN); doc.text("€", M + 7, 18.1, { align: "center" });
  doc.setFontSize(17); color(INK); doc.text("Petit Futé Budget", M + 19, 16.5);
  doc.setFont("helvetica", "normal"); doc.setFontSize(10); color(SOFT);
  doc.text(t(`Relevé du mois · ${st.title} · Mois n° ${st.monthNo}`), M + 19, 23);
  doc.setFontSize(8.5);
  if (st.name) { doc.setFont("helvetica", "bold"); color(INK); doc.text(t(`Préparé pour ${st.name}`), W - M, 15, { align: "right" }); }
  doc.setFont("helvetica", "normal"); color(SOFT); doc.text(t(`Édité le ${st.generatedOn}`), W - M, st.name ? 20.5 : 16.5, { align: "right" });
  y = 42;

  if (st.isForecast) {
    const th = THEMES.revenus;
    doc.setFillColor(...rgb(th.panel)); doc.setDrawColor(...rgb(th.accent)); doc.setLineWidth(0.4);
    doc.roundedRect(M, y - 4.5, CW, 8, 2, 2, "FD");
    doc.setFont("helvetica", "normal"); doc.setFontSize(8.5); color(rgb(th.dark));
    doc.text(t("Prévision : le salaire du mois n'est pas encore saisi, les chiffres partent du dernier salaire connu."), M + 3, y + 0.8);
    y += 9;
  }

  /* ---------- Ma photo du mois : les 6 cartes ---------- */
  label("Ma photo du mois", M, y); y += 3;
  const gap = 4, tw = (CW - 2 * gap) / 3, thh = 23;
  st.tiles.forEach((tile, i) => {
    const th = THEMES[tile.key];
    const x = M + (i % 3) * (tw + gap), ty = y + Math.floor(i / 3) * (thh + gap);
    doc.setFillColor(...rgb(th.edge ?? th.accent)); doc.roundedRect(x, ty + 1.2, tw, thh, 3.5, 3.5, "F");
    doc.setFillColor(...rgb(th.panel)); doc.setDrawColor(...rgb(th.accent)); doc.setLineWidth(0.6);
    doc.roundedRect(x, ty, tw, thh, 3.5, 3.5, "FD");
    label(tile.title, x + 4, ty + 6.2, rgb(th.dark));
    doc.setFont("helvetica", "bold"); doc.setFontSize(14.5); color(rgb(th.ink ?? th.dark));
    doc.text(t(tile.amount), x + 4, ty + 14.2);
    if (tile.sub) {
      doc.setFont("helvetica", "normal"); doc.setFontSize(7); color(rgb(th.dark));
      doc.text(doc.splitTextToSize(t(tile.sub), tw - 8)[0] as string, x + 4, ty + 19.5);
    }
  });
  y += 2 * thh + gap + 8;

  /* ---------- Bilan chiffré + reste à vivre ---------- */
  const box = (title: string, lines: { label: string; value: string; strong?: boolean }[], x: number, w: number, theme: ThemeName) => {
    const th = THEMES[theme];
    const h = 9 + lines.length * 6.2 + 2;
    doc.setFillColor(255, 255, 255); doc.setDrawColor(...rgb(th.accent)); doc.setLineWidth(0.5);
    doc.roundedRect(x, y, w, h, 3, 3, "FD");
    label(title, x + 4, y + 6, rgb(th.dark));
    lines.forEach((l, i) => {
      const ly = y + 12.5 + i * 6.2;
      if (l.strong) { doc.setFillColor(...rgb(th.panel)); doc.rect(x + 1.5, ly - 4.2, w - 3, 5.8, "F"); }
      doc.setFont("helvetica", l.strong ? "bold" : "normal"); doc.setFontSize(8.6); color(INK);
      doc.text(doc.splitTextToSize(t(l.label), w - 38)[0] as string, x + 4, ly);
      doc.setFont("helvetica", "bold"); color(l.strong ? rgb(th.ink ?? th.dark) : INK);
      doc.text(t(l.value), x + w - 4, ly, { align: "right" });
    });
    return h;
  };
  const bw = (CW - gap) / 2;
  ensure(52);
  const h1 = box("Bilan du mois", st.summary, M, bw, "jaune");
  const h2 = box("Mon reste à vivre", st.cascade, M + bw + gap, bw, "reste");
  y += Math.max(h1, h2) + 9;

  /* ---------- Les tableaux ---------- */
  for (const tb of st.tables) {
    const th = THEMES[tb.theme];
    ensure(28);
    doc.setFillColor(...rgb(th.edge ?? th.accent)); doc.roundedRect(M, y - 4, 1.6, 5.2, 0.8, 0.8, "F");
    doc.setFont("helvetica", "bold"); doc.setFontSize(11.5); color(INK); doc.text(t(tb.title), M + 4, y);
    y += 2;
    if (tb.subtitle) {
      doc.setFont("helvetica", "normal"); doc.setFontSize(8.2); color(SOFT);
      const sub = doc.splitTextToSize(t(tb.subtitle), CW - 4) as string[];
      doc.text(sub, M + 4, y + 3.2); y += 3.6 * sub.length + 1;
    }
    const body = tb.rows.length ? tb.rows.map((r) => r.map(t)) : [[{ content: t(tb.empty ?? "Rien à afficher."), colSpan: tb.columns.length, styles: { fontStyle: "italic", textColor: SOFT, halign: "left" } }]];
    const last = tb.columns.length - 1;
    autoTable(doc, {
      startY: y + 1.5,
      margin: { left: M, right: M, top: 16, bottom: 20 },
      head: [tb.columns.map((c) => ({ content: t(c.label), styles: { halign: c.align ?? "left" } }))] as never,
      body: body as never,
      foot: tb.total && tb.rows.length ? [[{ content: t(tb.total.label), colSpan: last, styles: { halign: "left" } }, t(tb.total.value)]] as never : undefined,
      showFoot: "lastPage",
      theme: "grid",
      styles: { font: "helvetica", fontSize: 8.6, cellPadding: { top: 1.8, bottom: 1.8, left: 2.4, right: 2.4 }, textColor: INK, lineColor: rgb(th.accent), lineWidth: 0.2, overflow: "linebreak" },
      headStyles: { fillColor: rgb(th.panel), textColor: rgb(th.dark), fontStyle: "bold", fontSize: 8 },
      footStyles: { fillColor: rgb(th.panel), textColor: rgb(th.ink ?? th.dark), fontStyle: "bold", halign: "right" },
      alternateRowStyles: { fillColor: rgb(th.bg) },
      columnStyles: Object.fromEntries(tb.columns.map((c, i) => [i, { halign: c.align ?? "left", ...(c.align === "right" ? { cellWidth: 30 } : c.align === "center" ? { cellWidth: 24 } : {}) }])),
    });
    y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
  }

  /* ---------- Mes notes du mois ---------- */
  if (st.review || st.smallVictory) {
    const th = THEMES.lavande;
    const parts: string[] = [];
    if (st.smallVictory) parts.push(`Ma petite victoire : ${st.smallVictory}`);
    if (st.review) parts.push(st.review);
    doc.setFont("helvetica", "normal"); doc.setFontSize(9);
    const lines = doc.splitTextToSize(t(parts.join("\n\n")), CW - 8) as string[];
    ensure(16 + Math.min(lines.length, 30) * 4.2);
    const h = 11 + lines.length * 4.2;
    doc.setFillColor(...rgb(th.bg)); doc.setDrawColor(...rgb(th.accent)); doc.setLineWidth(0.5);
    doc.roundedRect(M, y - 4, CW, h, 3, 3, "FD");
    label("Mon bilan du mois", M + 4, y + 2, rgb(th.dark));
    doc.setFont("helvetica", "normal"); doc.setFontSize(9); color(INK);
    doc.text(lines, M + 4, y + 8);
    y += h + 4;
  }

  /* ---------- Pied de page ---------- */
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...LINE); doc.setLineWidth(0.3); doc.line(M, H - 13, W - M, H - 13);
    doc.setFont("helvetica", "normal"); doc.setFontSize(7.8); color(SOFT);
    doc.text(t(`Petit Futé Budget · Relevé de ${st.title.toLowerCase()}`), M, H - 8.5);
    doc.text(`Page ${i} / ${pages}`, W - M, H - 8.5, { align: "right" });
  }

  if (opts.autoPrint) doc.autoPrint();
  return doc.output("blob");
}

/** Le PDF sous forme de fichier, prêt à télécharger ou partager */
export async function statementFile(st: Statement): Promise<File> {
  const blob = await renderStatementPdf(st);
  return new File([blob], statementFileName(st.month), { type: "application/pdf" });
}

"use client";
/**
 * Mon relevé du mois : la version PDF des dépenses et du budget du mois,
 * pour n'importe quel mois, à tout moment.
 *   - Télécharger le PDF ;
 *   - Envoyer (WhatsApp, Gmail, Drive… via le partage du téléphone) ;
 *   - Envoyer par e-mail (pièce jointe si le téléphone le permet, sinon PDF
 *     téléchargé + e-mail préparé) ;
 *   - Imprimer (imprimante ou « Enregistrer en PDF » du téléphone).
 * Le PDF est fabriqué dans le téléphone : aucune donnée ne part sur un serveur.
 */
import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { statementFile } from "@/lib/monthly-pdf";
import { buildStatement, statementMessage, type Statement } from "@/lib/monthly-statement";
import { PAGE_THEME, THEMES, usePageTheme } from "@/lib/themes";
import { Card, cx, Icon, PageHeader } from "../ui";
import { MonthSwitcher, type ViewProps } from "./shared";

/* ---------------- Le relevé, en page (aperçu et impression) ---------------- */
export function StatementView({ st, forPrint = false }: { st: Statement; forPrint?: boolean }) {
  const cols3 = forPrint ? "grid-cols-3" : "grid-cols-2 sm:grid-cols-3";
  return (
    <article className={cx("releve bg-white text-foret", forPrint ? "" : "overflow-hidden rounded-2xl border border-ligne shadow-sm")}>
      <header className="flex flex-wrap items-center gap-x-3 gap-y-2 bg-[#F7F2E7] px-4 py-4">
        <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-[#8D704A] text-[18px] font-bold text-white">€</span>
        <div className="min-w-0 flex-1">
          <p className="titre text-[17px] font-semibold leading-tight">Petit Futé Budget</p>
          <p className="text-[12.5px] text-doux">Relevé du mois · {st.title} · Mois n° {st.monthNo}</p>
        </div>
        <div className={cx("text-[11px] text-doux", forPrint ? "text-right" : "w-full pl-14 sm:w-auto sm:pl-0 sm:text-right")}>
          {st.name && <p className="font-bold text-foret">Préparé pour {st.name}</p>}
          <p>Édité le {st.generatedOn}</p>
        </div>
      </header>

      <div className="space-y-5 px-4 py-4">
        {st.isForecast && (
          <p className="rounded-xl px-3 py-2 text-[12px]" style={{ background: THEMES.revenus.panel, color: THEMES.revenus.dark }}>
            Prévision : le salaire du mois n&apos;est pas encore saisi, les chiffres partent du dernier salaire connu.
          </p>
        )}

        <section>
          <h2 className="etiquette mb-2">Ma photo du mois</h2>
          <div className={cx("grid gap-2.5", cols3)}>
            {st.tiles.map((tl) => {
              const t = THEMES[tl.key];
              return (
                <div key={tl.key} className="rounded-2xl border-2 px-3 py-2.5" style={{ background: t.panel, borderColor: t.accent, boxShadow: `0 3px 0 ${t.edge ?? t.accent}` }}>
                  <p className="text-[9.5px] font-semibold uppercase tracking-[.07em]" style={{ color: t.dark }}>{tl.title}</p>
                  <p className="num mt-1 text-[18px] font-bold leading-tight" style={{ color: t.ink }}>{tl.amount}</p>
                  {tl.sub && <p className="mt-0.5 text-[10.5px] leading-snug" style={{ color: t.dark }}>{tl.sub}</p>}
                </div>
              );
            })}
          </div>
        </section>

        <div className={cx("grid gap-3", forPrint ? "grid-cols-2" : "sm:grid-cols-2")}>
          {([["Bilan du mois", st.summary, "jaune"], ["Mon reste à vivre", st.cascade, "reste"]] as const).map(([title, lines, theme]) => {
            const t = THEMES[theme];
            return (
              <section key={title} className="rounded-2xl border-2 bg-white px-3 py-2.5" style={{ borderColor: t.accent }}>
                <h2 className="mb-1 text-[10px] font-bold uppercase tracking-[.07em]" style={{ color: t.dark }}>{title}</h2>
                {lines.map((l) => (
                  <p key={l.label} className={cx("flex justify-between gap-2 rounded-md px-1.5 py-1 text-[12.5px]", l.strong && "font-bold")} style={l.strong ? { background: t.panel } : undefined}>
                    <span>{l.label}</span><span className="num whitespace-nowrap" style={l.strong ? { color: t.ink } : undefined}>{l.value}</span>
                  </p>
                ))}
              </section>
            );
          })}
        </div>

        {st.tables.map((tb) => {
          const t = THEMES[tb.theme];
          const align = (a?: string) => (a === "right" ? "text-right" : a === "center" ? "text-center" : "text-left");
          return (
            <section key={tb.id} className="break-inside-avoid-page">
              <h2 className="flex items-center gap-2 text-[14.5px] font-bold">
                <i className="h-4 w-1 rounded-full" style={{ background: t.edge ?? t.accent }} />{tb.title}
              </h2>
              {tb.subtitle && <p className="mt-0.5 text-[11.5px] text-doux">{tb.subtitle}</p>}
              <div className="mt-1.5 overflow-x-auto">
                <table className="w-full border-collapse text-[12px]" style={{ borderColor: t.accent }}>
                  <thead>
                    <tr style={{ background: t.panel, color: t.dark }}>
                      {tb.columns.map((c) => <th key={c.label} className={cx("border px-2 py-1.5 font-bold", align(c.align))} style={{ borderColor: t.accent }}>{c.label}</th>)}
                    </tr>
                  </thead>
                  <tbody>
                    {tb.rows.length === 0 && (
                      <tr><td colSpan={tb.columns.length} className="border px-2 py-1.5 italic text-doux" style={{ borderColor: t.accent }}>{tb.empty ?? "Rien à afficher."}</td></tr>
                    )}
                    {tb.rows.map((row, i) => (
                      <tr key={i} style={i % 2 ? { background: t.bg } : undefined}>
                        {row.map((cell, j) => <td key={j} className={cx("border px-2 py-1.5", align(tb.columns[j].align), tb.columns[j].align === "right" && "num whitespace-nowrap", tb.columns[j].align === "center" && "whitespace-nowrap")} style={{ borderColor: t.accent }}>{cell}</td>)}
                      </tr>
                    ))}
                  </tbody>
                  {tb.total && tb.rows.length > 0 && (
                    <tfoot>
                      <tr className="font-bold" style={{ background: t.panel, color: t.ink }}>
                        <td colSpan={tb.columns.length - 1} className="border px-2 py-1.5" style={{ borderColor: t.accent }}>{tb.total.label}</td>
                        <td className="num whitespace-nowrap border px-2 py-1.5 text-right" style={{ borderColor: t.accent }}>{tb.total.value}</td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </section>
          );
        })}

        {(st.review || st.smallVictory) && (
          <section className="rounded-2xl border-2 px-3 py-2.5" style={{ background: THEMES.lavande.bg, borderColor: THEMES.lavande.accent }}>
            <h2 className="mb-1 text-[10px] font-bold uppercase tracking-[.07em]" style={{ color: THEMES.lavande.dark }}>Mon bilan du mois</h2>
            {st.smallVictory && <p className="text-[12.5px]"><b>Ma petite victoire :</b> {st.smallVictory}</p>}
            {st.review && <p className="mt-1 whitespace-pre-line text-[12.5px]">{st.review}</p>}
          </section>
        )}
        <p className="border-t border-ligne pt-2 text-[10.5px] text-doux">Petit Futé Budget · Relevé de {st.title.toLowerCase()}</p>
      </div>
    </article>
  );
}

/* ---------------- La page ---------------- */
export default function RelevePage(props: ViewProps) {
  const { state, month, setMonth, today, toast } = props;
  usePageTheme(PAGE_THEME.releve);
  const st = useMemo(() => buildStatement(state, month, today), [state, month, today]);
  // Le PDF est préparé à l'avance : le partage part tout de suite quand on touche le bouton
  const [file, setFile] = useState<File | null>(null);
  const fileFor = useRef<Statement | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => {
    let alive = true;
    setFile(null);
    const id = setTimeout(() => {
      statementFile(st).then((f) => { if (alive) { fileFor.current = st; setFile(f); } }).catch(() => { /* fabriqué au clic */ });
    }, 250);
    return () => { alive = false; clearTimeout(id); };
  }, [st]);

  const getFile = async () => (file && fileFor.current === st ? file : statementFile(st));

  const download = async (f?: File) => {
    const pdf = f ?? (await getFile());
    const url = URL.createObjectURL(pdf);
    const a = document.createElement("a");
    a.href = url; a.download = pdf.name; a.rel = "noopener";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  const run = async (key: string, job: () => Promise<void>) => {
    if (busy) return;
    setBusy(key);
    try { await job(); } catch { toast("Le PDF n'a pas pu être créé. Réessaie dans un instant."); }
    setBusy(null);
  };

  const share = (mode: "partager" | "email") => run(mode, async () => {
    const pdf = await getFile();
    const msg = statementMessage(st);
    const canShare = typeof navigator !== "undefined" && typeof navigator.canShare === "function" && navigator.canShare({ files: [pdf] });
    if (canShare) {
      try { await navigator.share({ files: [pdf], title: msg.subject, text: msg.body }); return; }
      catch (e) { if ((e as DOMException)?.name === "AbortError") return; }
    }
    // Repli (ordinateur, navigateur sans partage de fichiers) : PDF téléchargé
    await download(pdf);
    if (mode === "email") {
      const body = `${msg.body}\n\nLe relevé PDF est joint à ce message.`;
      window.location.href = `mailto:?subject=${encodeURIComponent(msg.subject)}&body=${encodeURIComponent(body)}`;
      toast("Le PDF est téléchargé : ajoute-le en pièce jointe dans l'e-mail qui s'ouvre.");
    } else {
      toast("Partage direct indisponible ici : le PDF est téléchargé, tu peux l'envoyer depuis tes fichiers.");
    }
  });

  const print = () => {
    const root = document.documentElement;
    root.classList.add("impression-releve");
    const done = () => { root.classList.remove("impression-releve"); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    window.print();
  };

  const actions = [
    { key: "pdf", icon: "download", label: "Télécharger le PDF", hint: "Gardé dans les fichiers du téléphone", onClick: () => run("pdf", () => download()), primary: true },
    { key: "partager", icon: "send", label: "Envoyer…", hint: "WhatsApp, SMS, Drive, Gmail…", onClick: () => share("partager") },
    { key: "email", icon: "mail", label: "Envoyer par e-mail", hint: "Le PDF en pièce jointe", onClick: () => share("email") },
    { key: "imprimer", icon: "print", label: "Imprimer", hint: "Ou « Enregistrer en PDF »", onClick: print },
  ];

  return (
    <div className="space-y-4">
      <PageHeader title="Mon relevé du mois" subtitle="Mes dépenses et mon budget du mois en PDF, à garder, imprimer ou envoyer" />
      <MonthSwitcher month={month} setMonth={setMonth} today={today} />

      <Card title={<span className="etiquette">Relevé de {st.title}</span>} subtitle={`${st.tables.find((t) => t.id === "depenses")?.rows.length ?? 0} dépenses notées · ${st.tables.length} tableaux · fabriqué dans ton téléphone`}>
        <div className="grid grid-cols-2 gap-2">
          {actions.map((a) => (
            <button key={a.key} onClick={a.onClick} disabled={Boolean(busy)}
              className={cx("flex min-h-[76px] flex-col items-start justify-center gap-0.5 rounded-2xl border-2 px-3 py-2.5 text-left transition active:scale-[0.98] disabled:opacity-60",
                a.primary ? "border-sauge bg-sauge text-white" : "border-ligne bg-white text-sauge-fonce")}>
              <span className="flex items-center gap-1.5 text-[14px] font-bold">
                <Icon name={a.icon} className="h-4 w-4" strokeWidth={2.4} />{busy === a.key ? "Un instant…" : a.label}
              </span>
              <span className={cx("text-[11.5px] leading-snug", a.primary ? "text-white/85" : "text-doux")}>{a.hint}</span>
            </button>
          ))}
        </div>
        <p className="mt-3 text-[11.5px] leading-snug text-doux">Disponible pour chaque mois, à tout moment : change de mois avec les flèches. Le PDF est créé dans ton téléphone, rien n&apos;est envoyé ailleurs sans toi.</p>
      </Card>

      <section aria-label="Aperçu du relevé">
        <h2 className="etiquette mb-2 px-1">Aperçu</h2>
        <StatementView st={st} />
      </section>

      {mounted && createPortal(<div id="releve-impression"><StatementView st={st} forPrint /></div>, document.body)}
    </div>
  );
}

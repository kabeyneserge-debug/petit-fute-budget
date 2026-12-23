import { describe, expect, it } from "vitest";
import { applyActions } from "@/lib/actions";
import { createExampleState } from "@/lib/demo-data";
import { computeMonth, mainMenu } from "@/lib/finance-engine";
import { buildStatement, pdfSafe, statementFileName, statementMessage } from "@/lib/monthly-statement";

const TODAY = "2026-12-23";
const M = "2026-12";

describe("Relevé PDF du mois", () => {
  const state = applyActions(createExampleState(TODAY), [{ type: "patch_profile", patch: { displayName: "Justine" } }]);
  const st = buildStatement(state, M, TODAY);

  it("reprend exactement les 6 chiffres du menu", () => {
    const m = mainMenu(computeMonth(state, M, TODAY));
    expect(st.totals.resteAVivre).toBe(m.resteAVivre);
    expect(st.tiles.map((t) => t.key)).toEqual(["revenus", "fixes", "variables", "epargne", "dettes", "reste"]);
    expect(st.title).toBe("Décembre 2026");
    expect(st.name).toBe("Justine");
  });

  it("liste toutes les dépenses du mois, avec le bon total", () => {
    const dep = st.tables.find((t) => t.id === "depenses")!;
    const expenses = state.expenses.filter((e) => e.date.startsWith(M));
    expect(dep.rows).toHaveLength(expenses.length);
    expect(st.totals.depense).toBe(expenses.reduce((s, e) => s + e.amount, 0));
    const cats = st.tables.find((t) => t.id === "categories")!;
    expect(cats.rows.reduce((n, r) => n + Number(r[1]), 0)).toBe(expenses.length);
  });

  it("bilan du mois = revenus − (fixes + crédits + prévus + dépenses notées) − épargne", () => {
    const { revenus, depenses, epargne, resteDuMois } = st.totals;
    expect(resteDuMois).toBe(revenus - depenses - epargne);
  });

  it("un mois vide donne un relevé propre", () => {
    const empty = buildStatement(state, "2030-03", TODAY);
    expect(empty.tables.find((t) => t.id === "depenses")!.rows).toHaveLength(0);
    expect(empty.tables.find((t) => t.id === "depenses")!.empty).toBeTruthy();
  });

  it("nom de fichier et message d'envoi", () => {
    expect(statementFileName(M)).toBe("Releve-Petit-Fute-Budget-2026-12.pdf");
    const msg = statementMessage(st);
    expect(msg.subject).toContain("Décembre 2026");
    expect(msg.body).toContain("Reste à vivre");
  });

  it("texte compatible PDF : accents et € gardés, espaces fines et emojis retirés", () => {
    expect(pdfSafe("1\u202F500,00\u00A0€ − é è à ç œ ÷ 🎉")).toBe("1 500,00 € - é è à ç œ ÷ ");
  });
});

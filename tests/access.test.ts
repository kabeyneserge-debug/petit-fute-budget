import { describe, expect, it } from "vitest";
import { codeLink, codeState, normalizeAdminKey, normalizeCode, type AccessCode } from "@/lib/access";

describe("Codes d'accès uniques", () => {
  it("accepte une saisie approximative et la remet au format PFB-XXXX-XXXX", () => {
    expect(normalizeCode("PFB-G95B-3XDJ")).toBe("PFB-G95B-3XDJ");
    expect(normalizeCode("pfb g95b 3xdj")).toBe("PFB-G95B-3XDJ");
    expect(normalizeCode("g95b3xdj")).toBe("PFB-G95B-3XDJ");
    expect(normalizeCode(" g95b-3xdj ")).toBe("PFB-G95B-3XDJ");
  });
  it("refuse les caractères ambigus et les longueurs fausses", () => {
    expect(normalizeCode("PFB-G95B-3XD0")).toBeNull(); // 0
    expect(normalizeCode("PFB-I95B-3XDJ")).toBeNull(); // I
    expect(normalizeCode("PFB-G95B-3XD")).toBeNull();
    expect(normalizeCode("")).toBeNull();
    expect(normalizeCode(null)).toBeNull();
  });
  it("le QR code ouvre l'app avec le code rempli", () => {
    expect(codeLink("PFB-G95B-3XDJ", "https://kabeyneserge-debug.github.io/petit-fute-budget/"))
      .toBe("https://kabeyneserge-debug.github.io/petit-fute-budget/?code=PFB-G95B-3XDJ");
  });
  it("état affiché à la gérante", () => {
    const base = { id: "1", code: "PFB-G95B-3XDJ", buyer_name: "Marie", buyer_contact: "", note: "", created_at: "", redeemed_email: null, last_seen_at: null } as const;
    expect(codeState({ ...base, status: "active", redeemed_at: null } as AccessCode)).toBe("disponible");
    expect(codeState({ ...base, status: "active", redeemed_at: "2026-12-17T21:00:00Z" } as AccessCode)).toBe("utilise");
    expect(codeState({ ...base, status: "revoked", redeemed_at: "2026-12-17T21:00:00Z" } as AccessCode)).toBe("desactive");
  });
});

describe("Clé gérante", () => {
  it("se tape avec ou sans tirets, en minuscules", () => {
    expect(normalizeAdminKey("gerante-abcd-efgh-jkmn-pq23")).toBe("GERANTE-ABCD-EFGH-JKMN-PQ23");
    expect(normalizeAdminKey("GERANTEABCDEFGHJKMNPQ23")).toBe("GERANTE-ABCD-EFGH-JKMN-PQ23");
    expect(normalizeAdminKey("GERANTE-ABCD-EFGH-JKMN-PQ2")).toBeNull();
    expect(normalizeAdminKey("PFB-G95B-3XDJ")).toBeNull();
  });
});

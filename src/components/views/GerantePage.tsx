"use client";
/**
 * Espace gérante (Justine) : vendre l'app avec un QR code unique par personne.
 * - créer un code pour une personne (nom, contact, note de paiement) ;
 * - le partager (SMS, WhatsApp, e-mail…), le copier ou imprimer sa carte d'accès ;
 * - suivre qui l'a activé et quand ; désactiver, réactiver ou libérer un code.
 * Seule une gérante voit cette page (vérifié par le serveur, pas seulement par l'écran).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { codeLink, codeState, createCode, listCodes, updateCode, type AccessCode, type CodeState } from "@/lib/access";
import { usePageTheme } from "@/lib/themes";
import { QrCode } from "../InstallGuide";
import { Badge, Button, Card, ConfirmButton, cx, Empty, Icon, inputCls, PageHeader } from "../ui";

const STATE_LABEL: Record<CodeState, string> = { disponible: "Pas encore activé", utilise: "Activé", desactive: "Désactivé" };
const STATE_TONE: Record<CodeState, "sauge" | "ardoise" | "corail"> = { disponible: "ardoise", utilise: "sauge", desactive: "corail" };

function when(iso: string | null) {
  if (!iso) return "";
  const d = new Date(iso);
  return `${d.toLocaleDateString("fr-FR", { day: "2-digit", month: "2-digit", year: "2-digit" })} à ${d.toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`;
}

function shareText(c: AccessCode) {
  return `Bonjour ${c.buyer_name} ! Voici ton accès personnel à Petit Futé Budget, ton assistant budget & achats.\n\n` +
    `1. Ouvre ce lien (ou scanne le QR code) : ${codeLink(c.code)}\n2. Crée ton compte avec ton e-mail\n3. Installe l'app sur ton écran d'accueil\n\n` +
    `Ton code : ${c.code}\nIl ne s'active qu'une seule fois, sur ton compte : garde-le pour toi.`;
}

/** Carte d'accès : QR code + code + mode d'emploi (aussi la version imprimée) */
function AccessCard({ c, toast }: { c: AccessCode; toast: (m: string) => void }) {
  const link = codeLink(c.code);
  const ref = useRef<HTMLDivElement>(null);
  const share = async () => {
    const text = shareText(c);
    if (navigator.share) { try { await navigator.share({ title: "Ton accès Petit Futé Budget", text }); return; } catch { return; } }
    await navigator.clipboard?.writeText(text).then(() => toast("Message copié : colle-le dans un SMS ou WhatsApp."), () => toast("Copie impossible ici."));
  };
  const print = () => {
    document.documentElement.classList.add("impression-carte");
    ref.current?.setAttribute("data-imprimer", "1");
    const done = () => { document.documentElement.classList.remove("impression-carte"); ref.current?.removeAttribute("data-imprimer"); window.removeEventListener("afterprint", done); };
    window.addEventListener("afterprint", done);
    window.print();
    setTimeout(done, 1500);
  };
  return (
    <div className="space-y-3">
      <div ref={ref} className="carte-acces rounded-2xl border-2 border-ligne bg-white p-4 text-center">
        <p className="etiquette">Accès personnel · Petit Futé Budget</p>
        <p className="titre mt-1 text-[18px] font-semibold text-foret">{c.buyer_name}</p>
        <QrCode value={link} size={200} className="mx-auto mt-3" />
        <p className="num mt-3 text-[22px] font-bold tracking-[0.08em] text-foret">{c.code}</p>
        <ol className="mx-auto mt-3 max-w-[300px] space-y-1 text-left text-[13px] text-foret">
          <li>1. Scanne ce QR code avec l&apos;appareil photo</li>
          <li>2. Crée ton compte avec ton e-mail</li>
          <li>3. Installe l&apos;app sur ton écran d&apos;accueil</li>
        </ol>
        <p className="mt-3 rounded-xl bg-panel px-3 py-2 text-[12px] font-semibold text-sauge-fonce">Code personnel : il ne s&apos;active qu&apos;une seule fois, sur ton compte.</p>
      </div>
      <div className="grid grid-cols-3 gap-2 print:hidden">
        <Button onClick={share}><Icon name="spark" className="h-4 w-4" /> Partager</Button>
        <Button variant="soft" onClick={() => navigator.clipboard?.writeText(link).then(() => toast("Lien copié."), () => toast("Copie impossible ici."))}>Copier le lien</Button>
        <Button variant="soft" onClick={print}>Imprimer</Button>
      </div>
    </div>
  );
}

export default function GerantePage({ supabase, isAdmin, toast }: { supabase: SupabaseClient | null; isAdmin: boolean; toast: (m: string) => void }) {
  usePageTheme("turquoise");
  const [codes, setCodes] = useState<AccessCode[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [contact, setContact] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [created, setCreated] = useState<AccessCode | null>(null);
  const [filter, setFilter] = useState<CodeState | "tous">("tous");
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    if (!supabase || !isAdmin) return;
    try { setCodes(await listCodes(supabase)); setError(null); } catch (e) { setError((e as Error).message); }
  }, [supabase, isAdmin]);
  useEffect(() => { refresh(); }, [refresh]);

  const stats = useMemo(() => {
    const s = { tous: 0, disponible: 0, utilise: 0, desactive: 0 };
    for (const c of codes ?? []) { s.tous++; s[codeState(c)]++; }
    return s;
  }, [codes]);

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return (codes ?? []).filter((c) => (filter === "tous" || codeState(c) === filter)
      && (!q || [c.buyer_name, c.buyer_contact, c.note, c.code, c.redeemed_email ?? ""].some((v) => v.toLowerCase().includes(q))));
  }, [codes, filter, query]);

  if (!supabase || !isAdmin) {
    return (
      <div className="space-y-4">
        <PageHeader title="Espace gérante" subtitle="Un QR code unique par personne, qui ne s'active qu'une seule fois" />
        <Card title={<span className="etiquette">Ce que tu pourras faire ici</span>}>
          <ul className="space-y-2 text-[14px] text-foret">
            {["Créer le QR code personnel de chaque personne qui achète l'app (nom, téléphone, note de paiement)",
              "L'envoyer par SMS, WhatsApp ou e-mail, ou imprimer sa carte d'accès",
              "Voir qui l'a activé, avec quel e-mail, quand, et sa dernière visite",
              "Le code ne marche qu'une fois : partagé à quelqu'un d'autre, il est refusé",
              "Désactiver un code (la personne perd l'accès) ou le libérer"].map((t) => (
              <li key={t} className="flex gap-2"><Icon name="check" className="mt-0.5 h-4 w-4 shrink-0 text-sauge" strokeWidth={3} />{t}</li>
            ))}
          </ul>
        </Card>
        <Card title={<span className="etiquette">{supabase ? "Accès réservé" : "À activer"}</span>}>
          <p className="text-[14px] leading-relaxed text-foret">
            {supabase
              ? "Cet espace est réservé à la gérante. Ouvre une fois ton lien « clé gérante » sur ce téléphone pour l'activer."
              : "Les QR codes uniques ont besoin des comptes en ligne : c'est le serveur qui vérifie qu'un code ne sert qu'une fois. Dès qu'ils sont activés, Justine ouvre son lien « clé gérante » une seule fois, et cet espace s'ouvre dans son app."}
          </p>
        </Card>
      </div>
    );
  }

  const submit = async () => {
    if (!name.trim()) { toast("Indique le nom de la personne."); return; }
    setBusy(true);
    try {
      const c = await createCode(supabase, { name: name.trim(), contact: contact.trim(), note: note.trim() });
      setCreated(c); setName(""); setContact(""); setNote("");
      setCodes((l) => [c, ...(l ?? [])]);
      toast(`QR code créé pour ${c.buyer_name}.`);
    } catch (e) { toast((e as Error).message); }
    setBusy(false);
  };

  const act = async (c: AccessCode, action: "desactiver" | "reactiver" | "liberer") => {
    try {
      const u = await updateCode(supabase, c.id, action);
      setCodes((l) => (l ?? []).map((x) => (x.id === u.id ? u : x)));
      toast(action === "desactiver" ? "Code désactivé : la personne n'a plus accès." : action === "reactiver" ? "Code réactivé." : "Code libéré : il peut être activé à nouveau.");
    } catch (e) { toast((e as Error).message); }
  };

  return (
    <div className="space-y-4">
      <PageHeader title="Espace gérante" subtitle="Un QR code unique par personne, qui ne s'active qu'une seule fois" />

      <div className="grid grid-cols-4 gap-2">
        {([["tous", "Créés"], ["utilise", "Activés"], ["disponible", "En attente"], ["desactive", "Désactivés"]] as const).map(([k, l]) => (
          <button key={k} onClick={() => setFilter(k)} aria-pressed={filter === k}
            className={cx("rounded-2xl border-2 px-1 py-2 text-center", filter === k ? "border-sauge bg-panel" : "border-ligne bg-white")}>
            <span className="num block text-[20px] font-bold text-foret">{stats[k]}</span>
            <span className="block text-[11px] font-semibold text-sauge-fonce">{l}</span>
          </button>
        ))}
      </div>

      <Card title={<span className="etiquette">Nouveau QR code</span>} subtitle="Pour une personne qui vient d'acheter l'app.">
        <form className="space-y-2" onSubmit={(e) => { e.preventDefault(); submit(); }}>
          <input className={inputCls} required maxLength={120} placeholder="Nom et prénom" value={name} onChange={(e) => setName(e.target.value)} aria-label="Nom et prénom" />
          <input className={inputCls} maxLength={160} placeholder="Téléphone ou e-mail (facultatif)" value={contact} onChange={(e) => setContact(e.target.value)} aria-label="Téléphone ou e-mail" />
          <input className={inputCls} maxLength={300} placeholder="Note (ex. payé 9,90 € en espèces le 17/12)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Note" />
          <Button type="submit" className="w-full" disabled={busy}>{busy ? "Création…" : "Créer son QR code"}</Button>
        </form>
      </Card>

      {created && (
        <Card title={<span className="etiquette">QR code de {created.buyer_name}</span>} right={<button className="text-[13px] font-semibold text-doux" onClick={() => setCreated(null)}>Fermer</button>}>
          <AccessCard c={created} toast={toast} />
        </Card>
      )}

      <Card title={<span className="etiquette">Mes codes</span>} right={<button onClick={refresh} className="text-[13px] font-semibold text-sauge-fonce">Actualiser</button>}>
        <input className={cx(inputCls, "mb-3")} type="search" placeholder="Chercher un nom, un e-mail, un code…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Chercher" />
        {error && <p className="mb-2 rounded-xl bg-corail/10 px-3 py-2 text-[13px] text-[#8f3a24]">Impossible de charger les codes : {error}</p>}
        {codes === null && !error && <Empty>Chargement…</Empty>}
        {codes !== null && shown.length === 0 && <Empty>{codes.length === 0 ? "Aucun code pour l'instant : crée le premier ci-dessus." : "Aucun code ne correspond."}</Empty>}
        <ul className="divide-y divide-ligne">
          {shown.map((c) => {
            const st = codeState(c);
            const open = openId === c.id;
            return (
              <li key={c.id} className="py-3">
                <button className="flex w-full items-start gap-2 text-left" onClick={() => setOpenId(open ? null : c.id)} aria-expanded={open}>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold text-foret">{c.buyer_name}</span>
                    <span className="num block text-[12px] tracking-[0.04em] text-doux">{c.code}{c.buyer_contact ? ` · ${c.buyer_contact}` : ""}</span>
                    <span className="mt-0.5 block text-[12px] text-sauge-fonce">
                      {st === "utilise" ? `Activé par ${c.redeemed_email} le ${when(c.redeemed_at)}` : st === "disponible" ? `Créé le ${when(c.created_at)}` : c.redeemed_email ? `Désactivé · était activé par ${c.redeemed_email}` : "Désactivé"}
                    </span>
                    {c.last_seen_at && st === "utilise" && <span className="block text-[11px] text-doux">Dernière visite : {when(c.last_seen_at)}</span>}
                    {c.note && <span className="block text-[11px] italic text-doux">{c.note}</span>}
                  </span>
                  <Badge tone={STATE_TONE[st]}>{STATE_LABEL[st]}</Badge>
                </button>
                {open && (
                  <div className="mt-3 space-y-2">
                    {st !== "desactive" && <AccessCard c={c} toast={toast} />}
                    <div className="grid gap-2">
                      {st === "desactive"
                        ? <Button variant="soft" onClick={() => act(c, "reactiver")}>Réactiver ce code</Button>
                        : <ConfirmButton onConfirm={() => act(c, "desactiver")} confirmLabel="Désactiver, sûr ? La personne perd l'accès" danger>Désactiver ce code</ConfirmButton>}
                      {c.redeemed_at && <ConfirmButton onConfirm={() => act(c, "liberer")} confirmLabel="Libérer ? Le code pourra être activé à nouveau">Libérer le code (changement de compte)</ConfirmButton>}
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </Card>
    </div>
  );
}

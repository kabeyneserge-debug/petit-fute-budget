"use client";
/**
 * Espace gérante (Justine) : vendre l'app avec un QR code unique par personne.
 * - créer un code pour une personne (nom, contact, note de paiement) ;
 * - le partager (SMS, WhatsApp, e-mail…), le copier ou imprimer sa carte d'accès ;
 * - suivre qui l'a activé et quand ; désactiver, réactiver ou libérer un code.
 * Seule une gérante voit cette page (vérifié par le serveur, pas seulement par l'écran).
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { codeLink, codeState, type AccessCode, type CodeState } from "@/lib/access";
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

/** Ce que l'espace gérante sait faire, quel que soit le serveur (comptes ou QR codes par téléphone) */
export interface GeranteApi {
  mode: "compte" | "telephone";
  list: () => Promise<AccessCode[]>;
  create: (input: { name: string; contact: string; note: string }) => Promise<AccessCode>;
  update: (id: string, action: "desactiver" | "reactiver" | "liberer") => Promise<AccessCode>;
}

/** Le tutoriel d'installation, sous chaque QR code */
export function installSteps(mode: GeranteApi["mode"], code: string): string[] {
  return mode === "compte"
    ? ["Scanne ce QR code avec l'appareil photo et touche le lien", "Crée ton compte avec ton e-mail : le code s'active tout seul", "Installe l'app sur ton écran d'accueil"]
    : [
        "Scanne ce QR code avec l'appareil photo, puis touche le lien : l'app s'ouvre et ton accès s'active tout seul",
        "Android : touche ⋮ en haut à droite, puis « Installer l'application » (ou « Ajouter à l'écran d'accueil »)",
        "iPhone : dans Safari, touche Partager (carré avec une flèche), puis « Sur l'écran d'accueil » et « Ajouter »",
        `Ouvre Petit Futé Budget depuis ton écran d'accueil. Sur iPhone, s'il te demande ton code, tape ${code}`,
      ];
}

function shareText(c: AccessCode, mode: GeranteApi["mode"]) {
  return `Bonjour ${c.buyer_name} ! Voici ton accès personnel à Petit Futé Budget, ton assistant budget & achats.\n\n` +
    `Ton lien : ${codeLink(c.code)}\n\n` + installSteps(mode, c.code).map((t, i) => `${i + 1}. ${t}`).join("\n") +
    `\n\nTon code : ${c.code}\nIl ne s'active qu'une seule fois, sur un seul téléphone : garde-le pour toi.`;
}

/** Carte d'accès : QR code + code + mode d'emploi (aussi la version imprimée) */
function AccessCard({ c, toast, mode }: { c: AccessCode; toast: (m: string) => void; mode: GeranteApi["mode"] }) {
  const link = codeLink(c.code);
  const ref = useRef<HTMLDivElement>(null);
  const share = async () => {
    const text = shareText(c, mode);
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
        <ol className="mx-auto mt-3 max-w-[320px] space-y-1.5 text-left text-[12.5px] leading-snug text-foret">
          {installSteps(mode, c.code).map((t, i) => <li key={i}><b>{i + 1}.</b> {t}</li>)}
        </ol>
        <p className="mt-3 rounded-xl bg-panel px-3 py-2 text-[12px] font-semibold text-sauge-fonce">Code personnel : il ne s&apos;active qu&apos;une seule fois, sur un seul téléphone.</p>
      </div>
      <div className="grid grid-cols-3 gap-2 print:hidden">
        <Button onClick={share}><Icon name="spark" className="h-4 w-4" /> Partager</Button>
        <Button variant="soft" onClick={() => navigator.clipboard?.writeText(link).then(() => toast("Lien copié."), () => toast("Copie impossible ici."))}>Copier le lien</Button>
        <Button variant="soft" onClick={print}>Imprimer</Button>
      </div>
    </div>
  );
}

export default function GerantePage({ api, isAdmin, toast, onClaimKey }: {
  api: GeranteApi | null; isAdmin: boolean; toast: (m: string) => void;
  /** Mode QR codes par téléphone : la gérante tape sa clé ici si elle n'a pas ouvert son lien */
  onClaimKey?: (key: string) => Promise<string | null>;
}) {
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
    if (!api || !isAdmin) return;
    try { setCodes(await api.list()); setError(null); } catch (e) { setError((e as Error).message); }
  }, [api, isAdmin]);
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

  if (!api || !isAdmin) {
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
        {onClaimKey && <ClaimKeyCard onClaimKey={onClaimKey} />}
        <Card title={<span className="etiquette">{api ? "Accès réservé" : "À activer"}</span>}>
          <p className="text-[14px] leading-relaxed text-foret">
            {api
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
      const c = await api.create({ name: name.trim(), contact: contact.trim(), note: note.trim() });
      setCreated(c); setName(""); setContact(""); setNote("");
      setCodes((l) => [c, ...(l ?? [])]);
      toast(`QR code créé pour ${c.buyer_name}.`);
    } catch (e) { toast((e as Error).message); }
    setBusy(false);
  };

  const act = async (c: AccessCode, action: "desactiver" | "reactiver" | "liberer") => {
    try {
      const u = await api.update(c.id, action);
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
          <AccessCard c={created} toast={toast} mode={api.mode} />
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
                    {st !== "desactive" && <AccessCard c={c} toast={toast} mode={api.mode} />}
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

/** La gérante tape sa clé (si elle n'a pas ouvert son lien « clé gérante ») */
function ClaimKeyCard({ onClaimKey }: { onClaimKey: (key: string) => Promise<string | null> }) {
  const [key, setKey] = useState("");
  const [msg, setMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Card title={<span className="etiquette">Je suis la gérante</span>} subtitle="Tape ta clé gérante une seule fois sur ce téléphone.">
      <form className="space-y-2" onSubmit={async (e) => { e.preventDefault(); setBusy(true); setMsg(await onClaimKey(key)); setBusy(false); }}>
        <input className={cx(inputCls, "num uppercase tracking-[0.05em]")} value={key} onChange={(e) => setKey(e.target.value.toUpperCase())}
          placeholder="GERANTE-XXXX-XXXX-XXXX-XXXX" autoCapitalize="characters" autoComplete="off" spellCheck={false} aria-label="Clé gérante" />
        <Button type="submit" className="w-full" disabled={busy || key.trim().length < 10}>{busy ? "Vérification…" : "Ouvrir mon espace gérante"}</Button>
      </form>
      {msg && <p className="mt-2 text-[13px] text-foret" role="alert">{msg}</p>}
    </Card>
  );
}

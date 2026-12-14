"use client";
import { useEffect, useRef, useState } from "react";
import type { AgentResult } from "@/lib/agent-client";
import { Badge, Button, cx, Icon, Sheet } from "./ui";

const EXAMPLES = [
  "Salaire reçu 2 500 €, crédit auto 220 €, essence 50 €, j'ajoute une envie manteau à 85 € en pause 7 jours",
  "J'ai fait 62,40 € de courses",
  "Abonnement Netflix 13,49 € le 15, à résilier",
  "Assurance auto 540 € par an",
  "J'ai mis 50 € de côté pour le fonds d'urgence",
  "Je coche 2 cases du défi",
];

type SpeechRec = { lang: string; interimResults: boolean; continuous: boolean; start: () => void; stop: () => void; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; onerror: () => void };

export default function QuickEntrySheet({ open, onClose, onSubmit, onUndo, dictation = true }: { open: boolean; onClose: () => void; onSubmit: (text: string) => Promise<AgentResult>; onUndo: () => void; dictation?: boolean }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<AgentResult | null>(null);
  const [listening, setListening] = useState(false);
  const [canDictate, setCanDictate] = useState(false);
  const rec = useRef<SpeechRec | null>(null);

  useEffect(() => {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    setCanDictate(dictation && Boolean(w.SpeechRecognition || w.webkitSpeechRecognition));
  }, [dictation]);
  useEffect(() => { if (!open) { setResult(null); rec.current?.stop(); } }, [open]);

  const dictate = () => {
    const w = window as unknown as { SpeechRecognition?: new () => SpeechRec; webkitSpeechRecognition?: new () => SpeechRec };
    const Ctor = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Ctor) return;
    if (listening) { rec.current?.stop(); return; }
    const r = new Ctor();
    r.lang = "fr-FR";
    r.interimResults = true;
    r.continuous = false;
    const base = text ? `${text.trim()}, ` : "";
    r.onresult = (e) => setText(base + Array.from(e.results).map((x) => x[0].transcript).join(" "));
    r.onend = () => setListening(false);
    r.onerror = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  };

  const submit = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    try {
      setResult(await onSubmit(text.trim()));
      setText("");
    } finally { setBusy(false); }
  };

  return (
    <Sheet open={open} onClose={onClose} title="Saisie rapide">
      <p className="-mt-1 mb-3 text-[13px] text-doux">Écris ou dicte une phrase : l&apos;agent IA comprend, le moteur calcule, tous les écrans se mettent à jour.</p>
      <div className="relative">
        <textarea autoFocus value={text} onChange={(e) => setText(e.target.value)} rows={3}
          onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
          placeholder="Ex. Salaire reçu 2 500 €, essence 50 €…" aria-label="Phrase à analyser"
          className="w-full resize-none rounded-2xl border border-ligne bg-menthe/40 px-3.5 py-3 pr-12 text-[16px] text-foret outline-none focus:border-sauge focus:ring-2 focus:ring-eau/40" />
        {canDictate && (
          <button onClick={dictate} aria-label={listening ? "Arrêter la dictée" : "Dicter"}
            className={cx("absolute bottom-3 right-2.5 grid h-9 w-9 place-items-center rounded-full", listening ? "animate-pulse bg-corail text-white" : "bg-white text-sauge shadow-sm")}>
            <Icon name="mic" />
          </button>
        )}
      </div>
      <Button className="mt-2 w-full" onClick={submit} disabled={!text.trim() || busy}>
        <Icon name={busy ? "spark" : "send"} className={cx("h-4 w-4", busy && "animate-spin")} /> {busy ? "Je calcule…" : "Envoyer à l'agent"}
      </Button>

      {result && (
        <div className="pop mt-4 rounded-2xl border border-ligne bg-white p-3.5">
          <div className="mb-2 flex items-center justify-between">
            <span className="flex items-center gap-1.5 text-[13px] font-bold text-sauge-fonce"><Icon name="spark" className="h-4 w-4" /> C&apos;est fait</span>
            <Badge tone={result.source === "ia" ? "ardoise" : "doux"}>{result.source === "ia" ? "Agent IA" : "Analyse locale"}</Badge>
          </div>
          <ul className="space-y-1.5">
            {result.reply.map((l, i) => <li key={i} className="flex gap-2 text-[13px] leading-snug text-foret"><span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-eau" />{l}</li>)}
          </ul>
          {result.actions.length > 0 && <Button variant="ghost" small className="mt-2" onClick={() => { onUndo(); setResult(null); }}><Icon name="undo" className="h-4 w-4" /> Annuler</Button>}
        </div>
      )}

      {!result && (
        <div className="mt-4">
          <p className="mb-2 text-[12px] font-semibold uppercase tracking-wide text-doux">Exemples</p>
          <div className="flex flex-col gap-1.5">
            {EXAMPLES.map((ex) => (
              <button key={ex} onClick={() => setText(ex)} className="rounded-xl bg-menthe/70 px-3 py-2 text-left text-[13px] text-foret hover:bg-menthe">{ex}</button>
            ))}
          </div>
        </div>
      )}
    </Sheet>
  );
}

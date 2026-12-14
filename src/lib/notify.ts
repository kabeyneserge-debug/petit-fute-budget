/**
 * Notifications bienveillantes (PWA). Sur iOS, elles nécessitent que l'app
 * soit installée sur l'écran d'accueil (iOS 16.4+).
 */
import type { BudgetState, ISODate } from "./types";
import { computeMonth, formatEUR, monthOf } from "./finance-engine";
import { withBase } from "./base-path";

export type NotificationStatus = "unsupported" | "default" | "granted" | "denied";

export function notificationStatus(): NotificationStatus {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission as NotificationStatus;
}

export async function requestNotifications(): Promise<NotificationStatus> {
  if (notificationStatus() === "unsupported") return "unsupported";
  return (await Notification.requestPermission()) as NotificationStatus;
}

const SENT_KEY = "petit-fute-budget:notifs";

async function show(title: string, body: string, url = withBase("/")) {
  try {
    const reg = "serviceWorker" in navigator ? await navigator.serviceWorker.getRegistration() : undefined;
    if (reg) await reg.showNotification(title, { body, icon: withBase("/icons/icon-192.png"), badge: withBase("/icons/icon-192.png"), data: { url } });
    else new Notification(title, { body, icon: withBase("/icons/icon-192.png") });
  } catch { /* contexte sans notifications */ }
}

/** Envoie au plus une fois chaque rappel dû (fin de pause 7 jours, jour de paie, dernière échéance). */
export async function sendDueReminders(state: BudgetState, today: ISODate) {
  if (notificationStatus() !== "granted") return;
  let sent: string[] = [];
  try { sent = JSON.parse(localStorage.getItem(SENT_KEY) ?? "[]"); } catch { sent = []; }
  const once = async (key: string, title: string, body: string, url?: string) => {
    if (sent.includes(key)) return;
    sent.push(key);
    await show(title, body, url);
  };
  for (const w of state.wishlist.filter((x) => x.decision === "pending" && x.reviewOn <= today))
    await once(`wish:${w.id}`, "Ta pause de 7 jours est terminée", `« ${w.item} » (${formatEUR(w.price)}) : envie toujours là ? Tu décides, sans pression.`, withBase("/?view=projets&action=envie"));
  const r = computeMonth(state, monthOf(today), today);
  if (Number(today.slice(8)) === state.profile.payDay && !r.incomeRecorded)
    await once(`pay:${today}`, "Jour de paie", "Ajoute ton salaire : je m'occupe de la cascade.", withBase("/?action=saisie"));
  for (const d of r.debtLines.filter((x) => x.closesThisMonth))
    await once(`debt:${d.id}:${r.month}`, "Dernière échéance !", `« ${d.name} » se termine ce mois-ci. Bravo pour ta persévérance.`);
  try { localStorage.setItem(SENT_KEY, JSON.stringify(sent.slice(-200))); } catch { /* ignore */ }
}

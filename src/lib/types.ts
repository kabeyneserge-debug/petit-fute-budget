/**
 * Petit Futé Budget — modèle de données.
 * Tous les montants sont des ENTIERS EN CENTIMES (type `Cents`) : aucun calcul
 * en virgule flottante, donc aucune approximation (2 600,00 € = 260000).
 */

export type Cents = number;
export type ID = string;
/** Date locale au format `YYYY-MM-DD` */
export type ISODate = string;
/** Mois au format `YYYY-MM` */
export type MonthKey = string;

export const DEFAULT_ENVELOPES = ["Loisirs", "Shopping", "Maison", "Santé", "Imprévus"] as const;

export interface Profile {
  displayName: string;
  /** Mon objectif financier de l'année */
  annualGoal: string;
  /** Pourquoi c'est important pour moi */
  annualGoalWhy: string;
  /** Jour habituel de versement du salaire (1–31) */
  payDay: number;
  /** Enveloppes libres proposées pour répartir le reste à vivre */
  envelopeNames: string[];
  onboarded: boolean;
  /** Mes 4 objectifs (« Objectif 1 … Pour le … ») */
  objectives: { title: string; forDate: ISODate | null; done: boolean }[];
  /** Notes libres */
  notes: string;
  /** Premier mois du cahier (« Mois n° 1 ») */
  startMonth: MonthKey | null;
  /** Budget courses : mes astuces pour dépenser moins */
  groceryTips: string[];
}

export interface IncomeLine {
  id: ID;
  label: string; // Salaire, Prime, Autre revenu…
  amount: Cents;
}

export interface Allocations {
  envelopes: Record<string, Cents>;
  emergency: Cents;
  projects: Record<ID, Cents>;
  travel: Cents;
  /** Projet week-end (facultatif : absent des anciennes sauvegardes) */
  weekend?: Cents;
  challenge: Cents;
}

export interface MonthlyBudget {
  id: ID;
  month: MonthKey;
  incomeLines: IncomeLine[];
  /** Solde du compte au 1er du mois (pour le solde prévisionnel jour par jour) */
  openingBalance: Cents;
  allocations: Allocations;
  /** Identifiants des dépenses fixes / dettes cochées « payé » ce mois-ci */
  paidIds: ID[];
  /** Ma petite victoire du mois */
  smallVictory: string;
  /** Bilan du mois (texte libre) */
  review?: string;
}

export interface FixedExpense {
  id: ID;
  name: string;
  amount: Cents;
  dayOfMonth: number;
  isSubscription: boolean;
  /** « Garder ? » — false = abonnement repéré comme inutile, à résilier */
  keep: boolean;
  /** Abonnement : date de renouvellement */
  renewal?: ISODate | null;
}

export interface Debt {
  id: ID;
  name: string;
  initialTotal: Cents;
  monthlyPayment: Cents;
  /** Reste dû au début de `referenceMonth` */
  remainingDue: Cents;
  /** Mensualités déjà payées AVANT `referenceMonth` */
  monthsPaid: number;
  /** Durée totale en mois (null = inconnue : on se base sur le reste dû) */
  totalMonths: number | null;
  /** Mois de référence où `monthsPaid` et `remainingDue` ont été saisis */
  referenceMonth: MonthKey;
  dayOfMonth: number;
}

export interface AnnualProvision {
  id: ID;
  name: string; // Impôts, assurances, entretien auto, rentrée, santé, réparations…
  annualAmount: Cents;
  /** Mois d'échéance (1–12), facultatif, affiché dans le calendrier */
  dueMonth: number | null;
}

export interface GiftBudget {
  id: ID;
  occasion: string; // Noël, anniversaire, mariage, fête…
  person: string;
  date: ISODate | null;
  planned: Cents;
  spent: Cents;
}

export type HabitFrequency = "weekly" | "monthly";

export interface HabitObservation {
  date: ISODate;
  amount: Cents;
  source: "user" | "ia";
}

export interface RecurringHabit {
  id: ID;
  name: string; // Essence, Courses…
  amount: Cents; // montant habituel par occurrence
  frequency: HabitFrequency;
  /** Pour une habitude hebdomadaire : 0 = dimanche … 6 = samedi */
  weekday: number;
  /** Pour une habitude mensuelle */
  dayOfMonth: number;
  /** Catégorie des dépenses du journal rattachées à cette habitude */
  category: string;
  /** Mémoire IA : historique des montants retenus */
  history: HabitObservation[];
}

export interface Contribution {
  id: ID;
  date: ISODate;
  amount: Cents;
  note: string;
}

export interface SavingsProject {
  id: ID;
  name: string;
  target: Cents;
  targetDate: ISODate | null;
  why: string;
  contributions: Contribution[];
}

export interface TravelLine {
  id: ID;
  label: string; // Transport, Logement, Repas, Activités…
  planned: Cents;
  actual: Cents;
}

export type TripKind = "voyage" | "weekend";

export interface TravelProject {
  id: ID;
  /** « voyage » (par défaut) ou « weekend » : mêmes détails, durée plus courte */
  kind?: TripKind;
  destination: string;
  departureDate: ISODate | null;
  durationDays: number;
  travelers: number;
  lines: TravelLine[];
  wishes: string[];
  contributions: Contribution[];
}

export interface EmergencyFund {
  /** Objectif en mois de dépenses essentielles (3 à 6) */
  targetMonths: number;
  /** Dépenses essentielles saisies à la main (null = calcul automatique) */
  essentialsOverride: Cents | null;
  contributions: Contribution[];
}

export interface Challenge100 {
  /** Chaque case vaut X € */
  caseValue: Cents;
  checks: { n: number; date: ISODate }[];
}

export type WishDecision = "pending" | "buy" | "renounce";

export interface WishItem {
  id: ID;
  item: string;
  price: Cents;
  addedOn: ISODate;
  /** J'y repense le : J+7 */
  reviewOn: ISODate;
  decision: WishDecision;
  decidedOn: ISODate | null;
  /** Si renoncé : « emergency », « travel » ou l'id d'un projet */
  transferTo: string | null;
}

/** Dépense ponctuelle prévue pour un mois donné : facture en attente, achat prévu… */
export interface PlannedExpense {
  id: ID;
  month: MonthKey;
  label: string;
  amount: Cents;
  dayOfMonth: number;
  kind: "facture" | "achat" | "autre";
  /** Réglée : reste comptée dans le mois, cochée dans la liste */
  done: boolean;
}

export interface DailyExpense {
  id: ID;
  date: ISODate;
  description: string;
  category: string;
  amount: Cents;
}

export interface Victory {
  id: ID;
  title: string;
  date: ISODate;
  done: boolean;
}

export interface BudgetState {
  version: 1;
  profile: Profile;
  months: MonthlyBudget[];
  fixedExpenses: FixedExpense[];
  debts: Debt[];
  annualProvisions: AnnualProvision[];
  giftBudgets: GiftBudget[];
  habits: RecurringHabit[];
  savingsProjects: SavingsProject[];
  travelProjects: TravelProject[];
  emergencyFund: EmergencyFund;
  challenge: Challenge100;
  wishlist: WishItem[];
  expenses: DailyExpense[];
  victories: Victory[];
  plannedExpenses: PlannedExpense[];
}

/** Collections (tableaux) synchronisées ligne à ligne avec Supabase */
export const COLLECTION_TABLES = {
  months: "monthly_budgets",
  fixedExpenses: "fixed_expenses",
  debts: "debts",
  annualProvisions: "annual_provisions",
  giftBudgets: "gift_budgets",
  habits: "recurring_habits",
  savingsProjects: "savings_projects",
  travelProjects: "travel_projects",
  wishlist: "wishlist_7days",
  expenses: "daily_expenses",
  victories: "victories",
  plannedExpenses: "planned_expenses",
} as const;

export type CollectionKey = keyof typeof COLLECTION_TABLES;

/** Objets uniques par utilisateur */
export const SINGLETON_TABLES = {
  profile: "profiles",
  emergencyFund: "emergency_fund",
  challenge: "challenge_100",
} as const;

export type SingletonKey = keyof typeof SINGLETON_TABLES;

/** Projets d'épargne : autant qu'on veut (limite haute de sécurité seulement) */
export const MAX_SAVINGS_PROJECTS = 50;

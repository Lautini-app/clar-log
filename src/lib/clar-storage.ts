import { useCallback, useEffect, useState } from "react";

import { supabase } from "@/integrations/supabase/client";
import {
  loadFromSupabase,
  migrateLocalToSupabase,
  upsertLogToSupabase,
  upsertSettingsToSupabase,
} from "./clar-sync";

export type ProfileType = "self" | "teen_self" | "child_self" | "child_parent" | "child_both";
// self = Erwachsen ab 18, Fachbegriffe
// teen_self = Jugendliche 12-17, vereinfachte Sprache (CHILD_LABELS), volles Katalog
// child_parent = Kind unter 12, Eltern führen, reduzierter Katalog
export type GenderType = "male" | "female" | "diverse";
export type AgeGroup = "child" | "youth" | "adult";
export type LifeContext =
  | "kindergarten" | "primary" | "secondary" | "gymnasium" | "special_ed" | "home"
  | "pupil" | "apprentice" | "student" | "employed" | "training" | "unemployed" | "unable_to_work" | "retired";
export type TimeSlot = "morning" | "midday" | "evening";
export type MedicationType = "stimulant" | "antidepressant" | "other";
export type MedType = "retard" | "instant" | "antidepressant";
export type ModuleKey = "cycleTracking" | "bodyFocus";
export type Language = "de" | "en";
export type SlotStatus = "pending" | "in_progress" | "done";
export type AnswerKind = "scale" | "boolean" | "multiselect" | "time" | "emotions" | "number" | "text" | "energy";
export type WellbeingCategory =
  | "sleep"
  | "mood"
  | "rebound"
  | "concentration"
  | "appetite"
  | "body"
  | "social"
  | "school"
  | "cycle"
  | "custom"
  | "reflection";

export type IntakeTime = {
  slot?: TimeSlot;
  time?: string;
};

export type Medication = {
  id: string;
  name: string;
  mg: number;
  intakeSlot: TimeSlot;
  intakeTimes?: IntakeTime[];
  type: MedicationType;
  duration?: "short" | "long";
  customName?: string;
  remindPush?: boolean;
  remindCalendar?: boolean;
};

export type Dose = {
  id: string;
  name: string;
  mg: number;
  time: string;
  type?: MedType;
  medId?: string;
};
export type EffectPoint = { h: number; y: number };
export type MoodEntry = { id: string; time: string; mood: string };
export type ActivityEntry = { id: string; time: string; activity: string };
export type EffectWindow = {
  onset?: string;
  peak?: string;
  wornOff?: string;
  rebound?: boolean;
  points?: EffectPoint[];
};

export type WellbeingItem = {
  id: string;
  category: WellbeingCategory;
  label: string;
  kind: AnswerKind;
  module?: ModuleKey;
  options?: string[];
  slots?: TimeSlot[];
};

export type QuestionGroup = {
  id: string;
  title: string;
  slots: TimeSlot[];
  items: string[];
  condition?: {
    itemId: string;
    value: boolean | string;
  };
  variant?: "school" | "general";
  childExclude?: boolean;
};

export // QUESTION_GROUPS defines the wizard flow (updated order)
const QUESTION_GROUPS: QuestionGroup[] = [
  {
    id: "medication_morning",
    title: "Medikament",
    slots: ["morning"],
    items: [],
  },
  {
    id: "sleep",
    title: "Schlaf",
    slots: ["morning"],
    items: ["sleep_latency", "sleep_through", "sleep_recovery", "sleep_duration"],
  },
  {
    id: "cognition_morning",
    title: "Konzentration & Kognition",
    slots: ["morning"],
    items: ["focus", "distractibility", "impulsivity", "thought_racing"],
    childExclude: true,
  },
  {
    id: "breakfast",
    title: "Frühstück",
    slots: ["morning"],
    items: ["breakfast_eaten", "meal_hunger", "meal_appetite", "meal_amount", "meal_note"],
  },
  {
    id: "meal_midday",
    title: "Mittagessen",
    slots: ["midday"],
    items: ["meal_eaten", "meal_hunger", "meal_appetite", "meal_amount", "meal_note"],
  },
  {
    id: "school_check",
    title: "Schule / Arbeit heute?",
    slots: ["midday"],
    items: ["school_work_today"],
  },
  {
    id: "energy",
    title: "Energie",
    slots: ["morning", "midday", "evening"],
    items: ["energy_level"],
  },
  {
    id: "emotions",
    title: "Gefühle",
    slots: ["morning", "midday", "evening"],
    items: ["emotions"],
  },
  {
    id: "mood_evening",
    title: "Stimmung & Befinden",
    slots: ["evening"],
    items: ["drive", "inner_tension", "frustration_tolerance", "emotional_outbursts", "crying_outbursts"],
  },
  {
    id: "school_evening",
    title: "Schule / Arbeit Nachmittag",
    slots: ["evening"],
    items: ["school_work_today"],
  },
  {
    id: "cognition_school",
    title: "Konzentration in Schule / Arbeit",
    slots: ["midday", "evening"],
    items: ["focus", "distractibility", "impulsivity", "school_performance", "school_social"],
    condition: { itemId: "school_work_today", value: true },
    variant: "school",
  },
  {
    id: "cognition_general",
    title: "Konzentration heute",
    slots: ["midday", "evening"],
    items: ["focus", "distractibility", "impulsivity"],
    condition: { itemId: "school_work_today", value: false },
    variant: "general",
  },
  {
    id: "focus_evening",
    title: "Fokus & Hyperfokus",
    slots: ["evening"],
    items: ["tasks_done", "hyperfocus", "hyperfocus_duration", "hyperfocus_topic", "hyperfocus_forgot", "hyperfocus_end"],
  },
  {
    id: "social",
    title: "Soziales & Stress",
    slots: ["evening"],
    items: ["stress_level", "social_interactions", "conflicts", "special_events"],
  },
  {
    id: "rebound_check",
    title: "Rebound",
    slots: ["evening"],
    items: ["rebound_today", "rebound_time", "rebound_type", "rebound_intensity"],
  },
  {
    id: "meal_evening",
    title: "Abendessen",
    slots: ["evening"],
    items: ["meal_eaten", "meal_hunger", "meal_appetite", "meal_amount", "meal_note"],
  },
  {
    id: "cycle",
    title: "Zyklus",
    slots: ["evening"],
    items: ["cycle_phase", "cycle_mood", "pms_symptoms"],
  },
  {
    id: "reflection",
    title: "Reflexion",
    slots: ["evening"],
    items: ["reflection_what_worked", "reflection_strategies"],
  },
  {
    id: "body",
    title: "Körper & Nebenwirkungen",
    slots: ["morning", "midday", "evening"],
    items: ["heart_racing", "chest_tightness", "headache", "stomachache", "dry_mouth", "tics", "tics_note", "tension"],
  },
];

export type ObserverRole = "parent" | "teacher" | "other" | "child";
export type ObserverStatus = "pending" | "active";

export type Observer = {
  id: string;
  ownerId: string;
  observerUserId?: string;
  email: string;
  role: ObserverRole;
  name?: string;
  status: ObserverStatus;
  createdAt: string;
};

export type TeacherLink = {
  id: string;
  ownerId: string;
  periodId: string;
  token: string;
  name?: string;
  active: boolean;
  createdAt: string;
  expiresAt: string;
};

export type ObserverLink = {
  id: string;
  ownerId: string;
  periodId: string;
  token: string;
  name?: string;
  active: boolean;
  createdAt: string;
  expiresAt: string;
  lastUsedAt?: string;
};

export type ObserverObservation = {
  id: string;
  ownerId: string;
  periodId: string;
  date: string;
  observerUserId?: string;
  observerName?: string;
  mood?: number;
  behavior?: number;
  concentration?: number;
  note?: string;
  answers?: Record<string, unknown>;
  createdAt: string;
};

export const MAX_OBSERVERS = 4;

export type ObservationPeriod = {
  id: string;
  profile: ProfileType;
  gender?: GenderType;
  birthYear?: number;
  ageGroup?: AgeGroup;
  cycleTracking?: boolean;
  speechOutput?: boolean;
  doctorEmail?: string;
  lifeContext?: LifeContext;
  lifeContexts?: LifeContext[];
  modules: Record<ModuleKey, boolean>;
  name: string;
  initialen?: string;
  startDate: string;
  endDate: string;
  timeSlots: Record<TimeSlot, string>;
  medications: Medication[];
  selectedWellbeingIds: string[];
  wellbeingSlots: Record<string, TimeSlot[]>;
  active?: boolean;
  createdAt: number;
  updatedAt: number;
};

export type WellbeingAnswer = {
  itemId: string;
  slot: TimeSlot;
  value?: number | boolean | string | string[];
  time?: string;
};

export type DailySlotLog = {
  status: SlotStatus;
  medicationTaken?: boolean;
  medicationTime?: string;
  medsTaken?: Record<string, boolean>;
  medsDose?: Record<string, number>;
  answers: Record<string, WellbeingAnswer>;
  note?: string;
};

export type DayLog = {
  date: string;
  periodId?: string;
  slots: Record<TimeSlot, DailySlotLog>;
  doses?: Dose[];
  effect?: EffectWindow;
  moods?: string[];
  moodEntries?: MoodEntry[];
  activityEntries?: ActivityEntry[];
  sideEffects?: string[];
  updatedAt: number;
};

export type Settings = {
  activePeriodId?: string;
  periods: ObservationPeriod[];
  customWellbeingItems: WellbeingItem[];
  language: Language;
  /** Schlüssel für das Kalender-Abo der eigenen Erinnerungszeiten (api/calendar/eintrag). */
  kalenderToken?: string;
};

export type Store = {
  logs: Record<string, DayLog>;
  settings: Settings;
};

export const TIME_SLOTS: TimeSlot[] = ["morning", "midday", "evening"];

export const SLOT_LABELS: Record<TimeSlot, string> = {
  morning: "Morgen",
  midday: "Mittag",
  evening: "Abend",
};

export const PROFILE_LABELS: Record<string, string> = {
  self: "Ich selbst",
  teen_self: "Jugendliche/r",
  child_self: "Kind (selbst)",
  child_parent: "Kind (Eltern)",
  child_both: "Kind (beide)",
};

export const MEDICATION_TYPE_LABELS: Record<MedicationType, string> = {
  stimulant: "Stimulanz",
  antidepressant: "Antidepressivum",
  other: "Anderes",
};

export const WELLBEING_CATALOG: WellbeingItem[] = [
  { id: "sleep_latency", category: "sleep", label: "Einschlafdauer (Minuten)", kind: "number", slots: ["morning"] },
  { id: "sleep_through", category: "sleep", label: "Durchgeschlafen", kind: "boolean", slots: ["morning"] },
  { id: "sleep_recovery", category: "sleep", label: "Erholungsgrad", kind: "scale", slots: ["morning"] },
  { id: "sleep_duration", category: "sleep", label: "Schlafdauer (Stunden)", kind: "number", slots: ["morning"] },

  {
    id: "emotions",
    category: "mood",
    label: "Gefühle im Moment",
    kind: "emotions",
    options: [
      "Verzweifelt", "Traurig", "Melancholisch", "Ängstlich", "Wütend", "Stumpf/Taub",
      "Neutral", "Ausgeglichen",
      "Freudig", "Zuversichtlich", "Aufgeregt", "Euphorisch"
    ],
  },

  { id: "drive", category: "mood", label: "Antrieb / Motivation", kind: "scale" },
  { id: "inner_tension", category: "mood", label: "Innere Unruhe / Anspannung", kind: "scale" },
  { id: "frustration_tolerance", category: "mood", label: "Frustrationstoleranz", kind: "scale" },
  { id: "emotional_outbursts", category: "mood", label: "Emotionale Überreaktionen (RSD)", kind: "boolean" },
  { id: "crying_outbursts", category: "mood", label: "Weinen / Gefühlsausbrüche", kind: "boolean", slots: ["evening"] },

  { id: "focus", category: "concentration", label: "Konzentration / Fokus", kind: "scale" },
  { id: "distractibility", category: "concentration", label: "Ablenkbarkeit", kind: "scale" },
  { id: "impulsivity", category: "concentration", label: "Impulsivität", kind: "scale" },
  { id: "thought_racing", category: "concentration", label: "Gedankenrasen", kind: "scale" },
  { id: "hyperfocus", category: "concentration", label: "Hyperfokus heute", kind: "boolean", slots: ["evening"] },
  { id: "tasks_done", category: "concentration", label: "Aufgaben fertiggestellt", kind: "scale", slots: ["evening"] },
  // Folgefragen, nur sichtbar wenn hyperfocus = Ja
  { id: "hyperfocus_duration", category: "concentration", label: "Wie lange dauerte der Hyperfokus?", kind: "scale", slots: ["evening"] },
  {
    id: "hyperfocus_topic",
    category: "concentration",
    label: "Womit beschäftigt?",
    kind: "multiselect",
    slots: ["evening"],
    options: ["Gamen", "Handy / Social Media", "Video / Serien", "Lesen", "Basteln / Hobby", "Schule / Arbeit", "Anderes"],
  },
  {
    id: "hyperfocus_forgot",
    category: "concentration",
    label: "Dabei vergessen?",
    kind: "multiselect",
    slots: ["evening"],
    options: ["Essen", "Trinken", "Pause / WC", "Termin / Aufgabe", "Nichts"],
  },
  {
    id: "hyperfocus_end",
    category: "concentration",
    label: "Wie endete er?",
    kind: "multiselect",
    slots: ["evening"],
    options: ["Selbst aufgehört", "Von aussen unterbrochen", "Aus Erschöpfung"],
  },

  { id: "rebound_today", category: "rebound", label: "Hattest du heute einen Rebound?", kind: "boolean" },
  { id: "rebound_time", category: "rebound", label: "Rebound-Zeitpunkt", kind: "time", slots: ["evening"] },
  {
    id: "rebound_type",
    category: "rebound",
    label: "Rebound-Art",
    kind: "multiselect",
    options: ["Stimmungseinbruch", "Reizbarkeit", "Erschöpfung", "Hunger", "Kopfschmerzen", "Weinen"],
  },
  { id: "rebound_intensity", category: "rebound", label: "Rebound-Intensität", kind: "scale", slots: ["evening"] },
  { id: "rebound_duration", category: "rebound", label: "Rebound-Dauer", kind: "scale", slots: ["evening"] },

  { id: "breakfast", category: "appetite", label: "Gefrühstückt?", kind: "boolean", slots: ["morning"] },
  { id: "hunger", category: "appetite", label: "Hungergefühl", kind: "scale" },
  { id: "appetite", category: "appetite", label: "Appetit (Lust auf Essen)", kind: "scale" },
  { id: "breakfast_eaten", category: "appetite", label: "Gefrühstückt?", kind: "boolean" },
  { id: "meal_eaten", category: "appetite", label: "Gegessen?", kind: "boolean" },
  { id: "meal_hunger", category: "appetite", label: "Hunger", kind: "scale" },
  { id: "meal_appetite", category: "appetite", label: "Appetit", kind: "scale" },
  { id: "meal_amount", category: "appetite", label: "Menge gegessen", kind: "scale" },
  { id: "meal_note", category: "appetite", label: "Kommentar zur Mahlzeit", kind: "text" },
  { id: "energy_level", category: "mood", label: "Energie", kind: "energy" },
  { id: "emotions", category: "mood", label: "Gefühle im Moment", kind: "emotions" },
  { id: "reflection_what_worked", category: "reflection", label: "Was hat heute geklappt?", kind: "text" },
  { id: "reflection_strategies", category: "reflection", label: "Welche Strategien haben geholfen?", kind: "text" },
  { id: "ate", category: "appetite", label: "Gegessen", kind: "boolean" },
  { id: "meals_today", category: "appetite", label: "Mahlzeiten heute", kind: "scale", slots: ["evening"] },

  { id: "headache", category: "body", label: "Kopfschmerzen", kind: "boolean" },
  { id: "stomachache", category: "body", label: "Bauchschmerzen", kind: "boolean" },
  { id: "heart_racing", category: "body", label: "Herzrasen", kind: "boolean" },
  { id: "chest_tightness", category: "body", label: "Engegefühl in der Brust", kind: "boolean" },
  { id: "dry_mouth", category: "body", label: "Mundtrockenheit", kind: "boolean" },
  { id: "tics", category: "body", label: "Tics", kind: "boolean" },
  { id: "tension", category: "body", label: "Verspannungen", kind: "boolean" },
  { id: "tics_note", category: "body", label: "Tics → welche / wie oft?", kind: "text" },

  { id: "stress_level", category: "social", label: "Stresslevel", kind: "scale" },
  { id: "social_interactions", category: "social", label: "Soziale Interaktionen", kind: "scale" },
  { id: "conflicts", category: "social", label: "Konflikte heute", kind: "boolean" },
  { id: "special_events", category: "social", label: "Besondere Ereignisse", kind: "scale" },

  { id: "school_work_today", category: "school", label: "Schule / Arbeit heute", kind: "boolean", slots: ["midday"] },
  { id: "school_performance", category: "school", label: "Leistung in Schule / Arbeit", kind: "scale", slots: ["evening"] },
  { id: "school_social", category: "school", label: "Soziales in Schule / Arbeit", kind: "scale", slots: ["evening"] },
  { id: "school_conflicts", category: "school", label: "Konflikte in Schule / Arbeit", kind: "boolean", slots: ["evening"] },

  {
    id: "cycle_phase",
    category: "cycle",
    label: "Zyklusphase",
    kind: "multiselect",
    options: ["Menstruation", "Follikelphase", "Eisprung", "Lutealphase"],
    module: "cycleTracking",
  },
  {
    id: "cycle_mood",
    category: "cycle",
    label: "Hormoneller Einfluss auf Stimmung",
    kind: "scale",
    module: "cycleTracking",
  },
  {
    id: "pms_symptoms",
    category: "cycle",
    label: "PMS-Symptome",
    kind: "boolean",
    module: "cycleTracking",
  },
];
const KEY = "clar.tracker.v1";

function id(_prefix?: string) {
  return crypto.randomUUID();
}

export function todayKey(d = new Date()) {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function addDays(date: Date, days: number) {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
}

export function createMedication(
  patch: Partial<Medication> = {},
): Medication {
  return {
    id: patch.id ?? id("med"),
    name: patch.name ?? "Medikament",
    mg: patch.mg ?? 10,
    intakeSlot: patch.intakeSlot ?? "morning",
    type: patch.type ?? "stimulant",
  };
}

export function availableWellbeingItems(settings: Settings): WellbeingItem[] {
  return [...WELLBEING_CATALOG, ...settings.customWellbeingItems];
}

export function createPeriod(patch: Partial<ObservationPeriod> = {}): ObservationPeriod {
  const now = Date.now();
  const start = patch.startDate ?? todayKey();
  const end = patch.endDate ?? todayKey(addDays(new Date(), 13));
  const modules = {
    cycleTracking: patch.modules?.cycleTracking ?? false,
    bodyFocus: patch.modules?.bodyFocus ?? true,
  };
  const selectedWellbeingIds =
    patch.selectedWellbeingIds ??
    WELLBEING_CATALOG.filter((item) => !item.module || modules[item.module]).map((item) => item.id);
  const wellbeingSlots = Object.fromEntries(
    selectedWellbeingIds.map((itemId) => {
      const catalogItem = WELLBEING_CATALOG.find((i) => i.id === itemId);
      const defaultSlots = catalogItem?.slots ?? TIME_SLOTS;
      return [itemId, patch.wellbeingSlots?.[itemId] ?? defaultSlots];
    }),
  );

  return {
    id: patch.id ?? id("period"),
    profile: patch.profile ?? "self",
    gender: patch.gender ?? undefined,
    birthYear: patch.birthYear ?? undefined,
    ageGroup: patch.ageGroup ?? undefined,
    cycleTracking: patch.cycleTracking ?? false,
    speechOutput: patch.speechOutput ?? false,
    doctorEmail: patch.doctorEmail ?? undefined,
    lifeContext: patch.lifeContext ?? undefined,
    lifeContexts: patch.lifeContexts ?? [],
    modules,
    name: patch.name ?? "Beobachtungsperiode",
    startDate: start,
    endDate: end,
    timeSlots: patch.timeSlots ?? {
      morning: "07:30",
      midday: "12:30",
      evening: "19:30",
    },
    medications: patch.medications ?? [
      createMedication({ id: "med-default", name: "Medikament", mg: 10, intakeSlot: "morning" }),
    ],
    selectedWellbeingIds,
    wellbeingSlots,
    createdAt: patch.createdAt ?? now,
    updatedAt: now,
  };
}

export const defaultSettings: Settings = {
  activePeriodId: undefined,
  periods: [],
  customWellbeingItems: [],
  language: "de",
};

export function getActivePeriod(settings: Settings): ObservationPeriod | undefined {
  if (!settings.activePeriodId) return undefined;
  return settings.periods.find((p) => p.id === settings.activePeriodId);
}

function emptySlot(status: SlotStatus = "pending"): DailySlotLog {
  return { status, answers: {} };
}

export function emptyLog(date: string, periodId?: string): DayLog {
  return {
    date,
    periodId,
    slots: {
      morning: emptySlot(),
      midday: emptySlot(),
      evening: emptySlot(),
    },
    updatedAt: Date.now(),
  };
}

function normalizeSlot(slot?: Partial<DailySlotLog>): DailySlotLog {
  return {
    status: slot?.status ?? "pending",
    medicationTaken: slot?.medicationTaken,
    medicationTime: slot?.medicationTime,
    // medsTaken/medsDose: welches Medikament in diesem Zeitfenster genommen
    // wurde und in welcher Dosis. Fehlten hier, wurden sie beim Speichern
    // verworfen – die Einnahme erschien nie im Verlauf und im Arzt-Dossier.
    medsTaken: slot?.medsTaken,
    medsDose: slot?.medsDose,
    answers: slot?.answers ?? {},
    note: slot?.note,
  };
}

function normalizeLog(date: string, log: Partial<DayLog> | undefined, periodId?: string): DayLog {
  return {
    ...emptyLog(date, periodId),
    ...log,
    date,
    periodId: log?.periodId ?? periodId,
    slots: {
      morning: normalizeSlot(log?.slots?.morning),
      midday: normalizeSlot(log?.slots?.midday),
      evening: normalizeSlot(log?.slots?.evening),
    },
    updatedAt: log?.updatedAt ?? Date.now(),
  };
}

type LegacyMedication = {
  id?: string;
  name?: string;
  mg?: number;
  type?: "retard" | "instant" | "antidepressant" | MedicationType;
};

type LegacySettings = Partial<Settings> & {
  morningTime?: string;
  eveningTime?: string;
  weeklyFocus?: string;
  medications?: LegacyMedication[];
  defaultMedName?: string;
  defaultMedMg?: number;
};

function mapLegacyMedication(med: LegacyMedication, index: number): Medication {
  const type: MedicationType =
    med.type === "antidepressant"
      ? "antidepressant"
      : med.type === "other"
        ? "other"
        : "stimulant";
  return createMedication({
    id: med.id ?? `med-legacy-${index}`,
    name: med.name ?? "Medikament",
    mg: med.mg ?? 10,
    type,
    intakeSlot: index === 1 ? "midday" : "morning",
  });
}

export function normalizeSettings(incoming?: LegacySettings): Settings {
  if (incoming?.periods && incoming.periods.length > 0) {
    const periods = incoming.periods.map((period) => createPeriod(period));
    return {
      activePeriodId: incoming.activePeriodId,
      periods,
      customWellbeingItems: incoming.customWellbeingItems ?? [],
      language: incoming.language ?? "de",
      ...(incoming.kalenderToken ? { kalenderToken: incoming.kalenderToken } : {}),
    };
  }

  const legacyMeds =
    incoming?.medications?.map(mapLegacyMedication) ??
    (incoming?.defaultMedName
      ? [
          createMedication({
            id: "med-legacy",
            name: incoming.defaultMedName,
            mg: incoming.defaultMedMg ?? 10,
          }),
        ]
      : undefined);

  return {
    ...defaultSettings,
    customWellbeingItems: incoming?.customWellbeingItems ?? [],
    language: incoming?.language ?? "de",
    ...(incoming?.kalenderToken ? { kalenderToken: incoming.kalenderToken } : {}),
    periods: legacyMeds
      ? [
          createPeriod({
            timeSlots: {
              morning: incoming?.morningTime ?? "07:30",
              midday: "12:30",
              evening: incoming?.eveningTime ?? "19:30",
            },
            medications: legacyMeds,
          }),
        ]
      : [],
  };
}

function normalizeStore(raw: Partial<Store> | undefined): Store {
  const settings = normalizeSettings(raw?.settings as LegacySettings | undefined);
  const activePeriod = getActivePeriod(settings);
  const logs: Record<string, DayLog> = {};
  for (const [date, log] of Object.entries(raw?.logs ?? {})) {
    logs[date] = normalizeLog(date, log as Partial<DayLog>, activePeriod?.id);
  }
  return { logs, settings };
}

export function loadStoreSnapshot(): Store {
  return load();
}

function load(): Store {
  if (typeof window === "undefined") return { logs: {}, settings: defaultSettings };
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { logs: {}, settings: defaultSettings };
    return normalizeStore(JSON.parse(raw) as Partial<Store>);
  } catch {
    return { logs: {}, settings: defaultSettings };
  }
}

function save(s: Store) {
  if (typeof window === "undefined") return;
  localStorage.setItem(KEY, JSON.stringify(s));
}

export function useStore() {
  const [store, setStoreState] = useState<Store>({ logs: {}, settings: defaultSettings });
  const [hydrated, setHydrated] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  // authChecked becomes true once the initial session check completes (via INITIAL_SESSION event).
  // Guards against premature /auth redirects before supabase has read the cached session.
  const [authChecked, setAuthChecked] = useState(false);

  const setStore = useCallback((next: Store) => {
    const normalized = normalizeStore(next);
    save(normalized);
    setStoreState(normalized);
  }, []);

  useEffect(() => {
    const local = load();
    setStoreState(local);
    setHydrated(true);

    let active = true;
    let remoteHydrated = false;

    async function hydrateFromRemote(uid: string, localStore: Store) {
      if (remoteHydrated) return;
      remoteHydrated = true;
      try {
        await migrateLocalToSupabase(uid, localStore);
        const remote = await loadFromSupabase(uid);
        if (!active) return;
        setStoreState((prev) => {
          const remoteSettings = remote.settings ?? prev.settings;
          const mergedSettings: typeof remoteSettings = remote.settings
            ? { ...remoteSettings, activePeriodId: (remote.settings as Settings).activePeriodId ?? undefined }
            : prev.settings;
          const merged = normalizeStore({
            logs: { ...prev.logs, ...remote.logs },
            settings: mergedSettings,
          });
          save(merged);
          return merged;
        });
      } catch (err) {
        console.warn("[clar-storage] remote hydrate failed:", err);
      }
    }

    // Read the persisted session from localStorage immediately so userId and
    // authChecked are set on the first render — without waiting for the async
    // INITIAL_SESSION event from onAuthStateChange.
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!active) return;
      const uid = session?.user?.id ?? null;
      setUserId(uid);
      setAuthChecked(true);
      if (uid) void hydrateFromRemote(uid, load());
    });

    const { data: sub } = supabase.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      const uid = session?.user?.id ?? null;
      setUserId(uid);
      // authChecked is already set by getSession() above; set it here too as a
      // fallback in case getSession() resolves after INITIAL_SESSION fires.
      if (event === "INITIAL_SESSION") {
        setAuthChecked(true);
        if (uid) void hydrateFromRemote(uid, load());
      } else if (event === "SIGNED_IN" && uid) {
        void hydrateFromRemote(uid, load());
      }
    });

    return () => {
      active = false;
      sub.subscription.unsubscribe();
    };
  }, []);

  const update = useCallback((updater: (s: Store) => Store) => {
    setStoreState((prev) => {
      const next = normalizeStore(updater(prev));
      save(next);
      return next;
    });
  }, []);

  const upsertLog = useCallback(
    (date: string, patch: Partial<DayLog>) => {
      update((s) => {
        const activePeriod = getActivePeriod(s.settings);
        const existing = s.logs[date] ?? emptyLog(date, activePeriod?.id);
        const merged = normalizeLog(
          date,
          { ...existing, ...patch, date, updatedAt: Date.now() },
          activePeriod?.id,
        );
        if (userId) void upsertLogToSupabase(userId, merged);
        return { ...s, logs: { ...s.logs, [date]: merged } };
      });
    },
    [update, userId],
  );

  const updateSettings = useCallback(
    (patch: Partial<Settings>) => {
      update((s) => {
        const nextSettings = normalizeSettings({ ...s.settings, ...patch });
        const next = { ...s, settings: nextSettings };
        if (userId) void upsertSettingsToSupabase(userId, next.settings);
        return next;
      });
    },
    [update, userId],
  );

  return { store, hydrated, userId, authChecked, upsertLog, updateSettings, setStore };
}

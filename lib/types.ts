export type SessionStatus = "in_progress" | "completed" | string;

export type WorkoutSession = {
  id: string;
  session_date: string;
  session_type: string;
  status: SessionStatus;
  notes: string | null;
  created_at: string;
  updated_at: string | null;
};

export type WorkoutSet = {
  id: string;
  session_id: string;
  exercise_name: string;
  set_number: number;
  reps: number | null;
  weight_lb: number | null;
  tempo: string | null;
  notes: string | null;
  created_at: string;
};

export type SetDraft = {
  exercise_name: string;
  set_number: number;
  reps: number;
  weight_lb: number | null;
  notes: string | null;
  tempo: string | null;
};

export type FoodLog = {
  id: string;
  logged_at: string;
  meal: string | null;
  description: string | null;
  protein_g: number | null;
  calories: number | null;
  carbs_g: number | null;
  fat_g: number | null;
  notes: string | null;
};

export type NutritionTargets = {
  calories: number;
  protein_g: number;
  carbs_g: number | null;
  fat_g: number | null;
};

export type BodyMetric = {
  id: string;
  measured_at: string;
  weight_lb: number | null;
  waist_in: number | null;
  notes: string | null;
};

export type SupplementProtocol = {
  id: string;
  compound: string;
  dose_amount: number | null;
  dose_unit: string | null;
  frequency: string | null;
  active: boolean;
  notes: string | null;
  start_date: string | null;
  end_date: string | null;
};

export type SupplementDose = {
  id: string;
  protocol_id: string | null;
  compound: string;
  taken_at: string;
  dose_amount: number | null;
  dose_unit: string | null;
  notes: string | null;
};

export type Exercise = {
  name: string;
  targetSets: number;
  targetReps: string;
  defaultWeightLb: number | null;
  weightHint: string;
  notes?: string;
  bodyweight?: boolean;
};

export type DayKey = "A" | "B" | "C" | "catch-up";

export type SwapGroup = {
  label: string;
  names: string[];
};

export type LastHint = {
  sessionId: string;
  sessionDate: string;
  sets: WorkoutSet[];
  summary: string;
  weightHistory: number[];
  matchedName: string;
};

export type SmartDefault = {
  kind: "session" | "progression" | "history" | "template";
  weightLb: number | null;
  reps: number;
  label: string;
};

export type MacroTotals = {
  calories: number;
  protein: number;
  carbs: number;
  fat: number;
  entries: number;
};

export const LINK_DOWN =
  "Supabase link is down. Add the project URL and anon key before this can write.";

export class LinkDownError extends Error {
  constructor() {
    super(LINK_DOWN);
    this.name = "LinkDownError";
  }
}

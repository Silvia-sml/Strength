export type Exercise = { id: string; title: string; gif: Blob; archived: boolean };
export type PlanItem = { exerciseId: string; sets: number; reps: number };
export type Template = { id: string; title: string; items: PlanItem[] };
export type SetEntry = { id: string; reps: number | null; kg: number | null; done: boolean };
export type Movement = { id: string; exerciseId: string; title: string; targetReps: number | null; sets: SetEntry[] };
export type Session = { id: string; title: string; startedAt: number; finishedAt: number | null; restUntil: number | null; items: Movement[] };
export type Bodyweight = { date: string; kg: number };
export const MAX_GIF_BYTES = 10 * 1024 * 1024;
export const newSet = (): SetEntry => ({ id: crypto.randomUUID(), reps: null, kg: null, done: false });
export const isCount = (value: unknown, limit: number): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 1 && value <= limit;
export const isKg = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 2000;
export const remainingSeconds = (until: number | null, now: number) => until === null ? 0 : Math.max(0, Math.ceil((until - now) / 1000));
export const calendarDate = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
export function makeMovement(exercise: Pick<Exercise, 'id' | 'title'>, sets = 1, targetReps: number | null = null): Movement {
  return { id: crypto.randomUUID(), exerciseId: exercise.id, title: exercise.title, targetReps, sets: Array.from({ length: sets }, newSet) };
}
export async function validGif(blob: Blob) {
  if (blob.size < 14 || blob.size > MAX_GIF_BYTES) return false;
  const signature = await blob.slice(0, 6).text();
  return signature === 'GIF87a' || signature === 'GIF89a';
}

import { z } from 'zod';
import { ACTIVE_ID, db } from './db';
import { calendarDate, MAX_GIF_BYTES, validGif, type Exercise } from './model';

const id = z.string().min(1).max(100);
const title = z.string().trim().min(1).max(100);
const timestamp = z.number().int().min(0).max(8.64e15);
const kg = z.number().finite().min(0).max(2000);
const reps = z.number().int().min(1).max(999);
const distinct = (keys: string[]) => new Set(keys).size === keys.length;
const set = z.object({ id, reps: reps.nullable(), kg: kg.nullable(), done: z.boolean() }).refine(s => !s.done || s.reps !== null);
const movement = z.object({ id, exerciseId: id, title, targetReps: reps.nullable(), sets: z.array(set) }).refine(m => distinct(m.sets.map(s => s.id)));
const session = z.object({ id, title, startedAt: timestamp, finishedAt: timestamp.nullable(), restUntil: timestamp.nullable(), items: z.array(movement) })
  .refine(s => (s.id === ACTIVE_ID ? s.finishedAt === null : s.finishedAt !== null && s.finishedAt >= s.startedAt) && distinct(s.items.map(m => m.id)));
const schema = z.object({
  app: z.literal('Strength'), version: z.literal(1),
  exercises: z.array(z.object({ id, title, archived: z.boolean(), gif64: z.string().max(4 * Math.ceil(MAX_GIF_BYTES / 3)) })),
  templates: z.array(z.object({ id, title, items: z.array(z.object({ exerciseId: id, sets: z.number().int().min(1).max(20), reps })).min(1) })),
  sessions: z.array(session),
  weights: z.array(z.object({ date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/), kg: kg.refine(n => n > 0) })),
});
async function encode(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const chunks: string[] = [];
  for (let i = 0; i < bytes.length; i += 8192) chunks.push(String.fromCharCode(...bytes.subarray(i, i+8192)));
  return btoa(chunks.join(''));
}
export async function exportBackup() {
  const data = await db.transaction('r', [db.exercises, db.templates, db.sessions, db.bodyweight], async () => ({
    exercises: await db.exercises.toArray(), templates: await db.templates.toArray(), sessions: await db.sessions.toArray(), weights: await db.bodyweight.toArray(),
  }));
  const exercises = [];
  for (const { gif, ...exercise } of data.exercises) exercises.push({ ...exercise, gif64: await encode(gif) });
  const url = URL.createObjectURL(new Blob([JSON.stringify({ ...data, exercises, app: 'Strength', version: 1 })], { type: 'application/json' }));
  const link = document.createElement('a'); link.href = url; link.download = `strength-${calendarDate()}.json`;
  document.body.append(link); link.click(); link.remove(); setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
export async function restoreBackup(file: File) {
  let json: unknown;
  try { json = JSON.parse(await file.text()); } catch { throw new Error('This file is not valid JSON.'); }
  const parsed = schema.safeParse(json);
  if (!parsed.success) throw new Error('This is not a valid Strength version 1 backup.');
  const { exercises: encoded, templates, sessions, weights } = parsed.data;
  const ids = new Set(encoded.map(ex => ex.id));
  if (ids.size !== encoded.length || !distinct(templates.map(t => t.id)) || !distinct(sessions.map(s => s.id)) || !distinct(weights.map(w => w.date)) ||
      templates.some(t => t.items.some(i => !ids.has(i.exerciseId))) || sessions.some(s => s.items.some(i => !ids.has(i.exerciseId)))) {
    throw new Error('The backup contains duplicate records or missing exercise references.');
  }
  const exercises: Exercise[] = [];
  for (const { gif64, ...exercise } of encoded) {
    let gif: Blob;
    try { gif = new Blob([Uint8Array.from(atob(gif64), s => s.charCodeAt(0))], { type: 'image/gif' }); }
    catch { throw new Error('A demonstration GIF is unreadable.'); }
    if (!(await validGif(gif))) throw new Error('A demonstration GIF is invalid or exceeds 10 MB.');
    exercises.push({ ...exercise, gif });
  }
  await db.transaction('rw', [db.exercises, db.templates, db.sessions, db.bodyweight], async () => {
    await db.exercises.clear(); await db.templates.clear(); await db.sessions.clear(); await db.bodyweight.clear();
    await db.exercises.bulkAdd(exercises); await db.templates.bulkAdd(templates); await db.sessions.bulkAdd(sessions); await db.bodyweight.bulkAdd(weights);
  });
}

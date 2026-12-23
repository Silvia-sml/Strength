import Dexie, { type Table } from 'dexie';
import { makeMovement, type Bodyweight, type Exercise, type Session, type Template } from './model';

class StrengthDB extends Dexie {
  exercises!: Table<Exercise, string>;
  templates!: Table<Template, string>;
  sessions!: Table<Session, string>;
  bodyweight!: Table<Bodyweight, string>;
  constructor() {
    super('strength-local-v1');
    this.version(1).stores({ exercises: 'id, title', templates: 'id, title', sessions: 'id, startedAt', bodyweight: 'date' });
  }
}
export const db = new StrengthDB();
export const ACTIVE_ID = 'active';
export async function startWorkout(template?: Template) {
  await db.transaction('rw', db.sessions, db.exercises, async () => {
    if (await db.sessions.get(ACTIVE_ID)) throw new Error('Resume or finish your current workout first.');
    const items = [];
    for (const item of template?.items ?? []) {
      const exercise = await db.exercises.get(item.exerciseId);
      if (!exercise || exercise.archived) throw new Error('A template exercise is archived or missing. Update the template first.');
      items.push(makeMovement(exercise, item.sets, item.reps));
    }
    await db.sessions.add({ id: ACTIVE_ID, title: template?.title ?? 'Workout', startedAt: Date.now(), finishedAt: null, restUntil: null, items });
  });
}
export async function editWorkout(edit: (session: Session) => void) {
  await db.transaction('rw', db.sessions, async () => {
    const session = await db.sessions.get(ACTIVE_ID);
    if (!session) throw new Error('There is no active workout.');
    edit(session);
    await db.sessions.put(session);
  });
}
export async function finishWorkout() {
  await db.transaction('rw', db.sessions, async () => {
    const session = await db.sessions.get(ACTIVE_ID);
    if (!session) throw new Error('There is no active workout.');
    if (!session.items.some(item => item.sets.some(set => set.done))) throw new Error('Complete at least one set before saving.');
    await db.sessions.add({ ...session, id: crypto.randomUUID(), finishedAt: Date.now(), restUntil: null });
    await db.sessions.delete(ACTIVE_ID);
  });
}

import { useEffect, useState, type FormEvent } from 'react';
import { liveQuery } from 'dexie';
import { ACTIVE_ID, db, editWorkout, finishWorkout, startWorkout } from './db';
import { exportBackup, restoreBackup } from './backup';
import { calendarDate, isCount, isKg, makeMovement, newSet, remainingSeconds, validGif, type Exercise, type PlanItem, type Template } from './model';

const tabs = ['Exercises', 'Templates', 'Workout', 'History', 'Settings'] as const;
const read = () => db.transaction('r', [db.exercises, db.templates, db.sessions, db.bodyweight], async () => ({
  exercises: await db.exercises.orderBy('title').toArray(),
  templates: await db.templates.orderBy('title').toArray(),
  sessions: await db.sessions.orderBy('startedAt').reverse().toArray(),
  weights: await db.bodyweight.orderBy('date').reverse().toArray(),
}));
function GIF({ exercise }: { exercise: Exercise }) {
  const [url, setUrl] = useState('');
  useEffect(() => { const next = URL.createObjectURL(exercise.gif); setUrl(next); return () => URL.revokeObjectURL(next); }, [exercise.gif]);
  return url && <img className="demo" src={url} alt={`${exercise.title} movement demonstration`} />;
}
function Demo({ exercise }: { exercise?: Exercise }) {
  const [open, setOpen] = useState(false);
  return exercise && <details onToggle={e => setOpen(e.currentTarget.open)}><summary>View demo</summary>{open && <GIF exercise={exercise} />}</details>;
}
function Timer({ until, skip }: { until: number; skip: () => void }) {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const tick = () => setNow(Date.now()); tick();
    const interval = window.setInterval(tick, 500); document.addEventListener('visibilitychange', tick);
    return () => { clearInterval(interval); document.removeEventListener('visibilitychange', tick); };
  }, [until]);
  const left = remainingSeconds(until, now);
  return <aside className="row timer"><strong>{left ? `Rest ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}` : 'Rest complete'}</strong><button onClick={skip}>{left ? 'Skip' : 'Dismiss'}</button></aside>;
}

export function App() {
  const [tab, setTab] = useState<typeof tabs[number]>('Exercises');
  const [data, setData] = useState<Awaited<ReturnType<typeof read>>>();
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState<Exercise>();
  const [templateEdit, setTemplateEdit] = useState<Template>();
  const [plan, setPlan] = useState<PlanItem[]>([]);
  const [date, setDate] = useState('');
  const [search, setSearch] = useState('');
  const fail = (e: unknown) => setError(e instanceof Error ? e.message : 'This change could not be saved.');
  useEffect(() => { const sub = liveQuery(read).subscribe({ next: setData, error: fail }); return () => sub.unsubscribe(); }, []);
  async function run(task: () => Promise<unknown>, message?: string) {
    setError(''); setNotice('');
    try { await task(); if (message) setNotice(message); } catch (e) { fail(e); }
  }
  function go(next: typeof tab) { setError(''); setNotice(''); setTab(next); }
  const exercises = data?.exercises ?? [];
  const activeExercises = exercises.filter(ex => !ex.archived);
  const exercise = (id: string) => exercises.find(ex => ex.id === id);
  const active = data?.sessions.find(s => s.id === ACTIVE_ID);
  const history = data?.sessions.filter(s => s.finishedAt !== null && (!date || calendarDate(new Date(s.startedAt)) === date)) ?? [];
  const begin = (template?: Template) => void run(async () => { await startWorkout(template); go('Workout'); });
  const exerciseOptions = activeExercises.map(ex => <option key={ex.id} value={ex.id}>{ex.title}</option>);
  function submitExercise(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const values = new FormData(form); const title = String(values.get('title') ?? '').trim();
    const file = values.get('gif');
    void run(async () => {
      let gif = editing?.gif;
      if (!title) throw new Error('Enter an exercise title.');
      if (file instanceof File && file.size > 0) {
        if (!(await validGif(file))) throw new Error('Choose a GIF file up to 10 MB.');
        gif = file.slice(0, file.size, 'image/gif');
      }
      if (!gif) throw new Error('Upload a GIF that demonstrates the exercise.');
      await db.exercises.put({ id: editing?.id ?? crypto.randomUUID(), title, gif, archived: editing?.archived ?? false });
      form.reset(); setEditing(undefined);
    }, 'Exercise saved.');
  }
  function submitTemplate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault(); const form = e.currentTarget; const title = String(new FormData(form).get('title') ?? '').trim();
    void run(async () => {
      if (!title || !plan.length) throw new Error('Give the template a name and add at least one exercise.');
      if (plan.some(p => !isCount(p.sets, 20) || !isCount(p.reps, 999) || exercise(p.exerciseId)?.archived !== false)) throw new Error('Use active exercises, 1 to 20 sets and 1 to 999 reps.');
      await db.templates.put({ id: templateEdit?.id ?? crypto.randomUUID(), title, items: plan });
      form.reset(); setPlan([]); setTemplateEdit(undefined);
    }, 'Template saved.');
  }
  return <div className="app">
    <header><p className="brand">Strength</p><p className="muted">Your local training log</p></header>
    <main><h1>{tab}</h1>
      {error && <p className="error" role="alert">{error}</p>}{notice && <p className="notice" role="status">{notice}</p>}
      {!data && !error && <p role="status">Opening your workout database…</p>}
      {data && tab === 'Exercises' && <>
        <form className="card stack" key={editing?.id ?? 'new'} onSubmit={submitExercise}><h2>{editing ? 'Edit exercise' : 'Add exercise'}</h2>
          <label>Exercise title<input name="title" required maxLength={100} defaultValue={editing?.title} placeholder="e.g. Goblet squat" /></label>
          <label>{editing ? 'Replace demo GIF (optional)' : 'Upload a demo GIF'}<input name="gif" type="file" accept="image/gif,.gif" required={!editing} /></label>
          <small>Up to 10 MB per file, stored on this device.</small><button className="primary">Save exercise</button>
          {editing && <button type="button" onClick={() => setEditing(undefined)}>Cancel editing</button>}
        </form>
        <label>Find an exercise<input type="search" value={search} onChange={e => setSearch(e.currentTarget.value)} /></label>
        {exercises.filter(ex => ex.title.toLowerCase().includes(search.toLowerCase())).map(ex => <article className="card stack" key={ex.id}><h2>{ex.title}{ex.archived && ' (archived)'}</h2><Demo exercise={ex} />
          <div className="row"><button onClick={() => { setEditing(ex); window.scrollTo(0, 0); }}>Edit</button>
          <button onClick={() => void run(() => db.exercises.update(ex.id, { archived: !ex.archived }))}>{ex.archived ? 'Unarchive' : 'Archive'}</button></div></article>)}
      </>}
      {data && tab === 'Templates' && <>
        <form className="card stack" key={templateEdit?.id ?? 'new'} onSubmit={submitTemplate}><h2>{templateEdit ? 'Edit template' : 'New template'}</h2>
          <label>Template name<input name="title" required maxLength={100} defaultValue={templateEdit?.title} /></label>
          {plan.map((entry, i) => <fieldset key={i} className="stack"><legend>{exercise(entry.exerciseId)?.title ?? 'Missing exercise'}</legend>
            <div className="fields">{(['sets', 'reps'] as const).map(field => <label key={field}>{field === 'sets' ? 'Sets' : 'Target reps'}<input type="number" inputMode="numeric" value={entry[field] || ''} min="1" max={field === 'sets' ? 20 : 999} required onChange={e => { const value = Number(e.currentTarget.value); setPlan(old => old.map((item,j) => i === j ? {...item, [field]: value} : item)); }} /></label>)}</div>
            <div className="row"><button type="button" disabled={!i} onClick={() => setPlan(old => { const next = [...old]; [next[i-1], next[i]] = [next[i], next[i-1]]; return next; })}>Move up</button><button type="button" onClick={() => setPlan(old => old.filter((_,j) => i !== j))}>Remove</button></div></fieldset>)}
          <label>Add exercise<select value="" disabled={!activeExercises.length} onChange={e => { const exerciseId = e.currentTarget.value; if (exerciseId) setPlan(old => [...old, { exerciseId, sets: 3, reps: 8 }]); }}><option value="">Choose an exercise</option>{exerciseOptions}</select></label>
          {!activeExercises.length && <small>Add an exercise to your library first.</small>}
          <button className="primary">Save template</button>{templateEdit && <button type="button" onClick={() => {setTemplateEdit(undefined); setPlan([]);}}>Cancel editing</button>}
        </form>
        {data.templates.map(t => <article className="card stack" key={t.id}><h2>{t.title}</h2><p>{t.items.length} exercises</p><div className="row">
          <button className="primary" onClick={() => active ? go('Workout') : begin(t)}>{active ? 'Resume workout' : 'Start workout'}</button>
          <button onClick={() => { setTemplateEdit(t); setPlan(t.items); window.scrollTo(0,0); }}>Edit</button></div></article>)}
      </>}
      {data && tab === 'Workout' && (!active ? <div className="card stack"><p>No active workout.</p><button className="primary" onClick={() => begin()}>Start blank workout</button><button onClick={() => go('Templates')}>Choose a template</button></div> : <>
        <h2>{active.title}</h2><p className="muted">Valid entries save as you type.</p>
        {active.restUntil !== null && <Timer until={active.restUntil} skip={() => void run(() => editWorkout(s => { s.restUntil = null; }))} />}
        {active.items.map(item => <article className="card stack" key={item.id}><h2>{item.title}</h2>{item.targetReps && <small>Target: {item.targetReps} reps per set</small>}<Demo exercise={exercise(item.exerciseId)} />
          {item.sets.map((set, i) => <fieldset key={set.id} className="stack"><legend>Set {i+1}{set.done && ' · Complete'}</legend><div className="fields">
            {(['reps','kg'] as const).map(field => <label key={field}>{field === 'kg' ? 'Weight (kg)' : 'Reps'}<input type="number" name={field} inputMode={field === 'kg' ? 'decimal' : 'numeric'} step={field === 'kg' ? 'any' : 1} min={field === 'kg' ? 0 : 1} defaultValue={set[field] ?? ''} disabled={set.done} onChange={e => {
              const input = e.currentTarget; const value = input.value ? input.valueAsNumber : null;
              if (input.validity.badInput || (value !== null && !(field === 'reps' ? isCount(value, 999) : isKg(value)))) { setError(field === 'reps' ? 'Enter 1 to 999 whole reps.' : 'Enter a weight between 0 and 2000 kg.'); return; }
              void run(() => editWorkout(s => { const row = s.items.find(m => m.id === item.id)?.sets.find(r => r.id === set.id); if (row && !row.done) row[field] = value; }));
            }} /></label>)}
          </div><div className="row"><button className={set.done ? '' : 'primary'} onClick={e => {
            const fields = e.currentTarget.closest('fieldset')?.querySelectorAll('input');
            if (!set.done && Array.from(fields ?? []).some(input => input.validity.badInput || (input.value !== '' && !(input.name === 'reps' ? isCount(input.valueAsNumber, 999) : isKg(input.valueAsNumber))))) { setError('Correct the reps or weight before completing the set.'); return; }
            void run(() => editWorkout(s => { const row = s.items.find(m => m.id === item.id)?.sets.find(r => r.id === set.id); if (!row) return; if (!row.done && !isCount(row.reps, 999)) throw new Error('Enter reps before completing a set.'); row.done = !row.done; if (row.done) s.restUntil = Date.now() + 90_000; }));
          }}>{set.done ? 'Reopen set' : 'Complete set'}</button><button onClick={() => void run(() => editWorkout(s => { const m = s.items.find(m => m.id === item.id); if (m) m.sets = m.sets.filter(r => r.id !== set.id); }))}>Remove</button></div></fieldset>)}
          <button onClick={() => void run(() => editWorkout(s => { s.items.find(m => m.id === item.id)?.sets.push(newSet()); }))}>Add set</button></article>)}
        <label>Add exercise<select value="" disabled={!activeExercises.length} onChange={e => { const ex = exercise(e.currentTarget.value); if (ex) void run(() => editWorkout(s => { s.items.push(makeMovement(ex)); })); }}><option value="">Choose an exercise</option>{exerciseOptions}</select></label>
        <div className="row"><button className="primary" onClick={() => void run(async () => { await finishWorkout(); setDate(''); go('History'); }, 'Workout saved.')}>Finish and save</button>
        <button onClick={() => { if (confirm('Discard this unfinished workout?')) void run(() => db.sessions.delete(ACTIVE_ID), 'Workout discarded.'); }}>Discard</button></div>
      </>)}
      {data && tab === 'History' && <>
        <label>Filter by date<input type="date" value={date} onChange={e => setDate(e.currentTarget.value)} /></label>{date && <button onClick={() => setDate('')}>Show all dates</button>}
        {!history.length && <p>No saved workouts for this view.</p>}
        {history.map(s => <details className="card" key={s.id}><summary><strong>{s.title}</strong> · {new Date(s.startedAt).toLocaleDateString()}</summary>
          {s.items.filter(m => m.sets.some(r => r.done)).map(m => <section key={m.id}><h3>{m.title}</h3><ul>{m.sets.filter(r => r.done).map(r => <li key={r.id}>{r.reps} reps{r.kg === null ? '' : ` × ${r.kg} kg`}</li>)}</ul><Demo exercise={exercise(m.exerciseId)} /></section>)}
        </details>)}
        <form className="card stack" onSubmit={e => { e.preventDefault(); const form = e.currentTarget; const values = new FormData(form); const kg = Number(values.get('kg')); const day = String(values.get('date') ?? ''); void run(async () => { if (!day || !isKg(kg) || kg <= 0) throw new Error('Enter a date and a bodyweight above 0 kg.'); await db.bodyweight.put({ date: day, kg }); form.reset(); }, 'Bodyweight saved.'); }}>
          <h2>Bodyweight</h2><label>Date<input type="date" name="date" required defaultValue={calendarDate()} /></label><label>Weight (kg)<input type="number" name="kg" min="0.01" max="2000" step="any" inputMode="decimal" required /></label><button className="primary">Save bodyweight</button>
          {data.weights.map(w => <p key={w.date}>{w.date} · {w.kg} kg</p>)}
        </form>
      </>}
      {data && tab === 'Settings' && <section className="card stack"><h2>Backup and restore</h2><p>Keep a backup in Files before clearing site data or changing phones.</p>
        <button className="primary" disabled={busy} onClick={() => { setBusy(true); void run(exportBackup, 'Backup prepared. Check Downloads or Files.').finally(() => setBusy(false)); }}>Export backup</button>
        <label>Restore from a Strength backup<input disabled={busy} type="file" accept="application/json,.json" onChange={e => { const input = e.currentTarget; const file = input.files?.[0]; input.value = ''; if (!file || !confirm('Replace all Strength data on this device with the backup?')) return; setBusy(true); void run(async () => { await restoreBackup(file); setEditing(undefined); setTemplateEdit(undefined); setPlan([]); }, 'Backup restored.').finally(() => setBusy(false)); }} /></label>
      </section>}
    </main>
    <nav aria-label="Strength sections">{tabs.map(item => <button key={item} aria-current={tab === item ? 'page' : undefined} disabled={busy} onClick={() => go(item)}>{item}</button>)}</nav>
  </div>;
}

# Strength

A mobile-first, local-only workout planner and logger for iPhone. Built with React, TypeScript, Vite, and Dexie/IndexedDB. No account, server database, analytics, or preloaded exercise catalog.

## Run locally

Use Node.js 22.18+ (the workflow uses Node 22):

```sh
npm install
npm test
npm run dev
```

`npm run build` type-checks the app, builds `dist/`, and generates a versioned service worker. Use `npm run preview` on localhost to try the production build. The development server intentionally does not register a worker. Commit the lockfile produced by the first install; switch the workflow to `npm ci` once that lockfile is committed.

## Deploy to GitHub Pages

1. Create a GitHub repository named `strength` and put the **contents** of this folder at the repository root, including `.github/`.
2. Push to `main`. In repository **Settings → Pages → Build and deployment**, select **GitHub Actions** as the source.
3. If the initial workflow ran before you enabled Pages, go to **Actions → Deploy Strength to GitHub Pages → Run workflow**. Open the deployment URL shown in the job.
4. On iPhone, open that URL in Safari, use **Share → Add to Home Screen**, then open the Strength icon. If the installation sheet shows **Open as Web App**, leave it on.

Relative asset paths and service worker scope allow deployment under the repository subpath. After deployment, use the same URL consistently; a different origin has separate browser storage. Keep your own workout backups. The GitHub repository is for source code, not private backup files or personal GIFs.

## What this scaffold includes

- Exercise Library: upload and check GIF signatures (up to 10 MB per file), search, edit, and archive. Each GIF is a movement demonstration stored as a `Blob` on its exercise record, not as a URL or copied into a workout.
- Templates: select exercises, set target sets and reps, reorder, edit, and start a session.
- Workout: start blank or from a template, see the linked GIF, enter reps and optional kg, complete sets, add/remove sets, resume autosaved work, and finish to History. A fixed 90-second timer starts on set completion; it is not a lock-screen alarm.
- History: date filter and completed-set details. Historical exercise names are snapshots; **View demo** shows the current linked library GIF. Bodyweight entries are stored by local calendar date.
- Settings: versioned JSON export and validated, transactional replacement restore, including all GIFs. Downloads may appear in Files. The JSON is not encrypted.
- PWA shell: Home Screen icons, manifest, scoped offline cache, and GitHub Actions workflow.

## iPhone acceptance checklist

- Launch from the Home Screen while online and wait for the initial installation and caching to finish.
- Upload a demonstration from Files, create a template, start it, record a set, and verify the rest timer.
- Switch away and back; check the timer reflects elapsed time. Reopen the app and verify the active session under Workout.
- In Airplane Mode, reopen the Home Screen app, view the GIF, finish the workout, and find the set in History.
- Export a backup to Files. Restore on a test install or after confirming the backup is available; restore replaces local records. Verify the GIF, template, workout, and bodyweight entry.

## Next increments

Add a month calendar view, exercise and bodyweight progress charts, configurable rest duration, and previous-set hints. The scaffold provides date filtering and persists bodyweight entries, but it does not yet render a calendar or charts.

## Source map

- `src/model.ts`: workout records and pure helpers
- `src/db.ts`: IndexedDB schema and transactional session operations
- `src/backup.ts`: backup validation, GIF serialization, and atomic restore
- `src/App.tsx`: mobile screens and workout controls
- `public/`: manifest and icons
- `scripts/service-worker.mjs`: versioned offline app cache generator
- `.github/workflows/pages.yml`: GitHub Pages build and deployment

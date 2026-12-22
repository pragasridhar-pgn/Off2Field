# OFF2FIELD — Reorganization File-Mapping Report

Created prior to moving files onto branch `chore/reorg-frontend-backend-database`.

## Target Top-Level Modules

1. `frontend/` — React + TypeScript + Vite + Tailwind + Dexie.js (UI, design, and functionality preserved unchanged)
2. `backend/` — Python FastAPI backend (`app/`, `tests/`, `requirements.txt`, `.env.example`) + preserved `legacy-node/` Node/Express backend until Python cutover is verified
3. `database/` — MongoDB Atlas database layer (connection, models, collections, GridFS `inspectionImages`, indexes, migrations, seed, README)
4. `mobile/` — Capacitor Android project (`mobile/android/`) and preserved release APKs (`mobile/releases/`)
5. `shared/` — Language-neutral contracts & JSON constants (`shared/contracts/`, `shared/constants/*.json`) alongside existing TypeScript types/schemas/constants (Python never imports TypeScript)
6. `tests/` — Existing Vitest frontend & legacy-Node backend test suites (preserved and green)

## File Mapping

| Current Path | New Path | Notes |
|---|---|---|
| `frontend/src/index.css` | `frontend/src/styles/index.css` | Import updated in `frontend/src/main.tsx` and `frontend/components.json` |
| `vite.config.ts` | `frontend/vite.config.ts` | Root config kept slim / scripts pass `--config frontend/vite.config.ts` |
| `tsconfig.frontend.json` | `frontend/tsconfig.json` | Root `tsconfig.json` updated |
| `components.json` | `frontend/components.json` | CSS path updated to `src/styles/index.css` |
| *(new thin manifest)* | `frontend/package.json` | Zero duplicated dependencies; delegates to root pnpm workspace |
| `backend/src/*` | `backend/legacy-node/src/*` | Preserved intact until Python backend migration is verified |
| `backend/.env` | `backend/.env` | Left in place (gitignored, never printed or duplicated) |
| *(new Python FastAPI)* | `backend/app/{api,controllers,services,middleware,schemas,core,utils,main.py}` | New FastAPI backend |
| *(new Python tests)* | `backend/tests/*` | pytest suite |
| *(new MongoDB layer)* | `database/{connection,models,collections,gridfs,indexes,migrations,seed,README.md}` | Python PyMongo + GridFS `inspectionImages` |
| `android/` | `mobile/android/` | `capacitor.config.ts` updated with `android: { path: 'mobile/android' }` |
| `OFF2FIELD-Latest.apk` | `mobile/releases/OFF2FIELD-Latest.apk` | Preserved byte-for-byte |
| `OFF2FIELD-Review.apk` | `mobile/releases/OFF2FIELD-Review.apk` | Preserved byte-for-byte |
| `OFF2FIELD-v2.0-Production.apk` | `mobile/releases/OFF2FIELD-v2.0-Production.apk` | Preserved byte-for-byte |
| *(new language-neutral)* | `shared/contracts/*`, `shared/constants/*.json` | JSON contracts & seed data consumed by Python & docs |
| `shared/{const.ts,types/,schemas/,constants/*.ts}` | *(kept in place)* | Preserved so frontend & legacy-node TS imports stay valid |
| `frontend/src/legacy/firebase/*` | *(kept in place)* | Isolated legacy Firebase retained until MongoDB replacement is tested |
| `tests/**` | *(kept in place, legacy backend imports updated)* | All 12 Vitest suites stay green |

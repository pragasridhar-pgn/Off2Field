# Shared Contracts & Constants

This folder holds definitions shared between the TypeScript `frontend/` and the Python FastAPI `backend/` + `database/` modules.

- **`shared/contracts/`**: Language-neutral JSON API contract (`api-contract.json`).
- **`shared/constants/`**:
  - `equipment_catalog.json` and `roles.json` — consumed by Python (`database/seed/` and `backend/app/`) without importing TypeScript.
  - `equipmentCatalog.ts`, `roles.ts` — consumed by TypeScript (`frontend/` and `backend/legacy-node/`).
- **`shared/types/` & `shared/schemas/`**: TypeScript types and Zod schemas used by `frontend/` and `backend/legacy-node/`.

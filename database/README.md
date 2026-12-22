# OFF2FIELD Database Layer (MongoDB Atlas + GridFS)

This module contains the **Python** MongoDB Atlas data layer consumed by `backend/app/` (FastAPI).
The actual database stays hosted in **MongoDB Atlas** (`OFF2FIELD`, cluster `cluster0`).

## Structure
- `connection/` — Environment loading (`backend/.env` preferred), pooled `MongoClient`, credential redaction, and CLI health check (`python -m database.connection.health`).
- `models/` — Pydantic models for `users`, `equipment`, `inspections`, `findings`, `evidenceMetadata`, and `auditEvents`.
- `collections/` — Canonical collection names and repository getters.
- `gridfs/` — `inspectionImages` GridFS bucket upload, retrieval, listing, and deletion.
- `indexes/` — Unique and query-performance indexes across collections and `inspectionImages.files`.
- `migrations/` — Versioned migration runner (`001_initial_schema`).
- `seed/` — Equipment catalog seeder loading language-neutral `shared/constants/equipment_catalog.json`.

## Configuration
Credentials live in `backend/.env` (gitignored, never committed or logged):
```env
MONGODB_URI=mongodb+srv://<user>:<password>@<cluster>/OFF2FIELD?retryWrites=true&w=majority
MONGODB_DB_NAME=OFF2FIELD
MONGODB_GRIDFS_BUCKET=inspectionImages
```

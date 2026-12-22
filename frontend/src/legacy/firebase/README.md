# Legacy Firebase Module (Isolated)

This folder preserves the legacy Firebase SDK integration (`firebaseConfig.ts`, `firebase.ts`, `cloudDataService.ts`, `firebaseStorageService.ts`, and `firebaseSyncProvider.ts`) during the transition to **MongoDB Atlas + GridFS (`inspectionImages`)**.

- **Target architecture**: MongoDB Atlas is the primary cloud database and GridFS is the image storage provider.
- **Why retained**: Kept isolated here so existing authentication, cloud sync, and tests remain functional until the live MongoDB Atlas connection and replacement auth/sync workflows are verified end-to-end.
- **Removal criteria**: Once MongoDB Atlas IP Access List / connectivity is verified and backend auth/sync replaces all remaining client Firebase calls, this folder and the `firebase` dependency can be safely retired.

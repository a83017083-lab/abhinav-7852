# Backup Verification Report (v1.0.0)

- **Generated:** 2026-12-20T05:57:30.305017+00:00
- **Overall Status:** `verified`
- **Total Source Files Archived:** 133
- **Secret Scan Hits (excluding public Firebase client config):** 0
- **Database Backup Status:** `schema_exported_only` (schema DDL only — no live row dump)

## ZIP Archive Integrity

| Archive | Valid | Files | Size (bytes) |
|---|---|---|---|
| `ABHINAV_ADMIN_PANEL_COMPLETE_SOURCE_CODE.zip` | YES | 133 | 4488457 |
| `ABHINAV_ADMIN_PANEL_PROJECT_BACKUP.zip` | YES | 163 | 4999898 |

## PDF Verification

| PDF | Exists | Valid `%PDF-` Header | Size (bytes) |
|---|---|---|---|
| `ABHINAV_ADMIN_PANEL_COMPLETE_DOCUMENTATION.pdf` | YES | YES | 274555 |
| `SYSTEM_ARCHITECTURE.pdf` | YES | YES | 115291 |
| `API_DOCUMENTATION.pdf` | YES | YES | 110006 |

## SHA-256 Checksums

| File | Size (bytes) | SHA-256 |
|---|---|---|
| `.env.example` | 3774 | `f3355e4ead047297d9417f5245de83010f14982b14a1c32182a686df678eb1d7` |
| `ABHINAV_ADMIN_PANEL_COMPLETE_DOCUMENTATION.pdf` | 274555 | `8441a738a85562d2f0c5fabbad42c263ff2335cfc6e33b3196739b1c5c53ba89` |
| `ABHINAV_ADMIN_PANEL_COMPLETE_SOURCE_CODE.zip` | 4488457 | `e83652cc0abb22cdbbb2e6f9d0bf6e67cb24a1ee85bcd1178f9e7016a1a3ee65` |
| `ABHINAV_ADMIN_PANEL_PROJECT_BACKUP.zip` | 4999898 | `e743c4d715db9be70045d4bae5303490cfd81502280b79192c34deb7d4b95556` |
| `API_DOCUMENTATION.pdf` | 110006 | `046a9e125e10aca123cdc4cdfafc55a90993e349b0a5f301ee140122e5c2f507` |
| `RESTORE_GUIDE.md` | 1929 | `7fbf8f11f31fd722096b00cad3353c41336b5f39fd77f892a2e824e1d2a94332` |
| `SYSTEM_ARCHITECTURE.pdf` | 115291 | `9ec7d15a066bd4a09a1fd691fa1134d66062ef15712657ebce78c7d0a0d4388e` |
| `openapi.json` | 16187 | `603f10e34cd13c8c50315ad0aba335a18267c69d6a9739fdc93b780809099b68` |
| `postman_collection.json` | 42578 | `7ff98a496207ebfb9ae3d246b6d3103ac4288be122f3f001d220a477dbdbb2ea` |
| `schema.sql` | 24315 | `b62119a9bd49e3b6337632d88a630cc6144746ad62d750025b58aa17f9f25029` |

## Known Limitations / Pending Items
- External integrations (n8n URLs, SMTP/Resend, WhatsApp Cloud API, Razorpay/Stripe, S3/R2) remain in Pending config state until credentials are provided.
- Production PostgreSQL row data dump is NOT included in this archive.
- firebase-applet-config.json contains standard public Firebase web client identifiers (no private Admin SDK keys).
- Automated scheduled backup cron & n8n status reporting require external scheduler/webhook setup.

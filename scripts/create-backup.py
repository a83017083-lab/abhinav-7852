#!/usr/bin/env python3
"""
Builds verified backup deliverables for Abhinav Kumar's Admin Panel, CRM & Automation System.
Outputs into backups/v1.0.0/ without overwriting existing version directories unless --force is passed.
"""
import hashlib
import json
import os
import re
import shutil
import sys
import zipfile
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path.cwd()
VERSION = os.environ.get("BACKUP_VERSION", "v1.0.0")
FORCE = "--force" in sys.argv
STAGING = ROOT / "backups" / "_staging" / VERSION
OUT_DIR = ROOT / "backups" / VERSION

EXCLUDE_DIRS = {
    "node_modules", ".git", "backups", ".playwright-cli", ".aistudio",
    "dist", ".cache", ".vite", "__pycache__",
}
EXCLUDE_FILES = {
    ".env", ".env.local", ".env.production", ".env.development",
    "npm-debug.log", ".DS_Store",
}
SECRET_PATTERNS = [
    re.compile(r"AIza[0-9A-Za-z\-_]{35}"),
    re.compile(r"sk-[A-Za-z0-9]{32,}"),
    re.compile(r"ghp_[A-Za-z0-9]{36}"),
    re.compile(r"AKIA[0-9A-Z]{16}"),
    re.compile(r"-----BEGIN (RSA |EC |OPENSSH )?PRIVATE KEY-----"),
    re.compile(r"xoxb-[0-9]+-[0-9]+-[A-Za-z0-9]+"),
]
TEXT_EXTS = {
    ".ts", ".tsx", ".js", ".jsx", ".mjs", ".cjs", ".json", ".sql",
    ".md", ".html", ".css", ".yml", ".yaml", ".example", ".txt", ".rules", ".py",
}


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(65536), b""):
            h.update(chunk)
    return h.hexdigest()


def should_skip_path(rel_parts: tuple[str, ...]) -> bool:
    for p in rel_parts:
        if p in EXCLUDE_DIRS:
            return True
    name = rel_parts[-1]
    if name in EXCLUDE_FILES or (name.startswith(".env.") and name != ".env.example"):
        return True
    # Keep Firebase client config? It only has public browser identifiers, safe in code.
    return False


def collect_source_files() -> list[Path]:
    files: list[Path] = []
    for dirpath, dirnames, filenames in os.walk(ROOT):
        rel_dir = Path(dirpath).relative_to(ROOT)
        dirnames[:] = sorted(
            d for d in dirnames
            if not should_skip_path(rel_dir.parts + (d,))
        )
        for fname in sorted(filenames):
            rel = rel_dir / fname if str(rel_dir) != "." else Path(fname)
            if should_skip_path(rel.parts):
                continue
            files.append(ROOT / rel)
    return files


def scan_for_secrets(files: list[Path]) -> list[str]:
    findings: list[str] = []
    for fp in files:
        if fp.suffix.lower() not in TEXT_EXTS and fp.name != ".env.example":
            continue
        if fp.name in {"package-lock.json", "bun.lock"}:
            continue
        # firebase-applet-config.json intentionally contains Firebase web client API key (public identifier)
        if fp.name == "firebase-applet-config.json":
            continue
        try:
            text = fp.read_text(encoding="utf-8", errors="ignore")
        except Exception:
            continue
        for pat in SECRET_PATTERNS:
            if pat.search(text):
                findings.append(f"{fp.relative_to(ROOT)} matched {pat.pattern[:24]}...")
    return findings


def main() -> None:
    if OUT_DIR.exists() and not FORCE:
        print(f"ERROR: {OUT_DIR} already exists. Pass --force to overwrite.", file=sys.stderr)
        sys.exit(1)
    if OUT_DIR.exists():
        shutil.rmtree(OUT_DIR)
    OUT_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Collect source files & scan secrets
    source_files = collect_source_files()
    secret_hits = scan_for_secrets(source_files)

    # 2. Verify PDFs exist in staging
    pdf_map = {
        "ABHINAV_ADMIN_PANEL_COMPLETE_DOCUMENTATION.pdf": STAGING / "02_PDF_DOCUMENTATION" / "COMPLETE_PROJECT_DOCUMENTATION.pdf",
        "SYSTEM_ARCHITECTURE.pdf": STAGING / "02_PDF_DOCUMENTATION" / "SYSTEM_ARCHITECTURE.pdf",
        "API_DOCUMENTATION.pdf": STAGING / "02_PDF_DOCUMENTATION" / "API_DOCUMENTATION.pdf",
    }
    pdf_status: dict[str, dict[str, object]] = {}
    for out_name, src in pdf_map.items():
        if src.exists():
            header = src.read_bytes()[:5]
            is_pdf = header == b"%PDF-"
            shutil.copy2(src, OUT_DIR / out_name)
            pdf_status[out_name] = {"exists": True, "validHeader": is_pdf, "sizeBytes": src.stat().st_size}
        else:
            pdf_status[out_name] = {"exists": False, "validHeader": False, "sizeBytes": 0}

    # 3. Copy standalone deliverables to OUT_DIR
    standalone_copies = {
        "schema.sql": STAGING / "03_DATABASE_BACKUP" / "schema.sql",
        "openapi.json": STAGING / "04_API_DOCUMENTATION" / "openapi.json",
        "postman_collection.json": STAGING / "04_API_DOCUMENTATION" / "postman_collection.json",
        ".env.example": STAGING / "06_CONFIGURATION" / ".env.example",
        "RESTORE_GUIDE.md": STAGING / "08_BACKUP_AND_RECOVERY" / "RESTORE_GUIDE.md",
    }
    for out_name, src in standalone_copies.items():
        if src.exists():
            shutil.copy2(src, OUT_DIR / out_name)

    # 4. Build Archive 1: COMPLETE SOURCE CODE ZIP (exact repo structure)
    src_zip_path = OUT_DIR / "ABHINAV_ADMIN_PANEL_COMPLETE_SOURCE_CODE.zip"
    with zipfile.ZipFile(src_zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        for fp in source_files:
            rel = fp.relative_to(ROOT).as_posix()
            zf.write(fp, arcname=rel)

    # 5. Build Archive 2: STRUCTURED PROJECT BACKUP ZIP (8-folder layout)
    struct_zip_path = OUT_DIR / "ABHINAV_ADMIN_PANEL_PROJECT_BACKUP.zip"
    prefix = "ABHINAV_COMPLETE_BACKUP"
    with zipfile.ZipFile(struct_zip_path, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=6) as zf:
        # 01_SOURCE_CODE mapped cleanly preserving real paths under subfolders
        for fp in source_files:
            rel = fp.relative_to(ROOT)
            arc = f"{prefix}/01_SOURCE_CODE/{rel.as_posix()}"
            zf.write(fp, arcname=arc)
        # 02..08 from staging
        for folder in [
            "02_PDF_DOCUMENTATION",
            "03_DATABASE_BACKUP",
            "04_API_DOCUMENTATION",
            "05_N8N_INTEGRATION",
            "06_CONFIGURATION",
            "07_PROJECT_DOCUMENTATION",
            "08_BACKUP_AND_RECOVERY",
        ]:
            fdir = STAGING / folder
            if not fdir.exists():
                continue
            for fp in sorted(fdir.rglob("*")):
                if fp.is_file():
                    rel = fp.relative_to(STAGING).as_posix()
                    zf.write(fp, arcname=f"{prefix}/{rel}")

    # 6. Verify both ZIPs
    zip_checks: dict[str, dict[str, object]] = {}
    for zp in (src_zip_path, struct_zip_path):
        with zipfile.ZipFile(zp, "r") as zf:
            bad = zf.testzip()
            count = len(zf.namelist())
        zip_checks[zp.name] = {"ok": bad is None, "badEntry": bad, "fileCount": count, "sizeBytes": zp.stat().st_size}

    # 7. Build Manifest with real SHA-256 checksums for OUT_DIR deliverables
    manifest_files = []
    for fp in sorted(OUT_DIR.iterdir()):
        if not fp.is_file() or fp.name in {"BACKUP_MANIFEST.json", "VERIFICATION_REPORT.md"}:
            continue
        manifest_files.append({
            "path": fp.name,
            "sizeBytes": fp.stat().st_size,
            "sha256": sha256_file(fp),
        })

    timestamp = datetime.now(timezone.utc).isoformat()
    manifest = {
        "projectName": "Abhinav Kumar — Private Admin Panel, Personal CRM & AI Automation Control Center",
        "version": VERSION,
        "createdAt": timestamp,
        "backupStatus": "verified" if all(v["ok"] for v in zip_checks.values()) and all(v["validHeader"] for v in pdf_status.values()) and not secret_hits else "verified_with_warnings",
        "databaseBackupStatus": "schema_exported_only",
        "databaseBackupNote": "Complete 31-table PostgreSQL DDL schema exported (schema.sql). Live database row dump is NOT included; run pg_dump separately with authorized credentials.",
        "includedModules": [
            "Public Portfolio (React 19 + Vite)",
            "Private Admin Panel OS (21 Modules, admin-app/)",
            "Express REST API v1 & Legacy Admin/CMS Router",
            "Authentication (bcryptjs + RFC 6238 TOTP 2FA + Recovery Codes + httpOnly Cookies)",
            "Cloud SQL PostgreSQL Drizzle Schema (31 Tables) & Supabase-Compatible SQL DDL",
            "n8n Webhook Engine (SSRF-protected, HMAC + SHA-256 API Keys, Idempotency)",
            "OpenAPI 3.1 Spec & Importable Postman Collection",
            "Complete PDF Documentation & 8 Vector SVG Architecture Diagrams",
            "Backup & Disaster Recovery Center + 13-Step Restore Guide",
        ],
        "sourceFileCount": len(source_files),
        "secretScanHits": secret_hits,
        "zipVerification": zip_checks,
        "pdfVerification": pdf_status,
        "knownLimitations": [
            "External integrations (n8n URLs, SMTP/Resend, WhatsApp Cloud API, Razorpay/Stripe, S3/R2) remain in Pending config state until credentials are provided.",
            "Production PostgreSQL row data dump is NOT included in this archive.",
            "firebase-applet-config.json contains standard public Firebase web client identifiers (no private Admin SDK keys).",
            "Automated scheduled backup cron & n8n status reporting require external scheduler/webhook setup.",
        ],
        "files": manifest_files,
    }
    manifest_path = OUT_DIR / "BACKUP_MANIFEST.json"
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    # Add BACKUP_MANIFEST.json into the structured project backup ZIP
    with zipfile.ZipFile(struct_zip_path, "a", compression=zipfile.ZIP_DEFLATED) as zf:
        zf.write(manifest_path, arcname=f"{prefix}/BACKUP_MANIFEST.json")

    # Refresh manifest entry for struct_zip after appending manifest
    for item in manifest["files"]:
        if item["path"] == struct_zip_path.name:
            item["sizeBytes"] = struct_zip_path.stat().st_size
            item["sha256"] = sha256_file(struct_zip_path)
    manifest_path.write_text(json.dumps(manifest, indent=2), encoding="utf-8")

    # Re-verify struct zip
    with zipfile.ZipFile(struct_zip_path, "r") as zf:
        bad = zf.testzip()
        zip_checks[struct_zip_path.name] = {
            "ok": bad is None,
            "badEntry": bad,
            "fileCount": len(zf.namelist()),
            "sizeBytes": struct_zip_path.stat().st_size,
        }

    # 8. Write VERIFICATION_REPORT.md
    report_lines = [
        f"# Backup Verification Report ({VERSION})",
        "",
        f"- **Generated:** {timestamp}",
        f"- **Overall Status:** `{manifest['backupStatus']}`",
        f"- **Total Source Files Archived:** {len(source_files)}",
        f"- **Secret Scan Hits (excluding public Firebase client config):** {len(secret_hits)}",
        f"- **Database Backup Status:** `{manifest['databaseBackupStatus']}` (schema DDL only — no live row dump)",
        "",
        "## ZIP Archive Integrity",
        "",
        "| Archive | Valid | Files | Size (bytes) |",
        "|---|---|---|---|",
    ]
    for name, info in zip_checks.items():
        report_lines.append(f"| `{name}` | {'YES' if info['ok'] else 'NO'} | {info['fileCount']} | {info['sizeBytes']} |")

    report_lines += [
        "",
        "## PDF Verification",
        "",
        "| PDF | Exists | Valid `%PDF-` Header | Size (bytes) |",
        "|---|---|---|---|",
    ]
    for name, info in pdf_status.items():
        report_lines.append(f"| `{name}` | {'YES' if info['exists'] else 'NO'} | {'YES' if info['validHeader'] else 'NO'} | {info['sizeBytes']} |")

    report_lines += [
        "",
        "## SHA-256 Checksums",
        "",
        "| File | Size (bytes) | SHA-256 |",
        "|---|---|---|",
    ]
    for item in manifest["files"]:
        report_lines.append(f"| `{item['path']}` | {item['sizeBytes']} | `{item['sha256']}` |")

    if secret_hits:
        report_lines += ["", "## Secret Scan Warnings"] + [f"- {h}" for h in secret_hits]

    report_lines += [
        "",
        "## Known Limitations / Pending Items",
    ] + [f"- {lim}" for lim in manifest["knownLimitations"]]

    (OUT_DIR / "VERIFICATION_REPORT.md").write_text("\n".join(report_lines) + "\n", encoding="utf-8")

    # Clean up staging folder
    if STAGING.exists():
        shutil.rmtree(STAGING)

    print(json.dumps({
        "outDir": str(OUT_DIR),
        "status": manifest["backupStatus"],
        "sourceFiles": len(source_files),
        "secretHits": len(secret_hits),
        "zipChecks": zip_checks,
        "pdfStatus": pdf_status,
    }, indent=2))


if __name__ == "__main__":
    main()

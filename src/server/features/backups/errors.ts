import type { BackupError } from "../../../shared/backups.ts";
import { HttpError } from "../../http/router.ts";

const statusOf: Readonly<Record<BackupError, number>> = {
  "not-found": 404,
  "folder-missing": 400,
  "already-added": 409,
  "holds-agent": 409,
  "inside-agent": 409,
  "cannot-write": 409,
  "inside-backup": 409,
  busy: 409,
  working: 409,
};

export function backupError(reason: BackupError): HttpError {
  return new HttpError(statusOf[reason], reason);
}

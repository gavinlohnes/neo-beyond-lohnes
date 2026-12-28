import { exportNativeBackup, recordBackupExported } from "../../persistence/backup";
import { clearDriveKey, readDriveKey, saveDriveKey } from "../../persistence/driveKeyStore";
import { BACKUP_MAGIC, createKeySet, decryptBackup, decryptWithDataKey, encryptBackup, generateRecoveryCode, KDF_ITERATIONS } from "./backupCrypto";

/**
 * DRIVE-BACKUP-001: the device side of encrypted backups. Setup makes a data key wrapped under the
 * passphrase and a new recovery code, keeps only the non-extractable key on this phone and returns the
 * recovery code to show ONCE. Encrypting a backup needs no secret; restoring needs the passphrase or code.
 */
export async function setUpBackupKey(passphrase: string, iterations = KDF_ITERATIONS): Promise<{ recoveryCode: string }> {
  const recoveryCode = generateRecoveryCode();
  const { dataKey, wraps } = await createKeySet(passphrase, recoveryCode, iterations);
  await saveDriveKey({ dataKey, wraps, iterations, createdAt: new Date().toISOString() });
  return { recoveryCode };
}

export async function hasBackupKey(): Promise<boolean> { return Boolean(await readDriveKey()); }
export const forgetBackupKey = clearDriveKey;

/** The current native backup (with its travelling preferences, GRAYSON C8.1), encrypted with this phone's key. */
export async function encryptCurrentBackup(): Promise<Uint8Array<ArrayBuffer>> {
  const key = await readDriveKey();
  if (!key) throw new Error("BACKUP_KEY_NOT_SET_UP");
  const plain = new Uint8Array(await (await exportNativeBackup(false)).arrayBuffer());
  return encryptBackup(plain, key.dataKey, key.wraps, key.iterations);
}

/** An encrypted backup unlocked into the ordinary backup File that today's restore path accepts. */
export async function unlockBackup(encrypted: Uint8Array<ArrayBuffer>, secret: string, kind: "passphrase" | "recovery", name = "beyond-drive-backup.json"): Promise<File> {
  return new File([await decryptBackup(encrypted, secret, kind)], name, { type: "application/json" });
}

/** The restore check: unlock with this phone's key into the ordinary backup File (read only). */
export async function unlockWithDeviceKey(encrypted: Uint8Array<ArrayBuffer>, name = "beyond-drive-backup.json"): Promise<File> {
  const key = await readDriveKey();
  if (!key) throw new Error("BACKUP_KEY_NOT_SET_UP");
  return new File([await decryptWithDataKey(encrypted, key.dataKey)], name, { type: "application/json" });
}

/** INSIDE-009: true when a chosen file is an encrypted BEYOND backup (it starts with the format's mark). */
export async function isEncryptedBackupFile(file: Blob): Promise<boolean> {
  const head = new Uint8Array(await file.slice(0, BACKUP_MAGIC.length).arrayBuffer());
  return new TextDecoder().decode(head) === BACKUP_MAGIC;
}

/**
 * INSIDE-009: a whole backup, Inside records and notes included, as one encrypted file he keeps or shares himself.
 * Locked with the same key as his Drive backup, so his passphrase or recovery code opens it on any phone.
 */
export async function encryptedBackupFile(now = new Date()): Promise<File> {
  const bytes = await encryptCurrentBackup();
  return new File([bytes], `beyond-backup-${now.toISOString().replace(/[:.]/g, "-")}-encrypted.beyond`, { type: "application/octet-stream" });
}

/**
 * INSIDE-009: once the encrypted file has gone to the share menu or the downloads, it counts as his latest backup.
 * EVOLUTION R6: it carries Inside's records, so Inside's own clock moves too.
 */
export const markEncryptedBackupSaved = (): void => recordBackupExported(true);

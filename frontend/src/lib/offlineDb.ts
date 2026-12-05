import { openDB } from "idb";
import { ShiftItem, User } from "../types";

export interface OfflineQrRecord {
  id: "current";
  userId: string;
  token: string;
  qrDataUri: string;
  qrVersion: number;
  expiresAt: string;
  graceUntil?: string | null;
  cachedAt: string;
  volunteer: User;
}

export interface PendingOfflineScan {
  id: string;
  qr_token: string;
  event_id: string;
  shift_id?: string | null;
  action: "auto" | "checkin" | "checkout";
  scanned_at_offline: string;
}

const DB_NAME = "sevaconnect_offline";
const DB_VERSION = 1;

async function getDb() {
  return openDB(DB_NAME, DB_VERSION, {
    upgrade(db) {
      if (!db.objectStoreNames.contains("credentials")) {
        db.createObjectStore("credentials", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("shifts")) {
        db.createObjectStore("shifts", { keyPath: "id" });
      }
      if (!db.objectStoreNames.contains("pending_scans")) {
        db.createObjectStore("pending_scans", { keyPath: "id" });
      }
    }
  });
}

export async function saveOfflineQr(record: Omit<OfflineQrRecord, "id" | "cachedAt">) {
  const db = await getDb();
  await db.put("credentials", {
    ...record,
    id: "current",
    cachedAt: new Date().toISOString()
  });
}

export async function getOfflineQr(): Promise<OfflineQrRecord | undefined> {
  const db = await getDb();
  return db.get("credentials", "current");
}

export async function clearOfflineQr() {
  const db = await getDb();
  await db.delete("credentials", "current");
}

export async function saveOfflineShifts(shifts: ShiftItem[]) {
  const db = await getDb();
  const tx = db.transaction("shifts", "readwrite");
  await tx.store.clear();
  for (const sh of shifts) {
    await tx.store.put(sh);
  }
  await tx.done;
}

export async function getOfflineShifts(): Promise<ShiftItem[]> {
  const db = await getDb();
  return db.getAll("shifts");
}

export async function queueOfflineScan(scan: Omit<PendingOfflineScan, "id">) {
  const db = await getDb();
  const item: PendingOfflineScan = {
    ...scan,
    id: crypto.randomUUID()
  };
  await db.put("pending_scans", item);
  return item;
}

export async function getQueuedScans(): Promise<PendingOfflineScan[]> {
  const db = await getDb();
  return db.getAll("pending_scans");
}

export async function removeQueuedScan(id: string) {
  const db = await getDb();
  await db.delete("pending_scans", id);
}

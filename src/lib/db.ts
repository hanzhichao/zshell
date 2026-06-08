import Database from "@tauri-apps/plugin-sql"
import { join, appDataDir } from "@tauri-apps/api/path"
import type { Group, Host } from "./types"

let _db: Database | null = null

async function getDb(): Promise<Database> {
  if (_db) return _db
  const dir = await appDataDir()
  const path = await join(dir, "zshell.sqlite")
  _db = await Database.load(`sqlite:${path}`)
  await initSchema(_db)
  return _db
}

async function initSchema(db: Database) {
  await db.execute(`
    CREATE TABLE IF NOT EXISTS groups (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#6366f1',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );
  `)
  await db.execute(`
    CREATE TABLE IF NOT EXISTS hosts (
      id TEXT PRIMARY KEY,
      group_id TEXT REFERENCES groups(id) ON DELETE SET NULL,
      label TEXT NOT NULL,
      host TEXT NOT NULL,
      port INTEGER NOT NULL DEFAULT 22,
      username TEXT NOT NULL,
      auth_type TEXT NOT NULL DEFAULT 'password',
      password_enc TEXT,
      private_key_enc TEXT,
      passphrase_enc TEXT,
      notes TEXT,
      tags TEXT NOT NULL DEFAULT '[]',
      created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME DEFAULT CURRENT_TIMESTAMP,
      last_connected_at DATETIME
    );
  `)
}

function newId() {
  return crypto.randomUUID()
}

// Groups
export async function listGroups(): Promise<Group[]> {
  const db = await getDb()
  return db.select<Group[]>("SELECT * FROM groups ORDER BY name")
}

export async function createGroup(name: string, color: string): Promise<Group> {
  const db = await getDb()
  const id = newId()
  await db.execute("INSERT INTO groups (id, name, color) VALUES ($1, $2, $3)", [id, name, color])
  return { id, name, color, created_at: new Date().toISOString() }
}

export async function updateGroup(id: string, name: string, color: string): Promise<void> {
  const db = await getDb()
  await db.execute("UPDATE groups SET name=$1, color=$2 WHERE id=$3", [name, color, id])
}

export async function deleteGroup(id: string): Promise<void> {
  const db = await getDb()
  await db.execute("DELETE FROM groups WHERE id=$1", [id])
}

// Hosts
export async function listHosts(groupId?: string | null): Promise<Host[]> {
  const db = await getDb()
  if (groupId) {
    return db.select<Host[]>("SELECT * FROM hosts WHERE group_id=$1 ORDER BY label", [groupId])
  }
  return db.select<Host[]>("SELECT * FROM hosts ORDER BY label")
}

export async function createHost(
  data: Omit<Host, "id" | "created_at" | "updated_at">,
): Promise<Host> {
  const db = await getDb()
  const id = newId()
  const now = new Date().toISOString()
  await db.execute(
    `INSERT INTO hosts
      (id, group_id, label, host, port, username, auth_type, password_enc, private_key_enc, passphrase_enc, notes, tags, created_at, updated_at)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$13)`,
    [
      id,
      data.group_id ?? null,
      data.label,
      data.host,
      data.port,
      data.username,
      data.auth_type,
      data.password_enc ?? null,
      data.private_key_enc ?? null,
      data.passphrase_enc ?? null,
      data.notes ?? null,
      data.tags ?? "[]",
      now,
    ],
  )
  return { ...data, id, created_at: now, updated_at: now }
}

export async function updateHost(id: string, data: Partial<Host>): Promise<void> {
  const db = await getDb()
  const fields = [
    "group_id",
    "label",
    "host",
    "port",
    "username",
    "auth_type",
    "password_enc",
    "private_key_enc",
    "passphrase_enc",
    "notes",
    "tags",
  ] as const
  const setClauses = fields.map((f, i) => `${f}=$${i + 1}`).join(", ")
  await db.execute(`UPDATE hosts SET ${setClauses}, updated_at=CURRENT_TIMESTAMP WHERE id=$${fields.length + 1}`, [
    ...fields.map((f) => (data as Record<string, unknown>)[f] ?? null),
    id,
  ])
}

export async function deleteHost(id: string): Promise<void> {
  const db = await getDb()
  await db.execute("DELETE FROM hosts WHERE id=$1", [id])
}

export async function touchHost(id: string): Promise<void> {
  const db = await getDb()
  await db.execute("UPDATE hosts SET last_connected_at=CURRENT_TIMESTAMP WHERE id=$1", [id])
}

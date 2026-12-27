import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'
import type { BackendState } from '../shared/ipc'

// Disposable and separate from settings. The empty id is the sidebar index.
// Never accept a renderer-supplied scope unless it still names the active server.
export class ConversationCache {
  private db?: DatabaseSync

  constructor(private file: string, private backend: () => BackendState) {}

  private open(scope: string, id: string): DatabaseSync | undefined {
    const state = this.backend()
    if (state.status !== 'ready' || !scope || state.cacheScope !== scope || typeof id !== 'string') return
    if (!this.db) {
      mkdirSync(dirname(this.file), { recursive: true, mode: 0o700 })
      const db = new DatabaseSync(this.file)
      db.exec(`CREATE TABLE IF NOT EXISTS conversations (
        scope TEXT NOT NULL, id TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY(scope,id)
      )`)
      this.db = db
    }
    return this.db
  }

  read(scope: string, id: string): string | undefined {
    const row = this.open(scope, id)?.prepare('SELECT value FROM conversations WHERE scope=? AND id=?').get(scope, id)
    return row?.value as string | undefined
  }

  write(scope: string, id: string, value: string | null): void {
    const db = this.open(scope, id)
    if (!db) return
    if (value === null) db.prepare('DELETE FROM conversations WHERE scope=? AND id=?').run(scope, id)
    else if (typeof value === 'string') db.prepare('INSERT OR REPLACE INTO conversations VALUES (?,?,?)').run(scope, id, value)
  }

  bytes(scope: string): number {
    const db = this.open(scope, '')
    if (!db) throw new Error('Server changed')
    const row = db.prepare('SELECT sum(length(CAST(value AS BLOB))) AS bytes FROM conversations WHERE scope=?').get(scope)
    return Number(row?.bytes ?? 0)
  }

  clear(scope: string): void {
    const db = this.open(scope, '')
    if (!db) throw new Error('Server changed')
    db.prepare('DELETE FROM conversations WHERE scope=?').run(scope)
    db.exec('VACUUM')
  }

  close(): void {
    this.db?.close()
    this.db = undefined
  }
}

import Database from 'better-sqlite3';

export interface SavedConnection {
  id: number;
  name: string;
  driver: string;
  connection_string: string;
  credentials?: string;
  created_at: string;
}

export class ConnectionStore {
  private db: Database.Database;

  constructor(dbPath: string = 'connections.db') {
    this.db = new Database(dbPath);
    this.init();
  }

  private init() {
    this.db.exec(`
      CREATE TABLE IF NOT EXISTS connections (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        driver TEXT NOT NULL,
        connection_string TEXT NOT NULL,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `);
    try {
      this.db.exec(`ALTER TABLE connections ADD COLUMN credentials TEXT`);
    } catch (err) {
      // Column already exists, ignore
    }
  }

  public getAll(): SavedConnection[] {
    const stmt = this.db.prepare('SELECT * FROM connections ORDER BY name ASC');
    return stmt.all() as SavedConnection[];
  }

  public getById(id: number): SavedConnection | undefined {
    const stmt = this.db.prepare('SELECT * FROM connections WHERE id = ?');
    return stmt.get(id) as SavedConnection | undefined;
  }

  public save(name: string, driver: string, connectionString: string, credentials?: string): SavedConnection {
    // Check if a connection with this name already exists
    const existing = this.db.prepare('SELECT * FROM connections WHERE name = ?').get(name) as SavedConnection | undefined;
    
    if (existing) {
      const stmt = this.db.prepare('UPDATE connections SET driver = ?, connection_string = ?, credentials = ? WHERE id = ?');
      stmt.run(driver, connectionString, credentials || null, existing.id);
      return this.getById(existing.id)!;
    } else {
      const stmt = this.db.prepare('INSERT INTO connections (name, driver, connection_string, credentials) VALUES (?, ?, ?, ?)');
      const info = stmt.run(name, driver, connectionString, credentials || null);
      return this.getById(info.lastInsertRowid as number)!;
    }
  }

  public update(id: number, name: string, driver: string, connectionString: string, credentials?: string): SavedConnection {
    const stmt = this.db.prepare('UPDATE connections SET name = ?, driver = ?, connection_string = ?, credentials = ? WHERE id = ?');
    stmt.run(name, driver, connectionString, credentials || null, id);
    return this.getById(id)!;
  }

  public delete(id: number): boolean {
    const stmt = this.db.prepare('DELETE FROM connections WHERE id = ?');
    const info = stmt.run(id);
    return info.changes > 0;
  }
}

export const connectionStore = new ConnectionStore();

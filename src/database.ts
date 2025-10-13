import sqlite3 from 'sqlite3';
import { Database } from 'sqlite3';
import { User, BirthdayMessage } from './types';
import { v4 as uuidv4 } from 'uuid';

export class DatabaseManager {
  private db: Database;

  constructor(dbPath: string = './birthday_app.db') {
    this.db = new sqlite3.Database(dbPath);
    this.initializeTables();
  }

  private initializeTables(): void {
    this.db.serialize(() => {
      this.db.run(`
        CREATE TABLE IF NOT EXISTS users (
          id TEXT PRIMARY KEY,
          first_name TEXT NOT NULL,
          last_name TEXT NOT NULL,
          birthday TEXT NOT NULL,
          timezone TEXT NOT NULL,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          updated_at DATETIME DEFAULT CURRENT_TIMESTAMP
        )
      `);

      this.db.run(`
        CREATE TABLE IF NOT EXISTS birthday_messages (
          id TEXT PRIMARY KEY,
          user_id TEXT NOT NULL,
          scheduled_date TEXT NOT NULL,
          sent BOOLEAN DEFAULT FALSE,
          sent_at DATETIME,
          retry_count INTEGER DEFAULT 0,
          created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE,
          UNIQUE(user_id, scheduled_date)
        )
      `);

      this.db.run(`CREATE INDEX IF NOT EXISTS idx_birthday_messages_scheduled_date ON birthday_messages (scheduled_date, sent)`);
      this.db.run(`CREATE INDEX IF NOT EXISTS idx_users_birthday ON users (birthday)`);
    });
  }

  async createUser(userData: Omit<User, 'id' | 'createdAt' | 'updatedAt'>): Promise<User> {
    const id = uuidv4();
    const now = new Date();
    
    return new Promise((resolve, reject) => {
      this.db.run(
        `INSERT INTO users (id, first_name, last_name, birthday, timezone, created_at, updated_at) 
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [id, userData.firstName, userData.lastName, userData.birthday, userData.timezone, now.toISOString(), now.toISOString()],
        function(err) {
          if (err) {
            reject(err);
          } else {
            resolve({
              id,
              ...userData,
              createdAt: now,
              updatedAt: now
            });
          }
        }
      );
    });
  }

  async updateUser(id: string, userData: Partial<Omit<User, 'id' | 'createdAt' | 'updatedAt'>>): Promise<User | null> {
    const updateFields: string[] = [];
    const values: any[] = [];

    if (userData.firstName) {
      updateFields.push('first_name = ?');
      values.push(userData.firstName);
    }
    if (userData.lastName) {
      updateFields.push('last_name = ?');
      values.push(userData.lastName);
    }
    if (userData.birthday) {
      updateFields.push('birthday = ?');
      values.push(userData.birthday);
    }
    if (userData.timezone) {
      updateFields.push('timezone = ?');
      values.push(userData.timezone);
    }

    if (updateFields.length === 0) {
      return this.getUserById(id);
    }

    updateFields.push('updated_at = ?');
    values.push(new Date().toISOString());
    values.push(id);

    return new Promise((resolve, reject) => {
      this.db.run(
        `UPDATE users SET ${updateFields.join(', ')} WHERE id = ?`,
        values,
        function(err) {
          if (err) {
            reject(err);
          } else if (this.changes === 0) {
            resolve(null);
          } else {
            resolve(null); // Will fetch updated user
          }
        }
      );
    }).then(() => this.getUserById(id));
  }

  async getUserById(id: string): Promise<User | null> {
    return new Promise((resolve, reject) => {
      this.db.get(
        `SELECT * FROM users WHERE id = ?`,
        [id],
        (err, row: any) => {
          if (err) {
            reject(err);
          } else if (!row) {
            resolve(null);
          } else {
            resolve({
              id: row.id,
              firstName: row.first_name,
              lastName: row.last_name,
              birthday: row.birthday,
              timezone: row.timezone,
              createdAt: new Date(row.created_at),
              updatedAt: new Date(row.updated_at)
            });
          }
        }
      );
    });
  }

  async deleteUser(id: string): Promise<boolean> {
    return new Promise((resolve, reject) => {
      this.db.run(
        `DELETE FROM users WHERE id = ?`,
        [id],
        function(err) {
          if (err) {
            reject(err);
          } else {
            resolve(this.changes > 0);
          }
        }
      );
    });
  }

  async getAllUsers(): Promise<User[]> {
    return new Promise((resolve, reject) => {
      this.db.all(
        `SELECT * FROM users`,
        (err, rows: any[]) => {
          if (err) {
            reject(err);
          } else {
            const users = rows.map(row => ({
              id: row.id,
              firstName: row.first_name,
              lastName: row.last_name,
              birthday: row.birthday,
              timezone: row.timezone,
              createdAt: new Date(row.created_at),
              updatedAt: new Date(row.updated_at)
            }));
            resolve(users);
          }
        }
      );
    });
  }

  async createBirthdayMessage(userId: string, scheduledDate: string): Promise<BirthdayMessage> {
    const id = uuidv4();
    const now = new Date();

    return new Promise((resolve, reject) => {
      this.db.run(
        `INSERT OR IGNORE INTO birthday_messages (id, user_id, scheduled_date, sent, retry_count, created_at) 
         VALUES (?, ?, ?, FALSE, 0, ?)`,
        [id, userId, scheduledDate, now.toISOString()],
        function(err) {
          if (err) {
            reject(err);
          } else {
            resolve({
              id,
              userId,
              scheduledDate,
              sent: false,
              retryCount: 0,
              createdAt: now
            });
          }
        }
      );
    });
  }

  async markMessageAsSent(messageId: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.db.run(
        `UPDATE birthday_messages SET sent = TRUE, sent_at = ? WHERE id = ?`,
        [new Date().toISOString(), messageId],
        (err) => {
          if (err) {
            reject(err);
          } else {
            resolve();
          }
        }
      );
    });
  }

  async incrementRetryCount(messageId: string): Promise<void> {
    return new Promise((resolve, reject) => {
      this.db.run(
        `UPDATE birthday_messages SET retry_count = retry_count + 1 WHERE id = ?`,
        [messageId],
        (err) => {
          if (err) {
            reject(err);
          } else {
            resolve();
          }
        }
      );
    });
  }

  async getPendingMessages(dateRange: string[]): Promise<(BirthdayMessage & { user: User })[]> {
    const placeholders = dateRange.map(() => '?').join(',');
    
    return new Promise((resolve, reject) => {
      this.db.all(
        `SELECT bm.*, u.first_name, u.last_name, u.birthday, u.timezone, u.created_at as user_created_at, u.updated_at as user_updated_at
         FROM birthday_messages bm
         JOIN users u ON bm.user_id = u.id
         WHERE bm.scheduled_date IN (${placeholders}) AND bm.sent = FALSE AND bm.retry_count < 3`,
        dateRange,
        (err, rows: any[]) => {
          if (err) {
            reject(err);
          } else {
            const messages = rows.map(row => ({
              id: row.id,
              userId: row.user_id,
              scheduledDate: row.scheduled_date,
              sent: row.sent,
              sentAt: row.sent_at ? new Date(row.sent_at) : undefined,
              retryCount: row.retry_count,
              createdAt: new Date(row.created_at),
              user: {
                id: row.user_id,
                firstName: row.first_name,
                lastName: row.last_name,
                birthday: row.birthday,
                timezone: row.timezone,
                createdAt: new Date(row.user_created_at),
                updatedAt: new Date(row.user_updated_at)
              }
            }));
            resolve(messages);
          }
        }
      );
    });
  }

  close(): void {
    this.db.close();
  }
}

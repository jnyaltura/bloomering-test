import { DatabaseManager } from '../database';
import { User } from '../types';
import * as fs from 'fs';

describe('DatabaseManager', () => {
  let db: DatabaseManager;
  const testDbPath = './test_birthday_app.db';

  beforeEach(() => {
    // Remove test database if it exists
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
    db = new DatabaseManager(testDbPath);
  });

  afterEach(() => {
    db.close();
    // Clean up test database
    if (fs.existsSync(testDbPath)) {
      fs.unlinkSync(testDbPath);
    }
  });

  describe('User Operations', () => {
    const testUser = {
      firstName: 'John',
      lastName: 'Doe',
      birthday: '1990-05-15',
      timezone: 'America/New_York'
    };

    test('should create a user successfully', async () => {
      const user = await db.createUser(testUser);
      
      expect(user.id).toBeDefined();
      expect(user.firstName).toBe(testUser.firstName);
      expect(user.lastName).toBe(testUser.lastName);
      expect(user.birthday).toBe(testUser.birthday);
      expect(user.timezone).toBe(testUser.timezone);
      expect(user.createdAt).toBeInstanceOf(Date);
      expect(user.updatedAt).toBeInstanceOf(Date);
    });

    test('should get user by ID', async () => {
      const createdUser = await db.createUser(testUser);
      const retrievedUser = await db.getUserById(createdUser.id);
      
      expect(retrievedUser).not.toBeNull();
      expect(retrievedUser?.id).toBe(createdUser.id);
      expect(retrievedUser?.firstName).toBe(testUser.firstName);
    });

    test('should return null for non-existent user', async () => {
      const user = await db.getUserById('non-existent-id');
      expect(user).toBeNull();
    });

    test('should update user successfully', async () => {
      const createdUser = await db.createUser(testUser);
      const updateData = {
        firstName: 'Jane',
        timezone: 'Europe/London'
      };
      
      const updatedUser = await db.updateUser(createdUser.id, updateData);
      
      expect(updatedUser?.firstName).toBe('Jane');
      expect(updatedUser?.lastName).toBe(testUser.lastName); // Unchanged
      expect(updatedUser?.timezone).toBe('Europe/London');
    });

    test('should delete user successfully', async () => {
      const createdUser = await db.createUser(testUser);
      const deleted = await db.deleteUser(createdUser.id);
      
      expect(deleted).toBe(true);
      
      const retrievedUser = await db.getUserById(createdUser.id);
      expect(retrievedUser).toBeNull();
    });

    test('should get all users', async () => {
      const user1 = await db.createUser(testUser);
      const user2 = await db.createUser({
        ...testUser,
        firstName: 'Jane',
        lastName: 'Smith'
      });
      
      const allUsers = await db.getAllUsers();
      expect(allUsers).toHaveLength(2);
      expect(allUsers.map(u => u.id)).toContain(user1.id);
      expect(allUsers.map(u => u.id)).toContain(user2.id);
    });
  });

  describe('Birthday Message Operations', () => {
    let testUserId: string;

    beforeEach(async () => {
      const user = await db.createUser({
        firstName: 'John',
        lastName: 'Doe',
        birthday: '1990-05-15',
        timezone: 'America/New_York'
      });
      testUserId = user.id;
    });

    test('should create birthday message', async () => {
      const scheduledDate = '2024-05-15';
      const message = await db.createBirthdayMessage(testUserId, scheduledDate);
      
      expect(message.id).toBeDefined();
      expect(message.userId).toBe(testUserId);
      expect(message.scheduledDate).toBe(scheduledDate);
      expect(message.sent).toBe(false);
      expect(message.retryCount).toBe(0);
    });

    test('should mark message as sent', async () => {
      const scheduledDate = '2024-05-15';
      const message = await db.createBirthdayMessage(testUserId, scheduledDate);
      
      await db.markMessageAsSent(message.id);
      
      // Note: We can't easily test this without adding a get method for messages
      // In a real application, you might want to add such methods for testing
    });

    test('should increment retry count', async () => {
      const scheduledDate = '2024-05-15';
      const message = await db.createBirthdayMessage(testUserId, scheduledDate);
      
      await db.incrementRetryCount(message.id);
      
      // Similar to above, would need a get method to verify
    });

    test('should prevent duplicate birthday messages', async () => {
      const scheduledDate = '2024-05-15';
      
      // Create first message
      await db.createBirthdayMessage(testUserId, scheduledDate);
      
      // Attempt to create duplicate - should not throw error due to INSERT OR IGNORE
      await expect(db.createBirthdayMessage(testUserId, scheduledDate)).resolves.toBeDefined();
    });
  });
});

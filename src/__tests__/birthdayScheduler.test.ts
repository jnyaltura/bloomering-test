import { BirthdayScheduler } from '../birthdayScheduler';
import { DatabaseManager } from '../database';
import { User } from '../types';
import axios from 'axios';
import moment from 'moment-timezone';

// Mock axios
jest.mock('axios');
const mockedAxios = axios as jest.Mocked<typeof axios>;

// Mock moment-timezone
jest.mock('moment-timezone', () => {
  const actualMoment = jest.requireActual('moment-timezone');
  return {
    ...actualMoment,
    tz: jest.fn().mockImplementation((date?: any, timezone?: string) => {
      if (typeof date === 'string' && date.includes('2024-05-15')) {
        // Mock user's birthday in their timezone
        return {
          format: jest.fn().mockReturnValue('2024-05-15'),
          isBefore: jest.fn().mockReturnValue(false), // Past 9 AM
          year: jest.fn().mockReturnValue(2024)
        };
      }
      return actualMoment.tz(date, timezone);
    })
  };
});

describe('BirthdayScheduler', () => {
  let scheduler: BirthdayScheduler;
  let mockDb: jest.Mocked<DatabaseManager>;
  const testWebhookUrl = 'https://test-webhook.com';

  beforeEach(() => {
    // Create mock database
    mockDb = {
      getAllUsers: jest.fn(),
      createBirthdayMessage: jest.fn(),
      getPendingMessages: jest.fn(),
      markMessageAsSent: jest.fn(),
      incrementRetryCount: jest.fn(),
      close: jest.fn(),
      createUser: jest.fn(),
      updateUser: jest.fn(),
      deleteUser: jest.fn(),
      getUserById: jest.fn()
    } as jest.Mocked<DatabaseManager>;

    scheduler = new BirthdayScheduler(mockDb, testWebhookUrl);
    
    // Reset mocks
    jest.clearAllMocks();
    mockedAxios.post.mockClear();
  });

  describe('scheduleUpcomingBirthdays', () => {
    test('should schedule birthdays for all users', async () => {
      const mockUsers: User[] = [
        {
          id: 'user1',
          firstName: 'John',
          lastName: 'Doe',
          birthday: '05-15',
          timezone: 'America/New_York',
          createdAt: new Date(),
          updatedAt: new Date()
        },
        {
          id: 'user2',
          firstName: 'Jane',
          lastName: 'Smith',
          birthday: '12-25',
          timezone: 'Europe/London',
          createdAt: new Date(),
          updatedAt: new Date()
        }
      ];

      mockDb.getAllUsers.mockResolvedValue(mockUsers);
      mockDb.createBirthdayMessage.mockResolvedValue({
        id: 'msg1',
        userId: 'user1',
        scheduledDate: '2024-05-15',
        sent: false,
        retryCount: 0,
        createdAt: new Date()
      });

      await scheduler.scheduleUpcomingBirthdays();

      expect(mockDb.getAllUsers).toHaveBeenCalledTimes(1);
      expect(mockDb.createBirthdayMessage).toHaveBeenCalledTimes(4); // 2 users × 2 years
    });
  });

  describe('processPendingMessages', () => {
    test('should process pending birthday messages', async () => {
      const mockPendingMessages = [
        {
          id: 'msg1',
          userId: 'user1',
          scheduledDate: '2024-05-15',
          sent: false,
          retryCount: 0,
          createdAt: new Date(),
          user: {
            id: 'user1',
            firstName: 'John',
            lastName: 'Doe',
            birthday: '05-15',
            timezone: 'America/New_York',
            createdAt: new Date(),
            updatedAt: new Date()
          }
        }
      ];

      mockDb.getPendingMessages.mockResolvedValue(mockPendingMessages);
      mockedAxios.post.mockResolvedValue({ data: 'success' });

      // Mock moment to return current time as user's birthday at 9 AM
      const mockMoment = {
        format: jest.fn().mockReturnValue('05-15'),
        isBefore: jest.fn().mockReturnValue(false), // Past 9 AM
        year: jest.fn().mockReturnValue(2024)
      };
      
      (moment.tz as jest.Mock).mockReturnValue(mockMoment);

      await scheduler.processPendingMessages();

      expect(mockDb.getPendingMessages).toHaveBeenCalledTimes(1);
      expect(mockedAxios.post).toHaveBeenCalledWith(
        testWebhookUrl,
        { message: 'Hey, John Doe it\'s your birthday' },
        {
          timeout: 10000,
          headers: { 'Content-Type': 'application/json' }
        }
      );
      expect(mockDb.markMessageAsSent).toHaveBeenCalledWith('msg1');
    });

    test('should increment retry count on failure', async () => {
      const mockPendingMessages = [
        {
          id: 'msg1',
          userId: 'user1',
          scheduledDate: '2024-05-15',
          sent: false,
          retryCount: 0,
          createdAt: new Date(),
          user: {
            id: 'user1',
            firstName: 'John',
            lastName: 'Doe',
            birthday: '05-15',
            timezone: 'America/New_York',
            createdAt: new Date(),
            updatedAt: new Date()
          }
        }
      ];

      mockDb.getPendingMessages.mockResolvedValue(mockPendingMessages);
      mockedAxios.post.mockRejectedValue(new Error('Network error'));

      // Mock moment for birthday processing
      const mockMoment = {
        format: jest.fn().mockReturnValue('05-15'),
        isBefore: jest.fn().mockReturnValue(false),
        year: jest.fn().mockReturnValue(2024)
      };
      
      (moment.tz as jest.Mock).mockReturnValue(mockMoment);

      await scheduler.processPendingMessages();

      expect(mockDb.incrementRetryCount).toHaveBeenCalledWith('msg1');
      expect(mockDb.markMessageAsSent).not.toHaveBeenCalled();
    });
  });

  describe('handleUserUpdate', () => {
    test('should reschedule birthdays when birthday or timezone changes', async () => {
      const oldUser: User = {
        id: 'user1',
        firstName: 'John',
        lastName: 'Doe',
        birthday: '05-15',
        timezone: 'America/New_York',
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const newUser: User = {
        ...oldUser,
        birthday: '06-15', // Birthday changed
        timezone: 'Europe/London' // Timezone changed
      };

      mockDb.createBirthdayMessage.mockResolvedValue({
        id: 'msg1',
        userId: 'user1',
        scheduledDate: '2024-06-15',
        sent: false,
        retryCount: 0,
        createdAt: new Date()
      });

      await scheduler.handleUserUpdate('user1', oldUser, newUser);

      expect(mockDb.createBirthdayMessage).toHaveBeenCalledTimes(2); // Current year + next year
    });

    test('should not reschedule when only name changes', async () => {
      const oldUser: User = {
        id: 'user1',
        firstName: 'John',
        lastName: 'Doe',
        birthday: '05-15',
        timezone: 'America/New_York',
        createdAt: new Date(),
        updatedAt: new Date()
      };

      const newUser: User = {
        ...oldUser,
        firstName: 'Johnny' // Only name changed
      };

      await scheduler.handleUserUpdate('user1', oldUser, newUser);

      expect(mockDb.createBirthdayMessage).not.toHaveBeenCalled();
    });
  });
});

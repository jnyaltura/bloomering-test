import express from 'express';
import { DatabaseManager } from './database';
import { BirthdayScheduler } from './birthdayScheduler';
import { CreateUserRequest, UpdateUserRequest } from './types';

export class UserController {
  private db: DatabaseManager;
  private scheduler: BirthdayScheduler;

  constructor(db: DatabaseManager, scheduler: BirthdayScheduler) {
    this.db = db;
    this.scheduler = scheduler;
  }

  async createUser(req: express.Request, res: express.Response): Promise<void> {
    try {
      const { firstName, lastName, birthday, timezone }: CreateUserRequest = req.body;

      if (!firstName || !lastName || !birthday || !timezone) {
        res.status(400).json({
          error: 'Missing required fields: firstName, lastName, birthday, timezone'
        });
        return;
      }

      const birthdayRegex = /^\d{4}-\d{2}-\d{2}$/;
      if (!birthdayRegex.test(birthday)) {
        res.status(400).json({
          error: 'Birthday must be in YYYY-MM-DD format'
        });
        return;
      }

      try {
        const moment = require('moment-timezone');
        if (!moment.tz.zone(timezone)) {
          throw new Error('Invalid timezone');
        }
      } catch (error) {
        res.status(400).json({
          error: 'Invalid timezone. Please use a valid timezone identifier (e.g., America/New_York)'
        });
        return;
      }

      const user = await this.db.createUser({
        firstName,
        lastName,
        birthday,
        timezone
      });

      await this.scheduler.scheduleUpcomingBirthdays();

      res.status(201).json({
        message: 'User created successfully',
        user: {
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          birthday: user.birthday,
          timezone: user.timezone,
          createdAt: user.createdAt
        }
      });
    } catch (error) {
      console.error('Error creating user:', error);
      res.status(500).json({
        error: 'Internal server error'
      });
    }
  }

  /**
   * Update an existing user
   */
  async updateUser(req: express.Request, res: express.Response): Promise<void> {
    try {
      const userId = req.params.id;
      const updateData: UpdateUserRequest = req.body;

      if (!userId) {
        res.status(400).json({
          error: 'User ID is required'
        });
        return;
      }

      // Get the current user data
      const oldUser = await this.db.getUserById(userId);
      if (!oldUser) {
        res.status(404).json({
          error: 'User not found'
        });
        return;
      }

      // Validate birthday format if provided
      if (updateData.birthday) {
        const birthdayRegex = /^\d{4}-\d{2}-\d{2}$/;
        if (!birthdayRegex.test(updateData.birthday)) {
          res.status(400).json({
            error: 'Birthday must be in YYYY-MM-DD format'
          });
          return;
        }
      }

      // Validate timezone if provided
      if (updateData.timezone) {
        try {
          const moment = require('moment-timezone');
          if (!moment.tz.zone(updateData.timezone)) {
            throw new Error('Invalid timezone');
          }
        } catch (error) {
          res.status(400).json({
            error: 'Invalid timezone. Please use a valid timezone identifier (e.g., America/New_York)'
          });
          return;
        }
      }

      const updatedUser = await this.db.updateUser(userId, updateData);

      if (!updatedUser) {
        res.status(404).json({
          error: 'User not found'
        });
        return;
      }

      // Handle birthday/timezone changes
      await this.scheduler.handleUserUpdate(userId, oldUser, updatedUser);

      res.json({
        message: 'User updated successfully',
        user: {
          id: updatedUser.id,
          firstName: updatedUser.firstName,
          lastName: updatedUser.lastName,
          birthday: updatedUser.birthday,
          timezone: updatedUser.timezone,
          updatedAt: updatedUser.updatedAt
        }
      });
    } catch (error) {
      console.error('Error updating user:', error);
      res.status(500).json({
        error: 'Internal server error'
      });
    }
  }

  /**
   * Delete a user
   */
  async deleteUser(req: express.Request, res: express.Response): Promise<void> {
    try {
      const userId = req.params.id;

      if (!userId) {
        res.status(400).json({
          error: 'User ID is required'
        });
        return;
      }

      const deleted = await this.db.deleteUser(userId);

      if (!deleted) {
        res.status(404).json({
          error: 'User not found'
        });
        return;
      }

      res.json({
        message: 'User deleted successfully'
      });
    } catch (error) {
      console.error('Error deleting user:', error);
      res.status(500).json({
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get user by ID (for testing purposes)
   */
  async getUser(req: express.Request, res: express.Response): Promise<void> {
    try {
      const userId = req.params.id;
      const user = await this.db.getUserById(userId);

      if (!user) {
        res.status(404).json({
          error: 'User not found'
        });
        return;
      }

      res.json({
        user: {
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          birthday: user.birthday,
          timezone: user.timezone,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt
        }
      });
    } catch (error) {
      console.error('Error getting user:', error);
      res.status(500).json({
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get all users (for debugging purposes)
   */
  async getAllUsers(req: express.Request, res: express.Response): Promise<void> {
    try {
      const users = await this.db.getAllUsers();
      res.json({
        users: users.map(user => ({
          id: user.id,
          firstName: user.firstName,
          lastName: user.lastName,
          birthday: user.birthday,
          timezone: user.timezone,
          createdAt: user.createdAt,
          updatedAt: user.updatedAt
        }))
      });
    } catch (error) {
      console.error('Error getting users:', error);
      res.status(500).json({
        error: 'Internal server error'
      });
    }
  }

  /**
   * Get upcoming birthdays (for monitoring)
   */
  async getUpcomingBirthdays(req: express.Request, res: express.Response): Promise<void> {
    try {
      const days = parseInt(req.query.days as string) || 7;
      const upcomingBirthdays = await this.scheduler.getUpcomingBirthdays(days);
      
      res.json({
        upcomingBirthdays: upcomingBirthdays.map(item => ({
          user: {
            id: item.user.id,
            firstName: item.user.firstName,
            lastName: item.user.lastName,
            timezone: item.user.timezone
          },
          scheduledDate: item.scheduledDate,
          sent: item.sent
        }))
      });
    } catch (error) {
      console.error('Error getting upcoming birthdays:', error);
      res.status(500).json({
        error: 'Internal server error'
      });
    }
  }
}

import moment from 'moment-timezone';
import axios from 'axios';
import { DatabaseManager } from './database';
import { User, BirthdayMessage } from './types';

export class BirthdayScheduler {
  private db: DatabaseManager;
  private webhookUrl: string;

  constructor(db: DatabaseManager, webhookUrl?: string) {
    this.db = db;
    this.webhookUrl = webhookUrl || process.env.WEBHOOK_URL || 'https://hookb.in/0Q6QMQeO2QtPyNE73Xdy';
  }

  async scheduleUpcomingBirthdays(): Promise<void> {
    const users = await this.db.getAllUsers();
    const currentYear = moment().year();
    const nextYear = currentYear + 1;

    for (const user of users) {
      await this.scheduleBirthdayForUser(user, currentYear);
      await this.scheduleBirthdayForUser(user, nextYear);
    }
  }

  private async scheduleBirthdayForUser(user: User, year: number): Promise<void> {
    const birthdayThisYear = moment.tz(`${year}-${user.birthday.slice(5)}`, user.timezone);
    const scheduledDate = birthdayThisYear.format('YYYY-MM-DD');

    try {
      await this.db.createBirthdayMessage(user.id, scheduledDate);
    } catch (error) {
      console.log(`Birthday message already scheduled for user ${user.id} on ${scheduledDate}`);
    }
  }

  async processPendingMessages(): Promise<void> {
    const today = moment();
    const dateRange = [];

    for (let i = 6; i >= 0; i--) {
      const date = moment().subtract(i, 'days').format('YYYY-MM-DD');
      dateRange.push(date);
    }

    const pendingMessages = await this.db.getPendingMessages(dateRange);

    for (const messageData of pendingMessages) {
      await this.processSingleMessage(messageData);
    }
  }

  private async processSingleMessage(messageData: BirthdayMessage & { user: User }): Promise<void> {
    const { user } = messageData;
    
    const userNow = moment.tz(user.timezone);
    const birthdayDate = moment.tz(messageData.scheduledDate, user.timezone);
    
    const isUsersBirthday = userNow.format('MM-DD') === birthdayDate.format('MM-DD');
    
    if (!isUsersBirthday) {
      return;
    }

    const nineAM = moment.tz(messageData.scheduledDate + ' 09:00', user.timezone);
    
    if (userNow.isBefore(nineAM)) {
      return;
    }

    try {
      await this.sendBirthdayMessage(user);
      await this.db.markMessageAsSent(messageData.id);
      console.log(`Birthday message sent successfully to ${user.firstName} ${user.lastName}`);
    } catch (error) {
      console.error(`Failed to send birthday message to ${user.firstName} ${user.lastName}:`, error);
      await this.db.incrementRetryCount(messageData.id);
    }
  }

  private async sendBirthdayMessage(user: User): Promise<void> {
    const message = `Hey, ${user.firstName} ${user.lastName} it's your birthday`;
    
    await axios.post(this.webhookUrl, {
      message: message
    }, {
      timeout: 10000,
      headers: {
        'Content-Type': 'application/json'
      }
    });
  }

  async handleUserUpdate(userId: string, oldUser: User, newUser: User): Promise<void> {
    const birthdayChanged = oldUser.birthday !== newUser.birthday;
    const timezoneChanged = oldUser.timezone !== newUser.timezone;

    if (birthdayChanged || timezoneChanged) {
      const currentYear = moment().year();
      const nextYear = currentYear + 1;
      
      await this.scheduleBirthdayForUser(newUser, currentYear);
      await this.scheduleBirthdayForUser(newUser, nextYear);
    }
  }

  async getUpcomingBirthdays(days: number = 7): Promise<{ user: User; scheduledDate: string; sent: boolean }[]> {
    const dateRange = [];
    for (let i = 0; i < days; i++) {
      const date = moment().add(i, 'days').format('YYYY-MM-DD');
      dateRange.push(date);
    }

    const messages = await this.db.getPendingMessages(dateRange);
    return messages.map(msg => ({
      user: msg.user,
      scheduledDate: msg.scheduledDate,
      sent: msg.sent
    }));
  }
}

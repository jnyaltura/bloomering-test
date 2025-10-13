export interface User {
  id: string;
  firstName: string;
  lastName: string;
  birthday: string; // YYYY-MM-DD format
  timezone: string; // e.g., 'America/New_York', 'Australia/Melbourne'
  createdAt: Date;
  updatedAt: Date;
}

export interface BirthdayMessage {
  id: string;
  userId: string;
  scheduledDate: string; // YYYY-MM-DD format
  sent: boolean;
  sentAt?: Date;
  retryCount: number;
  createdAt: Date;
}

export interface CreateUserRequest {
  firstName: string;
  lastName: string;
  birthday: string; // YYYY-MM-DD format
  timezone: string;
}

export interface UpdateUserRequest {
  firstName?: string;
  lastName?: string;
  birthday?: string;
  timezone?: string;
}

export interface WebhookMessage {
  message: string;
}

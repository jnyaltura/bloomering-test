# Birthday Scheduler API

A TypeScript Node.js application that sends personalized birthday messages to users at 9 AM in their local timezone.

## Features

- ✅ **User Management**: Create, update, and delete users with birthday and timezone information
- ✅ **Timezone Support**: Handles multiple timezones using moment-timezone
- ✅ **Scheduled Messages**: Automatically sends birthday messages at 9 AM local time
- ✅ **Recovery System**: Recovers and sends missed messages if the service was down
- ✅ **Race Condition Protection**: Prevents duplicate messages
- ✅ **Retry Logic**: Retries failed messages up to 3 times
- ✅ **Scalable Architecture**: Designed for extensibility and high throughput
- ✅ **Comprehensive Testing**: Unit tests for core functionality

## API Endpoints

### User Management

#### Create User
```http
POST /user
Content-Type: application/json

{
  "firstName": "John",
  "lastName": "Doe", 
  "birthday": "1990-05-15",
  "timezone": "America/New_York"
}
```

#### Update User
```http
PUT /user/:id
Content-Type: application/json

{
  "firstName": "Johnny",
  "timezone": "Europe/London"
}
```

#### Delete User
```http
DELETE /user/:id
```

### Additional Endpoints

#### Get User
```http
GET /user/:id
```

#### Get All Users
```http
GET /users
```

#### Get Upcoming Birthdays
```http
GET /upcoming-birthdays?days=7
```

#### Manual Birthday Check (Testing)
```http
POST /trigger-birthday-check
```

#### Health Check
```http
GET /health
```

## Installation & Setup

### Prerequisites
- Node.js 16+ 
- npm or yarn

### Install Dependencies
```bash
npm install
```

### Environment Configuration
1. Copy `.env.example` to `.env`
2. Update `WEBHOOK_URL` with your Hookbin URL:
   - Visit https://hookb.in/
   - Create a new bin
   - Copy the URL and update `.env`

### Build & Run

#### Development Mode
```bash
npm run dev
```

#### Production Build
```bash
npm run build
npm start
```

### Testing
```bash
npm test
```

## Architecture & Design

### Core Components

1. **DatabaseManager** (`src/database.ts`)
   - SQLite database operations
   - User and birthday message CRUD operations
   - Prevents duplicate message scheduling

2. **BirthdayScheduler** (`src/birthdayScheduler.ts`) 
   - Timezone-aware birthday processing
   - Message recovery and retry logic
   - Scalable message processing

3. **UserController** (`src/userController.ts`)
   - REST API endpoints
   - Input validation
   - Error handling

4. **Main Application** (`src/index.ts`)
   - Express.js server setup
   - Cron job scheduling
   - Graceful shutdown handling

### Database Schema

#### Users Table
- `id` (TEXT PRIMARY KEY)
- `first_name` (TEXT)
- `last_name` (TEXT) 
- `birthday` (TEXT, YYYY-MM-DD format)
- `timezone` (TEXT, e.g. 'America/New_York')
- `created_at` (DATETIME)
- `updated_at` (DATETIME)

#### Birthday Messages Table
- `id` (TEXT PRIMARY KEY)
- `user_id` (TEXT, Foreign Key)
- `scheduled_date` (TEXT, YYYY-MM-DD)
- `sent` (BOOLEAN)
- `sent_at` (DATETIME)
- `retry_count` (INTEGER)
- `created_at` (DATETIME)
- Unique constraint on (user_id, scheduled_date)

### Cron Jobs

1. **Message Processing**: Runs every minute
   - Checks for pending birthday messages
   - Validates timezone and time conditions
   - Sends messages via webhook

2. **Birthday Scheduling**: Runs daily at midnight
   - Schedules upcoming birthday messages
   - Handles year transitions

### Scalability Considerations

1. **Database Indexing**: Optimized queries with strategic indexes
2. **Race Condition Prevention**: UNIQUE constraints prevent duplicates
3. **Retry Logic**: Failed messages retry up to 3 times
4. **Batch Processing**: Processes multiple messages efficiently
5. **Extensible Design**: Easy to add new message types (anniversaries, etc.)

### Message Recovery

The system handles service downtime by:
- Checking past 7 days for unsent messages
- Processing messages if it's still the user's birthday in their timezone
- Maintaining retry counts to prevent infinite loops

### Timezone Handling

- Uses `moment-timezone` for accurate timezone calculations
- Validates timezone identifiers on user creation/update
- Calculates 9 AM in user's local timezone for message delivery

## Testing Strategy

### Unit Tests
- Database operations (CRUD, constraints)
- Birthday scheduling logic
- Message processing with mocks
- Timezone calculations

### Test Coverage
```bash
npm run test:cov
```

## Production Considerations

### AWS Deployment Options

1. **AWS Lambda + RDS**
   - Serverless functions for API endpoints
   - CloudWatch Events for cron jobs
   - RDS/Aurora for database

2. **ECS/Fargate + RDS**
   - Containerized application
   - Auto-scaling capabilities
   - Managed database service

3. **EC2 + RDS**
   - Traditional server deployment
   - Full control over environment

### Environment Variables

```bash
PORT=3000
WEBHOOK_URL=https://hookb.in/your-hookbin-id
DB_PATH=./birthday_app.db
NODE_ENV=production
```

### Monitoring & Logging

- Health check endpoint for load balancers
- Structured logging for debugging
- Error tracking for failed message deliveries

### Security

- Input validation on all endpoints
- SQL injection prevention with parameterized queries
- Rate limiting (recommended for production)
- HTTPS enforcement (recommended for production)

## Example Usage

### Create a User
```bash
curl -X POST http://localhost:3000/user \
  -H "Content-Type: application/json" \
  -d '{
    "firstName": "Alice",
    "lastName": "Johnson", 
    "birthday": "1992-03-20",
    "timezone": "Australia/Melbourne"
  }'
```

### Update User Timezone
```bash
curl -X PUT http://localhost:3000/user/USER_ID \
  -H "Content-Type: application/json" \
  -d '{
    "timezone": "Europe/Paris"
  }'
```

### Check Upcoming Birthdays
```bash
curl http://localhost:3000/upcoming-birthdays?days=30
```

## License

This project is licensed under the UNLICENSED License.
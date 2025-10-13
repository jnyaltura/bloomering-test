import express from 'express';
import * as cron from 'node-cron';
import { DatabaseManager } from './database';
import { BirthdayScheduler } from './birthdayScheduler';
import { UserController } from './userController';

class BirthdayApp {
  private app: express.Application;
  private db: DatabaseManager;
  private scheduler: BirthdayScheduler;
  private userController: UserController;
  private port: number;

  constructor(port: number = 3000, webhookUrl?: string) {
    this.port = port;
    this.app = express();
    this.db = new DatabaseManager();
    this.scheduler = new BirthdayScheduler(this.db, webhookUrl);
    this.userController = new UserController(this.db, this.scheduler);
    
    this.setupMiddleware();
    this.setupRoutes();
    this.setupCronJobs();
  }

  private setupMiddleware(): void {
    this.app.use(express.json());
    this.app.use(express.urlencoded({ extended: true }));
    
    this.app.use((req, res, next) => {
      res.header('Access-Control-Allow-Origin', '*');
      res.header('Access-Control-Allow-Methods', 'GET, POST, PUT, DELETE');
      res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
      next();
    });

    this.app.use((req, res, next) => {
      console.log(`${new Date().toISOString()} - ${req.method} ${req.path}`);
      next();
    });
  }

  private setupRoutes(): void {
    this.app.get('/health', (req, res) => {
      res.json({ 
        status: 'healthy', 
        timestamp: new Date().toISOString(),
        version: '1.0.0'
      });
    });

    this.app.post('/user', this.userController.createUser.bind(this.userController));
    this.app.put('/user/:id', this.userController.updateUser.bind(this.userController));
    this.app.delete('/user/:id', this.userController.deleteUser.bind(this.userController));
    
    this.app.get('/user/:id', this.userController.getUser.bind(this.userController));
    this.app.get('/users', this.userController.getAllUsers.bind(this.userController));
    this.app.get('/upcoming-birthdays', this.userController.getUpcomingBirthdays.bind(this.userController));

    this.app.post('/trigger-birthday-check', async (req, res) => {
      try {
        await this.scheduler.processPendingMessages();
        res.json({ message: 'Birthday check triggered successfully' });
      } catch (error) {
        console.error('Error triggering birthday check:', error);
        res.status(500).json({ error: 'Failed to trigger birthday check' });
      }
    });

    this.app.use('*', (req, res) => {
      res.status(404).json({
        error: 'Route not found',
        path: req.originalUrl,
        method: req.method
      });
    });

    this.app.use((err: Error, req: express.Request, res: express.Response, next: express.NextFunction) => {
      console.error('Unhandled error:', err);
      res.status(500).json({
        error: 'Internal server error',
        message: err.message
      });
    });
  }

  private setupCronJobs(): void {
    cron.schedule('* * * * *', async () => {
      try {
        console.log('Running birthday message check...');
        await this.scheduler.processPendingMessages();
      } catch (error) {
        console.error('Error in birthday message cron job:', error);
      }
    });

    cron.schedule('0 0 * * *', async () => {
      try {
        console.log('Scheduling upcoming birthdays...');
        await this.scheduler.scheduleUpcomingBirthdays();
      } catch (error) {
        console.error('Error in birthday scheduling cron job:', error);
      }
    });

    console.log('Cron jobs scheduled:');
    console.log('- Birthday message check: Every minute');
    console.log('- Birthday scheduling: Daily at midnight');
  }

  public async start(): Promise<void> {
    try {
      console.log('Scheduling initial upcoming birthdays...');
      await this.scheduler.scheduleUpcomingBirthdays();

      this.app.listen(this.port, () => {
        console.log(`🎂 Birthday Scheduler API is running on port ${this.port}`);
        console.log(`📅 Health check: http://localhost:${this.port}/health`);
        console.log(`👥 API endpoints:`);
        console.log(`   POST   /user              - Create user`);
        console.log(`   PUT    /user/:id          - Update user`);
        console.log(`   DELETE /user/:id          - Delete user`);
        console.log(`   GET    /user/:id          - Get user by ID`);
        console.log(`   GET    /users             - Get all users`);
        console.log(`   GET    /upcoming-birthdays - Get upcoming birthdays`);
        console.log(`   POST   /trigger-birthday-check - Manual birthday check`);
      });
    } catch (error) {
      console.error('Failed to start the application:', error);
      process.exit(1);
    }
  }

  public stop(): void {
    this.db.close();
    console.log('Application stopped and database connection closed.');
  }
}

process.on('SIGINT', () => {
  console.log('Received SIGINT, shutting down gracefully...');
  process.exit(0);
});

process.on('SIGTERM', () => {
  console.log('Received SIGTERM, shutting down gracefully...');
  process.exit(0);
});

const app = new BirthdayApp(
  parseInt(process.env.PORT || '3000'),
  process.env.WEBHOOK_URL
);

app.start().catch((error) => {
  console.error('Failed to start application:', error);
  process.exit(1);
});

export default BirthdayApp;

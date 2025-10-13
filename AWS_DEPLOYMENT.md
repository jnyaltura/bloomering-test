# Birthday Scheduler - AWS Deployment Guide

## AWS Lambda + RDS Deployment

This application can be deployed on AWS using serverless architecture for high scalability and cost-effectiveness.

### Architecture Overview

```
API Gateway → Lambda Functions → RDS (PostgreSQL) ← CloudWatch Events
                                        ↓
                                 Webhook (Hookbin)
```

### Prerequisites

1. AWS CLI configured
2. Node.js 18+
3. Serverless Framework (`npm install -g serverless`)

### Setup Steps

#### 1. Install Serverless Dependencies

```bash
npm install --save-dev serverless serverless-offline serverless-webpack
```

#### 2. Create Serverless Configuration

Create `serverless.yml`:

```yaml
service: birthday-scheduler

provider:
  name: aws
  runtime: nodejs18.x
  region: us-east-1
  stage: ${opt:stage, 'dev'}
  
  environment:
    DB_HOST: ${env:DB_HOST}
    DB_NAME: ${env:DB_NAME}
    DB_USER: ${env:DB_USER}
    DB_PASSWORD: ${env:DB_PASSWORD}
    WEBHOOK_URL: ${env:WEBHOOK_URL}
    
  iamRoleStatements:
    - Effect: Allow
      Action:
        - rds:*
      Resource: "*"

functions:
  api:
    handler: dist/lambda.handler
    events:
      - http:
          path: /{proxy+}
          method: ANY
          cors: true
      - http:
          path: /
          method: ANY
          cors: true
    timeout: 30
    
  cronProcessor:
    handler: dist/lambda.cronHandler
    events:
      - schedule: rate(1 minute)
    timeout: 300

  dailyScheduler:
    handler: dist/lambda.dailyHandler
    events:
      - schedule: cron(0 0 * * ? *)
    timeout: 300

plugins:
  - serverless-webpack
  - serverless-offline

custom:
  webpack:
    webpackConfig: webpack.config.js
```

#### 3. Create Lambda Handlers

Create `src/lambda.ts`:

```typescript
import { APIGatewayProxyHandler, ScheduledHandler } from 'aws-lambda';
import serverlessExpress from '@vendia/serverless-express';
import { createApp } from './app';
import { DatabaseManager } from './database';
import { BirthdayScheduler } from './birthdayScheduler';

let serverlessExpressInstance: any;

// API Gateway handler
export const handler: APIGatewayProxyHandler = async (event, context) => {
  if (!serverlessExpressInstance) {
    const app = createApp();
    serverlessExpressInstance = serverlessExpress({ app });
  }
  return serverlessExpressInstance(event, context);
};

// Cron job handler for checking birthdays
export const cronHandler: ScheduledHandler = async (event, context) => {
  const db = new DatabaseManager();
  const scheduler = new BirthdayScheduler(db, process.env.WEBHOOK_URL);
  
  try {
    await scheduler.processPendingMessages();
    console.log('Birthday messages processed successfully');
  } catch (error) {
    console.error('Error processing birthday messages:', error);
    throw error;
  } finally {
    db.close();
  }
};

// Daily scheduler handler
export const dailyHandler: ScheduledHandler = async (event, context) => {
  const db = new DatabaseManager();
  const scheduler = new BirthdayScheduler(db, process.env.WEBHOOK_URL);
  
  try {
    await scheduler.scheduleUpcomingBirthdays();
    console.log('Upcoming birthdays scheduled successfully');
  } catch (error) {
    console.error('Error scheduling birthdays:', error);
    throw error;
  } finally {
    db.close();
  }
};
```

#### 4. Create RDS Database

```bash
# Create RDS PostgreSQL instance
aws rds create-db-instance \
  --db-instance-identifier birthday-scheduler-db \
  --db-instance-class db.t3.micro \
  --engine postgres \
  --master-username admin \
  --master-user-password YOUR_PASSWORD \
  --allocated-storage 20 \
  --vpc-security-group-ids sg-YOUR_SECURITY_GROUP
```

#### 5. Update Database Connection

Modify `src/database.ts` to use PostgreSQL:

```typescript
import { Pool } from 'pg';

export class DatabaseManager {
  private pool: Pool;

  constructor() {
    this.pool = new Pool({
      host: process.env.DB_HOST,
      port: 5432,
      database: process.env.DB_NAME,
      user: process.env.DB_USER,
      password: process.env.DB_PASSWORD,
      ssl: { rejectUnauthorized: false }
    });
    
    this.initializeTables();
  }
  
  // ... rest of the implementation
}
```

#### 6. Deploy

```bash
# Deploy to AWS
serverless deploy --stage prod

# Test the deployment
curl https://your-api-id.execute-api.region.amazonaws.com/prod/health
```

## Alternative: ECS Deployment

For containerized deployment, use AWS ECS with Fargate:

### 1. Build and Push Docker Image

```bash
# Build image
docker build -t birthday-scheduler .

# Tag for ECR
docker tag birthday-scheduler:latest your-account.dkr.ecr.region.amazonaws.com/birthday-scheduler:latest

# Push to ECR
aws ecr get-login-password --region region | docker login --username AWS --password-stdin your-account.dkr.ecr.region.amazonaws.com
docker push your-account.dkr.ecr.region.amazonaws.com/birthday-scheduler:latest
```

### 2. Create ECS Task Definition

```json
{
  "family": "birthday-scheduler",
  "networkMode": "awsvpc",
  "requiresCompatibilities": ["FARGATE"],
  "cpu": "256",
  "memory": "512",
  "executionRoleArn": "arn:aws:iam::account:role/ecsTaskExecutionRole",
  "containerDefinitions": [
    {
      "name": "birthday-scheduler",
      "image": "your-account.dkr.ecr.region.amazonaws.com/birthday-scheduler:latest",
      "portMappings": [
        {
          "containerPort": 3000,
          "protocol": "tcp"
        }
      ],
      "environment": [
        {
          "name": "NODE_ENV",
          "value": "production"
        },
        {
          "name": "WEBHOOK_URL",
          "value": "https://hookb.in/your-hookbin-id"
        }
      ],
      "logConfiguration": {
        "logDriver": "awslogs",
        "options": {
          "awslogs-group": "/ecs/birthday-scheduler",
          "awslogs-region": "us-east-1",
          "awslogs-stream-prefix": "ecs"
        }
      }
    }
  ]
}
```

### 3. Create ECS Service

```bash
aws ecs create-service \
  --cluster your-cluster \
  --service-name birthday-scheduler \
  --task-definition birthday-scheduler:1 \
  --desired-count 1 \
  --launch-type FARGATE \
  --network-configuration "awsvpcConfiguration={subnets=[subnet-12345],securityGroups=[sg-12345],assignPublicIp=ENABLED}"
```

## Monitoring and Maintenance

### CloudWatch Metrics

- Lambda function duration and errors
- RDS connection counts and query performance
- Custom metrics for birthday messages sent/failed

### Logging

- Structured JSON logging for better searchability
- Separate log groups for different components
- Error alerting via SNS

### Scaling Considerations

- Use Lambda concurrency limits to prevent overwhelming external APIs
- Implement exponential backoff for webhook retries
- Consider SQS for message queuing at high volume
- Use RDS read replicas for read-heavy workloads

### Security Best Practices

- Store secrets in AWS Systems Manager Parameter Store or Secrets Manager
- Use IAM roles with least privilege principle
- Enable VPC endpoints for secure communication
- Implement API Gateway throttling and authentication

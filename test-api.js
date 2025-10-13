#!/usr/bin/env node

/**
 * Test script to verify the Birthday Scheduler API
 * This script creates test users and demonstrates the API functionality
 */

const axios = require('axios');

const API_BASE_URL = 'http://localhost:3000';

// Test users with different timezones
const testUsers = [
  {
    firstName: 'Alice',
    lastName: 'Johnson',
    birthday: '1990-03-15',
    timezone: 'America/New_York'
  },
  {
    firstName: 'Bob',
    lastName: 'Smith', 
    birthday: '1985-07-22',
    timezone: 'Australia/Melbourne'
  },
  {
    firstName: 'Charlie',
    lastName: 'Brown',
    birthday: '1992-12-01',
    timezone: 'Europe/London'
  }
];

async function waitForServer(maxRetries = 30) {
  console.log('🔄 Waiting for server to start...');
  
  for (let i = 0; i < maxRetries; i++) {
    try {
      const response = await axios.get(`${API_BASE_URL}/health`);
      if (response.status === 200) {
        console.log('✅ Server is ready!');
        return true;
      }
    } catch (error) {
      console.log(`⏳ Attempt ${i + 1}/${maxRetries}: Server not ready yet...`);
      await new Promise(resolve => setTimeout(resolve, 1000));
    }
  }
  
  throw new Error('❌ Server failed to start within timeout period');
}

async function testAPI() {
  try {
    await waitForServer();

    console.log('\\n🧪 Starting API Tests\\n');

    // Test 1: Health check
    console.log('1️⃣ Testing health endpoint...');
    const healthResponse = await axios.get(`${API_BASE_URL}/health`);
    console.log('✅ Health check:', healthResponse.data);

    // Test 2: Create users
    console.log('\\n2️⃣ Creating test users...');
    const createdUsers = [];
    
    for (const userData of testUsers) {
      try {
        const response = await axios.post(`${API_BASE_URL}/user`, userData);
        createdUsers.push(response.data.user);
        console.log(`✅ Created user: ${userData.firstName} ${userData.lastName} (${userData.timezone})`);
      } catch (error) {
        console.error(`❌ Failed to create user ${userData.firstName}:`, error.response?.data || error.message);
      }
    }

    // Test 3: Get all users
    console.log('\\n3️⃣ Retrieving all users...');
    try {
      const usersResponse = await axios.get(`${API_BASE_URL}/users`);
      console.log(`✅ Found ${usersResponse.data.users.length} users`);
    } catch (error) {
      console.error('❌ Failed to get users:', error.response?.data || error.message);
    }

    // Test 4: Update a user
    if (createdUsers.length > 0) {
      console.log('\\n4️⃣ Updating user...');
      const userToUpdate = createdUsers[0];
      try {
        const updateResponse = await axios.put(`${API_BASE_URL}/user/${userToUpdate.id}`, {
          firstName: 'Updated Alice',
          timezone: 'Europe/Paris'
        });
        console.log('✅ Updated user:', updateResponse.data.user.firstName, 'timezone:', updateResponse.data.user.timezone);
      } catch (error) {
        console.error('❌ Failed to update user:', error.response?.data || error.message);
      }
    }

    // Test 5: Get upcoming birthdays
    console.log('\\n5️⃣ Checking upcoming birthdays...');
    try {
      const birthdaysResponse = await axios.get(`${API_BASE_URL}/upcoming-birthdays?days=30`);
      console.log(`✅ Found ${birthdaysResponse.data.upcomingBirthdays.length} upcoming birthdays in the next 30 days`);
    } catch (error) {
      console.error('❌ Failed to get upcoming birthdays:', error.response?.data || error.message);
    }

    // Test 6: Trigger birthday check manually
    console.log('\\n6️⃣ Triggering manual birthday check...');
    try {
      const triggerResponse = await axios.post(`${API_BASE_URL}/trigger-birthday-check`);
      console.log('✅ Birthday check triggered:', triggerResponse.data.message);
    } catch (error) {
      console.error('❌ Failed to trigger birthday check:', error.response?.data || error.message);
    }

    // Test 7: Delete a user
    if (createdUsers.length > 1) {
      console.log('\\n7️⃣ Deleting a user...');
      const userToDelete = createdUsers[1];
      try {
        const deleteResponse = await axios.delete(`${API_BASE_URL}/user/${userToDelete.id}`);
        console.log('✅ Deleted user:', deleteResponse.data.message);
      } catch (error) {
        console.error('❌ Failed to delete user:', error.response?.data || error.message);
      }
    }

    console.log('\\n🎉 All tests completed!');
    console.log('\\n📝 Notes:');
    console.log('- Users have been created with different timezones');
    console.log('- Birthday messages are scheduled automatically'); 
    console.log('- The cron job runs every minute to check for pending messages');
    console.log('- Update your .env file with a real Hookbin URL to test webhook delivery');

  } catch (error) {
    console.error('❌ Test failed:', error.message);
    process.exit(1);
  }
}

if (require.main === module) {
  testAPI();
}

module.exports = { testAPI };

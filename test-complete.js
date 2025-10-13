const axios = require('axios');

const API_URL = 'http://localhost:3000';

async function testAPI() {
  try {
    console.log('🧪 Testing Birthday Scheduler API...\n');

    console.log('1. Health Check...');
    const health = await axios.get(`${API_URL}/health`);
    console.log('✅ Health:', health.data.status);

    console.log('\n2. Creating test user...');
    const user = await axios.post(`${API_URL}/user`, {
      firstName: 'John',
      lastName: 'Doe',
      birthday: '2025-10-08',
      timezone: 'America/New_York'
    });
    console.log('✅ User created:', user.data.user.firstName, user.data.user.lastName);
    const userId = user.data.user.id;

    console.log('\n3. Getting all users...');
    const users = await axios.get(`${API_URL}/users`);
    console.log('✅ Total users:', users.data.users.length);

    console.log('\n4. Updating user timezone...');
    const updatedUser = await axios.put(`${API_URL}/user/${userId}`, {
      timezone: 'Europe/London'
    });
    console.log('✅ Updated timezone:', updatedUser.data.user.timezone);

    console.log('\n5. Triggering birthday check...');
    const trigger = await axios.post(`${API_URL}/trigger-birthday-check`);
    console.log('✅ Birthday check:', trigger.data.message);

    console.log('\n6. Getting upcoming birthdays...');
    const upcoming = await axios.get(`${API_URL}/upcoming-birthdays?days=7`);
    console.log('✅ Upcoming birthdays:', upcoming.data.upcomingBirthdays.length);

    console.log('\n7. Deleting test user...');
    const deleted = await axios.delete(`${API_URL}/user/${userId}`);
    console.log('✅ User deleted:', deleted.data.message);

    console.log('\n🎉 All tests passed! The birthday scheduler is working correctly.');
    console.log('\n📝 Note: Birthday messages will be sent to your webhook URL when it\'s 9 AM in the user\'s timezone.');

  } catch (error) {
    console.error('❌ Test failed:', error.response?.data || error.message);
  }
}

testAPI();

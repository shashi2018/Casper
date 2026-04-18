// Simple Plaid API test
require('dotenv').config({ path: '.env.development' });

console.log('🔍 Testing Plaid API Connection...');
console.log('');

// Check environment variables
console.log('📋 Environment Check:');
console.log('PLAID_CLIENT_ID:', process.env.PLAID_CLIENT_ID ? '✅ Set' : '❌ Missing');
console.log('PLAID_SECRET:', process.env.PLAID_SECRET ? '✅ Set' : '❌ Missing');
console.log('PLAID_ENVIRONMENT:', process.env.PLAID_ENVIRONMENT || 'sandbox');
console.log('');

if (!process.env.PLAID_CLIENT_ID || !process.env.PLAID_SECRET) {
  console.log('❌ Missing Plaid credentials in .env.development');
  console.log('Please add:');
  console.log('PLAID_CLIENT_ID=your_client_id');
  console.log('PLAID_SECRET=your_secret');
  process.exit(1);
}

// Test API connection
async function testPlaidConnection() {
  try {
    const { PlaidApi, Configuration, PlaidEnvironments } = require('plaid');
    
    const config = new Configuration({
      basePath: PlaidEnvironments.sandbox,
      baseOptions: {
        headers: {
          'PLAID-CLIENT-ID': process.env.PLAID_CLIENT_ID,
          'PLAID-SECRET': process.env.PLAID_SECRET,
        },
      },
    });

    const client = new PlaidApi(config);
    
    console.log('🔌 Testing Plaid API connection...');
    
    // Test basic API call
    const response = await client.categoriesGet({});
    
    console.log('✅ Plaid connection successful!');
    console.log(`📊 Available transaction categories: ${response.data.categories.length}`);
    console.log('');
    
    // Show some sample categories
    console.log('📝 Sample categories:');
    response.data.categories.slice(0, 5).forEach(cat => {
      console.log(`  - ${cat.category_id}: ${cat.hierarchy.join(' > ')}`);
    });
    
    console.log('');
    console.log('🎉 Plaid integration is ready for testing!');
    console.log('');
    console.log('Next steps:');
    console.log('1. Test with sandbox bank: First Platypus Bank');
    console.log('2. Username: user_good');
    console.log('3. Password: pass_good');
    
  } catch (error) {
    console.log('❌ Plaid connection failed:');
    console.log('Error:', error.message);
    
    if (error.response) {
      console.log('Status:', error.response.status);
      console.log('Data:', error.response.data);
    }
    
    console.log('');
    console.log('💡 Troubleshooting:');
    console.log('1. Check your Plaid credentials at https://dashboard.plaid.com/');
    console.log('2. Ensure you\'re using sandbox credentials');
    console.log('3. Verify your .env.development file has the correct values');
  }
}

testPlaidConnection();
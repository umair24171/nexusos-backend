module.exports = {
  NODE_ENV: process.env.NODE_ENV || 'development',
  PORT: parseInt(process.env.PORT || '3001', 10),
  MONGODB_URI: process.env.MONGODB_URI || 'mongodb://localhost:27017/nexusos',
  JWT_SECRET: process.env.JWT_SECRET || 'dev_jwt_secret_change_in_production',
  JWT_REFRESH_SECRET: process.env.JWT_REFRESH_SECRET || 'dev_jwt_refresh_secret_change_in_production',
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '15m',
  JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || '7d',
  LEMONSQUEEZY_API_KEY: process.env.LEMONSQUEEZY_API_KEY || '',
  LEMONSQUEEZY_STORE_ID: process.env.LEMONSQUEEZY_STORE_ID || '',
  LEMONSQUEEZY_WEBHOOK_SECRET: process.env.LEMONSQUEEZY_WEBHOOK_SECRET || '',
  LEMONSQUEEZY_STARTER_VARIANT_ID: process.env.LEMONSQUEEZY_STARTER_VARIANT_ID || '',
  LEMONSQUEEZY_PRO_VARIANT_ID: process.env.LEMONSQUEEZY_PRO_VARIANT_ID || '',
  LEMONSQUEEZY_ENTERPRISE_VARIANT_ID: process.env.LEMONSQUEEZY_ENTERPRISE_VARIANT_ID || '',
  RESEND_API_KEY: process.env.RESEND_API_KEY || '',
  RESEND_FROM_EMAIL: process.env.RESEND_FROM_EMAIL || 'alerts@nexusos.dev',
  FRONTEND_URL: process.env.FRONTEND_URL || 'http://localhost:3000',
  ALLOWED_ORIGINS: (process.env.ALLOWED_ORIGINS || 'http://localhost:3000,http://localhost:3002').split(',')
};

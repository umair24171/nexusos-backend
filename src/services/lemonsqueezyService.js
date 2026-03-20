const env = require('../config/env');
const logger = require('../utils/logger');
const User = require('../models/User');
const crypto = require('crypto');

const VARIANT_IDS = {
  starter: env.LEMONSQUEEZY_STARTER_VARIANT_ID,
  pro: env.LEMONSQUEEZY_PRO_VARIANT_ID,
  enterprise: env.LEMONSQUEEZY_ENTERPRISE_VARIANT_ID
};

const createCheckoutSession = async (userId, plan) => {
  if (!env.LEMONSQUEEZY_API_KEY) {
    throw new Error('LemonSqueezy API key not configured');
  }

  const variantId = VARIANT_IDS[plan];
  if (!variantId) {
    throw new Error('Invalid plan type');
  }

  const user = await User.findById(userId);
  if (!user) {
    throw new Error('User not found');
  }

  const checkoutData = {
    data: {
      type: 'checkouts',
      attributes: {
        checkout_options: {
          embed: true,
          media: false,
          logo: true
        },
        preview: true,
        expires_at: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
        custom_price: null,
        product_options: {
          redirect_url: `${env.FRONTEND_URL}/billing/success`,
          receipt_button_text: 'Get Started',
          receipt_link_url: `${env.FRONTEND_URL}/dashboard`,
          receipt_thank_you_note: 'Thank you for upgrading NexusOS!'
        }
      },
      relationships: {
        store: {
          data: {
            type: 'stores',
            id: env.LEMONSQUEEZY_STORE_ID
          }
        },
        variant: {
          data: {
            type: 'variants',
            id: variantId
          }
        }
      }
    }
  };

  try {
    const response = await fetch('https://api.lemonsqueezy.com/v1/checkouts', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/vnd.api+json',
        'Accept': 'application/vnd.api+json',
        'Authorization': `Bearer ${env.LEMONSQUEEZY_API_KEY}`
      },
      body: JSON.stringify(checkoutData)
    });

    if (!response.ok) {
      const error = await response.json();
      logger.error('LemonSqueezy checkout creation failed', { error, plan });
      throw new Error('Failed to create checkout session');
    }

    const data = await response.json();
    const checkoutUrl = data.data.attributes.url;

    logger.info('Checkout session created', { userId, plan });

    return {
      checkoutUrl,
      checkoutId: data.data.id
    };
  } catch (error) {
    logger.error('LemonSqueezy API error', { error: error.message });
    throw error;
  }
};

const getCustomerPortalUrl = async (userId) => {
  if (!env.LEMONSQUEEZY_API_KEY) {
    throw new Error('LemonSqueezy API key not configured');
  }

  const user = await User.findById(userId);
  if (!user || !user.lemonSqueezyCustomerId) {
    throw new Error('User does not have a LemonSqueezy customer account');
  }

  try {
    const response = await fetch(
      `https://api.lemonsqueezy.com/v1/customers/${user.lemonSqueezyCustomerId}`,
      {
        headers: {
          'Authorization': `Bearer ${env.LEMONSQUEEZY_API_KEY}`
        }
      }
    );

    if (!response.ok) {
      throw new Error('Failed to fetch customer portal URL');
    }

    const data = await response.json();
    const portalUrl = data.data.attributes.urls?.customer_portal;

    if (!portalUrl) {
      throw new Error('Customer portal URL not available');
    }

    return { portalUrl };
  } catch (error) {
    logger.error('Failed to get customer portal', { userId, error: error.message });
    throw error;
  }
};

const verifyWebhookSignature = (payload, signature) => {
  if (!env.LEMONSQUEEZY_WEBHOOK_SECRET) {
    return false;
  }

  const hash = crypto
    .createHmac('sha256', env.LEMONSQUEEZY_WEBHOOK_SECRET)
    .update(payload)
    .digest('hex');

  return hash === signature;
};

const handleSubscriptionUpdated = async (customerId, plan, subscriptionId) => {
  const user = await User.findOneAndUpdate(
    { lemonSqueezyCustomerId: customerId },
    {
      plan,
      lemonSqueezySubscriptionId: subscriptionId
    },
    { new: true }
  );

  if (user) {
    logger.info('User plan updated via webhook', { userId: user._id, plan });
  }

  return user;
};

const handleSubscriptionCancelled = async (customerId) => {
  const user = await User.findOneAndUpdate(
    { lemonSqueezyCustomerId: customerId },
    {
      plan: 'free'
    },
    { new: true }
  );

  if (user) {
    logger.info('User downgraded to free plan via webhook', { userId: user._id });
  }

  return user;
};

module.exports = {
  createCheckoutSession,
  getCustomerPortalUrl,
  verifyWebhookSignature,
  handleSubscriptionUpdated,
  handleSubscriptionCancelled
};

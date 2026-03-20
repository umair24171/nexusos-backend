const express = require('express');
const lemonsqueezyService = require('../services/lemonsqueezyService');
const { sendSuccess, sendError } = require('../utils/response');
const { webhookLimiter } = require('../middleware/rateLimiter');
const logger = require('../utils/logger');

const router = express.Router();

router.post('/lemonsqueezy', webhookLimiter, async (req, res, next) => {
  try {
    const signature = req.headers['x-signature'] || req.headers['x-lesli-signature'];
    const body = JSON.stringify(req.body);

    if (!lemonsqueezyService.verifyWebhookSignature(body, signature)) {
      logger.warn('Invalid LemonSqueezy webhook signature');
      return sendError(res, 'Invalid signature', 401, 'INVALID_SIGNATURE');
    }

    const { meta, data } = req.body;
    const eventName = meta?.event_name;

    if (!eventName) {
      return sendSuccess(res, null, 'Webhook processed');
    }

    logger.debug('LemonSqueezy webhook received', { eventName });

    if (eventName.includes('subscription_updated')) {
      const customerId = data?.attributes?.customer_id;
      const variantId = data?.attributes?.variant_id;
      const status = data?.attributes?.status;

      if (customerId && variantId && status === 'active') {
        const planMap = {
          [process.env.LEMONSQUEEZY_STARTER_VARIANT_ID]: 'starter',
          [process.env.LEMONSQUEEZY_PRO_VARIANT_ID]: 'pro',
          [process.env.LEMONSQUEEZY_ENTERPRISE_VARIANT_ID]: 'enterprise'
        };

        const plan = planMap[variantId];
        if (plan) {
          await lemonsqueezyService.handleSubscriptionUpdated(
            customerId,
            plan,
            data?.id
          );
        }
      }
    } else if (eventName.includes('subscription_cancelled')) {
      const customerId = data?.attributes?.customer_id;
      if (customerId) {
        await lemonsqueezyService.handleSubscriptionCancelled(customerId);
      }
    }

    sendSuccess(res, null, 'Webhook processed');
  } catch (error) {
    logger.error('Webhook processing error', {
      error: error.message,
      body: req.body
    });
    next(error);
  }
});

module.exports = router;

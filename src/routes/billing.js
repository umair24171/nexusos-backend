const express = require('express');
const User = require('../models/User');
const AuditLog = require('../models/AuditLog');
const authMiddleware = require('../middleware/auth');
const { sendSuccess, sendError } = require('../utils/response');
const lemonsqueezyService = require('../services/lemonsqueezyService');
const constants = require('../config/constants');
const logger = require('../utils/logger');

const router = express.Router();

router.get('/plans', (req, res) => {
  const plans = Object.entries(constants.PLANS).map(([key, value]) => ({
    id: key,
    name: key.charAt(0).toUpperCase() + key.slice(1),
    price: value.price,
    features: {
      maxAgents: value.maxAgents,
      logRetentionDays: value.logRetentionDays,
      logsPerMonth: value.logsPerMonth,
      alertsEnabled: value.alertsEnabled,
      webhooksEnabled: value.webhooksEnabled
    }
  }));

  sendSuccess(res, plans);
});

router.get('/subscription', authMiddleware, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId);

    if (!user) {
      return sendError(res, 'User not found', 404, 'NOT_FOUND');
    }

    const planDetails = constants.PLANS[user.plan];

    sendSuccess(res, {
      plan: user.plan,
      planLimits: user.planLimits,
      lemonSqueezyCustomerId: user.lemonSqueezyCustomerId,
      lemonSqueezySubscriptionId: user.lemonSqueezySubscriptionId,
      features: planDetails
    });
  } catch (error) {
    next(error);
  }
});

router.post('/checkout', authMiddleware, async (req, res, next) => {
  try {
    const { plan } = req.body;

    if (!plan || !constants.PLANS[plan]) {
      return sendError(res, 'Invalid plan', 400, 'INVALID_PLAN');
    }

    if (plan === 'free') {
      return sendError(res, 'Cannot checkout free plan', 400, 'INVALID_PLAN');
    }

    const { checkoutUrl } = await lemonsqueezyService.createCheckoutSession(
      req.userId,
      plan
    );

    sendSuccess(res, { checkoutUrl });
  } catch (error) {
    if (error.message.includes('not configured')) {
      logger.error('Billing configuration error', { error: error.message });
      return sendError(
        res,
        'Billing service not available',
        503,
        'SERVICE_UNAVAILABLE'
      );
    }
    next(error);
  }
});

router.post('/portal', authMiddleware, async (req, res, next) => {
  try {
    const { portalUrl } = await lemonsqueezyService.getCustomerPortalUrl(
      req.userId
    );

    sendSuccess(res, { portalUrl });
  } catch (error) {
    if (error.message.includes('not configured')) {
      logger.error('Billing configuration error', { error: error.message });
      return sendError(
        res,
        'Billing service not available',
        503,
        'SERVICE_UNAVAILABLE'
      );
    }

    if (error.message.includes('does not have')) {
      return sendError(res, error.message, 400, 'NO_SUBSCRIPTION');
    }

    next(error);
  }
});

router.post('/webhook', express.json({ raw: true }), async (req, res, next) => {
  try {
    const signature = req.headers['x-signature'] || req.headers['x-lesli-signature'];
    const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body);

    if (!lemonsqueezyService.verifyWebhookSignature(rawBody, signature)) {
      logger.warn('Invalid billing webhook signature');
      return sendError(res, 'Invalid signature', 401, 'INVALID_SIGNATURE');
    }

    const { meta, data } = JSON.parse(rawBody);
    const eventName = meta?.event_name;

    logger.debug('Billing webhook received', { eventName });

    if (eventName?.includes('subscription_updated')) {
      const customerId = data?.attributes?.customer_id;
      const variantId = data?.attributes?.variant_id;
      const status = data?.attributes?.status;

      if (customerId && variantId && status === 'active') {
        const variantMap = {
          [process.env.LEMONSQUEEZY_STARTER_VARIANT_ID]: 'starter',
          [process.env.LEMONSQUEEZY_PRO_VARIANT_ID]: 'pro',
          [process.env.LEMONSQUEEZY_ENTERPRISE_VARIANT_ID]: 'enterprise'
        };

        const plan = variantMap[variantId];
        if (plan) {
          await lemonsqueezyService.handleSubscriptionUpdated(
            customerId,
            plan,
            data?.id
          );
        }
      }
    } else if (eventName?.includes('subscription_cancelled')) {
      const customerId = data?.attributes?.customer_id;
      if (customerId) {
        await lemonsqueezyService.handleSubscriptionCancelled(customerId);
      }
    }

    sendSuccess(res, null, 'Webhook processed');
  } catch (error) {
    logger.error('Billing webhook error', {
      error: error.message
    });
    next(error);
  }
});

router.get('/usage', authMiddleware, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId);

    if (!user) {
      return sendError(res, 'User not found', 404, 'NOT_FOUND');
    }

    const now = new Date();
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const logsThisMonth = await AuditLog.countDocuments({
      userId: req.userId,
      timestamp: { $gte: monthStart }
    });

    const planLimits = user.planLimits;

    sendSuccess(res, {
      plan: user.plan,
      logsUsed: logsThisMonth,
      logsLimit: planLimits.logsPerMonth,
      percentageUsed: Math.round(
        (logsThisMonth / planLimits.logsPerMonth) * 100
      ),
      resetDate: new Date(now.getFullYear(), now.getMonth() + 1, 1)
    });
  } catch (error) {
    next(error);
  }
});

module.exports = router;

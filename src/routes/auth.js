const express = require('express');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const env = require('../config/env');
const cryptoService = require('../services/cryptoService');
const { sendSuccess, sendError } = require('../utils/response');
const authMiddleware = require('../middleware/auth');
const { registerValidator, loginValidator, refreshTokenValidator } = require('../middleware/validator');
const { authLimiter } = require('../middleware/rateLimiter');
const logger = require('../utils/logger');

const router = express.Router();

const refreshTokenStore = new Set();

router.post('/register', authLimiter, registerValidator, async (req, res, next) => {
  try {
    const { name, email, password } = req.body;

    const existingUser = await User.findOne({ email });
    if (existingUser) {
      return sendError(res, 'User already exists', 409, 'USER_EXISTS');
    }

    const passwordHash = await cryptoService.hashPassword(password);

    const user = new User({
      name,
      email,
      passwordHash,
      plan: 'free'
    });

    await user.save();

    const accessToken = jwt.sign({ userId: user._id }, env.JWT_SECRET, {
      expiresIn: env.JWT_EXPIRES_IN
    });

    const refreshToken = jwt.sign({ userId: user._id }, env.JWT_REFRESH_SECRET, {
      expiresIn: env.JWT_REFRESH_EXPIRES_IN
    });

    refreshTokenStore.add(refreshToken);

    logger.info('User registered', { userId: user._id, email });

    sendSuccess(
      res,
      {
        user: {
          id: user._id,
          name: user.name,
          email: user.email,
          plan: user.plan
        },
        accessToken,
        refreshToken
      },
      'User registered successfully',
      null,
      201
    );
  } catch (error) {
    next(error);
  }
});

router.post('/login', authLimiter, loginValidator, async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const user = await User.findOne({ email });
    if (!user) {
      return sendError(res, 'Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const isPasswordValid = await cryptoService.comparePassword(password, user.passwordHash);
    if (!isPasswordValid) {
      return sendError(res, 'Invalid email or password', 401, 'INVALID_CREDENTIALS');
    }

    const accessToken = jwt.sign({ userId: user._id }, env.JWT_SECRET, {
      expiresIn: env.JWT_EXPIRES_IN
    });

    const refreshToken = jwt.sign({ userId: user._id }, env.JWT_REFRESH_SECRET, {
      expiresIn: env.JWT_REFRESH_EXPIRES_IN
    });

    refreshTokenStore.add(refreshToken);

    logger.info('User logged in', { userId: user._id, email });

    sendSuccess(res, {
      user: {
        id: user._id,
        name: user.name,
        email: user.email,
        plan: user.plan
      },
      accessToken,
      refreshToken
    });
  } catch (error) {
    next(error);
  }
});

router.post('/refresh', refreshTokenValidator, (req, res) => {
  const { refreshToken } = req.body;

  if (!refreshTokenStore.has(refreshToken)) {
    return sendError(res, 'Invalid or expired refresh token', 401, 'INVALID_REFRESH_TOKEN');
  }

  try {
    const decoded = jwt.verify(refreshToken, env.JWT_REFRESH_SECRET);
    const newAccessToken = jwt.sign({ userId: decoded.userId }, env.JWT_SECRET, {
      expiresIn: env.JWT_EXPIRES_IN
    });

    sendSuccess(res, { accessToken: newAccessToken });
  } catch (error) {
    sendError(res, 'Invalid refresh token', 401, 'INVALID_REFRESH_TOKEN');
  }
});

router.post('/logout', authMiddleware, (req, res) => {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    try {
      const decoded = jwt.decode(token);
      if (decoded) {
        refreshTokenStore.delete(token);
      }
    } catch (error) {
      logger.debug('Error removing refresh token', { error: error.message });
    }
  }

  sendSuccess(res, null, 'Logged out successfully');
});

router.get('/me', authMiddleware, async (req, res, next) => {
  try {
    const user = await User.findById(req.userId).select('-passwordHash');
    if (!user) {
      return sendError(res, 'User not found', 404, 'NOT_FOUND');
    }

    sendSuccess(res, user);
  } catch (error) {
    next(error);
  }
});

module.exports = router;

const { Router } = require('express');
const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const db = require('../db/knex');
const config = require('../config');
const { ValidationError, ConflictError, UnauthorizedError } = require('../utils/errors');

const router = Router();
const SALT_ROUNDS = 12;

// POST /api/auth/register
router.post('/register', async (req, res, next) => {
  try {
    const { email, password, displayName } = req.body;
    if (!email || !password) {
      throw new ValidationError('Email and password are required');
    }

    const existing = await db('users').where({ email }).first();
    if (existing) {
      throw new ConflictError('Email already registered');
    }

    const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);
    const [user] = await db('users')
      .insert({ email, password_hash: passwordHash, display_name: displayName })
      .returning(['id', 'email', 'display_name', 'created_at']);

    const token = jwt.sign({ sub: user.id, email: user.email }, config.jwt.secret, {
      expiresIn: config.jwt.expiresIn,
    });

    res.status(201).json({ user, token });
  } catch (err) {
    next(err);
  }
});

// POST /api/auth/login
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;
    if (!email || !password) {
      throw new ValidationError('Email and password are required');
    }

    const user = await db('users').where({ email }).first();
    if (!user) {
      throw new UnauthorizedError('Invalid credentials');
    }

    const valid = await bcrypt.compare(password, user.password_hash);
    if (!valid) {
      throw new UnauthorizedError('Invalid credentials');
    }

    const token = jwt.sign({ sub: user.id, email: user.email }, config.jwt.secret, {
      expiresIn: config.jwt.expiresIn,
    });

    res.json({
      user: { id: user.id, email: user.email, display_name: user.display_name },
      token,
    });
  } catch (err) {
    next(err);
  }
});

module.exports = router;

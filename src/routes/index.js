const express = require('express');

const { pingDatabase } = require('../db/pool');
const authRoutes = require('./auth-routes');
const frontendRoutes = require('./frontend-routes');
const crudRoutes = require('./crud-routes');
const { asyncHandler } = require('../utils/async-handler');

const router = express.Router();

router.get(
  '/health',
  asyncHandler(async (_req, res) => {
    await pingDatabase();
    res.json({
      success: true,
      status: 'ok'
    });
  })
);

router.use('/auth', authRoutes);
router.use('/', frontendRoutes);
router.use('/', crudRoutes);

module.exports = router;

const express = require('express');

const { authenticate } = require('../middleware/auth');
const {
  authorizeResource,
  create,
  getById,
  list,
  loadResource,
  remove,
  update
} = require('../controllers/crud-controller');

const router = express.Router();

router.use(authenticate);

router.param('resource', loadResource);
router.use('/:resource', authorizeResource);

router.get('/:resource', list);
router.post('/:resource', create);
router.get('/:resource/:id', getById);
router.put('/:resource/:id', update);
router.patch('/:resource/:id', update);
router.delete('/:resource/:id', remove);

module.exports = router;

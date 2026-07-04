const express = require('express');

const { authenticate, requireAdmin } = require('../middleware/auth');
const {
  createPosition,
  compareVersions,
  createDraftRevision,
  getApprovals,
  getAuditLogs,
  getOrgData,
  getVersions,
  me,
  saveOrgData,
  resetOrgData,
  restoreVersionAsDraft,
  reviewApproval,
  submitForApproval,
  updatePosition,
  updatePositionStatus,
  updateReportingLine
} = require('../controllers/frontend-controller');

const router = express.Router();

router.use(authenticate);

router.get('/me', me);
router.get('/org-data', getOrgData);
router.put('/org-data', requireAdmin, saveOrgData);
router.post('/org-data/import', requireAdmin, saveOrgData);
router.post('/org-data/reset', requireAdmin, resetOrgData);

router.post('/positions', requireAdmin, createPosition);
router.put('/positions/:id', requireAdmin, updatePosition);
router.patch('/positions/:id/status', requireAdmin, updatePositionStatus);
router.patch('/positions/:id/reporting-line', requireAdmin, updateReportingLine);
router.post('/positions/:id/submit', requireAdmin, submitForApproval);
router.post('/positions/:id/draft-revision', requireAdmin, createDraftRevision);
router.get('/positions/:id/versions', getVersions);
router.get('/positions/:id/versions/compare', compareVersions);
router.post('/positions/:id/versions/:versionNo/restore', requireAdmin, restoreVersionAsDraft);

router.get('/approvals', requireAdmin, getApprovals);
router.post('/approvals/review', requireAdmin, reviewApproval);
router.get('/audit-logs', requireAdmin, getAuditLogs);

module.exports = router;

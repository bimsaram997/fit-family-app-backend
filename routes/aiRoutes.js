const express = require('express');
const router = express.Router();
const { generatePlan, checkPlanStatus, getUploadUrl, updatePlan } = require('../controllers/aiController');
const authenticateToken = require('../middleware/authMiddleware');

router.post('/upload-url', authenticateToken, getUploadUrl);
router.post('/generate-plan', authenticateToken, generatePlan);
router.get('/status', authenticateToken, checkPlanStatus);
router.put('/plan/:id', authenticateToken, updatePlan);

module.exports = router;
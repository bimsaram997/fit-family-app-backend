const express = require('express');
const router = express.Router();
const { 
  getManualUploadUrl, 
  createManualPlan, 
  getManualPlans, 
  deleteManualPlan 
} = require('../controllers/manualPlanController');
const authenticateToken = require('../middleware/authMiddleware');

router.post('/upload-url', authenticateToken, getManualUploadUrl);
router.post('/create-plan', authenticateToken, createManualPlan);
router.get('/all-plans', authenticateToken, getManualPlans);
router.delete('/delete/:id', authenticateToken, deleteManualPlan);

module.exports = router;
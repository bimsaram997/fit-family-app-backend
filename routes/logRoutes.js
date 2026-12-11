const express = require('express');
const router = express.Router();
const { saveLog, getLogs, checkWeekStatus,   checkOverallWeekProgress, getRoundHistory, resetRound } = require('../controllers/logController');
const authenticateToken = require('../middleware/authMiddleware');

router.post('/', authenticateToken, saveLog);
router.get('/', authenticateToken, getLogs);
router.get('/status', authenticateToken, checkWeekStatus);
router.get('/overall-progress',authenticateToken, checkOverallWeekProgress);
router.get('/history', authenticateToken, getRoundHistory); 
router.post('/reset-round', authenticateToken, resetRound);
module.exports = router;
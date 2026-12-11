// controllers/logController.js
const prisma = require('../config/db');

// Helper to get the currently active round
const getActiveRound = async (userId) => {
  let round = await prisma.round.findFirst({
    where: { userId, isActive: true }
  });
  
  // If no round exists, create one
  if (!round) {
    round = await prisma.round.create({
      data: { userId, isActive: true }
    });
  }
  return round;
};


const saveLog = async (req, res) => {
  try {
    const userId = req.user.UserId;
    const { planName, exerciseId, exerciseName, sets, reps, weightKg } = req.body;

    // 1. Get or create the active round
    const activeRound = await getActiveRound(userId);

    let finalWeight = null;
    if (weightKg && weightKg !== '') finalWeight = Number(weightKg);

    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);
    const endOfDay = new Date();
    endOfDay.setHours(23, 59, 59, 999);

    // 2. Check if we already logged this exact exercise today in this round
    const existingLog = await prisma.workoutLog.findFirst({
      where: {
        userId,
        roundId: activeRound.id,
        exerciseId: Number(exerciseId),
        date: { gte: startOfDay, lte: endOfDay }
      }
    });

    let savedLog;
    if (existingLog) {
      savedLog = await prisma.workoutLog.update({
        where: { id: existingLog.id },
        data: { weightKg: finalWeight, sets: Number(sets), reps }
      });
    } else {
      savedLog = await prisma.workoutLog.create({
        data: {
          userId,
          roundId: activeRound.id, // Ensure it's linked to the round
          planName,
          exerciseId: Number(exerciseId),
          exerciseName,
          sets: Number(sets),
          reps,
          weightKg: finalWeight
        }
      });
    }

    res.status(201).json({ message: existingLog ? 'Log updated' : 'Log saved', log: savedLog });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to save log' });
  }
};

// 2. Reset Round (Close old round, start new one)
const resetRound = async (req, res) => {
  try {
    const userId = req.user.UserId;

    // 1. Deactivate all existing rounds for this user
    await prisma.round.updateMany({
      where: { userId, isActive: true },
      data: { isActive: false }
    });

    // 2. Create a new active round
    await prisma.round.create({
      data: { userId, isActive: true }
    });

    res.json({ message: 'New round started successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to reset round' });
  }
};

const checkWeekStatus = async (req, res) => {
  try {
    const userId = req.user.UserId;
    const { planName, exerciseIds } = req.query;
    
    // 1. Get the active round
    const activeRound = await getActiveRound(userId);
    
    if (!activeRound) {
      return res.json({ completedThisWeek: false, completedDate: null, loggedExerciseIds: [] });
    }

    // 2. Get logs ONLY for this active round and this specific day
    const logs = await prisma.workoutLog.findMany({
      where: { 
        userId, 
        roundId: activeRound.id, 
        planName 
      }
    });

    // 3. Extract the unique exercise IDs
    const loggedIds = [...new Set(logs.map(log => log.exerciseId))];
    
    // 4. Check completion
    const requiredIds = exerciseIds.split(',').map(Number);
    const isCompleted = requiredIds.every(id => loggedIds.includes(id));

    res.json({ 
      completedThisWeek: isCompleted,
      completedDate: isCompleted ? logs[logs.length - 1].date : null,
      loggedExerciseIds: loggedIds // Return the actual IDs
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to check status' });
  }
};

// 4. Check Overall Progress (Using Active Round)
const checkOverallWeekProgress = async (req, res) => {
  try {
    const userId = req.user.UserId;
    const { planStructure } = req.query; 
    const activeRound = await getActiveRound(userId);

    const logs = await prisma.workoutLog.findMany({
      where: { userId, roundId: activeRound.id }
    });

    const requiredDaysData = JSON.parse(planStructure);
    const totalDaysRequired = Object.keys(requiredDaysData).length;
    let completedDaysCount = 0;

    for (const [dayName, requiredIdArray] of Object.entries(requiredDaysData)) {
      const requiredIds = requiredIdArray ;
      const logsForDay = logs.filter(log => log.planName === dayName);
      const loggedIds = new Set(logsForDay.map(log => log.exerciseId));
      if (requiredIds.every(id => loggedIds.has(id))) completedDaysCount++;
    }

    res.json({ 
      daysCompleted: completedDaysCount,
      totalDaysRequired,
      isFullRoundCompleted: completedDaysCount >= totalDaysRequired
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to check overall progress' });
  }
};

// 5. Get Round History (New Feature)
const getRoundHistory = async (req, res) => {
  try {
    const userId = req.user.UserId;
    const rounds = await prisma.round.findMany({
      where: { userId, isActive: false },
      orderBy: { startDate: 'desc' },
      include: {
        logs: {
          orderBy: { date: 'desc' }
        }
      }
    });
    res.json(rounds);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch history' });
  }
};

// 2. Get Logs
const getLogs = async (req, res) => {
  try {
    const userId = req.user.UserId;
    const logs = await prisma.workoutLog.findMany({
      where: { userId },
      orderBy: { date: 'desc' }
    });
    res.json(logs);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to fetch logs' });
  }
};




// Make sure to add it to your exports
module.exports = { 
  saveLog, 
  getLogs, 
  resetRound, // <-- Add this
  checkWeekStatus, 
  checkOverallWeekProgress, 
  getRoundHistory 
};

module.exports = { saveLog, getLogs, resetRound, checkWeekStatus, checkOverallWeekProgress, getRoundHistory, resetRound };
// controllers/manualPlanController.js
const prisma = require('../config/db');
const { S3Client, PutObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const crypto = require('crypto');

// Reuse the exact same S3 Client setup
const s3 = new S3Client({
  region: process.env.AWS_REGION,
  endpoint: process.env.AWS_ENDPOINT_URL_S3,
  forcePathStyle: true,
  requestChecksumCalculation: 'WHEN_REQUIRED',
  credentials: {
    accessKeyId: process.env.AWS_ACCESS_KEY_ID,
    secretAccessKey: process.env.AWS_SECRET_ACCESS_KEY,
  },
});

// 1. Get Upload URL for Manual Plans
const getManualUploadUrl = async (req, res) => {
  try {
    const userId = req.user.UserId;
    const { contentTypes } = req.body; 

    if (!contentTypes || !Array.isArray(contentTypes) || contentTypes.length === 0) {
      return res.status(400).json({ error: 'contentTypes array is required' });
    }

    if (contentTypes.length > 5) {
      return res.status(400).json({ error: 'You can upload a maximum of 5 images.' });
    }

    const uploadData = await Promise.all(contentTypes.map(async (contentType) => {
      const key = `uploads/${userId}/${crypto.randomUUID()}.jpg`;

      const command = new PutObjectCommand({
        Bucket: process.env.NEON_BUCKET_NAME,
        Key: key,
        ContentType: contentType,
      });

      const uploadUrl = await getSignedUrl(s3, command, { expiresIn: 300 });
      return { uploadUrl, imageKey: key };
    }));

    res.json({ uploadData });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to generate upload URLs' });
  }
};

// 2. Create Manual Plan (With Force/Replace Logic)


const createManualPlan = async (req, res) => {
  try {
    const userId = req.user.UserId;
    const { name, workoutData, imageKeys, force } = req.body;

    if (!name || !workoutData || !workoutData.exercises || workoutData.exercises.length === 0) {
      return res.status(400).json({ error: 'Name, workout data, and at least one exercise are required.' });
    }

    // 1. Check if ANY manual plan is active
    const existingManualPlan = await prisma.manualPlan.findFirst({
      where: { userId, isActive: true }
    });

    // 2. NEW: Check if an AI plan is active
    const existingAiPlan = await prisma.aiPlan.findFirst({
      where: { userId, isActive: true }
    });

    // If either exists, and force is false, ask the user
    if ((existingManualPlan || existingAiPlan) && !force) {
      return res.status(400).json({ 
        error: 'ACTIVE_PLAN_EXISTS', 
        message: 'You already have an active plan (Manual or AI). Do you want to deactivate it and replace it with this new manual plan?' 
      });
    }

    // If force is true, deactivate whatever is currently active
    if (existingManualPlan && force) {
      await prisma.manualPlan.updateMany({
        where: { userId, isActive: true },
        data: { isActive: false }
      });
    }
    if (existingAiPlan && force) {
      await prisma.aiPlan.updateMany({
        where: { userId, isActive: true },
        data: { isActive: false }
      });
    }

    // Create the new manual plan
    const newPlan = await prisma.manualPlan.create({
      data: {
        userId,
        name,
        exercises: workoutData,
        isActive: true,
        images: {
          create: imageKeys ? imageKeys.map((key) => ({ imageKey: key })) : []
        }
      },
    });

    res.status(201).json({ message: 'Manual plan created', plan: newPlan });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error creating manual plan' });
  }
};
// 3. Get All Active Manual Plans
const getManualPlans = async (req, res) => {
  try {
    const userId = req.user?.UserId;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized: missing user ID' });
    }

    const plans = await prisma.manualPlan.findMany({
      where: { userId, isActive: true },
      orderBy: { createdAt: 'desc' },
      include: { images: true },
    });

    return res.status(200).json(plans);
  } catch (err) {
    console.error('Error fetching manual plans:', err);
    return res.status(500).json({ error: 'Server error fetching plans' });
  }
};

// 4. Delete Manual Plan
const deleteManualPlan = async (req, res) => {
  try {
    const userId = req.user.UserId;
    const planId = parseInt(req.params.id);

    const plan = await prisma.manualPlan.findUnique({ where: { id: planId } });
    if (!plan || plan.userId !== userId) {
      return res.status(404).json({ error: 'Plan not found' });
    }

    await prisma.manualPlan.delete({ where: { id: planId } });
    res.json({ message: 'Plan deleted successfully' });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error deleting plan' });
  }
};

// 5. Update Manual Plan
const updateManualPlan = async (req, res) => {
  try {
    const userId = req.user?.UserId;
    const planId = parseInt(req.params.id, 10);
    const { name, workoutData, exercises, isActive } = req.body;

    if (!userId) {
      return res.status(401).json({ error: 'Unauthorized: missing user ID' });
    }

    if (Number.isNaN(planId)) {
      return res.status(400).json({ error: 'Invalid plan ID' });
    }

    const existingPlan = await prisma.manualPlan.findUnique({
      where: { id: planId },
    });

    if (!existingPlan || existingPlan.userId !== userId) {
      return res.status(404).json({ error: 'Plan not found' });
    }

    // Support either workoutData (from frontend) or exercises directly
    const nextExercises = workoutData ?? exercises;

    const dataToUpdate = {};
    if (typeof name === 'string' && name.trim().length > 0) {
      dataToUpdate.name = name.trim();
    }
    if (nextExercises !== undefined) {
      dataToUpdate.exercises = nextExercises;
    }
    if (typeof isActive === 'boolean') {
      dataToUpdate.isActive = isActive;
    }

    const updatedPlan = await prisma.manualPlan.update({
      where: { id: planId },
      data: dataToUpdate,
      include: { images: true },
    });

    return res.status(200).json({
      message: 'Manual plan updated successfully',
      plan: updatedPlan,
    });
  } catch (err) {
    console.error('Error updating manual plan:', err);
    return res.status(500).json({ error: 'Server error updating manual plan' });
  }
};

module.exports = { 
  getManualUploadUrl, 
  createManualPlan, 
  getManualPlans, 
  deleteManualPlan,
  updateManualPlan
};
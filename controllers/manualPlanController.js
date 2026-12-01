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
    // 1. WE NOW EXPECT 'workoutData' INSTEAD OF 'dayOfWeek'
    const { name, workoutData, imageKeys, force } = req.body;

    // 2. VALIDATION: Check if workoutData exists and has exercises
    if (!name || !workoutData || !workoutData.exercises || workoutData.exercises.length === 0) {
      return res.status(400).json({ error: 'Name, workout data, and at least one exercise are required.' });
    }

    // Check if active plan exists
    const existingPlan = await prisma.manualPlan.findFirst({
      where: { userId, isActive: true }
    });

    if (existingPlan && !force) {
      return res.status(400).json({ 
        error: 'ACTIVE_PLAN_EXISTS', 
        message: 'You already have an active manual plan. Do you want to replace it?' 
      });
    }

    if (existingPlan && force) {
      await prisma.manualPlan.update({
        where: { id: existingPlan.id },
        data: { isActive: false }
      });
    }

    // 3. SAVE: Save the workoutData directly to the 'exercises' JSON column
    const newPlan = await prisma.manualPlan.create({
      data: {
        userId,
        name,
        exercises: workoutData, // Save the entire JSON object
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
    const userId = req.user.UserId;
    const plans = await prisma.manualPlan.findMany({
      where: { userId, isActive: true }, // Only fetch active plans
      orderBy: { dayOfWeek: 'asc' },
      include: { images: true } 
    });
    res.json(plans);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Server error fetching plans' });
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

module.exports = { 
  getManualUploadUrl, 
  createManualPlan, 
  getManualPlans, 
  deleteManualPlan 
};
const OpenAI = require('openai');
const prisma = require('../config/db');
const { S3Client, PutObjectCommand, GetObjectCommand } = require('@aws-sdk/client-s3');
const { getSignedUrl } = require('@aws-sdk/s3-request-presigner');
const crypto = require('crypto');

// Setup Clients
const groq = new OpenAI({
  apiKey: process.env.GROQ_API_KEY,
  baseURL: 'https://api.groq.com/openai/v1',
});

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

const calculateEndDate = (startDate, durationWeeks) => {
  const endDate = new Date(startDate);
  endDate.setDate(endDate.getDate() + (durationWeeks * 7));
  return endDate;
};

// 1. Get Upload URL
const getUploadUrl = async (req, res) => {
  try {
    const userId = req.user.UserId; // Capital U based on your token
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

// 2. Generate Plan
// 2. Generate Plan
const generatePlan = async (req, res) => {
  try {
    const userId = req.user.UserId;
    // 1. ADD 'force' HERE
    const { prompt, imageKeys, force } = req.body; 

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) return res.status(404).json({ error: 'User not found' });

    // CHECK: Does an active plan exist?
    const existingPlan = await prisma.aiPlan.findFirst({
      where: { userId, isActive: true }
    });

    console.log("Existing Active Plan:", existingPlan);

    if (existingPlan && !force) {
      return res.status(400).json({ 
        error: 'ACTIVE_PLAN_EXISTS', 
        message: 'You already have an active plan. Do you want to deactivate it and generate a new one?' 
      });
    }

    // If force is true, deactivate the old plan
    if (existingPlan && force) {
      await prisma.aiPlan.update({
        where: { id: existingPlan.id },
        data: { isActive: false }
      });
    }

    const userContext = `
      Client Profile:
      - Age: ${user.age || 'Unknown'}, Gender: ${user.gender || 'Unknown'}
      - Current Weight: ${user.weightKg} kg, Height: ${user.heightCm} cm
      - Goal Weight: ${user.goalWeightKg} kg
      - Activity Level: ${user.activityLevel}
    `;

    // We will generate 5 days, one by one.
    const daysToGenerate = [
      "Day 1: Push (Chest, Shoulders, Triceps)",
      "Day 2: Pull (Back, Biceps, Rear Delts)",
      "Day 3: Legs & Core",
      "Day 4: Upper Body (Arms & Weak Points)",
      "Day 5: Pure Cardio & Abs"
    ];

    let allExercises = [];
    let bodyAnalysis = "";
    let planName = "Phase 1: Customized Plan";
    let durationWeeks = 6;

    // Loop through each day
    for (const day of daysToGenerate) {
      const systemPrompt = `You are a professional gym trainer. 
      ${userContext}
      Goal: "${prompt}". 
      Today we are ONLY generating the workout for: "${day}".
      
      ${bodyAnalysis ? `Previous Body Analysis: ${bodyAnalysis}` : "If physique photos are provided, briefly analyze the body type (max 30 words)."}
      
      Provide exactly 6 to 7 exercises for THIS SPECIFIC DAY.
      
      Return ONLY this JSON structure:
      {
        "name": "Phase 1: Customized Plan",
        "durationWeeks": 6,
        "bodyAnalysis": "Brief body analysis here.",
        "workoutPlan": {
          "schedule": "5 days on, 2 off",
          "exercises": [
            { "day": "${day}", "exerciseName": "Incline Dumbbell Press", "sets": 4, "reps": "8-10", "notes": "Upper chest" }
          ]
        }
      }`;

      const messages = [{ role: 'system', content: systemPrompt }];

      // Only attach images on the FIRST day to save tokens
      if (imageKeys && imageKeys.length > 0 && day === daysToGenerate[0]) {
        const imageContent = [{ type: 'text', text: `Analyze my physique and give me my exercises for ${day}.` }];
        
        for (const key of imageKeys) {
          const command = new GetObjectCommand({
            Bucket: process.env.NEON_BUCKET_NAME,
            Key: key,
          });
          const signedUrl = await getSignedUrl(s3, command, { expiresIn: 300 });
          
          imageContent.push({
            type: 'image_url',
            image_url: { url: signedUrl }
          });
        }
        messages.push({ role: 'user', content: imageContent });
      } else {
        messages.push({ role: 'user', content: `Generate my workout for ${day}.` });
      }

      // Call Groq for this specific day
      const response = await groq.chat.completions.create({
        model: 'qwen/qwen3.8-27b',
        response_format: { type: 'json_object' },
        messages: messages,
        temperature: 0.4,
        max_tokens: 900, // Safe per day
      });

      const aiPlan = JSON.parse(response.choices[0].message.content);
      
      // Save the data from this day
      if (aiPlan.bodyAnalysis && !bodyAnalysis) {
        bodyAnalysis = aiPlan.bodyAnalysis;
      }
      if (aiPlan.name) planName = aiPlan.name;
      if (aiPlan.durationWeeks) durationWeeks = Number(aiPlan.durationWeeks);

      if (aiPlan.workoutPlan && Array.isArray(aiPlan.workoutPlan.exercises)) {
        allExercises = [...allExercises, ...aiPlan.workoutPlan.exercises];
      }
    }

    const startDate = new Date();
    const nextAnalysisDate = calculateEndDate(startDate, durationWeeks);

    // Remove the old updateMany here, because we already deactivated it above using 'force' logic
    // await prisma.aiPlan.updateMany({
    //   where: { userId, isActive: true },
    //   data: { isActive: false }
    // });

    // Combine everything into one massive plan
    const finalWorkoutData = {
      schedule: "5 days on, 2 off",
      bodyAnalysis: bodyAnalysis || "No image analysis provided.",
      exercises: allExercises
    };

    const newPlan = await prisma.aiPlan.create({
      data: {
        userId,
        name: planName,
        durationWeeks: durationWeeks,
        startDate: startDate,
        nextAnalysisDate: nextAnalysisDate,
        workoutData: finalWorkoutData, 
        isActive: true,
        images: {
          create: imageKeys ? imageKeys.map(key => ({ imageKey: key })) : []
        }
      },
    });

    res.status(201).json({ message: 'Full week workout plan created', plan: newPlan });
  } catch (err) {
    console.error('Groq Error:', err);
    res.status(500).json({ error: 'Failed to generate plan.' });
  }
};
// 3. Check Status
const checkPlanStatus = async (req, res) => {
  try {
    const userId = req.user.UserId;
    const activePlan = await prisma.aiPlan.findFirst({
      where: { userId, isActive: true },
      orderBy: { startDate: 'desc' },
    });

    if (!activePlan) return res.json({ needsNewPlan: true, reason: 'no_active_plan' });

    const now = new Date();
    if (now >= activePlan.nextAnalysisDate) {
      return res.json({ needsNewPlan: true, reason: 'duration_ended', oldPlan: activePlan });
    }

    const daysRemaining = Math.ceil((activePlan.nextAnalysisDate - now) / (1000 * 60 * 60 * 24));
    res.json({ needsNewPlan: false, plan: activePlan, daysRemaining });
  } catch (err) {
    res.status(500).json({ error: 'Server error' });
  }
};

const updatePlan = async (req, res) => {
  try {
    const userId = req.user.UserId;
    const planId = parseInt(req.params.id);
    const { name, durationWeeks, nextAnalysisDate, workoutData } = req.body;

    const existingPlan = await prisma.aiPlan.findUnique({ where: { id: planId } });
    if (!existingPlan || existingPlan.userId !== userId) {
      return res.status(404).json({ error: 'Plan not found' });
    }

    const updatedPlan = await prisma.aiPlan.update({
      where: { id: planId },
      data: {
        name,
        durationWeeks: Number(durationWeeks),
        nextAnalysisDate: new Date(nextAnalysisDate),
        workoutData, 
        isActive: true, // <-- Ensure it is saved as active
      },
    });

    res.json({ message: 'Plan updated successfully', plan: updatedPlan });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Failed to update plan' });
  }
};

module.exports = { generatePlan, checkPlanStatus, getUploadUrl, updatePlan };


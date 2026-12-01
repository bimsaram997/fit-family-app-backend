const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const prisma = require("../config/db");
const { registerSchema, loginSchema } = require('../validators/authValidator'); 
const { calculateCalorieTarget } = require('../utils/calorieCalculator');
// Register a new user

const registerUser = async (req, res) => {
    try {
        const validatedData = registerSchema.parse(req.body);

        const { name, email, password, age, gender, weight_kg, height_cm, goal_weight_kg, activityLevel } = validatedData;

        const existingUser = await prisma.user.findUnique({
            where: { email },
        });

        if(existingUser) {
            return res.status(400).json({ error: "User already exists" });
        }

        const salt = await bcrypt.genSalt(10);
        const passwordHash = await bcrypt.hash(password, salt);
        //  Calculate the daily calorie target automatically
        const dailyCalorieTarget = calculateCalorieTarget(weight_kg, height_cm, age, gender, activityLevel);

        const newUser = await prisma.user.create({
            data: {
                name: name,
                email: email,
                passwordHash: passwordHash,
                age: age,
                gender: gender,
                weightKg: weight_kg,
                heightCm: height_cm,
                goalWeightKg: goal_weight_kg,  
                dailyCalorieTarget: dailyCalorieTarget,
                activityLevel: activityLevel,
                
            },
            select: {
                id: true, name: true, email: true, age: true, gender: true, weightKg: true, heightCm: true, goalWeightKg: true, dailyCalorieTarget: true, activityLevel: true, createdAt: true
            }
            });

            res.status(201).json({ message: "User created successfully", user: newUser });

    } catch (error) {
        if (error.name === 'ZodError') {
            return res.status(400).json({ error: error.errors.map(e => e.message) });
        }
        console.error("Error creating user:", error);
        res.status(500).json({ error: "Internal server error" });
    }
}


const login = async (req, res) => {
    try {
        const validatedData = loginSchema.parse(req.body);
        const { email, password } = validatedData;

        const user = await prisma.user.findUnique({
            where: { email },
        });

        if (!user) {
            return res.status(400).json({ error: "Invalid email or password" });
        }


        const validPassword = await bcrypt.compare(password, user.passwordHash);
        if (!validPassword) {
            return res.status(400).json({ error: "Invalid email or password" });
        }

        const token = jwt.sign(
            {
                UserId: user.id,
                email: user.email,
            },
            process.env.JWT_SECRET || 'fallback_secret_key_change_me',
            { expiresIn: "1d" }
        );
        res.status(200).json({ message: "Login successful", 
            token: token,
            user: {
                id: user.id,
                name: user.name,
                email: user.email,
                age: user.age,
                gender: user.gender,
                dailyCalorieTarget: user.dailyCalorieTarget,
                weightKg: user.weightKg,
                heightCm: user.heightCm,
                goalWeightKg: user.goalWeightKg,
                createdAt: user.createdAt,
                activityLevel: user.activityLevel
            }
        });

        console.log(`User ${user.activityLevel} logged in successfully`);

    } catch (error) {
        if (error.name === 'ZodError') {
            return res.status(400).json({ error: error.errors.map(e => e.message) });
        }
        console.error("Error logging in user:", error);
        res.status(500).json({ error: "Internal server error" });
    }
}  


// At the bottom of controllers/authController.js
module.exports = { registerUser, login };
const { z } = require('zod');


const registerSchema = z.object({
  name: z.string().min(2, "Name must be at least 2 characters"),
  email: z.string().email("Invalid email address"),
  password: z.string().min(6, "Password must be at least 6 characters"),
  age: z.number().int().positive("Age must be a positive integer"),
  gender: z.enum(["male", "female"]),
  weight_kg: z.number().positive("Weight must be a positive number"),
  height_cm: z.number().positive("Height must be a positive number"),
  goal_weight_kg: z.number().positive("Goal weight must be a positive number"),
  // ADD THIS LINE:
  activityLevel: z.enum(["sedentary", "light", "moderate", "very_active"]).default("moderate"), 
});

const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(1, "Password is required"),
});

module.exports = { registerSchema, loginSchema };
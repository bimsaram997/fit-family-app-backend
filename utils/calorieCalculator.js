
const calculateCalorieTarget = (weightKg, heightCm, age, gender, activityLevel = 'moderate') => {
  // 1. Calculate BMR (Basal Metabolic Rate)
  let bmr;
  if (gender.toLowerCase() === 'male') {
    bmr = (10 * weightKg) + (6.25 * heightCm) - (5 * age) + 5;
  } else {
    bmr = (10 * weightKg) + (6.25 * heightCm) - (5 * age) - 161;
  }

  // 2. Apply Activity Multiplier
  // sedentary: 1.2 | light: 1.375 | moderate: 1.55 | very_active: 1.725
  const multipliers = {
    sedentary: 1.2,
    light: 1.375,
    moderate: 1.55, // Default for your situation
    very_active: 1.725
  };

  const multiplier = multipliers[activityLevel] || 1.55;
  const tdee = bmr * multiplier; // Total Daily Energy Expenditure

  // 3. Create a deficit for weight loss (e.g., 500 calories less)
  const targetCalories = Math.round(tdee - 500);

  // Safety floor: Never go below 1500 calories for men, 1200 for women
  const floor = gender.toLowerCase() === 'male' ? 1500 : 1200;

  return Math.max(targetCalories, floor);
};

module.exports = { calculateCalorieTarget };
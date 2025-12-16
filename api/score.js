export default function handler(req, res) {
  // Allow your app to talk to this server
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST');
  
  // Handle pre-flight check for safety
  if (req.method === 'OPTIONS') { return res.status(200).end(); }
  if (req.method !== 'POST') { return res.status(405).send('Method Not Allowed'); }

  // 1. RECEIVE DATA FROM THE APP
  const { activityType, durationMin, distanceKm, avgHr, age, restingHr, streakDays } = req.body;

  // --- POWERSCORE v2.3 FORMULA START ---

  // A. EffortScore [Source: Document Page 3]
  // We use the base values from your table
  const baseMap = {
    "Yoga": 0.25, "Walking": 0.40, "Strength": 0.60, 
    "Running": 0.85, "Cycling": 0.85, "HIIT": 1.00, "Crossfit": 1.00
  };
  const base = baseMap[activityType] || 0.5; // Default to 0.5 if unknown
  
  // HR Intensity Calculation [Source: Page 4]
  // Formula: (AvgHR - RestingHR) / (MaxHR - RestingHR)
  const maxHr = 220 - age;
  const hrIntensity = Math.max(0, (avgHr - restingHr) / (maxHr - restingHr));
  
  // Combined EffortScore
  const effortScore = base + (hrIntensity / 5);

  // B. Duration Factor [Source: Page 4]
  // Formula: Minutes ^ 0.6 (Sublinear scaling)
  const durationFactor = Math.pow(durationMin, 0.6);

  // C. Distance Bonus [Source: Page 4]
  // Formula: 1 + min(Distance, 25) / 80
  const distBonus = 1 + (Math.min(distanceKm, 25) / 80);

  // D. Age Factor [Source: Page 5-6]
  let ageFactor = 1.0;
  if (age < 25) ageFactor = 0.98;
  else if (age >= 50) {
      // Bonus for age 50+, capped at 1.15
      ageFactor = Math.min(1.15, 1.0 + (0.01 * (age - 50)));
  }

  // E. Consistency Bonus (Streak) [Source: Page 6-7]
  let consist = 1.0;
  if (streakDays < 3) consist = 1.0;
  else if (streakDays < 7) consist = 1.0 + (streakDays * 0.05);
  else if (streakDays < 30) consist = 1.35 + ((streakDays - 7) * 0.02);
  else {
      // Logarithmic growth after 30 days, capped at 2.2
      consist = Math.min(2.2, 1.81 + (Math.log(streakDays - 29) * 0.1));
  }

  // F. Final Calculation [Source: Page 8]
  const rawScore = effortScore * durationFactor * distBonus * ageFactor * consist;
  
  // Logistic Normalization (0 to 1000 scale)
  const finalScore = 1000 * (1 / (1 + Math.exp(-rawScore / 1000)));

  // --- FORMULA END ---

  // 2. SEND RESULT BACK TO APP
  res.status(200).json({ 
    powerScore: Math.round(finalScore), // The main number
    breakdown: { effortScore, durationFactor, consist } // Details for debugging
  });
}

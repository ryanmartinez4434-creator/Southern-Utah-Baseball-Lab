export const DEMO_LABEL = 'Demonstration data';

export const demoAthlete = {
  name: 'Noah Martinez', initials: 'NM', graduationYear: '2028', school: 'Cedar High School',
  positions: ['Pitcher', 'Outfield'], tier: 'Development', coach: 'Coach Ryan',
  program: 'High School Edition', phase: 'Foundation', week: 'Week 3 of 12',
  goals: 'Improve velocity safely, build strength, and develop repeatable mechanics.',
};

export const demoWorkout = {
  title: 'Acceleration + Lower-Body Strength', day: 'Monday', duration: '65 min', status: 'Today',
  exercises: [
    { id: 1, name: 'Dynamic Warm-Up', category: 'Mobility', prescription: '6 min', cue: 'Controlled tempo; no fatigue.', rest: '—' },
    { id: 2, name: 'Dumbbell Goblet Squat', category: 'Strength', prescription: '3 × 8', cue: 'Full foot contact and controlled depth.', rest: '90 sec' },
    { id: 3, name: 'Dumbbell Romanian Deadlift', category: 'Strength', prescription: '3 × 8', cue: 'Hips back, weights stay close.', rest: '90 sec' },
    { id: 4, name: 'Acceleration March', category: 'Speed', prescription: '4 × 10 yd', cue: 'Tall posture and powerful rhythm.', rest: '60 sec' },
  ],
};

export const demoRoster = [
  { id: 1, name: 'Noah Martinez', initials: 'NM', graduationYear: '2028', school: 'Cedar High', positions: 'P / OF', tier: 'Development', coach: 'Ryan M.', program: 'High School Edition', status: 'Active', activity: 'Today', attention: false },
  { id: 2, name: 'Jace Thompson', initials: 'JT', graduationYear: '2027', school: 'Snow Canyon', positions: 'C', tier: 'Elite', coach: 'Ryan M.', program: 'High School Edition', status: 'Active', activity: 'Yesterday', attention: false },
  { id: 3, name: 'Cole Reynolds', initials: 'CR', graduationYear: '2029', school: 'Pine View', positions: 'SS', tier: 'Foundation', coach: 'Ryan M.', program: '12-Week Foundation', status: 'Active', activity: '2 days ago', attention: true },
  { id: 4, name: 'Easton Clark', initials: 'EC', graduationYear: '2027', school: 'Desert Hills', positions: 'P / 1B', tier: 'Elite', coach: 'Ryan M.', program: 'Pitching Development', status: 'Monitor', activity: '4 days ago', attention: true },
];

export const demoExercises = [
  { id: 1, name: 'Dumbbell Goblet Squat', category: 'Strength', equipment: 'Dumbbells', detail: '3 × 8' },
  { id: 2, name: 'Medicine Ball Rotational Throw', category: 'Power', equipment: 'Medicine ball', detail: '3 × 4 / side' },
  { id: 3, name: '90/90 Hip Switch', category: 'Mobility', equipment: 'Bodyweight', detail: '2 × 6 / side' },
  { id: 4, name: 'Acceleration March', category: 'Speed', equipment: 'Open space', detail: '4 × 10 yd' },
  { id: 5, name: 'Scapular Wall Slide', category: 'Arm Care', equipment: 'Wall', detail: '2 × 10' },
  { id: 6, name: 'Drop Step to Stick', category: 'Baseball Movement', equipment: 'Cone', detail: '3 × 3 / side' },
  { id: 7, name: 'Breathing Reset', category: 'Recovery', equipment: 'None', detail: '5 minutes' },
];

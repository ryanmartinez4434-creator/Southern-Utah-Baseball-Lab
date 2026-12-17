export const weeklySchedule = [
  { day: 'MON', title: 'Lower-body strength', time: '4:00 PM', status: 'complete' },
  { day: 'TUE', title: 'Upper-body strength', time: '4:00 PM', status: 'today' },
  { day: 'WED', title: 'Hip + thoracic mobility', time: 'At home', status: 'upcoming' },
  { day: 'THU', title: 'Lower-body power + strength', time: '4:00 PM', status: 'upcoming' },
  { day: 'FRI', title: 'Upper-body power + strength', time: '4:00 PM', status: 'upcoming' },
  { day: 'SAT', title: 'Optional recovery', time: 'Self-guided', status: 'optional' },
  { day: 'SUN', title: 'Rest', time: 'Recover well', status: 'rest' },
];

export const workoutExercises = [
  {
    name: 'Goblet squat',
    category: 'Lower-body strength',
    prescription: '3 sets x 8 reps',
    sets: 3,
    reps: 8,
    load: '30 lb dumbbell',
    rest: '90 sec',
    cue: 'Keep your whole foot connected to the floor. Sit between your hips, then stand tall without rushing.',
    focus: 'SQUAT PATTERN',
  },
  {
    name: 'Dumbbell Romanian deadlift',
    category: 'Hinge + posterior chain',
    prescription: '3 sets x 8 reps',
    sets: 3,
    reps: 8,
    load: '20 lb each hand',
    rest: '90 sec',
    cue: 'Soften your knees and send your hips back. Keep the weights close and finish by standing tall.',
    focus: 'HINGE PATTERN',
  },
  {
    name: 'Split squat',
    category: 'Single-leg strength',
    prescription: '2 sets x 8 / side',
    sets: 2,
    reps: '8 / side',
    load: 'Bodyweight',
    rest: '60 sec',
    cue: 'Use a comfortable stance. Lower with control and keep your front knee tracking over your toes.',
    focus: 'SINGLE-LEG CONTROL',
  },
];

export const libraryExercises = [
  { name: 'Goblet squat', group: 'Strength', level: 'Foundation', detail: '3 x 8', equipment: 'Dumbbell' },
  { name: 'Dumbbell Romanian deadlift', group: 'Strength', level: 'Foundation', detail: '3 x 8', equipment: 'Dumbbells' },
  { name: 'Split squat', group: 'Strength', level: 'Foundation', detail: '2 x 8 / side', equipment: 'Bodyweight' },
  { name: 'Half-kneeling cable press', group: 'Strength', level: 'Build', detail: '3 x 8 / side', equipment: 'Cable' },
  { name: 'Med-ball rotational throw', group: 'Power', level: 'Build', detail: '3 x 4 / side', equipment: 'Medicine ball' },
  { name: 'Lateral bound and stick', group: 'Speed', level: 'Build', detail: '3 x 3 / side', equipment: 'Bodyweight' },
  { name: '90/90 hip switches', group: 'Mobility', level: 'Foundation', detail: '2 x 6 / side', equipment: 'Bodyweight' },
  { name: 'Open-book rotation', group: 'Mobility', level: 'Foundation', detail: '2 x 6 / side', equipment: 'Bodyweight' },
  { name: 'Marching A-skip', group: 'Speed', level: 'Foundation', detail: '3 x 10 yd', equipment: 'Open space' },
];

export const performanceHistory = [
  { label: 'Trap-bar deadlift', value: '185', unit: 'lb', date: 'Nov 18' },
  { label: '10-yard sprint', value: '1.82', unit: 'sec', date: 'Nov 12' },
  { label: 'Med-ball throw', value: '18.5', unit: 'ft', date: 'Nov 05' },
];

export const coachAthletes = [
  { initials: 'JM', name: 'Jordan M.', age: 15, group: 'Position player', readiness: 'Ready', completion: '100%', note: 'Feeling good', trend: 'On track' },
  { initials: 'AC', name: 'Alex C.', age: 16, group: 'Pitcher', readiness: 'Monitor', completion: '75%', note: 'Shoulder soreness', trend: 'Check in' },
  { initials: 'LT', name: 'Logan T.', age: 14, group: 'Position player', readiness: 'Ready', completion: '100%', note: 'Feeling good', trend: 'On track' },
  { initials: 'MR', name: 'Mason R.', age: 17, group: 'Pitcher', readiness: 'Follow up', completion: '50%', note: 'Low energy, 5h sleep', trend: 'Needs review' },
];

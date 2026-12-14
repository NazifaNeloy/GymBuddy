// Choices for the training profile (values match settingsStore and the database checks).
// Used by onboarding, which shows the descriptions, and by Profile.

export const GOAL_OPTIONS = [
  { value: 'general_fitness', label: 'General fitness', description: 'Feel healthier and have more energy' },
  { value: 'muscle', label: 'Build muscle', description: 'Gain size with moderate weights and more reps' },
  { value: 'strength', label: 'Get stronger', description: 'Lift heavier on the main exercises' },
  { value: 'weight_loss', label: 'Lose weight', description: 'Stay active and keep your muscle' },
];

export const EXPERIENCE_OPTIONS = [
  { value: 'beginner', label: 'Beginner', description: 'New to the gym, or back after a long break' },
  { value: 'intermediate', label: 'Intermediate', description: 'Training regularly for 6 months or more' },
  { value: 'advanced', label: 'Advanced', description: 'Several years of steady training' },
];

export const UNIT_OPTIONS = [
  { value: 'kg', label: 'kg', description: 'Kilograms' },
  { value: 'lb', label: 'lb', description: 'Pounds' },
];

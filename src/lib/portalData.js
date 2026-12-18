import { supabase } from './supabase';

const athleteProfileColumns = [
  'user_id',
  'primary_position',
  'secondary_position',
  'school',
  'graduation_year',
  'competition_level',
  'training_goals',
  'created_at',
  'updated_at',
].join(', ');

const editableAthleteFields = [
  'primary_position',
  'secondary_position',
  'school',
  'graduation_year',
  'competition_level',
  'training_goals',
];

function requireSupabase() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

export async function loadAthleteProfile(userId) {
  const client = requireSupabase();
  const { data, error } = await client
    .from('athlete_profiles')
    .select(athleteProfileColumns)
    .eq('user_id', userId)
    .maybeSingle();

  if (error) throw error;
  return data;
}

export async function saveAthleteProfile(userId, values, existingProfile) {
  const client = requireSupabase();
  const fields = Object.fromEntries(
    editableAthleteFields.map((field) => [field, values[field] ?? null]),
  );

  const query = existingProfile
    ? client
      .from('athlete_profiles')
      .update(fields)
      .eq('user_id', userId)
    : client
      .from('athlete_profiles')
      .insert({ user_id: userId, ...fields });

  const { data, error } = await query
    .select(athleteProfileColumns)
    .single();

  if (error) throw error;
  return data;
}

async function loadProfilesByIds(client, athleteIds) {
  if (athleteIds.length === 0) return [];

  const { data, error } = await client
    .from('profiles')
    .select('id, display_name, role')
    .eq('role', 'athlete')
    .in('id', athleteIds);

  if (error) throw error;
  return data || [];
}

export async function loadCoachAthletes(userId, role) {
  const client = requireSupabase();
  let athleteIds;

  if (role === 'admin') {
    const { data, error } = await client
      .from('profiles')
      .select('id')
      .eq('role', 'athlete');

    if (error) throw error;
    athleteIds = (data || []).map((profile) => profile.id);
  } else if (role === 'coach') {
    const { data, error } = await client
      .from('coach_athlete_assignments')
      .select('athlete_id')
      .eq('coach_id', userId);

    if (error) throw error;
    athleteIds = [...new Set((data || []).map((assignment) => assignment.athlete_id))];
  } else {
    throw new Error('This account cannot view the coach roster.');
  }

  if (athleteIds.length === 0) return [];

  const [profiles, athleteRecords] = await Promise.all([
    loadProfilesByIds(client, athleteIds),
    client
      .from('athlete_profiles')
      .select(athleteProfileColumns)
      .in('user_id', athleteIds),
  ]);

  if (athleteRecords.error) throw athleteRecords.error;

  const athleteById = new Map(
    (athleteRecords.data || []).map((record) => [record.user_id, record]),
  );

  return profiles
    .map((profile) => ({
      id: profile.id,
      name: profile.display_name?.trim() || 'Athlete',
      ...athleteById.get(profile.id),
    }))
    .sort((left, right) => left.name.localeCompare(right.name));
}
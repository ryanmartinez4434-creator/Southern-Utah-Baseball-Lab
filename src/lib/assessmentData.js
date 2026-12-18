import { supabase } from './supabase';

const assessmentResultSelection = `
  id,
  athlete_id,
  assessment_id,
  value,
  measurement_unit,
  assessed_at,
  recorded_by,
  notes,
  created_at,
  assessment:performance_assessment_definitions (
    id,
    code,
    name,
    department,
    measurement_unit,
    higher_is_better,
    is_active
  )
`;

function clientOrThrow() {
  if (!supabase) throw new Error('Supabase is not configured.');
  return supabase;
}

export async function loadAssessmentDefinitions() {
  const client = clientOrThrow();
  const { data, error } = await client
    .from('performance_assessment_definitions')
    .select('id, code, name, department, measurement_unit, description, higher_is_better, is_active')
    .order('department')
    .order('name');

  if (error) throw error;
  return data || [];
}

async function loadAssessmentResults(athleteId) {
  const client = clientOrThrow();
  const { data, error } = await client
    .from('performance_assessment_results')
    .select(assessmentResultSelection)
    .eq('athlete_id', athleteId)
    .order('assessed_at', { ascending: true })
    .order('created_at', { ascending: true })
    .order('id', { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function loadCoachAssessmentResultsForAthletes(athleteIds) {
  if (athleteIds.length === 0) return [];
  const client = clientOrThrow();
  const { data, error } = await client
    .from('performance_assessment_results')
    .select(assessmentResultSelection)
    .in('athlete_id', athleteIds)
    .order('assessed_at', { ascending: true })
    .order('created_at', { ascending: true })
    .order('id', { ascending: true });

  if (error) throw error;
  return data || [];
}

export async function loadAthleteAssessmentResults(athleteId) {
  return loadAssessmentResults(athleteId);
}

export async function loadCoachAssessmentResults(athleteId) {
  return loadAssessmentResults(athleteId);
}

export async function createAssessmentResult(values) {
  const client = clientOrThrow();
  const { data, error } = await client
    .from('performance_assessment_results')
    .insert(values)
    .select(assessmentResultSelection)
    .single();

  if (error) throw error;
  return data;
}
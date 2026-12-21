import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
const allowedOrigins = (Deno.env.get('INVITE_ALLOWED_ORIGINS') ?? '')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);
const siteUrl = Deno.env.get('SITE_URL') ?? '';

const supabaseAdmin = supabaseUrl && serviceRoleKey
  ? createClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })
  : null;

function corsHeaders(origin: string | null) {
  const allowedOrigin = origin && allowedOrigins.includes(origin) ? origin : '';
  return {
    'Access-Control-Allow-Origin': allowedOrigin,
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Max-Age': '86400',
    Vary: 'Origin',
  };
}

function jsonResponse(status: number, body: Record<string, unknown>, origin: string | null) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders(origin), 'Content-Type': 'application/json' },
  });
}

function cleanText(value: unknown, maximumLength: number): string | null {
  if (typeof value !== 'string') return null;
  const cleaned = value.trim();
  return cleaned && cleaned.length <= maximumLength ? cleaned : null;
}

Deno.serve(async (request) => {
  const origin = request.headers.get('Origin');
  if (request.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders(origin) });
  }
  if (request.method !== 'POST') {
    return jsonResponse(405, { error: 'Use POST to invite an athlete.' }, origin);
  }
  if (!origin || !allowedOrigins.includes(origin)) {
    return jsonResponse(403, { error: 'This origin is not allowed to invite athletes.' }, origin);
  }
  if (!supabaseUrl || !serviceRoleKey || !siteUrl || !supabaseAdmin) {
    return jsonResponse(500, { error: 'The invitation service is not configured.' }, origin);
  }

  const authorization = request.headers.get('Authorization') ?? '';
  const bearerMatch = authorization.match(/^Bearer\s+(.+)$/i);
  if (!bearerMatch) {
    return jsonResponse(401, { error: 'Sign in as a coach to invite an athlete.' }, origin);
  }

  const { data: callerResult, error: callerError } = await supabaseAdmin.auth.getUser(bearerMatch[1]);
  if (callerError || !callerResult.user) {
    return jsonResponse(401, { error: 'Your session is invalid or expired. Sign in again.' }, origin);
  }

  const { data: callerProfile, error: profileError } = await supabaseAdmin
    .from('profiles')
    .select('id, role')
    .eq('id', callerResult.user.id)
    .maybeSingle();
  if (profileError) {
    return jsonResponse(500, { error: 'Could not verify coach permissions.' }, origin);
  }
  if (!callerProfile || callerProfile.role !== 'coach') {
    return jsonResponse(403, { error: 'Only signed-in coaches can invite athletes.' }, origin);
  }

  let payload: Record<string, unknown>;
  try {
    payload = await request.json();
  } catch {
    return jsonResponse(400, { error: 'The invitation details were not valid JSON.' }, origin);
  }
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    return jsonResponse(400, { error: 'Provide athlete invitation details as a JSON object.' }, origin);
  }

  const textFields: Array<[string, number]> = [
    ['full_name', 120],
    ['school', 160],
    ['primary_position', 80],
    ['secondary_position', 80],
    ['competition_level', 100],
    ['training_goals', 2000],
  ];
  for (const [field, maximumLength] of textFields) {
    const value = payload[field];
    if (value != null && (typeof value !== 'string' || value.trim().length > maximumLength)) {
      return jsonResponse(400, { error: `The ${field.replaceAll('_', ' ')} field is too long or invalid.` }, origin);
    }
  }

  const email = typeof payload.email === 'string' ? payload.email.trim().toLowerCase() : '';
  const fullName = cleanText(payload.full_name, 120);
  const school = cleanText(payload.school, 160);
  const primaryPosition = cleanText(payload.primary_position, 80);
  const secondaryPosition = cleanText(payload.secondary_position, 80);
  const competitionLevel = cleanText(payload.competition_level, 100);
  const trainingGoals = cleanText(payload.training_goals, 2000);
  const graduationYearText = payload.graduation_year == null || payload.graduation_year === ''
    ? ''
    : String(payload.graduation_year).trim();
  const graduationYear = graduationYearText ? Number(graduationYearText) : null;

  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return jsonResponse(400, { error: 'Enter a valid athlete email address.' }, origin);
  }
  if (!fullName) {
    return jsonResponse(400, { error: 'Athlete full name is required.' }, origin);
  }
  if (graduationYearText && (!/^\d{4}$/.test(graduationYearText) || graduationYear < 2000 || graduationYear > 2100)) {
    return jsonResponse(400, { error: 'Graduation year must be a four-digit year from 2000 to 2100.' }, origin);
  }

  let redirectTo: string;
  try {
    const configuredSite = new URL(siteUrl);
    if (configuredSite.protocol !== 'https:'
        && !(configuredSite.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(configuredSite.hostname))) {
      throw new Error('HTTPS is required for the invitation site URL.');
    }
    redirectTo = new URL('/invite/accept', configuredSite).toString();
  } catch {
    return jsonResponse(500, { error: 'The invitation redirect URL is not configured safely.' }, origin);
  }
  const { data: invitation, error: invitationError } = await supabaseAdmin.auth.admin.inviteUserByEmail(email, {
    redirectTo,
    data: { full_name: fullName, display_name: fullName },
  });
  if (invitationError || !invitation.user) {
    return jsonResponse(409, {
      error: 'This email may already have an account or a pending invitation. Check the roster and Auth users before retrying.',
    }, origin);
  }

  const { error: provisioningError } = await supabaseAdmin.rpc('subl_provision_invited_athlete', {
    p_coach_id: callerProfile.id,
    p_athlete_id: invitation.user.id,
    p_display_name: fullName,
    p_school: school,
    p_primary_position: primaryPosition,
    p_secondary_position: secondaryPosition,
    p_graduation_year: graduationYear,
    p_competition_level: competitionLevel,
    p_training_goals: trainingGoals,
  });

  if (provisioningError) {
    const { error: cleanupError } = await supabaseAdmin.auth.admin.deleteUser(invitation.user.id);
    if (cleanupError) console.error('Invite provisioning cleanup failed', cleanupError.code);
    console.error('Invite provisioning failed', provisioningError.code);
    return jsonResponse(500, {
      error: 'The invite could not be fully provisioned. The invitation was canceled where possible; contact an administrator before retrying.',
    }, origin);
  }

  return jsonResponse(200, { ok: true, message: 'Invitation sent and athlete added to your roster.' }, origin);
});

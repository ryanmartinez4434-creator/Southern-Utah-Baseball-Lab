import argparse
import re
import zipfile
import xml.etree.ElementTree as ET
from pathlib import Path


NAMESPACES = {
    'main': 'http://schemas.openxmlformats.org/spreadsheetml/2006/main',
    'relationships': 'http://schemas.openxmlformats.org/officeDocument/2006/relationships',
}
FIELD_MAP = {
    'A': 'exercise_code',
    'B': 'name',
    'C': 'source_category',
    'D': 'movement_pattern',
    'E': 'equipment_tier',
    'F': 'equipment',
    'G': 'purpose_transfer',
    'H': 'setup',
    'I': 'execution_steps',
    'J': 'coaching_cues',
    'K': 'common_errors',
    'L': 'beginner_variation',
    'M': 'developing_variation',
    'N': 'experienced_variation',
    'O': 'advanced_variation',
    'P': 'regression',
    'Q': 'progression',
    'R': 'age_readiness',
    'S': 'safety_considerations',
    'T': 'video_status',
    'U': 'video_url',
    'V': 'thumbnail_url',
    'W': 'app_display_notes',
    'X': 'exercise_tags',
}
PDF_ENRICHMENTS = {
    'DAL-LBS-008': ('Back squat', 'https://www.youtube.com/results?search_query=NSCA+back+squat+technique+demonstration'),
    'DAL-LBS-010': ('Hip thrust', 'https://www.youtube.com/results?search_query=hip+thrust+proper+technique+demonstration'),
    'DAL-LBS-003': ('Dumbbell reverse lunge', 'https://www.youtube.com/results?search_query=dumbbell+reverse+lunge+proper+form'),
    'DAL-CORE-001': ('Dead bug', 'https://www.youtube.com/results?search_query=dead+bug+exercise+physical+therapy+demonstration'),
    'DAL-UBS-001': ('Dumbbell bench press', 'https://www.youtube.com/results?search_query=dumbbell+bench+press+proper+form'),
    'DAL-UBS-002': ('Single-arm dumbbell row', 'https://www.youtube.com/results?search_query=single+arm+dumbbell+row+proper+form'),
    'DAL-MOB-005': ('90/90 hip switches', 'https://www.youtube.com/results?search_query=90+90+hip+switches+mobility+demonstration'),
    'DAL-MOB-001': ('Half-kneeling hip flexor stretch', 'https://www.youtube.com/results?search_query=half+kneeling+hip+flexor+stretch+proper+form'),
    'DAL-MOB-003': ('Quadruped thoracic rotation', 'https://www.youtube.com/results?search_query=quadruped+thoracic+rotation+exercise'),
    'DAL-PWR-005': ('Box jump', 'https://www.youtube.com/results?search_query=box+jump+landing+mechanics+demonstration'),
    'DAL-LBS-009': ('Trap-bar deadlift', 'https://www.youtube.com/results?search_query=trap+bar+deadlift+proper+technique'),
    'DAL-CORE-003': ('Side plank', 'https://www.youtube.com/results?search_query=side+plank+proper+form+demonstration'),
    'DAL-PWR-003': ('Medicine-ball chest pass', 'https://www.youtube.com/results?search_query=medicine+ball+chest+pass+technique'),
    'DAL-UBS-007': ('Incline dumbbell bench press', 'https://www.youtube.com/results?search_query=incline+dumbbell+bench+press+proper+form'),
    'DAL-CORE-004': ('Bird dog', 'https://www.youtube.com/results?search_query=bird+dog+exercise+proper+form'),
}
PDF_ONLY_EXERCISES = [
    {
        'exercise_code': 'DAL-PDF-001', 'name': 'Medicine-Ball Rotational Slam',
        'source_category': 'Jumping and explosiveness', 'movement_pattern': 'rotational-power',
        'equipment_tier': 'Level 1 or Level 2', 'equipment': 'Light medicine ball; clear space',
        'purpose_transfer': 'Develop coordinated rotational power through the trunk and hips.',
        'setup': 'Use a light medicine ball and clear space; start in an athletic stance.',
        'execution_steps': 'Turn through the hips and trunk together while keeping balance. Drive the ball forcefully into the ground diagonally in front of the body. Reset fully between repetitions; perform both directions.',
        'coaching_cues': None,
        'common_errors': 'Using a heavy ball; twisting only through the low back; losing balance; rushing repetitions.',
        'beginner_variation': 'Standing rotational scoop toss with a very light ball or controlled shadow rotation.',
        'developing_variation': 'Light rotational slam.', 'experienced_variation': None,
        'advanced_variation': 'Slightly heavier ball only if speed and mechanics remain crisp.',
        'regression': 'Standing rotational scoop toss with a very light ball or controlled shadow rotation.',
        'progression': 'Slightly heavier ball only if speed and mechanics remain crisp.',
        'age_readiness': 'Select variations and loads based on movement competency, training history, maturity, and readiness—not age alone.',
        'safety_considerations': 'Athletes should be supervised by a qualified adult, especially younger athletes. Start light, prioritize technique, avoid max-effort testing and training to failure, and stop any movement that causes pain. Account for baseball practices, games, throwing volume, and recovery.',
        'video_status': 'Draft targeted video-search link; not individually approved',
        'video_url': 'https://www.youtube.com/results?search_query=baseball+medicine+ball+rotational+slam+demonstration',
        'thumbnail_url': None, 'app_display_notes': 'Exercise profile from the 10-page legacy-branded exercise library reference.',
        'exercise_tags': None, 'source_aliases': [],
    },
    {
        'exercise_code': 'DAL-PDF-002', 'name': 'Standing Dumbbell Shoulder Press',
        'source_category': 'Upper-body strength', 'movement_pattern': 'vertical-push',
        'equipment_tier': 'Dumbbells', 'equipment': 'Dumbbells',
        'purpose_transfer': 'Develop shoulder and upper-body pressing strength.',
        'setup': 'Stand with feet about hip-width; hold dumbbells near shoulder height.',
        'execution_steps': 'Brace the trunk and keep ribs stacked over the pelvis. Press overhead in a comfortable path without leaning back. Lower slowly to the starting position.',
        'coaching_cues': None,
        'common_errors': 'Leaning back; shrugging excessively; flaring ribs; pressing through pain.',
        'beginner_variation': 'Half-kneeling light press or shorter range.',
        'developing_variation': 'Light standing dumbbell press.', 'experienced_variation': None,
        'advanced_variation': 'Gradual load progression with stable trunk position.',
        'regression': 'Half-kneeling light press or shorter range.',
        'progression': 'Gradual load progression with stable trunk position.',
        'age_readiness': 'Select variations and loads based on movement competency, training history, maturity, and readiness—not age alone.',
        'safety_considerations': 'Athletes should be supervised by a qualified adult, especially younger athletes. Start light, prioritize technique, avoid max-effort testing and training to failure, and stop any movement that causes pain. Account for baseball practices, games, throwing volume, and recovery.',
        'video_status': 'Draft targeted video-search link; not individually approved',
        'video_url': 'https://www.youtube.com/results?search_query=standing+dumbbell+shoulder+press+proper+form',
        'thumbnail_url': None, 'app_display_notes': 'Exercise profile from the 10-page legacy-branded exercise library reference.',
        'exercise_tags': None, 'source_aliases': [],
    },
    {
        'exercise_code': 'DAL-PDF-003', 'name': 'Standing Pallof Press',
        'source_category': 'Core and trunk stability', 'movement_pattern': 'anti-rotation',
        'equipment_tier': 'Resistance band', 'equipment': 'Resistance band',
        'purpose_transfer': 'Train the trunk to resist rotation.',
        'setup': 'Anchor a resistance band at chest height and stand sideways to the anchor. Hold the band at the chest and step away to create light tension.',
        'execution_steps': 'Press hands straight forward without letting the torso turn. Pause briefly, return to chest, and repeat on both sides.',
        'coaching_cues': None,
        'common_errors': 'Rotating toward the anchor; leaning; using excessive band tension; holding breath.',
        'beginner_variation': 'Lighter band or shorter press.',
        'developing_variation': 'Full standing Pallof press.', 'experienced_variation': None,
        'advanced_variation': 'Split stance or longer pause while keeping the torso still.',
        'regression': 'Lighter band or shorter press.',
        'progression': 'Split stance or longer pause while keeping the torso still.',
        'age_readiness': 'Select variations and loads based on movement competency, training history, maturity, and readiness—not age alone.',
        'safety_considerations': 'Athletes should be supervised by a qualified adult, especially younger athletes. Start light, prioritize technique, avoid max-effort testing and training to failure, and stop any movement that causes pain. Account for baseball practices, games, throwing volume, and recovery.',
        'video_status': 'Draft targeted video-search link; not individually approved',
        'video_url': 'https://www.youtube.com/results?search_query=Pallof+press+proper+technique',
        'thumbnail_url': None, 'app_display_notes': 'Exercise profile from the 10-page legacy-branded exercise library reference.',
        'exercise_tags': None, 'source_aliases': [],
    },
    {
        'exercise_code': 'DAL-PDF-004', 'name': 'Adductor Rockback',
        'source_category': 'Mobility and dynamic warm-up', 'movement_pattern': 'hip-mobility',
        'equipment_tier': 'Floor space', 'equipment': 'Floor space',
        'purpose_transfer': 'Mobilize the inner thigh while maintaining a controlled hip hinge.',
        'setup': 'Start on hands and knees; extend one leg out to the side with foot flat or toes forward.',
        'execution_steps': 'Keep the spine long and gently shift hips backward. Move until a mild inner-thigh stretch is felt, then return forward. Repeat smoothly and switch sides.',
        'coaching_cues': None,
        'common_errors': 'Rounding the lower back; forcing range; rotating the pelvis; stretching into pain.',
        'beginner_variation': 'Smaller range.', 'developing_variation': 'Full comfortable rockback.',
        'experienced_variation': None, 'advanced_variation': 'Pause briefly at end range without rounding.',
        'regression': 'Smaller range.', 'progression': 'Pause briefly at end range without rounding.',
        'age_readiness': 'Select variations and loads based on movement competency, training history, maturity, and readiness—not age alone.',
        'safety_considerations': 'Athletes should be supervised by a qualified adult, especially younger athletes. Start light, prioritize technique, avoid max-effort testing and training to failure, and stop any movement that causes pain. Account for baseball practices, games, throwing volume, and recovery.',
        'video_status': 'Draft targeted video-search link; not individually approved',
        'video_url': 'https://www.youtube.com/results?search_query=adductor+rockback+mobility+demonstration',
        'thumbnail_url': None, 'app_display_notes': 'Exercise profile from the 10-page legacy-branded exercise library reference.',
        'exercise_tags': None, 'source_aliases': [],
    },
    {
        'exercise_code': 'DAL-PDF-005', 'name': 'Thoracic Open Book',
        'source_category': 'Mobility and dynamic warm-up', 'movement_pattern': 'thoracic-rotation',
        'equipment_tier': 'Floor space', 'equipment': 'Floor space',
        'purpose_transfer': 'Practice rotation through the upper back.',
        'setup': 'Lie on one side with hips and knees bent and arms extended in front.',
        'execution_steps': 'Keep knees stacked as the top arm opens toward the opposite side. Rotate through the upper back while following the hand with the eyes. Return slowly and repeat; switch sides.',
        'coaching_cues': None,
        'common_errors': 'Allowing knees to separate; forcing the shoulder to the floor; rotating primarily through the low back.',
        'beginner_variation': 'Smaller range with knees supported.', 'developing_variation': 'Comfortable full rotation.',
        'experienced_variation': None, 'advanced_variation': 'Controlled pause at end range.',
        'regression': 'Smaller range with knees supported.', 'progression': 'Controlled pause at end range.',
        'age_readiness': 'Select variations and loads based on movement competency, training history, maturity, and readiness—not age alone.',
        'safety_considerations': 'Athletes should be supervised by a qualified adult, especially younger athletes. Start light, prioritize technique, avoid max-effort testing and training to failure, and stop any movement that causes pain. Account for baseball practices, games, throwing volume, and recovery.',
        'video_status': 'Draft targeted video-search link; not individually approved',
        'video_url': 'https://www.youtube.com/results?search_query=thoracic+open+book+exercise+demonstration',
        'thumbnail_url': None, 'app_display_notes': 'Exercise profile from the 10-page legacy-branded exercise library reference.',
        'exercise_tags': None, 'source_aliases': [],
    },
    {
        'exercise_code': 'DAL-PDF-006', 'name': 'Deep Squat Hold',
        'source_category': 'Mobility and dynamic warm-up', 'movement_pattern': 'squat-mobility',
        'equipment_tier': 'Floor space; support optional', 'equipment': 'Floor space; post or counterbalance optional',
        'purpose_transfer': 'Practice a comfortable deep squat position and ankle/hip mobility.',
        'setup': 'Stand with feet at a comfortable width and toes slightly turned out.',
        'execution_steps': 'Lower into a squat while keeping the whole foot grounded. Use a post or counterbalance if needed to maintain position. Breathe calmly and hold only a comfortable range.',
        'coaching_cues': None,
        'common_errors': 'Heels lifting; knees collapsing; forcing depth; pain or numbness.',
        'beginner_variation': 'Supported squat hold or sit-to-stand position.',
        'developing_variation': 'Unassisted comfortable hold.', 'experienced_variation': None,
        'advanced_variation': 'Gentle weight shifts while maintaining alignment.',
        'regression': 'Supported squat hold or sit-to-stand position.',
        'progression': 'Gentle weight shifts while maintaining alignment.',
        'age_readiness': 'Select variations and loads based on movement competency, training history, maturity, and readiness—not age alone.',
        'safety_considerations': 'Athletes should be supervised by a qualified adult, especially younger athletes. Start light, prioritize technique, avoid max-effort testing and training to failure, and stop any movement that causes pain. Account for baseball practices, games, throwing volume, and recovery.',
        'video_status': 'Draft targeted video-search link; not individually approved',
        'video_url': 'https://www.youtube.com/results?search_query=deep+squat+hold+mobility+demonstration',
        'thumbnail_url': None, 'app_display_notes': 'Exercise profile from the 10-page legacy-branded exercise library reference.',
        'exercise_tags': None, 'source_aliases': [],
    },
    {
        'exercise_code': 'DAL-PDF-007', 'name': 'Barbell Bent-Over Row',
        'source_category': 'Upper-body strength', 'movement_pattern': 'horizontal-pull',
        'equipment_tier': 'Barbell', 'equipment': 'Barbell; plates',
        'purpose_transfer': 'Strengthen the upper back while maintaining a stable hinge.',
        'setup': 'Stand with bar over mid-foot and hinge hips back with knees slightly bent.',
        'execution_steps': 'Brace trunk and let arms hang beneath shoulders. Row bar toward lower ribs/upper abdomen without changing torso angle. Lower under control.',
        'coaching_cues': None,
        'common_errors': 'Rounding the spine; jerking the torso; shrugging; standing up to finish each rep.',
        'beginner_variation': 'Chest-supported dumbbell row or light band row.',
        'developing_variation': 'Light barbell row after hinge competency.', 'experienced_variation': None,
        'advanced_variation': 'Gradual load progression without torso momentum.',
        'regression': 'Chest-supported dumbbell row or light band row.',
        'progression': 'Gradual load progression without torso momentum.',
        'age_readiness': 'Select variations and loads based on movement competency, training history, maturity, and readiness—not age alone.',
        'safety_considerations': 'Athletes should be supervised by a qualified adult, especially younger athletes. Start light, prioritize technique, avoid max-effort testing and training to failure, and stop any movement that causes pain. Account for baseball practices, games, throwing volume, and recovery.',
        'video_status': 'Draft targeted video-search link; not individually approved',
        'video_url': 'https://www.youtube.com/results?search_query=barbell+bent+over+row+proper+form',
        'thumbnail_url': None, 'app_display_notes': 'Exercise profile from the 10-page legacy-branded exercise library reference.',
        'exercise_tags': None, 'source_aliases': [],
    },
    {
        'exercise_code': 'DAL-PDF-008', 'name': 'Band External Rotation',
        'source_category': 'Upper-body strength', 'movement_pattern': 'shoulder-external-rotation',
        'equipment_tier': 'Resistance band', 'equipment': 'Light resistance band; anchor',
        'purpose_transfer': 'Build controlled rotator-cuff external-rotation strength.',
        'setup': 'Anchor a light band at elbow height; stand sideways to the anchor. Keep elbow tucked at the side with a small towel between elbow and ribs if helpful.',
        'execution_steps': 'Rotate forearm outward while keeping elbow in place. Return slowly; complete both sides.',
        'coaching_cues': None,
        'common_errors': 'Using a heavy band; elbow drifting away; rotating the trunk; shrugging.',
        'beginner_variation': 'Very light band or side-lying no-load rotation.',
        'developing_variation': 'Controlled band rotation.', 'experienced_variation': None,
        'advanced_variation': 'Increase band tension only while shoulder and elbow position stay steady.',
        'regression': 'Very light band or side-lying no-load rotation.',
        'progression': 'Increase band tension only while shoulder and elbow position stay steady.',
        'age_readiness': 'Select variations and loads based on movement competency, training history, maturity, and readiness—not age alone.',
        'safety_considerations': 'Athletes should be supervised by a qualified adult, especially younger athletes. Start light, prioritize technique, avoid max-effort testing and training to failure, and stop any movement that causes pain. Account for baseball practices, games, throwing volume, and recovery.',
        'video_status': 'Draft targeted video-search link; not individually approved',
        'video_url': 'https://www.youtube.com/results?search_query=band+shoulder+external+rotation+physical+therapy',
        'thumbnail_url': None, 'app_display_notes': 'Exercise profile from the 10-page legacy-branded exercise library reference.',
        'exercise_tags': None, 'source_aliases': [],
    },
]
DATABASE_FIELDS = [
    'exercise_code', 'name', 'department', 'source_category',
    'movement_pattern', 'equipment_tier', 'equipment', 'purpose_transfer',
    'setup', 'execution_steps', 'coaching_cues', 'common_errors',
    'beginner_variation', 'developing_variation', 'experienced_variation',
    'advanced_variation', 'regression', 'progression', 'age_readiness',
    'safety_considerations', 'video_status', 'video_url', 'thumbnail_url',
    'app_display_notes', 'exercise_tags',
]


def column_name(cell_reference):
    return re.match(r'[A-Z]+', cell_reference).group(0)


def read_exercises(workbook_path):
    with zipfile.ZipFile(workbook_path) as workbook:
        workbook_xml = ET.fromstring(workbook.read('xl/workbook.xml'))
        relationships_xml = ET.fromstring(workbook.read('xl/_rels/workbook.xml.rels'))
        relationships = {item.attrib['Id']: item.attrib['Target'] for item in relationships_xml}
        shared_strings = []
        if 'xl/sharedStrings.xml' in workbook.namelist():
            shared_xml = ET.fromstring(workbook.read('xl/sharedStrings.xml'))
            shared_strings = [
                ''.join(text.text or '' for text in item.findall('.//main:t', NAMESPACES))
                for item in shared_xml.findall('main:si', NAMESPACES)
            ]

        sheet = next(
            item for item in workbook_xml.findall('main:sheets/main:sheet', NAMESPACES)
            if item.attrib['name'] == 'Exercise Library'
        )
        target = relationships[sheet.attrib[f'{{{NAMESPACES["relationships"]}}}id']].lstrip('/')
        target = target if target.startswith('xl/') else f'xl/{target}'
        worksheet = ET.fromstring(workbook.read(target))
        rows = []

        for row in worksheet.findall('.//main:sheetData/main:row', NAMESPACES):
            values = {}
            for cell in row.findall('main:c', NAMESPACES):
                value = cell.find('main:v', NAMESPACES)
                inline_string = cell.find('main:is', NAMESPACES)
                if inline_string is not None:
                    text = ''.join(part.text or '' for part in inline_string.findall('.//main:t', NAMESPACES))
                else:
                    text = value.text if value is not None else ''
                if cell.attrib.get('t') == 's' and text:
                    text = shared_strings[int(text)]
                values[column_name(cell.attrib['r'])] = text.strip()
            if any(values.values()):
                rows.append(values)

    exercises = []
    for row in rows[1:]:
        exercise = {field: row.get(column, '') or None for column, field in FIELD_MAP.items()}
        exercise['department'] = 'athletic_performance'
        exercise['exercise_tags'] = [
            tag.strip() for tag in (exercise['exercise_tags'] or '').split(';') if tag.strip()
        ] or None
        exercise['source_aliases'] = []
        exercises.append(exercise)

    by_code = {exercise['exercise_code']: exercise for exercise in exercises}
    for code, (alias, video_url) in PDF_ENRICHMENTS.items():
        exercise = by_code[code]
        exercise['source_aliases'].append(alias)
        exercise['video_url'] = exercise['video_url'] or video_url
        exercise['video_status'] = 'Draft targeted video-search link; not individually approved'
    for exercise in PDF_ONLY_EXERCISES:
        exercise['department'] = 'athletic_performance'
    exercises.extend(PDF_ONLY_EXERCISES)
    return exercises


def sql_value(value):
    if value is None:
        return 'NULL'
    if isinstance(value, list):
        return 'ARRAY[' + ', '.join(sql_value(item) for item in value) + ']::text[]'
    return "'" + str(value).replace("'", "''") + "'"


def generate_migration(exercises, source_name):
    seed_fields = DATABASE_FIELDS + ['source_aliases']
    columns = ', '.join(seed_fields)
    values = ',\n'.join(
        '  (' + ', '.join(sql_value(exercise[field]) for field in seed_fields) + ')'
        for exercise in exercises
    )
    seed_columns = ', '.join(f'{field} {"text[]" if field in ("exercise_tags", "source_aliases") else "text"}' for field in seed_fields)
    return f'''BEGIN;

ALTER TABLE public.training_exercises
  ADD COLUMN IF NOT EXISTS exercise_code text,
  ADD COLUMN IF NOT EXISTS source_category text,
  ADD COLUMN IF NOT EXISTS movement_pattern text,
  ADD COLUMN IF NOT EXISTS equipment_tier text,
  ADD COLUMN IF NOT EXISTS purpose_transfer text,
  ADD COLUMN IF NOT EXISTS setup text,
  ADD COLUMN IF NOT EXISTS execution_steps text,
  ADD COLUMN IF NOT EXISTS coaching_cues text,
  ADD COLUMN IF NOT EXISTS common_errors text,
  ADD COLUMN IF NOT EXISTS beginner_variation text,
  ADD COLUMN IF NOT EXISTS developing_variation text,
  ADD COLUMN IF NOT EXISTS experienced_variation text,
  ADD COLUMN IF NOT EXISTS advanced_variation text,
  ADD COLUMN IF NOT EXISTS regression text,
  ADD COLUMN IF NOT EXISTS progression text,
  ADD COLUMN IF NOT EXISTS age_readiness text,
  ADD COLUMN IF NOT EXISTS safety_considerations text,
  ADD COLUMN IF NOT EXISTS video_status text,
  ADD COLUMN IF NOT EXISTS video_url text,
  ADD COLUMN IF NOT EXISTS thumbnail_url text,
  ADD COLUMN IF NOT EXISTS app_display_notes text,
  ADD COLUMN IF NOT EXISTS exercise_tags text[];

CREATE UNIQUE INDEX IF NOT EXISTS training_exercises_exercise_code_uidx
  ON public.training_exercises (exercise_code)
  WHERE exercise_code IS NOT NULL;

CREATE TEMP TABLE subl_exercise_library_seed (
  {seed_columns}
) ON COMMIT DROP;

INSERT INTO pg_temp.subl_exercise_library_seed ({columns})
VALUES
{values};

DO $import$
DECLARE
  source_count integer;
  inserted_count integer;
  skipped_count integer;
  preserved_med_ball_throws integer;
  missing_required_count integer;
    unavailable_optional_detail_count integer;
    missing_source_count integer;
  duplicate_code_count integer;
    duplicate_name_count integer;
BEGIN
  SELECT count(*) INTO source_count FROM pg_temp.subl_exercise_library_seed;

  INSERT INTO public.training_exercises (
    exercise_code, name, department, instructions, equipment, source_category,
    movement_pattern, equipment_tier, purpose_transfer, setup, execution_steps,
    coaching_cues, common_errors, beginner_variation, developing_variation,
    experienced_variation, advanced_variation, regression, progression,
    age_readiness, safety_considerations, video_status, video_url,
    thumbnail_url, app_display_notes, exercise_tags
  )
  SELECT
    seed.exercise_code,
    seed.name,
    seed.department,
    'Setup: ' || seed.setup || E'\\nExecution: ' || seed.execution_steps,
    seed.equipment,
    seed.source_category,
    seed.movement_pattern,
    seed.equipment_tier,
    seed.purpose_transfer,
    seed.setup,
    seed.execution_steps,
    seed.coaching_cues,
    seed.common_errors,
    seed.beginner_variation,
    seed.developing_variation,
    seed.experienced_variation,
    seed.advanced_variation,
    seed.regression,
    seed.progression,
    seed.age_readiness,
    seed.safety_considerations,
    seed.video_status,
    seed.video_url,
    seed.thumbnail_url,
    seed.app_display_notes,
    seed.exercise_tags
  FROM pg_temp.subl_exercise_library_seed AS seed
  WHERE NOT EXISTS (
    SELECT 1
    FROM public.training_exercises AS existing
    WHERE regexp_replace(lower(btrim(existing.name)), '[^a-z0-9]+', '', 'g')
      = regexp_replace(lower(btrim(seed.name)), '[^a-z0-9]+', '', 'g')
             OR regexp_replace(lower(btrim(existing.name)), '[^a-z0-9]+', '', 'g')
                 = ANY(ARRAY(
                     SELECT regexp_replace(lower(btrim(alias)), '[^a-z0-9]+', '', 'g')
                       FROM unnest(seed.source_aliases) AS aliases(alias)
                 ))
  )
  ON CONFLICT (exercise_code) WHERE exercise_code IS NOT NULL DO NOTHING;

  GET DIAGNOSTICS inserted_count = ROW_COUNT;
  skipped_count := source_count - inserted_count;

    UPDATE public.training_exercises AS existing
    SET video_url = seed.video_url,
          video_status = COALESCE(NULLIF(existing.video_status, ''), seed.video_status)
    FROM pg_temp.subl_exercise_library_seed AS seed
    WHERE seed.video_url IS NOT NULL
        AND nullif(btrim(existing.video_url), '') IS NULL
        AND (
            regexp_replace(lower(btrim(existing.name)), '[^a-z0-9]+', '', 'g')
                = regexp_replace(lower(btrim(seed.name)), '[^a-z0-9]+', '', 'g')
            OR regexp_replace(lower(btrim(existing.name)), '[^a-z0-9]+', '', 'g')
                = ANY(ARRAY(
                    SELECT regexp_replace(lower(btrim(alias)), '[^a-z0-9]+', '', 'g')
                      FROM unnest(seed.source_aliases) AS aliases(alias)
                ))
        );

  SELECT count(*) INTO preserved_med_ball_throws
  FROM public.training_exercises
  WHERE regexp_replace(lower(btrim(name)), '[^a-z0-9]+', '', 'g') = 'medballthrows';

    SELECT count(*) INTO missing_required_count
    FROM pg_temp.subl_exercise_library_seed AS seed
    WHERE nullif(btrim(seed.exercise_code), '') IS NULL
         OR nullif(btrim(seed.name), '') IS NULL
         OR nullif(btrim(seed.department), '') IS NULL
         OR nullif(btrim(seed.source_category), '') IS NULL
         OR nullif(btrim(seed.movement_pattern), '') IS NULL
         OR nullif(btrim(seed.equipment_tier), '') IS NULL
         OR nullif(btrim(seed.equipment), '') IS NULL
         OR nullif(btrim(seed.purpose_transfer), '') IS NULL
         OR nullif(btrim(seed.setup), '') IS NULL
         OR nullif(btrim(seed.execution_steps), '') IS NULL
         OR nullif(btrim(seed.common_errors), '') IS NULL
         OR nullif(btrim(seed.beginner_variation), '') IS NULL
         OR nullif(btrim(seed.developing_variation), '') IS NULL
         OR nullif(btrim(seed.advanced_variation), '') IS NULL
         OR nullif(btrim(seed.regression), '') IS NULL
         OR nullif(btrim(seed.progression), '') IS NULL
         OR nullif(btrim(seed.age_readiness), '') IS NULL
         OR nullif(btrim(seed.safety_considerations), '') IS NULL
         OR nullif(btrim(seed.video_status), '') IS NULL
         OR nullif(btrim(seed.app_display_notes), '') IS NULL;

    SELECT count(*) INTO unavailable_optional_detail_count
    FROM pg_temp.subl_exercise_library_seed AS seed
    WHERE seed.coaching_cues IS NULL
         OR seed.experienced_variation IS NULL;

    SELECT count(*) INTO missing_source_count
    FROM pg_temp.subl_exercise_library_seed AS seed
    LEFT JOIN public.training_exercises AS exercise
        ON exercise.exercise_code = seed.exercise_code
    WHERE exercise.id IS NULL
        AND NOT EXISTS (
            SELECT 1
            FROM public.training_exercises AS existing
            WHERE regexp_replace(lower(btrim(existing.name)), '[^a-z0-9]+', '', 'g')
                = regexp_replace(lower(btrim(seed.name)), '[^a-z0-9]+', '', 'g')
                 OR regexp_replace(lower(btrim(existing.name)), '[^a-z0-9]+', '', 'g')
                     = ANY(ARRAY(
                         SELECT regexp_replace(lower(btrim(alias)), '[^a-z0-9]+', '', 'g')
                         FROM unnest(seed.source_aliases) AS aliases(alias)
                     ))
        );

  SELECT count(*) INTO duplicate_code_count
  FROM (
    SELECT exercise_code
    FROM public.training_exercises
    WHERE exercise_code IS NOT NULL
    GROUP BY exercise_code
    HAVING count(*) > 1
  ) AS duplicates;

    SELECT count(*) INTO duplicate_name_count
    FROM (
        SELECT regexp_replace(lower(btrim(name)), '[^a-z0-9]+', '', 'g') AS normalized_name
        FROM public.training_exercises
        GROUP BY normalized_name
        HAVING count(*) > 1
    ) AS duplicates;

  RAISE NOTICE 'Exercise source: {source_name}';
  RAISE NOTICE 'Exercise rows found: %, imported: %, skipped safely: %', source_count, inserted_count, skipped_count;
  RAISE NOTICE 'Existing Med Ball Throws records preserved: %', preserved_med_ball_throws;
  RAISE NOTICE 'Imported records with missing required fields: %', missing_required_count;
    RAISE NOTICE 'Records with unavailable optional coaching-cue or experienced-level detail: %', unavailable_optional_detail_count;
    RAISE NOTICE 'Source records neither imported nor matched to an existing name: %', missing_source_count;
  RAISE NOTICE 'Duplicate exercise codes after import: %', duplicate_code_count;
    RAISE NOTICE 'Duplicate normalized exercise names in table: %', duplicate_name_count;
END;
$import$;

COMMIT;
'''


def main():
    parser = argparse.ArgumentParser(description='Generate the additive SUBL exercise-library migration.')
    parser.add_argument('workbook', type=Path)
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    exercises = read_exercises(args.workbook)
    if not exercises or any(not item['exercise_code'] or not item['name'] for item in exercises):
        raise SystemExit('The source workbook is missing exercise codes or names.')
    if len({item['exercise_code'] for item in exercises}) != len(exercises):
        raise SystemExit('The source workbook contains duplicate exercise codes.')
    args.output.write_text(generate_migration(exercises, args.workbook.name), encoding='utf-8')
    print(f'Generated {args.output} from {len(exercises)} uniquely coded exercises.')


if __name__ == '__main__':
    main()
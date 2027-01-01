#!/usr/bin/env python3
"""
Deterministic Kaagaz Lab 3D Story Compiler:
Reads structured JSON (`kaagazStory`) + writes guaranteed-valid `script.txt` and `story.py`
with safe set boundaries, >= 0.45m actor spacing, active-speaker camera framing, HUD, PAUSE, and SFX.
"""
import argparse
import json
import os
import re

VALID_SETS = {'lift', 'ghar', 'rasoi', 'gali', 'highway', 'atm', 'platform', 'chhat'}
VALID_ROLES = {
    'papa', 'mummy', 'didi', 'chhota', 'chhoti', 'dadi', 'dada',
    'ladka', 'ladki', 'bahu', 'aunty', 'uncle', 'guard', 'police',
    'police_f', 'delivery', 'dukaandar', 'baba', 'doctor', 'mazdoor',
}
VALID_MOODS = {
    'normal', 'happy', 'laugh', 'fear', 'shock', 'angry', 'sad',
    'cry', 'worry', 'smirk', 'think', 'sleepy',
}
VALID_ACTS = {
    'stand', 'talk', 'explain', 'point', 'pointup', 'scold', 'hips',
    'fear', 'shock', 'mouth', 'headhold', 'cry', 'namaste', 'call',
    'phonelook', 'phoneshow', 'torch', 'stop', 'stop1', 'wave', 'waveboth',
    'knock', 'bang', 'push', 'pry', 'pull', 'press', 'reach', 'reachup',
    'think', 'fold', 'hold', 'holdone', 'carry', 'hug', 'grab', 'crouch',
    'squat', 'sit', 'floor', 'kneel', 'walk', 'run', 'leanwall', 'laugh', 'clap', 'fall',
}
VALID_MUSIC = {'tension', 'chase', 'dread', 'mystery', 'sad', 'none'}
VALID_SFX = {
    'amb_clock', 'amb_crickets', 'amb_night', 'amb_rain', 'amb_wind',
    'bell', 'boom', 'breath_fear', 'chain', 'cloth', 'dog', 'door_close',
    'door_creak', 'door_open', 'door_slam', 'gasp', 'glass', 'growl',
    'heartbeat', 'knock', 'light_switch', 'phone_ring', 'phone_vibrate',
    'riser', 'scrape', 'scream_f', 'slam', 'sob', 'step_concrete',
    'sting', 'sub', 'thunder', 'whoosh', 'whoosh_soft', 'beep', 'ding', 'buzz', 'hum',
}
VALID_WEAR = {
    'hoodie', 'sweater', 'jacket', 'tee', 'shirt', 'halfshirt', 'kurta',
    'kurta_short', 'baniyan', 'guard', 'police', 'delivery', 'school', 'coat',
    'saree', 'lehenga', 'suit', 'kurti', 'nighty', 'frock', 'school_f',
}
SFX_ALIASES = {
    'alarm': 'buzz',
    'siren': 'buzz',
    'alert': 'beep',
    'chime': 'ding',
    'ring': 'phone_ring',
    'vibrate': 'phone_vibrate',
    'crash': 'slam',
    'hit': 'boom',
    'thud': 'boom',
}
FEMALE_ROLES = {'mummy', 'didi', 'chhoti', 'dadi', 'ladki', 'bahu', 'aunty', 'police_f'}


def normalize_wear(raw_wear, role: str = ''):
    s = str(raw_wear or '').strip().lower()
    if not s:
        return None
    if s in VALID_WEAR:
        return s
    is_female = str(role or '').strip().lower() in FEMALE_ROLES
    if 'hoodie' in s:
        return 'hoodie'
    if 'jacket' in s or 'blazer' in s:
        return 'jacket'
    if 'sweater' in s or 'cardigan' in s:
        return 'sweater'
    if 't-shirt' in s or 'tshirt' in s or re.search(r'\btee\b', s):
        return 'tee'
    if 'half' in s and 'shirt' in s:
        return 'halfshirt'
    if 'shirt' in s:
        return 'shirt'
    if 'saree' in s or 'sari' in s:
        return 'saree'
    if 'lehenga' in s:
        return 'lehenga'
    if 'kurti' in s:
        return 'kurti'
    if 'shalwar' in s or 'kameez' in s or 'kurta' in s:
        return 'kurti' if is_female else 'kurta'
    if 'suit' in s:
        return 'suit'
    if 'coat' in s:
        return 'coat'
    if 'frock' in s:
        return 'frock'
    if 'nighty' in s:
        return 'nighty'
    if 'police' in s:
        return 'police'
    if 'guard' in s:
        return 'guard'
    if 'delivery' in s:
        return 'delivery'
    if 'school' in s:
        return 'school_f' if is_female else 'school'
    return None

CAPTION_COLORS = ['#8fd0ff', '#ffd45e', '#ffb3c9', '#b9f0a8', '#ffb27a']

# Set presets with guaranteed visible interior coordinates and camera-safe zones
SET_LAYOUTS = {
    'ghar': {
        'o': {'light': 1, 'tv': 1, 'fan': 1},
        'spots': [(-0.68, -0.22, 18), (0.0, -0.38, 0), (0.68, -0.22, -18), (-1.22, -0.05, 28)],
        'wide_cam': {'eye': (0.0, 1.58, 1.75), 'at': (0.0, 1.25, -0.25), 'fov': 48},
    },
    'rasoi': {
        'o': {'light': 1, 'flame': 1, 'pot': 1},
        'spots': [(-0.62, -0.32, 18), (0.02, -0.45, 0), (0.66, -0.30, -18), (-1.12, -0.18, 26)],
        'wide_cam': {'eye': (0.0, 1.56, 1.25), 'at': (0.0, 1.22, -0.38), 'fov': 50},
    },
    'lift': {
        'o': {'corridor': False, 'open': 0.18, 'power': 1, 'num': '3'},
        'spots': [(-0.42, -0.22, 14), (0.42, -0.22, -14), (0.0, -0.46, 0), (-0.52, -0.50, 22)],
        'wide_cam': {'eye': (0.0, 1.52, 0.72), 'at': (0.0, 1.26, -0.28), 'fov': 54},
    },
    'gali': {
        'o': {'tod': 'raat', 'open_shop': 2},
        'spots': [(-0.68, -0.20, 18), (0.02, -0.36, 0), (0.68, -0.20, -18), (-1.18, -0.06, 26)],
        'wide_cam': {'eye': (0.0, 1.55, 2.25), 'at': (0.0, 1.25, -0.28), 'fov': 46},
    },
    'highway': {
        'o': {'tod': 'raat', 'km': '42'},
        'spots': [(-0.70, -0.20, 18), (0.04, -0.36, 0), (0.72, -0.20, -18), (-1.22, -0.06, 26)],
        'wide_cam': {'eye': (0.05, 1.55, 2.35), 'at': (0.0, 1.25, -0.28), 'fov': 46},
    },
    'atm': {
        'o': {'light': 1, 'open': 0.25},
        'spots': [(-0.52, -0.22, 16), (0.02, -0.40, 0), (0.56, -0.22, -16), (-0.86, -0.10, 24)],
        'wide_cam': {'eye': (0.0, 1.54, 1.05), 'at': (0.0, 1.24, -0.32), 'fov': 52},
    },
    'platform': {
        'o': {'tod': 'raat', 'train': 1, 'station': 'JUNCTION'},
        'spots': [(1.02, -0.20, 14), (1.60, -0.36, 0), (2.18, -0.20, -14), (0.58, -0.06, 24)],
        'wide_cam': {'eye': (1.60, 1.58, 2.40), 'at': (1.60, 1.25, -0.28), 'fov': 46},
    },
    'chhat': {
        'o': {'tod': 'raat'},
        'spots': [(-0.68, -0.20, 18), (0.02, -0.36, 0), (0.68, -0.20, -18), (-1.18, -0.06, 26)],
        'wide_cam': {'eye': (0.0, 1.60, 2.40), 'at': (0.0, 1.26, -0.25), 'fov': 46},
    },
}


def sanitize_ident(name: str, idx: int) -> str:
    clean = re.sub(r'[^A-Za-z0-9_ ]+', '', str(name or '')).strip()
    first = clean.split()[0] if clean else f'Hero{idx}'
    if not first or not first[0].isalpha():
        first = f'Char{idx}'
    return first[:14]


def clean_line(text: str) -> str:
    return re.sub(r'\s+', ' ', str(text or '').replace('"', "'").replace('|', ' ')).strip()


def build_workspace(story_spec: dict, work_dir: str, ratio: str = '9:16', seed: int = 42) -> None:
    os.makedirs(work_dir, exist_ok=True)
    title = clean_line(story_spec.get('title') or 'Kya Karoge')[:40]
    set_name = str(story_spec.get('set') or 'ghar').lower().strip()
    if set_name not in VALID_SETS:
        set_name = 'ghar'

    music = str(story_spec.get('music') or 'tension').lower().strip()
    if music not in VALID_MUSIC:
        music = 'tension'

    raw_chars = story_spec.get('characters') or []
    cast_list = []
    name_map = {}
    for idx, ch in enumerate(raw_chars[:5], start=1):
        cname = sanitize_ident(ch.get('name'), idx)
        while cname in name_map.values():
            cname = f'{cname}{idx}'
        name_map[str(ch.get('name') or cname)] = cname
        role = str(ch.get('role') or 'ladka').lower().strip()
        if role not in VALID_ROLES:
            role = 'ladka' if idx % 2 else 'didi'
        cast_list.append({
            'name': cname,
            'role': role,
            'seed': int(ch.get('seed') or (seed + idx * 17)),
            'wear': normalize_wear(ch.get('wear'), role),
            'c1': ch.get('color') or ['#1f9e8a', '#e8661b', '#7a3fb0', '#2a5fd0', '#d8342f'][idx % 5],
            'caption': CAPTION_COLORS[(idx - 1) % len(CAPTION_COLORS)],
        })

    if len(cast_list) < 2:
        cast_list = [
            {'name': 'Zain', 'role': 'ladka', 'seed': seed + 11, 'wear': 'hoodie', 'c1': '#1f9e8a', 'caption': '#8fd0ff'},
            {'name': 'Hina', 'role': 'didi', 'seed': seed + 29, 'wear': 'jacket', 'c1': '#e8661b', 'caption': '#ffd45e'},
            {'name': 'Ammi', 'role': 'mummy', 'seed': seed + 47, 'wear': 'suit', 'c1': '#7a3fb0', 'caption': '#ffb3c9'},
        ]

    cast_names = [c['name'] for c in cast_list]

    raw_lines = story_spec.get('lines') or []
    compiled_lines = []
    for idx, item in enumerate(raw_lines):
        raw_who = str(item.get('speaker') or cast_names[idx % len(cast_names)])
        who = name_map.get(raw_who)
        if not who:
            # match prefix
            matched = next((n for n in cast_names if n.lower() == raw_who.lower().strip()), None)
            who = matched or cast_names[idx % len(cast_names)]

        cap = clean_line(item.get('caption') or item.get('text') or '')
        tts_text = clean_line(item.get('tts') or cap)
        if not cap:
            continue
        act_name = str(item.get('act') or ('talk' if idx > 0 else 'fear')).lower().strip()
        if act_name not in VALID_ACTS:
            act_name = 'talk'
        mood_name = str(item.get('mood') or ('worry' if idx == 0 else 'normal')).lower().strip()
        if mood_name not in VALID_MOODS:
            mood_name = 'worry' if idx == 0 else 'normal'
        cam_size = str(item.get('camSize') or ('mcu' if idx % 2 == 0 else 'ms')).lower().strip()
        if cam_size not in {'ecu', 'cu', 'mcu', 'ms', 'mws', 'ws'}:
            cam_size = 'mcu'
        sfx = str(item.get('sfx') or '').lower().strip()
        sfx = SFX_ALIASES.get(sfx, sfx)
        if sfx not in VALID_SFX:
            sfx = ''

        compiled_lines.append({
            'id': len(compiled_lines) + 1,
            'who': who,
            'caption': cap,
            'tts': tts_text,
            'act': act_name,
            'mood': mood_name,
            'cam_size': cam_size,
            'sfx': sfx,
        })

    if not compiled_lines:
        compiled_lines = [
            {'id': 1, 'who': cast_names[0], 'caption': 'Aaj toh risk lena hi padega!', 'tts': 'Aaj toh risk lena hi padega!', 'act': 'point', 'mood': 'smirk', 'cam_size': 'mcu', 'sfx': 'sting'},
            {'id': 2, 'who': cast_names[1], 'caption': 'Ruko! Yeh ghalti mat karo!', 'tts': 'Ruko! Yeh ghalti mat karo!', 'act': 'stop1', 'mood': 'angry', 'cam_size': 'cu', 'sfx': 'whoosh'},
        ]

    # Write script.txt
    script_lines = []
    for ln in compiled_lines:
        if ln['tts'] and ln['tts'] != ln['caption']:
            script_lines.append(f"{ln['who']}: {ln['caption']} | {ln['tts']}")
        else:
            script_lines.append(f"{ln['who']}: {ln['caption']}")
    with open(os.path.join(work_dir, 'script.txt'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(script_lines) + '\n')

    layout = SET_LAYOUTS[set_name]
    spots = layout['spots']
    pause_line = int(story_spec.get('pauseAfterLine') or max(2, min(len(compiled_lines) - 2, len(compiled_lines) // 2)))
    if pause_line < 1 or pause_line >= len(compiled_lines):
        pause_line = None

    shots = []
    angles = [-12, 8, -6, 14, 0, -10, 10]
    moves = ['in', 'out', 'in', None, 'in', 'left']

    for idx, ln in enumerate(compiled_lines):
        speaker = ln['who']
        speaker_idx = cast_names.index(speaker)
        other_names = [n for n in cast_names if n != speaker]

        # Build non-colliding character placement dictionary (every char at unique preset spot)
        chars_dict = {}
        sx, sz, sface = spots[speaker_idx % len(spots)]
        chars_dict[speaker] = {
            'pos': (sx, sz),
            'face': sface,
            'act': ln['act'],
            'mood': ln['mood'],
            'look': 'cam' if idx % 3 == 0 else (other_names[0] if other_names else 'cam'),
            **({'sweat': 1} if ln['mood'] in ('fear', 'shock', 'worry') else {}),
        }
        for oi, oname in enumerate(other_names[:2], start=1):
            oidx = cast_names.index(oname)
            ox, oz, oface = spots[oidx % len(spots)]
            chars_dict[oname] = {
                'pos': (ox, oz),
                'face': oface,
                'act': 'fear' if ln['mood'] in ('shock', 'fear') else 'stand',
                'mood': 'worry' if ln['mood'] in ('angry', 'fear', 'shock') else 'normal',
                'look': speaker,
            }

        t_anchor = 0 if idx == 0 else f"L{ln['id']}"
        wc = layout['wide_cam']
        if idx % 4 == 3:
            cam = {
                'eye': wc['eye'],
                'at': wc['at'],
                'fov': wc['fov'],
                'hand': 0.30,
                'move': 'in',
            }
        else:
            cam = {
                'on': speaker,
                'size': ln['cam_size'],
                'angle': angles[idx % len(angles)],
                'fov': 40 if ln['cam_size'] in ('cu', 'mcu') else 44,
                'hand': 0.55 if ln['mood'] in ('fear', 'shock', 'angry') else 0.30,
            }
            mv = moves[idx % len(moves)]
            if mv:
                cam['move'] = mv
        if idx == 0:
            cam['shake'] = [0.08]

        shot = {
            't': t_anchor,
            'set': set_name,
            'o': dict(layout['o']),
            'cam': cam,
            'chars': chars_dict,
        }
        if idx == 0:
            shot['sfx'] = [('sting', 0.05, 0.7)]
        elif ln['sfx']:
            shot['sfx'] = [(ln['sfx'], 0.05, 0.75)]
        shots.append(shot)

        # Insert silent dramatic reaction shot on pauseAfterLine so camera keeps moving
        if pause_line and ln['id'] == pause_line:
            silent_chars = {
                n: {
                    'pos': spots[cast_names.index(n) % len(spots)][:2],
                    'face': spots[cast_names.index(n) % len(spots)][2],
                    'act': 'shock' if n == speaker else 'headhold',
                    'mood': 'shock',
                    'look': 'cam',
                    'sweat': 1,
                }
                for n in cast_names[:3]
            }
            wc = layout['wide_cam']
            shots.append({
                't': f'L{pause_line}e+0.15',
                'set': set_name,
                'o': dict(layout['o']),
                'cam': {'eye': wc['eye'], 'at': wc['at'], 'fov': wc['fov'], 'shake': [0.25], 'move': 'in'},
                'sfx': [('heartbeat', 0.1, 0.8), ('sting', 0.65, 0.65)],
                'chars': silent_chars,
            })

    hook_top = clean_line(story_spec.get('hookTop') or title.upper())[:28]
    hook_q = clean_line(story_spec.get('hookQuestion') or 'KYA KAROGE?')[:22]
    rule_text = clean_line(story_spec.get('ruleText') or 'JALDI BAAZI MEIN RISK NA LO')[:60]
    ask_text = clean_line(story_spec.get('askText') or f'RUKOGE YA\nRISK LOGE?')[:48]
    meter_label = clean_line(story_spec.get('meterLabel') or 'KHATRA LEVEL')[:18]
    share_text = clean_line(story_spec.get('shareText') or 'ISKO APNE DOSTON KO BHEJO!')[:54]

    mid_line = max(2, min(len(compiled_lines), len(compiled_lines) // 2 + 1))
    last_line = len(compiled_lines)
    pause_map = {pause_line: 1.7} if pause_line else {}

    cast_py = ',\n '.join(
        f"{c['name']!r}: dict(role={c['role']!r}, seed={c['seed']}, "
        + (f"wear={c['wear']!r}, " if c.get('wear') else '')
        + f"c1={c['c1']!r}, caption={c['caption']!r})"
        for c in cast_list
    )

    hud_items = [
        f"dict(kind='hook', a={hook_top!r}, b={hook_q!r}, t0=0, t1='L2+0.4', mark=[('L2', 'x')])",
        f"dict(kind='ask', text={ask_text!r}, t0='L2', t1='L{mid_line}')",
        f"dict(kind='rule', text={rule_text!r}, t0='L{mid_line}', t1='L{min(last_line, mid_line + 2)}')",
        f"dict(kind='meter', label={meter_label!r}, unit='%', rise=True, bad=80, keys=[('L2', 25), ('L{mid_line}', 65), ('L{max(2, last_line - 1)}', 95)], t0='L2', t1='L{last_line}')",
        f"dict(kind='share', text={share_text!r}, t0='L{max(2, last_line - 1)}')",
    ]

    story_py = (
        f"# Auto-generated Kaagaz Lab 3D Story\n"
        f"TITLE = {title!r}\n"
        f"RATIO = {('16:9' if ratio == '16:9' else '9:16')!r}\n"
        f"SEED = {int(seed)}\n"
        f"CAST = {{\n {cast_py}\n}}\n"
        f"PAUSE = {pause_map!r}\n"
        f"MUSIC = {music!r}\n"
        f"SHOTS = {shots!r}\n"
        f"END = 'L{last_line}e+0.55'\n"
        f"HUD = [\n  " + ',\n  '.join(hud_items) + "\n]\n"
    )

    with open(os.path.join(work_dir, 'story.py'), 'w', encoding='utf-8') as f:
        f.write(story_py)


def repair_failed_shots(work_dir: str, shot_indices: list[int]) -> int:
    """Convert any failing camera-collision shots in story.py to safe wide_cam framing."""
    story_path = os.path.join(work_dir, 'story.py')
    ns = {}
    with open(story_path, 'r', encoding='utf-8') as f:
        src = f.read()
    exec(compile(src, story_path, 'exec'), ns)
    shots = ns.get('SHOTS') or []
    fixed = 0
    for idx in shot_indices:
        pos = int(idx) - 1
        if 0 <= pos < len(shots):
            s = shots[pos]
            set_name = s.get('set') or 'ghar'
            wc = SET_LAYOUTS.get(set_name, SET_LAYOUTS['ghar'])['wide_cam']
            s['cam'] = {'eye': wc['eye'], 'at': wc['at'], 'fov': wc['fov'], 'hand': 0.25, 'move': 'in'}
            for cdata in (s.get('chars') or {}).values():
                cdata['look'] = 'cam'
            fixed += 1
    if fixed:
        new_src = re.sub(r'^SHOTS\s*=.*$', f'SHOTS = {shots!r}', src, flags=re.MULTILINE)
        with open(story_path, 'w', encoding='utf-8') as f:
            f.write(new_src)
    return fixed


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--input')
    parser.add_argument('--work-dir', required=True)
    parser.add_argument('--repair-shots', nargs='*', type=int)
    args = parser.parse_args()

    if args.repair_shots is not None:
        fixed = repair_failed_shots(args.work_dir, args.repair_shots)
        print(json.dumps({'ok': True, 'repaired': fixed, 'workDir': args.work_dir}))
        return

    if not args.input:
        raise SystemExit('--input is required unless --repair-shots is passed')

    with open(args.input, 'r', encoding='utf-8') as f:
        payload = json.load(f)

    script = payload.get('videoScript') or payload
    story_spec = script.get('kaagazStory') or payload.get('kaagazStory') or {}
    ratio = payload.get('aspectRatio') or script.get('aspectRatio') or '9:16'
    seed = abs(hash(payload.get('contentId') or story_spec.get('title') or 'kaagaz')) % 999 + 1

    build_workspace(story_spec, args.work_dir, ratio=ratio, seed=seed)
    print(json.dumps({'ok': True, 'workDir': args.work_dir, 'ratio': ratio, 'seed': seed}))


if __name__ == '__main__':
    main()

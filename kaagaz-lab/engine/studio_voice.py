#!/usr/bin/env python3
"""Google AI Studio / Gemini TTS Voice Engine & Exact-Timing Stitcher.

Works across Gemini (built-in text_to_speech), Antigravity, and Claude:
  studio_voice.py plan W                          Auto-assign unique male/female Google Studio voices from CAST
  studio_voice.py stitch W --clips-dir DIR        Stitch per-line WAV/MP3 clips -> W/work/voice.wav + voice.json
  studio_voice.py gemini W [--lang ur-PK]         Generate all lines via Google AI Studio API (GEMINI_API_KEY)
"""
import sys as _s, pathlib as _p

import base64, glob, json, os, re, subprocess, sys, time, urllib.request, urllib.error, wave
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)
import make as MK

SR_OUT = 48000
SR_ALIGN = 16000
FF = ['ffmpeg', '-v', 'error', '-y']

# Official Google AI Studio / Gemini TTS Prebuilt Voices grouped by gender & archetype
MALE_VOICES = [
    ('Zubenelgenubi', 'Warm, clear, engaging storyteller / fast narrator'),
    ('Puck',          'Upbeat, energetic young man / funny friend / delivery boy'),
    ('Charon',        'Deep, authoritative narrator / serious father / police'),
    ('Orus',          'Firm, grounded father / uncle / shopkeeper / guard'),
    ('Fenrir',        'Excitable, intense, hot-headed young man / dramatic'),
    ('Alnilam',       'Steady, calm elder brother / driver / officer'),
    ('Enceladus',     'Soft, breathy, nervous or scared young man'),
    ('Umbriel',       'Easy-going, casual uncle / funny neighbour'),
    ('Rasalgethi',    'Wise, informative grandfather / doctor / elder'),
    ('Iapetus',       'Clear, crisp boy / teenage brother'),
    ('Schedar',       'Even, composed male authority / narrator'),
]

FEMALE_VOICES = [
    ('Kore',          'Firm, confident mother / elder sister / female police'),
    ('Zephyr',        'Bright, expressive young woman / smart sister'),
    ('Aoede',         'Warm, friendly mother / neighbour aunty / teacher'),
    ('Leda',          'Youthful, lively young girl / little sister / student'),
    ('Callirrhoe',    'Easy-going, warm, comforting mother / sister'),
    ('Erinome',       'Clear, sharp, skeptical sister / intelligent friend'),
    ('Despina',       'Smooth, calm grandmother / wise aunty'),
    ('Autonoe',       'Bright, energetic friend / lively girl'),
    ('Sulafat',       'Warm, caring mother / family elder'),
    ('Vindemiatrix',  'Gentle, soft-spoken nervous girl / mother'),
]

ROLE_DEFAULT_VOICE = {
    'papa':       ('Orus',          'm'),
    'mummy':      ('Kore',          'f'),
    'didi':       ('Zephyr',        'f'),
    'chhota':     ('Iapetus',       'm'),
    'chhoti':     ('Leda',          'f'),
    'dadi':       ('Despina',       'f'),
    'dada':       ('Rasalgethi',    'm'),
    'ladka':      ('Puck',          'm'),
    'ladki':      ('Autonoe',       'f'),
    'bahu':       ('Callirrhoe',    'f'),
    'aunty':      ('Aoede',         'f'),
    'uncle':      ('Umbriel',       'm'),
    'guard':      ('Alnilam',       'm'),
    'police':     ('Charon',        'm'),
    'police_f':   ('Kore',          'f'),
    'delivery':   ('Puck',          'm'),
    'dukaandar':  ('Fenrir',        'm'),
    'baba':       ('Rasalgethi',    'm'),
    'doctor':     ('Schedar',       'm'),
    'mazdoor':    ('Enceladus',     'm'),
    'narrator':   ('Zubenelgenubi', 'm'),
}


def assign_voices(W, single_narrator=False, narrator_voice='Zubenelgenubi'):
    """Assign unique gender-matched Google AI Studio voices to every speaker in script.txt."""
    lines = MK.script(W)
    m = MK.load(W, full=False) if os.path.exists(os.path.join(W, 'story.py')) else None
    cast = getattr(m, 'CAST', {}) if m else {}
    custom = getattr(m, 'STUDIO_VOICES', {}) if m else {}

    speakers = []
    for l in lines:
        if l['who'] not in speakers:
            speakers.append(l['who'])

    if single_narrator:
        return {sp: narrator_voice for sp in speakers}

    used = set()
    assigned = {}

    # 1. Respect explicit STUDIO_VOICES overrides in story.py
    for sp in speakers:
        if sp in custom:
            v = custom[sp][0] if isinstance(custom[sp], (tuple, list)) else str(custom[sp])
            assigned[sp] = v
            used.add(v)

    # 2. Auto-assign remaining speakers by CAST role & gender without duplicates
    male_pool = [v for v, _ in MALE_VOICES if v not in used]
    female_pool = [v for v, _ in FEMALE_VOICES if v not in used]

    for sp in speakers:
        if sp in assigned:
            continue
        role = ''
        if sp in cast:
            role = cast[sp].get('role', '').lower()
        elif sp.lower() in ('narrator', 'storyteller', 'voice', 'sutradhar'):
            role = 'narrator'

        pref_voice, sex = ROLE_DEFAULT_VOICE.get(role, (None, None))
        if sex is None:
            # Infer gender from engine ROLES if available
            if role in getattr(MK, 'ROLES', {}):
                sex = MK.ROLES[role].get('sex', 'm')
            else:
                sex = 'm'

        if pref_voice and pref_voice not in used:
            assigned[sp] = pref_voice
            used.add(pref_voice)
            if pref_voice in male_pool:
                male_pool.remove(pref_voice)
            if pref_voice in female_pool:
                female_pool.remove(pref_voice)
        else:
            pool = female_pool if sex == 'f' else male_pool
            if not pool:
                pool = [v for v, _ in (FEMALE_VOICES if sex == 'f' else MALE_VOICES)]
            v = pool.pop(0)
            assigned[sp] = v
            used.add(v)

    return assigned


def cmd_plan(W, single=False, narrator='Zubenelgenubi'):
    lines = MK.script(W)
    mapping = assign_voices(W, single_narrator=single, narrator_voice=narrator)
    os.makedirs(os.path.join(W, 'work'), exist_ok=True)
    plan = {
        'mode': 'single' if single else 'multi',
        'voices': mapping,
        'lines': [
            {
                'id': i + 1,
                'clip': f'L{i + 1:02d}.wav',
                'who': l['who'],
                'voice': mapping[l['who']],
                'caption': l['text'],
                'say': l['say'],
            }
            for i, l in enumerate(lines)
        ],
    }
    out_path = os.path.join(W, 'work', 'voice_plan.json')
    with open(out_path, 'w', encoding='utf-8') as f:
        json.dump(plan, f, ensure_ascii=False, indent=2)

    print('=== GOOGLE AI STUDIO VOICE CAST ===')
    for sp, v in mapping.items():
        print(f'  {sp:<16s} -> {v}')
    print(f'Saved {len(lines)} lines to {out_path}')
    return plan


def _find_clip(clips_dir, idx):
    """Locate clip for 1-based line index idx (L01.wav, L1.wav, line_01.wav, 01.wav, etc.)."""
    candidates = [
        f'L{idx:02d}.wav', f'L{idx:03d}.wav', f'L{idx}.wav',
        f'line_{idx:02d}.wav', f'line_{idx}.wav', f'{idx:02d}.wav', f'{idx}.wav',
        f'L{idx:02d}.mp3', f'L{idx}.mp3', f'line_{idx:02d}.mp3', f'{idx:02d}.mp3',
        f'L{idx:02d}.m4a', f'L{idx:02d}.ogg',
    ]
    for name in candidates:
        p = os.path.join(clips_dir, name)
        if os.path.exists(p):
            return p
    # Fallback regex match
    for fn in sorted(os.listdir(clips_dir)):
        m = re.match(r'^(?:L|line_?)?0*' + str(idx) + r'(?:[^0-9].*)?\.(wav|mp3|m4a|ogg|flac)$', fn, re.I)
        if m:
            return os.path.join(clips_dir, fn)
    return None


def _trim_and_norm(audio, sr=SR_OUT, target_rms=0.12):
    """Trim leading/trailing dead silence and normalize speech transparently without waveshaping distortion."""
    if len(audio) == 0:
        return audio
    peak = float(np.max(np.abs(audio)))
    if peak < 1e-5:
        return audio
    # Trim silence below 0.8% of peak while keeping natural breath & trailing consonants
    active = np.flatnonzero(np.abs(audio) > peak * 0.008)
    if len(active) > 0:
        pad_pre = int(sr * 0.045)
        pad_post = int(sr * 0.095)
        s0 = max(0, int(active[0]) - pad_pre)
        s1 = min(len(audio), int(active[-1]) + pad_post)
        audio = audio[s0:s1].copy()
    # Transparent linear RMS normalization (zero tanh overdrive)
    speech = audio[np.abs(audio) > peak * 0.02]
    if len(speech) > 0:
        rms = float(np.sqrt(np.mean(speech ** 2)))
        if rms > 1e-5:
            audio = audio * (target_rms / rms)
    out_peak = float(np.max(np.abs(audio)))
    if out_peak > 0.85:
        audio = audio * (0.85 / out_peak)
    # Smooth 8ms edge fade-in/out to prevent clicks between lines
    fade = min(int(sr * 0.008), len(audio) // 4)
    if fade > 0:
        ramp = 0.5 * (1.0 - np.cos(np.pi * np.arange(fade) / fade))
        audio[:fade] *= ramp
        audio[-fade:] *= ramp[::-1]
    return np.clip(audio, -0.95, 0.95).astype('f4')


def cmd_stitch(W, clips_dir, gap=0.16):
    """Stitch per-line clips into W/work/voice.wav + frame-accurate W/work/voice.json."""
    lines = MK.script(W)
    m = MK.load(W, full=False) if os.path.exists(os.path.join(W, 'story.py')) else None
    gap_map = getattr(m, 'TTS_GAP', {}) if m else {}

    if not os.path.isdir(clips_dir):
        MK.die(f'clips directory not found: {clips_dir}')

    lead = np.zeros(int(SR_OUT * 0.12), dtype='f4')
    chunks = [lead]
    t = len(lead) / SR_OUT
    timings = []

    for i, l in enumerate(lines, start=1):
        clip_path = _find_clip(clips_dir, i)
        if not clip_path:
            MK.die(f'Missing audio clip for line L{i} ({l["who"]}) in {clips_dir}. Expected L{i:02d}.wav')
        a = MK.rd(clip_path, sr=SR_OUT, ch=1)
        a = _trim_and_norm(a, sr=SR_OUT)
        dur = len(a) / SR_OUT
        start_t = t + 0.015
        end_t = max(start_t + 0.15, t + dur - 0.03)
        chunks.append(a)
        timings.append((start_t, end_t, [(start_t, end_t)]))
        t += dur
        g = float(gap_map.get(i, gap))
        sil = np.zeros(int(SR_OUT * max(0.04, g)), dtype='f4')
        chunks.append(sil)
        t += len(sil) / SR_OUT

    full = np.clip(np.concatenate(chunks), -1.0, 1.0).astype('f4')
    os.makedirs(os.path.join(W, 'work'), exist_ok=True)
    wav_path = os.path.join(W, 'work', 'voice.wav')
    subprocess.run(
        [*FF, '-f', 'f32le', '-ar', str(SR_OUT), '-ac', '1', '-i', '-', '-ar', str(SR_OUT), wav_path],
        input=full.tobytes(),
        check=True,
    )
    x16 = MK.rd(wav_path, sr=SR_ALIGN, ch=1)
    MK.save_voice(W, x16, lines, timings)
    print(f'STITCH OK -> {wav_path} ({len(full)/SR_OUT:.2f}s, {len(lines)} lines)')


def _call_gemini_tts(api_key, text, voice_name, style_hint='', model='gemini-2.5-flash-preview-tts'):
    """Call Google AI Studio Gemini TTS REST API with free-tier 429 retry and return raw PCM bytes."""
    url = f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}'
    prompt_text = f'{style_hint}\n\n{text}' if style_hint else text
    payload = {
        'contents': [{'parts': [{'text': prompt_text}]}],
        'generationConfig': {
            'responseModalities': ['AUDIO'],
            'speechConfig': {
                'voiceConfig': {
                    'prebuiltVoiceConfig': {'voiceName': voice_name}
                }
            },
        },
    }

    last_err = None
    for attempt in range(4):
        req = urllib.request.Request(
            url,
            data=json.dumps(payload).encode('utf-8'),
            headers={'Content-Type': 'application/json'},
            method='POST',
        )
        try:
            with urllib.request.urlopen(req, timeout=90) as resp:
                data = json.loads(resp.read().decode('utf-8'))
            for cand in data.get('candidates', []):
                for part in cand.get('content', {}).get('parts', []):
                    inline = part.get('inlineData') or part.get('inline_data')
                    if inline and inline.get('data'):
                        return base64.b64decode(inline['data']), inline.get('mimeType', 'audio/L16;rate=24000')
            raise RuntimeError(f'No audio returned by Gemini TTS: {json.dumps(data)[:300]}')
        except urllib.error.HTTPError as e:
            body = e.read().decode('utf-8', errors='ignore')
            last_err = RuntimeError(f'Gemini TTS HTTP {e.code}: {body[:400]}')
            is_hard_quota = (
                'limit: 0' in body
                or 'PerDay' in body
                or 'quota' in body.lower() and e.code == 429 and 'retry in' not in body.lower()
            )
            if e.code in (400, 401, 403) or is_hard_quota:
                raise last_err
            if e.code in (429, 500, 502, 503, 504) and attempt < 2:
                wait_s = [15, 32][attempt]
                if e.code == 429:
                    m_sec = re.search(r'retry in\s+(\d+(?:\.\d+)?)s', body, re.I)
                    if m_sec:
                        parsed_s = int(float(m_sec.group(1)) + 2)
                        if parsed_s > 75:
                            raise last_err
                        wait_s = max(wait_s, parsed_s)
                print(f'  [retry]  Gemini TTS HTTP {e.code}, waiting {wait_s}s ...', flush=True)
                time.sleep(wait_s)
                continue
            raise last_err
    raise last_err


def _save_pcm_wav(pcm_bytes, out_wav, sample_rate=24000):
    with wave.open(out_wav, 'wb') as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(pcm_bytes)


def cmd_gemini(W, model='gemini-2.5-flash-preview-tts', single=False, narrator='Zubenelgenubi', gap=0.16):
    """Generate every line using Google AI Studio Gemini TTS API and stitch into voice.wav + voice.json."""
    api_key = os.environ.get('GEMINI_API_KEY') or os.environ.get('GOOGLE_API_KEY')
    if not api_key:
        MK.die(
            'GEMINI_API_KEY is not set. In Gemini app, use the built-in text_to_speech tool + "studio_voice.py stitch". '
            'In Antigravity/Claude/terminal, export GEMINI_API_KEY="your_ai_studio_key" or run "make.py tts W" for offline voice.'
        )
    plan = cmd_plan(W, single=single, narrator=narrator)
    clips_dir = os.path.join(W, 'work', 'clips')
    os.makedirs(clips_dir, exist_ok=True)
    # Respect Google AI Studio free tier (~10 RPM) automatically on multi-line scripts
    per_call_interval = 6.2 if len(plan['lines']) > 4 else 0.5

    for idx, item in enumerate(plan['lines']):
        out_wav = os.path.join(clips_dir, item['clip'])
        if os.path.exists(out_wav) and os.path.getsize(out_wav) > 1000:
            print(f'  [cached] {item["clip"]} ({item["who"]} -> {item["voice"]})')
            continue
        style = (
            'Speak naturally with realistic family acting emotion, authentic Pakistani Urdu/Hinglish conversational delivery, '
            'clear pronunciation, and natural breathing pauses (never monotone or robotic):'
        )
        t0 = time.monotonic()
        print(f'  [gen]    {item["clip"]} ({item["who"]} -> {item["voice"]}) ...', flush=True)
        pcm, mime = _call_gemini_tts(api_key, item['say'], item['voice'], style_hint=style, model=model)
        sr_match = re.search(r'rate=(\d+)', mime or '')
        sr = int(sr_match.group(1)) if sr_match else 24000
        if 'wav' in (mime or '').lower():
            with open(out_wav, 'wb') as f:
                f.write(pcm)
        else:
            _save_pcm_wav(pcm, out_wav, sample_rate=sr)
        if idx < len(plan['lines']) - 1:
            elapsed = time.monotonic() - t0
            remain = per_call_interval - elapsed
            if remain > 0:
                time.sleep(remain)

    cmd_stitch(W, clips_dir, gap=gap)


if __name__ == '__main__':
    args = sys.argv[1:]
    opts = {}
    pos = []
    it = iter(args)
    for x in it:
        if x.startswith('--'):
            k = x[2:]
            if '=' in k:
                kk, vv = k.split('=', 1)
                opts[kk] = vv
            elif k in ('single',):
                opts[k] = '1'
            else:
                opts[k] = next(it)
        else:
            pos.append(x)
    if not pos:
        raise SystemExit(__doc__)
    cmd, *rest = pos
    if cmd == 'plan':
        cmd_plan(rest[0], single='single' in opts, narrator=opts.get('narrator', 'Zubenelgenubi'))
    elif cmd == 'stitch':
        cdir = opts.get('clips-dir') or (rest[1] if len(rest) > 1 else os.path.join(rest[0], 'work', 'clips'))
        cmd_stitch(rest[0], cdir, gap=float(opts.get('gap', 0.16)))
    elif cmd == 'gemini':
        cmd_gemini(
            rest[0],
            model=opts.get('model', 'gemini-2.5-flash-preview-tts'),
            single='single' in opts,
            narrator=opts.get('narrator', 'Zubenelgenubi'),
            gap=float(opts.get('gap', 0.16)),
        )
    else:
        raise SystemExit(__doc__)

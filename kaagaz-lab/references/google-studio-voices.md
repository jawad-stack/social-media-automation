# Google AI Studio / Gemini TTS Voice Cast Guide

Use these official Google AI Studio prebuilt voices when generating narration or multi-character dialogue. Every character in a story MUST get a distinct voice matching their gender, age, and personality (never assign the same voice to two characters in one story).

## Male Voices

| Voice Name | Tone & Energy | Best Character Roles |
| --- | --- | --- |
| `Zubenelgenubi` | Warm, clear, engaging | Default Fast Reel Narrator, Storyteller |
| `Charon` | Deep, serious, authoritative | Long-Form Night Narrator, Police, Calm Stranger |
| `Puck` | Upbeat, lively, witty | Funny Best Friend, Delivery Boy, Young Guy (`ladka`) |
| `Fenrir` | Excitable, intense, loud | Hot-Headed Young Man, Loud Shopkeeper (`dukaandar`) |
| `Orus` | Firm, grounded, mature | Father (`papa`), Strict Uncle |
| `Alnilam` | Steady, composed, firm | Security Guard (`guard`), Elder Brother, Driver |
| `Enceladus` | Soft, breathy, tense | Scared / Nervous Young Man, Suspense Voice |
| `Umbriel` | Easy-going, casual | Funny Uncle (`uncle`), Friendly Neighbour |
| `Rasalgethi` | Wise, measured | Grandfather (`dada`), Doctor (`doctor`), Elder (`baba`) |
| `Iapetus` | Clear, crisp, youthful | Young Boy (`chhota`), Teenage Brother |
| `Schedar` | Even, calm, neutral | Official / Documentary Narrator, Doctor |

## Female Voices

| Voice Name | Tone & Energy | Best Character Roles |
| --- | --- | --- |
| `Kore` | Firm, confident, clear | Mother (`mummy`), Female Police (`police_f`), Authoritative Sister |
| `Zephyr` | Bright, expressive, smart | Smart Elder Sister (`didi`), Sharp Friend |
| `Aoede` | Warm, breezy, friendly | Neighbour Aunty (`aunty`), Teacher, Friendly Mother |
| `Leda` | Youthful, energetic | Little Sister (`chhoti`), Schoolgirl, Teen Girl |
| `Callirrhoe` | Easy-going, warm | Caring Mother (`mummy`), Daughter-in-law (`bahu`) |
| `Erinome` | Clear, sharp, skeptical | Skeptical Sister, Clever Friend (`ladki`) |
| `Despina` | Smooth, calm, mature | Grandmother (`dadi`), Wise Elder Aunty |
| `Autonoe` | Bright, animated | Lively Girl (`ladki`), Excited Friend |
| `Sulafat` | Warm, gentle | Caring Mother, Family Elder |
| `Vindemiatrix` | Soft-spoken, gentle | Worried / Scared Girl, Quiet Mother |

## BCP-47 Language Codes

- Urdu (Pakistan): `ur-PK`
- Hindi (India): `hi-IN`
- Hinglish / Urdu-English Mix: `hi-IN` or `ur-PK`
- English (India / South Asia): `en-IN`
- English (US / Global): `en-US`
- English (UK): `en-GB`
- Punjabi: `pa-IN`
- Bengali: `bn-BD` / `bn-IN`
- Arabic: `ar-XA`

## Platform Execution Modes

1. **Gemini (Tasks / Skills — Native Built-in Tool)**:
   - Call `text_to_speech:generate_speech` directly for each line (`file_name="L01"`, `"L02"`, etc.) with the character's assigned Google AI Studio `voice`, matching `language_code`, and expressive `style` (e.g., `"Urgent, panicked warning, fast natural pacing"` or `"Sarcastic, laughing it off, casual desi family tone"`).
   - Copy/move the generated WAV files into `W/work/clips/L01.wav`, `L02.wav`, ...
   - Run `python3 K/engine/studio_voice.py stitch W --clips-dir W/work/clips` to normalize loudness, trim silence, and write exact lip-sync timestamps into `W/work/voice.wav` and `W/work/voice.json`.
   - For **Single Narrator**, you can generate the full script in 1 call (up to ~700 words) or chunk long 5–15 min scripts into ~500-word segments, concatenate them, and run `python3 K/engine/make.py voice W W/work/narrator.wav`.

2. **Antigravity / Claude / Local Terminal (Google AI Studio API)**:
   - Export `GEMINI_API_KEY` (free tier key from Google AI Studio).
   - Run `python3 K/engine/studio_voice.py gemini W` (or add `--single` for single narrator).
   - It automatically calls `gemini-2.5-flash-preview-tts` with each character's gender-matched voice and stitches `W/work/voice.wav` + `W/work/voice.json`.

3. **Offline Fallback (Zero API / Zero Internet)**:
   - Run `python3 K/engine/make.py tts W` (uses built-in offline Kokoro TTS).
   - Or if the user uploads their own MP3/WAV audio, run `python3 K/engine/make.py voice W AUDIO`.

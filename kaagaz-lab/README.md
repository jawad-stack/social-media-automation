# Kaagaz Lab 3D Video Studio Kit

Self-contained 3D character animation engine (`engine/` + `SKILL.md` + `references/google-studio-voices.md`) imported from the Google Drive Video Creation Kit (`kaagaz-lab-3d-video-studio`).

## Ways to Use It

1. **PostCadence Studio UI (Manual Creation — New FB Page / Instagram / YouTube Accounts Only)**
   - In **Accounts (`/app/accounts`)**, attach your additional/new Facebook Page, Instagram account, and YouTube channel with **Manual-Only / Kaagaz 3D Video Kit** enabled.
   - In **Content Studio (`/app/studio`)**, choose **Short Video Reel** -> **Video Engine: `Kaagaz 3D Story Studio (Manual FB/IG/YT Only)`**, generate or write a crisis topic, preview the 3D MP4 + clickbait thumbnail, and manually **Publish Now** or **Schedule**.
   - Weekly autopilot cron automatically skips accounts flagged as Manual-Only or `videoKitEnabled`.

2. **Antigravity Interactive 6-Step Wizard**
   - This kit is also installed globally at `C:\Users\Jawad Iqbal\.agents\skills\kaagaz-lab-3d-video-studio`. Ask Antigravity to create a Kaagaz Lab 3D story video to run the 6-step interactive wizard.

## Included Files
- `SKILL.md` — Interactive 6-step studio wizard, beat sheets, scriptwriting rules, and API reference.
- `references/google-studio-voices.md` — Male & Female Google AI Studio TTS voice roster & BCP-47 codes.
- `engine/make.py`, `engine/render.py`, `engine/people.py`, `engine/world.py`, `engine/data.bin` — CPU 3D toon renderer, characters, environments, sound effects, and music beds.
- `engine/studio_voice.py` — Google Studio TTS cast planner & audio clip stitcher (`voice.wav` + `voice.json`).
- `engine/kaagaz_story_builder.py` — Deterministic JSON -> `script.txt` + `story.py` compiler for Studio & GitHub Actions renders.

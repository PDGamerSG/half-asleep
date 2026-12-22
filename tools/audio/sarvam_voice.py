"""The professor's voice, spoken by Sarvam AI (Bulbul v4 Flash, Indian English).

Reads SARVAM_API_KEY from the environment or .env.local. Writes public/audio/voice/*.mp3 and manifest.json.
Usage: python3 tools/audio/sarvam_voice.py [line ids...]
"""
import base64, json, os, re, subprocess, sys, tempfile, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / 'public/audio/voice'
MODEL, SPEAKER = 'bulbul:v4-flash', 'shubh_en_narration'

LINES = {m[0]: m[1] for m in re.findall(r"id: '(\w+)', dur: [\d.]+, line: '([^']+)'", (ROOT / 'src/content/lectures.ts').read_text())}
LINES |= {
    'attention': 'You. Third bench. Stand up.', 'caught': 'Were you sleeping, in my class?', 'out': 'Get out.', 'good': 'Hm. Acceptable.',
    'start1': 'Good morning. Phones away. Eyes open.', 'start2': "It is eight o'clock. I am also not happy about it.",
    'dream1': 'Why are your desks floating?', 'dream2': 'This will be in the exam. All of this will be in the exam.', 'wake': 'Wake up.',
    'wash': 'Get out. Wash your face. The door closes after two people.', 'pass': 'The washroom. Again. Fine. The door closes after two people.',
    'racewin': 'You are back. I had started to enjoy the quiet.', 'racelose': 'The door is closed. So is your attendance.', 'race': 'No running in the corridor.',
    'coach': 'Hold your eyes open. Yes. With your hands.',
}

def key() -> str:
    if os.environ.get('SARVAM_API_KEY'): return os.environ['SARVAM_API_KEY']
    env = ROOT / '.env.local'
    m = re.search(r'^SARVAM_API_KEY=(.+)$', env.read_text() if env.exists() else '', re.M)
    if not m: sys.exit('Set SARVAM_API_KEY first.')
    return m[1].strip()

def speak(item):
    name, text = item
    body = {'model': MODEL, 'text': text, 'language_code': 'en-IN', 'speaker': SPEAKER, 'pace': 1.0, 'pitch': -0.2, 'temperature': 0.6, 'speech_sample_rate': 24000, 'output_audio_codec': 'wav'}
    req = urllib.request.Request('https://api.sarvam.ai/text-to-speech', json.dumps(body).encode(), {'api-subscription-key': KEY, 'content-type': 'application/json'})
    with urllib.request.urlopen(req, timeout=60) as r: wav = base64.b64decode(json.load(r)['audios'][0])
    with tempfile.NamedTemporaryFile(suffix='.wav') as f:
        f.write(wav); f.flush()
        trim = 'silenceremove=start_periods=1:start_threshold=-45dB,areverse,silenceremove=start_periods=1:start_threshold=-45dB,areverse,loudnorm=I=-17:TP=-1.5,apad=pad_dur=0.08'
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', f.name, '-af', trim, '-ar', '24000', '-ac', '1', '-b:a', '64k', str(OUT / f'{name}.mp3')], check=True)
    d = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(OUT / f'{name}.mp3')], capture_output=True, text=True, check=True)
    return name, round(float(d.stdout), 2)

if __name__ == '__main__':
    KEY = key()
    todo = {k: v for k, v in LINES.items() if len(sys.argv) < 2 or k in sys.argv[1:]}
    path = OUT / 'manifest.json'
    old = json.loads(path.read_text())['durations'] if path.exists() else {}
    with ThreadPoolExecutor(6) as ex: old |= dict(ex.map(speak, todo.items()))
    path.write_text(json.dumps({'voice': SPEAKER, 'model': f'sarvam {MODEL}', 'durations': {k: old[k] for k in LINES if k in old}}, indent=1) + '\n')
    print(json.dumps({k: old[k] for k in todo}))

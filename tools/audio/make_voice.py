"""Pre-generates the professor's voice with Kokoro-82M (Apache-2.0).

Usage (in a virtual environment outside the repo: `uv pip install kokoro soundfile`, plus ffmpeg):
  python make_voice.py sample <outdir>   # the same line in several voices, with measurements
  python make_voice.py all <outdir> [id...]  # every line (or just these) as <id>.mp3 plus manifest.json
"""
import json, re, subprocess, sys, tempfile
from pathlib import Path
from types import SimpleNamespace

import numpy as np
import soundfile as sf
import torch
from huggingface_hub import hf_hub_download
from kokoro import KModel
from misaki.espeak import EspeakFallback

REPO = 'hexgrad/Kokoro-82M'
SR = 24000
VOICE = 'hm_omega'
# Playing back slightly slower lowers pitch and formants together: an older, heavier throat.
AGE = 0.955
MAX_TOTAL, TAIL = 9.0, 0.6
SLOW, FAST = 0.80, 1.12

# '|' is a dry pause. '||' is a longer, more disappointed one.
LINES = {
    'phy1': 'Gravity pulls everything down, at nine point eight metres per second squared. || Including your head, I see.',
    'phy2': 'Without air, a feather and a hammer land together. || An astronaut tested this, on the Moon.',
    'phy3': 'Weight is a force, mass is not. || Your mass is the same on the Moon. | Your weight, is one sixth.',
    'phy4': 'A falling body, with air pushing back, stops speeding up. || We call this, terminal velocity.',
    'phy5': 'Orbit is only falling, | and missing the ground. || The space station is falling, right now.',
    'phy6': 'Galileo rolled balls down ramps, || because falling was too quick for his clocks.',
    'his1': 'In thirteen twenty five, {TUGHLAQ} became Sultan of {DELHI}. | He had many ideas. || That was the problem.',
    'his2': 'He moved his capital from {DELHI} to {DAULATABAD}, over a thousand kilometres away. || Then, he moved it back.',
    'his3': 'He made coins of brass and copper, and said they were worth silver. || So people made their own, at home.',
    'his4': 'The traveller, {BATTUTA}, worked for him as a judge, || and was afraid of him, every day.',
    'his5': 'He raised taxes on the {DOAB}, during a famine. || Farmers burned their crops, and left.',
    'his6': 'When he died, one historian wrote that the king was free of his people, || and the people, of their king.',
    'bio1': 'Today, sleep. || A chemical called {ADENOSINE} builds up all day, | and it makes you sleepy.',
    'bio2': 'Coffee does not give you energy. | Caffeine only blocks the {ADENOSINE}. || The tiredness is still waiting.',
    'bio3': 'Dolphins sleep with one half of the brain at a time, | and one eye open. || Do not get ideas.',
    'bio4': 'You dream most in a stage called {REM} sleep. | Your eyes move, but your body is switched off.',
    'bio5': 'While you sleep, your brain replays the day, and files it as memory. || Studying all night, skips this step.',
    'bio6': 'People your age need, eight hours, or so. || I can see that nobody in this room has met this number.',
    'ast1': 'Lights, off, please. || Sunlight takes about eight minutes to reach us. || It is older than your last nap.',
    'ast2': 'A day on Venus is longer than its year. || It turns very slowly, | like some of you.',
    'ast3': 'A neutron star is so dense, | that one teaspoon would weigh about a billion tonnes.',
    'ast4': 'Space is silent, because sound needs something to travel through. || Lucky space.',
    'ast5': 'The atoms in your bones were made inside stars that exploded. || You are what they left behind.',
    'ast6': 'In about five billion years, the Sun will become a red giant. || You may still have no attendance.',
    'attention': 'You! || Third bench. Stand up.',
    'caught': 'Were you sleeping, | in my class?',
    'out': 'Get out.',
    'good': '{HM}. || Acceptable.',
    'start1': 'Good morning. Phones away. Eyes open.',
    'start2': "It is eight o'clock. || I am also not happy about it.",
    'dream1': 'Why, | are your desks floating?',
    'dream2': 'This will be in the exam. || All of this, will be in the exam.',
    'wake': 'Wake up.',
}

# Names that espeak would mangle, written directly in Kokoro's phonemes.
SAY = {
    'TUGHLAQ': 'mʊhˈʌməd bɪn tˈʊɡlək',
    'DELHI': 'dˈɛli',
    'DAULATABAD': 'dˌWlətəbˈɑːd',
    'BATTUTA': 'ˈɪbən bəʈˈuːʈɑː',
    'DOAB': 'dQˈɑːb',
    'ADENOSINE': 'ədˈɛnəsiːn',
    'HM': 'hˈəmm',
    'REM': 'ˈɑːɹ ˈiː ˈɛm',
}

g2p = EspeakFallback(british=True)


def accent(ps: str) -> str:
    """A light Indian English colour that Kokoro's Hindi voices were trained on: retroflex t/d, plain long e/o."""
    return ps.replace('A', 'eː').replace('Q', 'oː').replace('t', 'ʈ').replace('d', 'ɖ')


def phonemes(text: str, indian: bool) -> str:
    out = []
    for part in re.split(r'(\{\w+\})', text):
        if part.startswith('{'):
            out.append(SAY[part[1:-1]])
        elif part.strip(' .,?'):
            out.append(g2p(SimpleNamespace(text=part.strip()))[0])
        elif part.strip():
            out.append(part.strip())
    ps = re.sub(r'\s+([.,?])', r'\1', ' '.join(out))
    return accent(ps) if indian else ps


def trim(a: np.ndarray, thresh=0.008, pad=0.03) -> np.ndarray:
    win = 240
    env = np.sqrt(np.convolve(a * a, np.ones(win) / win, 'same'))
    idx = np.where(env > thresh)[0]
    if not len(idx):
        return a
    p = int(pad * SR)
    a = a[max(0, idx[0] - p): idx[-1] + p * 3].copy()
    f = int(0.008 * SR)
    a[:f] *= np.linspace(0, 1, f)
    a[-f:] *= np.linspace(1, 0, f)
    return a


def speak(model, pack, text, speed, indian):
    chunks = []
    for tok in re.split(r'(\|\|?)', text):
        if tok in ('|', '||'):
            chunks.append(np.zeros(int(SR * (0.42 if tok == '||' else 0.16) / speed * 0.85), np.float32))
        elif tok.strip():
            ps = phonemes(tok.strip(), indian)
            unknown = [c for c in ps if c not in model.vocab]
            if unknown:
                print('  dropped symbols', unknown, 'in', ps)
            with torch.no_grad():
                chunks.append(trim(model(ps, pack[len(ps) - 1], speed).numpy()))
    return np.concatenate(chunks)


def f0(a):
    vals = []
    for i in range(0, len(a) - 1200, 600):
        x = a[i:i + 1200] - a[i:i + 1200].mean()
        if np.sqrt((x * x).mean()) < 0.03:
            continue
        c = np.correlate(x, x, 'full')[1199:]
        lo, hi = SR // 320, SR // 60
        k = lo + int(np.argmax(c[lo:hi]))
        if c[k] > 0.5 * c[0]:
            vals.append(SR / k)
    return (float(np.median(vals)), float(np.std(vals))) if vals else (0.0, 0.0)


def ffmpeg(*args):
    return subprocess.run(['ffmpeg', '-hide_banner', '-nostdin', '-y', *args], check=True, capture_output=True, text=True).stderr


def master(a, path: Path):
    """Age the voice, level it to -17 LUFS, keep peaks under -1.5 dBTP, export mono mp3."""
    with tempfile.TemporaryDirectory() as td:
        wav = f'{td}/a.wav'
        sf.write(wav, a, SR)
        chain = (f'asetrate={int(SR * AGE)},aresample=44100,highpass=f=75,equalizer=f=220:t=q:w=1:g=2,'
                 'equalizer=f=2800:t=q:w=1:g=2,acompressor=threshold=-24dB:ratio=2.5:attack=8:release=120')
        log = ffmpeg('-i', wav, '-af', chain + ',ebur128=peak=true', '-f', 'null', '-')
        lufs = float(re.findall(r'I:\s+(-?[\d.]+) LUFS', log)[-1])
        if lufs < -50:  # shorter than one gating block: use plain RMS
            lufs = 20 * np.log10(np.sqrt((a * a).mean()) + 1e-9)
        gain = -17 - lufs
        ffmpeg('-i', wav, '-af', f'{chain},volume={gain:.2f}dB,alimiter=limit=0.8:level=false:attack=3:release=60',
               '-ac', '1', '-ar', '44100', '-b:a', '64k', '-map_metadata', '-1', str(path))
    out = subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', str(path)],
                         check=True, capture_output=True, text=True).stdout
    return round(float(out), 2)


def main():
    torch.set_num_threads(4)
    mode, out = sys.argv[1], Path(sys.argv[2])
    out.mkdir(parents=True, exist_ok=True)
    model = KModel(repo_id=REPO).eval()
    load = lambda v: torch.load(hf_hub_download(REPO, f'voices/{v}.pt'), weights_only=True)
    if mode == 'sample':
        for v in ['hm_omega', 'hm_psi', 'bm_george', 'bm_lewis', 'bm_daniel', 'bm_fable']:
            pack = load(v)
            for ind in ([False, True] if v[0] == 'h' else [False]):
                for key in ('phy1', 'his2'):
                    a = speak(model, pack, LINES[key], 0.85, ind)
                    sf.write(out / f'{v}_{"in" if ind else "gb"}_{key}.wav', a, SR)
                    m, s = f0(a)
                    spec = np.abs(np.fft.rfft(a)) ** 2
                    fr = np.fft.rfftfreq(len(a), 1 / SR)
                    print(f'{v:10} {"in" if ind else "gb"} {key} {len(a) / SR:5.2f}s f0 {m:5.0f}+-{s:3.0f} '
                          f'centroid {(fr * spec).sum() / spec.sum():5.0f} 2-5k {10 * np.log10(spec[(fr > 2000) & (fr < 5000)].sum() / spec.sum()):5.1f} dB '
                          f'rms {np.sqrt((a * a).mean()):.3f}')
        return
    pack = load(VOICE)
    index, misses = out / 'manifest.json', []
    manifest = json.loads(index.read_text())['durations'] if index.exists() else {}
    for key, text in LINES.items():
        if len(sys.argv) > 3 and key not in sys.argv[3:]:
            continue
        limit = (MAX_TOTAL - TAIL) * AGE
        speed = SLOW
        a = speak(model, pack, text, speed, True)
        while len(a) / SR > limit and speed < FAST:
            speed = min(FAST, max(speed + 0.02, speed * len(a) / SR / limit))
            a = speak(model, pack, text, speed, True)
        dur = master(a, out / f'{key}.mp3')
        manifest[key] = dur
        if dur > MAX_TOTAL - TAIL + 0.1:
            misses.append(key)
        print(f'{key:10} speed {speed:.2f} {dur:5.2f}s f0 {f0(a)[0] * AGE:.0f}', flush=True)
    index.write_text(json.dumps(
        {'voice': VOICE, 'model': 'hexgrad/Kokoro-82M', 'licence': 'Apache-2.0', 'durations': manifest}, indent=1) + '\n')
    print('over budget:', misses or 'none')


main()

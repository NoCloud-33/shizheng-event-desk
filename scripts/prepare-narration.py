"""Optional macOS narration preparation. Requires say + ffmpeg; no model service."""
from pathlib import Path
import os, json, subprocess, wave
root=Path(__file__).resolve().parent.parent
scenes=json.loads((root/'demo/storyboard.json').read_text())
temp=Path(os.environ.get('VIDEO_TEMP_DIR','/tmp/shizheng-video'))
temp.mkdir(parents=True,exist_ok=True)
ffmpeg=os.environ.get('FFMPEG','ffmpeg')
concat=[]
for i,scene in enumerate(scenes):
    audio=temp/f'{i:02d}.wav'
    subprocess.run(['say','-v','Tingting','-r','225','--data-format=LEI16@24000','-o',str(audio),scene['narration']],check=True)
    with wave.open(str(audio)) as wav: duration=wav.getnframes()/wav.getframerate()
    scene['seconds']=round(max(scene['minSeconds'],duration+1.0),2)
    padded=temp/f'{i:02d}-padded.wav'
    subprocess.run([ffmpeg,'-y','-loglevel','error','-i',str(audio),'-af',f'apad,atrim=duration={scene["seconds"]}','-ar','24000',str(padded)],check=True)
    concat.append("file '"+str(padded)+"'")
    print(scene['id'],round(duration,2),scene['seconds'])
(temp/'concat.txt').write_text('\n'.join(concat))
subprocess.run([ffmpeg,'-y','-loglevel','error','-f','concat','-safe','0','-i',str(temp/'concat.txt'),'-c:a','pcm_s16le',str(temp/'narration.wav')],check=True)
(temp/'timing.json').write_text(json.dumps(scenes,ensure_ascii=False,indent=2))
print('Total seconds:',sum(x['seconds'] for x in scenes))

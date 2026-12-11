"""Encode the actual browser recording with the prepared narration."""
from pathlib import Path
import os, json, subprocess
root=Path(__file__).resolve().parent.parent
temp=Path(os.environ.get('VIDEO_TEMP_DIR','/tmp/shizheng-video'))
ffmpeg=os.environ.get('FFMPEG','ffmpeg')
scenes=json.loads((temp/'timing.json').read_text())
total=sum(x['seconds'] for x in scenes)
out=root/'demo/事证-产品演示.mp4'
subprocess.run([ffmpeg,'-y','-loglevel','warning','-i',str(temp/'product-recording.webm'),'-i',str(temp/'narration.wav'),'-map','0:v:0','-map','1:a:0','-c:v','libx264','-preset','veryfast','-crf','25','-pix_fmt','yuv420p','-c:a','aac','-b:a','96k','-r','25','-t',str(total),'-movflags','+faststart',str(out)],check=True)
(root/'qa/recording-check.json').write_text((temp/'recording-check.json').read_text())
def timestamp(seconds):
    ms=round(seconds*1000)
    return f'{ms//3600000:02}:{ms//60000%60:02}:{ms//1000%60:02}.{ms%1000:03}'
vtt=['WEBVTT','']
elapsed=0
for scene in scenes:
    vtt.extend([timestamp(elapsed)+' --> '+timestamp(elapsed+scene['seconds']),scene['narration'],''])
    elapsed+=scene['seconds']
(root/'demo/完整讲解.vtt').write_text('\n'.join(vtt))
print(out,round(out.stat().st_size/1024/1024,2),'MiB',total,'seconds')

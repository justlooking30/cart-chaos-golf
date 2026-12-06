import subprocess,glob,sys,os
d=sys.argv[1]; cols=int(sys.argv[2]) if len(sys.argv)>2 else 3
fs=sorted(glob.glob(d+'/0*.jpg'))
if len(fs)>12: fs=fs[::max(1,len(fs)//12)][:12]
w,h=[int(x) for x in subprocess.check_output(['ffprobe','-v','error','-select_streams','v','-show_entries','stream=width,height','-of','csv=p=0',fs[0]]).decode().strip().split(',')]
subprocess.run(['ffmpeg','-y','-loglevel','error']+sum([['-i',f] for f in fs],[])+['-filter_complex',f'xstack=inputs={len(fs)}:layout='+'|'.join(f'{(i%cols)*w}_{(i//cols)*h}' for i in range(len(fs))),d+'/sheet.jpg'])
print(len(fs),'frames')

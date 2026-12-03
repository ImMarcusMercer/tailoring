"""Queue final refinements and baseline evidence after the sequential range job."""
import argparse
import ctypes
from ctypes import wintypes
import json
from pathlib import Path
import subprocess
import sys

ROOT=Path(__file__).resolve().parents[2]
ART=ROOT/'artifacts/garment-quality'
BLENDER='C:/Program Files/Blender Foundation/Blender 4.2/blender.exe'


def run(arguments,log_name):
    print('RUNNING',log_name,flush=True)
    with (ART/log_name).open('w') as log:
        result=subprocess.run(arguments,cwd=ROOT,stdout=log,stderr=subprocess.STDOUT,creationflags=subprocess.CREATE_NO_WINDOW)
    if result.returncode:raise RuntimeError(f'{log_name} failed; inspect its log')
    if 'Traceback (most recent call last)' in (ART/log_name).read_text():raise RuntimeError(f'{log_name} raised a Python error; inspect its log')


def main():
    parser=argparse.ArgumentParser();parser.add_argument('--after-pid',type=int);args=parser.parse_args()
    if args.after_pid:
        kernel=ctypes.WinDLL('kernel32',use_last_error=True)
        kernel.OpenProcess.argtypes=[wintypes.DWORD,wintypes.BOOL,wintypes.DWORD];kernel.OpenProcess.restype=wintypes.HANDLE
        kernel.WaitForSingleObject.argtypes=[wintypes.HANDLE,wintypes.DWORD];kernel.CloseHandle.argtypes=[wintypes.HANDLE]
        handle=kernel.OpenProcess(0x100000,False,args.after_pid)
        if handle:
            print('WAITING_FOR_RANGE',args.after_pid,flush=True)
            try:
                while kernel.WaitForSingleObject(handle,5000)==258:pass
            finally:kernel.CloseHandle(handle)
    state=json.loads((ART/'range-build-state.json').read_text())
    if state['failed'] or len(state['completed'])!=84:raise RuntimeError('Range has incomplete or rejected variants; finish those before evidence export')
    run([sys.executable,'scripts/blender/build_quality_range.py','--refinements'],'refinement-build.log')
    if json.loads((ART/'pending-refinements.json').read_text()):raise RuntimeError('A required refinement remains incomplete')
    run([BLENDER,'--background','--threads','6','--python','scripts/blender/repair_atlas_orientation.py'],'uv-orientation-repair.log')
    run([BLENDER,'--background','--threads','6','--python','scripts/blender/prepare_editable_sources.py'],'source-cameras.log')
    run([BLENDER,'--background','--threads','6','--python','scripts/blender/render_quality_sources.py'],'inspection-resolution.log')
    run([BLENDER,'--background','--threads','6','--python','scripts/blender/render_baseline.py'],'baseline-renders.log')
    run([sys.executable,'scripts/blender/quality_report.py'],'report-build.log')
    print('FINAL_EVIDENCE_READY',flush=True)


if __name__=='__main__':main()

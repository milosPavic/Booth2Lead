"""Run the local checks after starting test/Start-Test.cmd."""
from pathlib import Path
import subprocess
import sys

base = Path(__file__).resolve().parent
for command, pattern in [(sys.executable, 'test-*.py'), ('node', '*.cjs'), ('php', 'test-*.php')]:
    for file in sorted(base.glob(pattern)):
        print(file.name, flush=True)
        subprocess.run([command, str(file)], cwd=base, check=True)

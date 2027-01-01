@echo off
setlocal
cd /d "%~dp0"
where py >nul 2>&1
if not errorlevel 1 (
  py -3 play.py
) else (
  python play.py
)
if errorlevel 1 (
  echo Install Python 3.10 or later and try again.
  pause
)
endlocal

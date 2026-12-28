@echo off
title First words
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Please run install.bat first.
  pause
  exit /b 1
)
echo Keep this window open while you use the learner. Close it to stop.
".venv\Scripts\python.exe" server.py --open
if errorlevel 1 pause

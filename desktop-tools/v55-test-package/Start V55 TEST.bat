@echo off
title Genting Poker Manager V55 TEST - keep this window open
cd /d "%~dp0"
set "PY=%LOCALAPPDATA%\Programs\Python\Python313\python.exe"
if not exist "%PY%" (
  echo Python 3.13 was not found at %PY%
  pause
  exit /b 1
)
echo.
echo  Genting Poker Manager V55 TEST - http://127.0.0.1:3005
echo  LASA ACEASTA FEREASTRA DESCHISA cat timp folosesti aplicatia.
echo  Daca o inchizi, aplicatia nu mai poate citi fisierele Excel.
echo  Keep this window open while you use the app.
echo.
"%PY%" -I "%~dp0server.py"
echo.
echo  The app has stopped. Start it again with Start V55 TEST.bat.
pause

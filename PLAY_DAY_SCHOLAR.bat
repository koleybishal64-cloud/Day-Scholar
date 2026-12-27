@echo off
title DAY SCHOLAR - Local Game Server
echo Starting DAY SCHOLAR in your browser...
start "" "http://127.0.0.1:5173"
npx vite --port 5173 --host 127.0.0.1
pause

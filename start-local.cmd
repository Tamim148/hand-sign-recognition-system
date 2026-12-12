@echo off
rem Starts the local backend (with its SQLite database) and the frontend, each in its own window.
rem Close a window to stop that server.
start "OpenSign backend" /D "%~dp0backend" cmd /k .venv\Scripts\python.exe manage.py runserver 127.0.0.1:8000
start "OpenSign frontend" /D "%~dp0frontend" cmd /k npx vite --host localhost --open /auth/login

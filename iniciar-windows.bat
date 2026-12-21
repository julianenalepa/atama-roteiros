@echo off
cd /d "%~dp0"
title Diagrama Design
where node >nul 2>nul
if errorlevel 1 (
  echo.
  echo  O Node.js nao esta instalado neste computador.
  echo  Vou abrir o site para voce baixar a versao LTS.
  echo  Depois de instalar, de dois cliques neste arquivo de novo.
  echo.
  start "" https://nodejs.org/pt
  pause
  exit /b
)
echo.
echo  ==== DIAGRAMA DESIGN - PAINEL ====
echo.
set /p ADMIN_PASSWORD= Digite a senha do painel e aperte Enter: 
echo.
echo  Iniciando... O navegador vai abrir sozinho.
echo  NAO FECHE ESTA JANELA enquanto estiver usando o sistema.
echo.
start "" cmd /c "timeout /t 3 >nul & start http://localhost:3000"
node --disable-warning=ExperimentalWarning server.js
pause

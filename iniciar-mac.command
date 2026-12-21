#!/bin/bash
cd "$(dirname "$0")"
if ! command -v node >/dev/null 2>&1; then
  echo ""
  echo " O Node.js não está instalado neste computador."
  echo " Vou abrir o site para você baixar a versão LTS."
  echo " Depois de instalar, dê dois cliques neste arquivo de novo."
  open "https://nodejs.org/pt"
  read -r -p " Aperte Enter para fechar."
  exit 1
fi
echo ""
echo " ==== DIAGRAMA DESIGN · PAINEL ===="
echo ""
read -r -s -p " Digite a senha do painel e aperte Enter: " ADMIN_PASSWORD; echo
export ADMIN_PASSWORD
echo ""
echo " Iniciando... O navegador vai abrir sozinho."
echo " NÃO FECHE ESTA JANELA enquanto estiver usando o sistema."
(sleep 3; open "http://localhost:3000") &
node --disable-warning=ExperimentalWarning server.js

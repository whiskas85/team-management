#!/usr/bin/env bash
#
# TakRadio, il server Mumble della squadra (takradio.zerodarkteam.it), accanto
# al gestionale: docker-compose.radio.yml, container zd-radio.
#
# Lo chiama l'automazione Rilascio (.github/workflows/rilascio.yml) via ssh,
# come root. Si può lanciare anche a mano dal server:
#
#   bash /opt/gestionale/deploy/radio-server.sh avvia   (crea o aggiorna)
#   bash /opt/gestionale/deploy/radio-server.sh stato
#
# La password del SuperUser (serve nell'app per «Accesso amministratore»)
# nasce una volta, a caso, in /opt/radio/.env.radio con i permessi 600. Se il
# rilascio passa RADIO_SUPERUSER_PASSWORD (il secret del repository con lo
# stesso nome), quella prende il suo posto. Non passa mai dal log: il
# repository è pubblico, e il log anche.

set -euo pipefail

PROD=/opt/gestionale
DIR=/opt/radio
ENVF=$DIR/.env.radio
DOMINIO_RADIO=takradio.zerodarkteam.it
DOMINIO_PROD=ops.zerodarkteam.it

radio() { docker compose -p radio -f "$PROD/docker-compose.radio.yml" "$@"; }

chiave() {
  install -d -m 700 "$DIR"
  local vecchia='' nuova=${RADIO_SUPERUSER_PASSWORD:-}
  [ -f "$ENVF" ] && vecchia=$(sed -n 's/^MUMBLE_SUPERUSER_PASSWORD=//p' "$ENVF")
  if [ -z "$nuova" ] && [ -n "$vecchia" ]; then
    return
  fi
  if [ -z "$nuova" ]; then
    nuova=$(head -c 32 /dev/urandom | base64 | tr -d '/+=\n' | cut -c1-24)
    echo "password del SuperUser creata, in $ENVF"
  elif [ "$nuova" = "$vecchia" ]; then
    return
  else
    echo "password del SuperUser presa dal secret RADIO_SUPERUSER_PASSWORD"
  fi
  (umask 077; printf 'MUMBLE_SUPERUSER_PASSWORD=%s\n' "$nuova" > "$ENVF")
}

backup() {
  # il database della radio (canali, utenti registrati, permessi): pochi KB,
  # se ne tengono gli ultimi dieci
  docker ps -q --filter name=^zd-radio$ | grep -q . || return 0
  mkdir -p /root/backup
  local f
  f=$(docker exec zd-radio sh -c 'ls /data/*.sqlite 2>/dev/null | head -1') || return 0
  [ -n "$f" ] || return 0
  docker cp "zd-radio:$f" "/root/backup/radio-$(date +%F-%H%M).sqlite" > /dev/null \
    && echo "backup del database della radio in /root/backup"
  ls -1t /root/backup/radio-*.sqlite 2>/dev/null | tail -n +11 | xargs -r rm -f
}

dns() {
  local r p
  r=$(getent ahostsv4 "$DOMINIO_RADIO" | awk 'NR==1{print $1}') || true
  p=$(getent ahostsv4 "$DOMINIO_PROD" | awk 'NR==1{print $1}') || true
  if [ -z "$r" ]; then
    echo "!! $DOMINIO_RADIO non esiste nel DNS: va aggiunto (CNAME verso $DOMINIO_PROD)"
  elif [ "$r" = "$p" ]; then
    echo "$DOMINIO_RADIO punta a questa macchina"
  else
    echo "!! $DOMINIO_RADIO punta a un'altra macchina, non a questa"
  fi
}

avvia() {
  chiave
  backup
  radio pull -q
  radio up -d
  sleep 5
  stato
}

stato() {
  echo "== TakRadio ($DOMINIO_RADIO)"
  if ! docker ps -a -q --filter name=^zd-radio$ | grep -q .; then
    echo "non installata"
    dns
    return 0
  fi
  docker ps -a --filter name=^zd-radio$ --format '{{.Names}}\t{{.Image}}\t{{.Status}}'
  docker stats --no-stream --format '{{.Name}}\tCPU {{.CPUPerc}}\tmemoria {{.MemUsage}}' zd-radio 2>/dev/null || true
  # le righe con password restano fuori: il log è pubblico
  docker logs zd-radio --tail 12 2>&1 | grep -viE 'password|passw|secret' || true
  dns
}

case "${1:-avvia}" in
  avvia) avvia ;;
  stato) stato ;;
  *) echo "uso: $0 avvia|stato" >&2; exit 2 ;;
esac

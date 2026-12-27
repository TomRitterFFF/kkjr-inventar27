#!/usr/bin/env bash
# Lädt den gepackten Server auf den Webspace, nur verschlüsselt. Der Ordner daten/ wird nie angefasst.
# Aufruf: FTP_SERVER=… FTP_BENUTZER=… FTP_PASSWORT=… werkzeuge/server-hochladen.sh <Ordner aus server-bauen.js>
set -euo pipefail
ordner=$1
: "${FTP_SERVER:?fehlt}" "${FTP_BENUTZER:?fehlt}" "${FTP_PASSWORT:?fehlt}"
[[ $FTP_SERVER =~ ^[a-zA-Z0-9.-]+(:[0-9]+)?$ ]] || { echo "FTP_SERVER stimmt nicht: nur der Name, ohne ftp://"; exit 1; }
[[ $FTP_BENUTZER =~ ^[A-Za-z0-9._@-]+$ ]] || { echo "FTP_BENUTZER stimmt nicht."; exit 1; }
version=$(tr -d '\r\n' < "$ordner/aktuell.txt")
[[ $version =~ ^[A-Za-z0-9][A-Za-z0-9.-]*$ ]] || { echo "Die Fassung fehlt."; exit 1; }
[[ ! -e "$ordner/daten" ]] || { echo "Im Paket liegt ein Ordner daten/. Abgebrochen."; exit 1; }
cd "$ordner"
# Zuerst die Sperre, dann die neue Fassung in ihren eigenen Ordner. Erst aktuell.txt schaltet um
LFTP_PASSWORD="$FTP_PASSWORT" lftp --norc -c "
set cmd:fail-exit true
set ftp:ssl-force true
set ftp:ssl-protect-data true
set ssl:verify-certificate true
set net:timeout 20
set net:max-retries 3
open --user '$FTP_BENUTZER' --env-password ftp://$FTP_SERVER
put -O / .htaccess
mirror --reverse --no-perms --no-symlinks programm/$version /programm/$version
put -O / index.php
put -O / aktuell.txt
"
echo "Server $version ist hochgeladen."

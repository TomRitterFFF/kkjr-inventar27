#!/bin/sh
# Baut den Verleih-Starter: Er öffnet die App, sobald das Tablet an ist. Aufruf: werkzeuge/starter-bauen.sh <Adresse der App> <Ziel.apk>
# Braucht ANDROID_HOME und Java, auf den Rechnern von GitHub ist beides da. Der Schlüssel entsteht bei jedem Bau neu und wird weggeworfen:
# Es gibt nichts aufzubewahren. Wer eine neuere Fassung will, entfernt erst die alte. Im Starter liegen keine Daten.
# Neben der APK entsteht .well-known/assetlinks.json. Darin stehen die Fingerabdrücke aller bisher veröffentlichten Starter: Nur ihnen zeigt Chrome die App
# ohne Adresszeile. Deshalb kommt die Liste von der laufenden Seite und wird nur länger. Hat sich am Starter nichts geändert, bleibt auch die APK dieselbe.
set -eu
ADRESSE="${1%/}/"; ZIEL="$2"; W="$(cd "$(dirname "$0")/.." && pwd)"
echo "$ADRESSE" | grep -Eq '^https?://[a-z0-9.:-]+/$' || { echo "Die Adresse der App stimmt nicht: $ADRESSE" >&2; exit 1; }
B="$(ls -d "$ANDROID_HOME"/build-tools/[0-9]* | grep -v rc | sort -V | tail -1)"; P="$(ls -d "$ANDROID_HOME"/platforms/android-3[4-9]* | sort -V | tail -1)/android.jar"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT; O="$(dirname "$ZIEL")"; mkdir -p "$O/.well-known"
abdruck() { "$B/apksigner" verify --print-certs "$1" | sed -n 's/.*certificate SHA-256 digest: //p' | head -1 | tr a-f A-F | sed 's/../&:/g; s/:$//'; }
liste() { python3 -c 'import json,sys
alt=json.load(open(sys.argv[1])); neu=alt[0]["target"]["sha256_cert_fingerprints"] if alt else []
if sys.argv[2] not in neu: neu.append(sys.argv[2])
json.dump([{"relation":["delegate_permission/common.handle_all_urls"],"target":{"namespace":"android_app","package_name":"de.verleih.starter","sha256_cert_fingerprints":neu}}],open(sys.argv[3],"w"),indent=1)' "$T/alt.json" "$1" "$O/.well-known/assetlinks.json"; echo "$QUELLE" > "$O/starter.txt"; }
QUELLE="$( (echo "$ADRESSE"; cd "$W"; find starter werkzeuge/starter-bauen.sh -type f | LC_ALL=C sort | xargs sha256sum) | sha256sum | cut -d' ' -f1)"
echo '[]' > "$T/alt.json"
case "$ADRESSE" in https://*)
  # 404 heißt: noch nie veröffentlicht. Alles andere hält an, sonst ginge die Liste verloren und ein eingebauter Starter bekäme eine Adresszeile
  N="$(curl -s --retry 3 -o "$T/live.json" -w '%{http_code}' "${ADRESSE}.well-known/assetlinks.json")"
  case "$N" in 200) cp "$T/live.json" "$T/alt.json" ;; 404) ;; *) echo "Die Liste der bisherigen Starter ist gerade nicht lesbar ($N). Bitte später noch einmal veröffentlichen." >&2; exit 1 ;; esac
  if [ "$N" = 200 ] && [ "$(curl -sf "${ADRESSE}starter.txt" || true)" = "$QUELLE" ] && curl -sf -o "$T/live.apk" "${ADRESSE}starter.apk" && grep -q "$(abdruck "$T/live.apk")" "$T/alt.json"; then
    cp "$T/live.apk" "$ZIEL"; liste "$(abdruck "$ZIEL")"; echo "Starter unverändert übernommen: $ZIEL"; exit 0
  fi ;;
esac
mkdir -p "$T/res/values" "$T/gen" "$T/kl" "$T/dex"; cp -r "$W/starter/res/." "$T/res/"
printf '<?xml version="1.0" encoding="utf-8"?>\n<resources><string name="adresse">%s</string><string name="gehoert_zu">[{\\"relation\\":[\\"delegate_permission/common.handle_all_urls\\"],\\"target\\":{\\"namespace\\":\\"web\\",\\"site\\":\\"%s\\"}}]</string></resources>\n' "$ADRESSE" "${ADRESSE%/}" > "$T/res/values/adresse.xml"
"$B/aapt2" compile --dir "$T/res" -o "$T/res.zip"
"$B/aapt2" link -I "$P" --manifest "$W/starter/AndroidManifest.xml" --java "$T/gen" --min-sdk-version 26 --target-sdk-version 34 --version-code "$(date +%y%m%d%H)" --version-name "$(date +%d.%m.%Y)" -o "$T/roh.apk" "$T/res.zip"
javac -nowarn -encoding UTF-8 --release 11 -cp "$P" -d "$T/kl" $(find "$T/gen" "$W/starter/src" -name '*.java')
"$B/d8" --release --min-api 26 --lib "$P" --output "$T/dex" $(find "$T/kl" -name '*.class')
(cd "$T/dex" && zip -q "$T/roh.apk" classes.dex)
"$B/zipalign" -f 4 "$T/roh.apk" "$T/aus.apk"
K="$(head -c 24 /dev/urandom | od -An -tx1 | tr -d ' \n')"; export K
keytool -genkeypair -keystore "$T/wegwerf.p12" -storetype PKCS12 -storepass:env K -keypass:env K -alias starter -dname 'CN=Verleih-Starter' -keyalg RSA -keysize 3072 -validity 20000 2>/dev/null
"$B/apksigner" sign --ks "$T/wegwerf.p12" --ks-pass env:K --out "$T/fertig.apk" "$T/aus.apk"
"$B/apksigner" verify "$T/fertig.apk"
cp "$T/fertig.apk" "$ZIEL"; liste "$(abdruck "$ZIEL")"; echo "Starter für $ADRESSE: $ZIEL, $(wc -c < "$ZIEL") Bytes"

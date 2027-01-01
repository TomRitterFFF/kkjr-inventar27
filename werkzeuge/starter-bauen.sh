#!/bin/sh
# Baut den Verleih-Starter: Er öffnet die App, sobald das Tablet an ist. Aufruf: werkzeuge/starter-bauen.sh <Adresse der App> <Ziel.apk>
# Braucht ANDROID_HOME und Java, auf den Rechnern von GitHub ist beides da. Der Schlüssel entsteht bei jedem Bau neu und wird weggeworfen:
# Es gibt nichts aufzubewahren. Wer eine neuere Fassung will, entfernt erst die alte. Im Starter liegen keine Daten.
set -eu
ADRESSE="${1%/}/"; ZIEL="$2"; W="$(cd "$(dirname "$0")/.." && pwd)"
echo "$ADRESSE" | grep -Eq '^https?://[a-z0-9.:-]+/$' || { echo "Die Adresse der App stimmt nicht: $ADRESSE" >&2; exit 1; }
B="$(ls -d "$ANDROID_HOME"/build-tools/[0-9]* | grep -v rc | sort -V | tail -1)"; P="$(ls -d "$ANDROID_HOME"/platforms/android-3[4-9]* | sort -V | tail -1)/android.jar"
T="$(mktemp -d)"; trap 'rm -rf "$T"' EXIT
mkdir -p "$T/res/values" "$T/gen" "$T/kl" "$T/dex"; cp -r "$W/starter/res/." "$T/res/"
printf '<?xml version="1.0" encoding="utf-8"?>\n<resources><string name="adresse">%s</string></resources>\n' "$ADRESSE" > "$T/res/values/adresse.xml"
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
mkdir -p "$(dirname "$ZIEL")"; cp "$T/fertig.apk" "$ZIEL"; echo "Starter für $ADRESSE: $ZIEL, $(wc -c < "$ZIEL") Bytes"

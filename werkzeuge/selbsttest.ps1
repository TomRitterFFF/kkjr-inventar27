# KKJR Inventar – Selbsttest
#
# Startet einen Testserver (wie Netlify, mit _headers) und Microsoft Edge ohne Fenster mit einem leeren Testprofil.
# Dann spielt er die wichtigsten Abläufe in der echten App durch: Datenbank-Update mit Sicherung, Ausleihe mit
# Unterschrift, Rückgabe mit Verbrauch und Schaden, Prüftermin-Sperre, alle Seiten der Verwaltung, Umräumen,
# Scanner, Neustart und Offline-Start. Bricht beim ersten Fehler ab (Rückgabewert 1).
# Deine echten Daten auf dem Tablet bzw. in deinem Browser werden dabei NICHT angefasst.

$ErrorActionPreference = 'Stop'
$werkzeuge = $PSScriptRoot
$port = 3399
$cdpPort = 9399
$profil = Join-Path $env:TEMP ('kkjr-selbsttest-' + [guid]::NewGuid().ToString('N').Substring(0, 8))
$basis = "http://127.0.0.1:$port"

$edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe",
  "$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe") |
  Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $edge) { Write-Host 'Selbsttest: Weder Edge noch Chrome gefunden.' -ForegroundColor Red; exit 1 }
if (-not (Get-Command node -ErrorAction SilentlyContinue)) { Write-Host 'Selbsttest: Node.js nicht gefunden (https://nodejs.org).' -ForegroundColor Red; exit 1 }

$testlib = [IO.File]::ReadAllText((Join-Path $werkzeuge 'selbsttest.js'))
$server = $null; $browser = $null; $ws = $null
$ergebnis = 0

function Server-Start { $script:server = Start-Process node -ArgumentList "`"$(Join-Path $werkzeuge 'testserver.js')`"", $port -WindowStyle Hidden -PassThru; Start-Sleep -Milliseconds 800 }
function Server-Stopp { if ($script:server -and -not $script:server.HasExited) { Stop-Process -Id $script:server.Id -Force -Confirm:$false } }

$script:id = 0
function Cdp($methode, $params = @{}) {
  $script:id++
  $msg = @{ id = $script:id; method = $methode; params = $params } | ConvertTo-Json -Depth 10 -Compress
  $bytes = [Text.Encoding]::UTF8.GetBytes($msg)
  $ws.SendAsync((New-Object ArraySegment[byte] (, $bytes)), 'Text', $true, [Threading.CancellationToken]::None).Wait()
  while ($true) {
    $puffer = New-Object byte[] 1048576
    $ms = New-Object IO.MemoryStream
    do {
      $r = $ws.ReceiveAsync((New-Object ArraySegment[byte] (, $puffer)), [Threading.CancellationToken]::None).Result
      $ms.Write($puffer, 0, $r.Count)
    } while (-not $r.EndOfMessage)
    $antwort = [Text.Encoding]::UTF8.GetString($ms.ToArray()) | ConvertFrom-Json
    if ($antwort.id -eq $script:id) { return $antwort }
  }
}
function Lade($pfad) { Cdp 'Page.navigate' @{ url = "$basis$pfad" } | Out-Null; Start-Sleep -Milliseconds 2500 }
function Schritt($titel, $name) {
  $js = "$testlib`n(async () => { try { const info = await __T.$name(); const f = __T.fehler(); return JSON.stringify(f.length ? { ok: false, info: f.join(' | ') } : { ok: true, info }); } catch (e) { return JSON.stringify({ ok: false, info: e.message + ' | ' + __T.fehler().join(' | ') }); } })()"
  $a = Cdp 'Runtime.evaluate' @{ expression = $js; awaitPromise = $true; returnByValue = $true }
  if ($a.error) { $r = @{ ok = $false; info = "Browser-Fehler: $($a.error.message)" } }
  elseif ($a.result.exceptionDetails) { $r = @{ ok = $false; info = $a.result.exceptionDetails.exception.description } }
  elseif ($null -eq $a.result.result.value) { $r = @{ ok = $false; info = "Keine Antwort vom Browser: $($a | ConvertTo-Json -Depth 6 -Compress)" } }
  else { $r = $a.result.result.value | ConvertFrom-Json }
  if ($r.ok) { Write-Host ("  OK    {0,-34} {1}" -f $titel, $r.info) -ForegroundColor Green }
  else { Write-Host ("  FEHLER {0,-33} {1}" -f $titel, $r.info) -ForegroundColor Red; throw "Selbsttest fehlgeschlagen: $titel" }
}

Write-Host ''
Write-Host 'Selbsttest KKJR Inventar' -ForegroundColor Cyan
try {
  Server-Start
  $browser = Start-Process $edge -ArgumentList '--headless=new', '--window-size=1280,800', "--remote-debugging-port=$cdpPort", "--user-data-dir=`"$profil`"", '--no-first-run', '--no-default-browser-check', 'about:blank' -PassThru
  Start-Sleep 3
  $ziel = (Invoke-RestMethod "http://127.0.0.1:$cdpPort/json") | Where-Object { $_.type -eq 'page' } | Select-Object -First 1
  $ws = New-Object System.Net.WebSockets.ClientWebSocket
  $ws.ConnectAsync([Uri]$ziel.webSocketDebuggerUrl, [Threading.CancellationToken]::None).Wait()
  Cdp 'Page.enable' | Out-Null
  # Tablet-Größe (10,1 Zoll quer: 1280×800 Punkte)
  Cdp 'Emulation.setDeviceMetricsOverride' @{ width = 1280; height = 800; deviceScaleFactor = 1; mobile = $false } | Out-Null

  Lade '/icon.svg';  Schritt 'Alte Datenbank anlegen' 'altdatenAnlegen'
  Lade '/';          Schritt 'Update mit Sicherung' 'upgradePruefen'
  Lade '/icon.svg';  Schritt 'Für die Abläufe neu beginnen' 'allesLoeschen'
  Lade '/';          Schritt 'Beispieldaten' 'beispieldaten'
  Schritt 'Android-App-Update' 'appUpdate'
  Schritt 'Ausleihe mit Unterschrift' 'ausleihe'
  Schritt 'Rückgabe: Verbrauch + Schaden' 'rueckgabe'
  Schritt 'Katalog' 'katalog'
  Schritt 'Einpacken: jedes Stück scannen' 'einpacken'
  Schritt 'Tastatur: Suchfelder bleiben' 'tastatur'
  Schritt 'Rückgabe: alles aufgebraucht' 'aufgebraucht'
  Schritt 'Dosen: viele ausleihen, leere scannen' 'dosen'
  Schritt 'E-Mail-Benachrichtigungen' 'mail'
  Schritt 'Prüftermin sperrt / erledigt' 'pruefung'
  Schritt 'Alle Seiten der Verwaltung' 'verwaltung'
  Schritt 'Anleitungen' 'anleitungen'
  Schritt 'Umräumen + Rückgängig' 'umraeumen'
  Schritt 'Scanner im Suchfeld' 'scanner'
  Schritt 'Bücher, Dosen & Filme' 'buecherDosen'
  Schritt 'Einheitlich (roter Faden)' 'einheitlich'
  Schritt 'Verbrauch zählen & Wünsche' 'verbrauchWuensche'
  Schritt 'Neulinge: FSK & Namen' 'kioskNeulinge'
  Schritt 'Aussehen (Themen)' 'themen'
  Schritt 'Zusatz-Module an/aus' 'module'
  Schritt 'Mail-Versand an Mitglieder' 'versand'
  Schritt 'Raumplan' 'raumplan'
  Schritt 'Sicherungen & voller Speicher' 'sicherungen'
  Schritt 'Online-Sicherung (verschlüsselt)' 'spiegel'
  Schritt 'Eigener Online-Speicher' 'speicher'
  Schritt 'Fremde Daten entschärft' 'fremddaten'
  Schritt 'Fernverwaltung (Tablet-Seite)' 'fernverwaltung'
  Lade '/';          Schritt 'Neustart' 'nachNeustart'
  Server-Stopp
  Lade '/';          Schritt 'Offline-Start' 'offline'
  Write-Host ''
  Write-Host 'Selbsttest bestanden.' -ForegroundColor Green
} catch {
  Write-Host ''
  Write-Host $_.Exception.Message -ForegroundColor Red
  $ergebnis = 1
} finally {
  try { if ($ws) { $ws.Dispose() } } catch {}
  Server-Stopp
  if ($browser) {
    Get-CimInstance Win32_Process -Filter "Name='msedge.exe' OR Name='chrome.exe'" | Where-Object { $_.CommandLine -like "*$profil*" } |
      ForEach-Object { Stop-Process -Id $_.ProcessId -Force -Confirm:$false -ErrorAction SilentlyContinue }
  }
  Start-Sleep -Milliseconds 500
  Remove-Item -Recurse -Force -Confirm:$false $profil -ErrorAction SilentlyContinue
}
exit $ergebnis

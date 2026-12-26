/*
 * Copyright 2020 Google Inc. – angepasst für KKJR Inventar.
 *
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *
 *      http://www.apache.org/licenses/LICENSE-2.0
 *
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */
package de.kkjr.inventar;

import android.Manifest;
import android.content.pm.ActivityInfo;
import android.os.Build;
import android.os.Bundle;
import android.util.Log;

import androidx.browser.trusted.TrustedWebActivityIntentBuilder;

import com.google.androidbrowserhelper.trusted.LauncherActivityMetadata;
import com.google.androidbrowserhelper.trusted.TwaProviderPicker;

/**
 * Startet die App. Zusätzlich zum Standard:
 *  1. fragt beim ersten Start die Erlaubnis „Geräte in der Nähe“ (Bluetooth) ab – für die Scanner-Anzeige,
 *  2. startet den ScannerDienst,
 *  3. öffnet die Seite über die ChromeBruecke (damit die App der Seite Nachrichten schicken kann).
 * Klappt 3. nicht, öffnet sie die Seite wie bisher (super.launchTwa()).
 */
public class LauncherActivity
        extends com.google.androidbrowserhelper.trusted.LauncherActivity {
    private static final String TAG = "KKJR-Start";
    private static final int ERLAUBNIS_ANFRAGE = 7;
    private boolean gestartet;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Setting an orientation crashes the app due to the transparent background on Android 8.0
        // Oreo and below. We only set the orientation on Oreo and above. This only affects the
        // splash screen and Chrome will still respect the orientation.
        // See https://github.com/GoogleChromeLabs/bubblewrap/issues/496 for details.
        if (Build.VERSION.SDK_INT > Build.VERSION_CODES.O) {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_LANDSCAPE);
        } else {
            setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED);
        }
    }

    @Override
    protected boolean shouldLaunchImmediately() {
        if (!ScannerDienst.hatErlaubnis(this)) {
            // erst fragen, danach öffnen (in onRequestPermissionsResult) – auch wenn abgelehnt wird
            requestPermissions(new String[] { Manifest.permission.BLUETOOTH_CONNECT }, ERLAUBNIS_ANFRAGE);
            return false;
        }
        ScannerDienst.starten(this);
        return true;
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] erlaubnisse, int[] ergebnisse) {
        super.onRequestPermissionsResult(code, erlaubnisse, ergebnisse);
        if (code != ERLAUBNIS_ANFRAGE) return;
        ScannerDienst.starten(this);
        launchTwa();
    }

    @Override
    protected void launchTwa() {
        if (isFinishing() || gestartet) return;
        try {
            TwaProviderPicker.Action anbieter = TwaProviderPicker.pickProvider(getPackageManager());
            if (anbieter.launchMode != TwaProviderPicker.LaunchMode.TRUSTED_WEB_ACTIVITY || anbieter.provider == null) {
                standardStart();
                return;
            }
            ChromeBruecke bruecke = ChromeBruecke.get(this);
            bruecke.sitzungHolen(anbieter.provider, sitzung -> {
                if (isFinishing() || gestartet) return;
                if (sitzung == null) { standardStart(); return; }
                // Nachrichtenkanal anfordern, solange diese Aktivität sichtbar ist – erst danach die Seite öffnen
                bruecke.vorbereiten(() -> {
                    if (isFinishing() || gestartet) return;
                    try {
                        TrustedWebActivityIntentBuilder b = new TrustedWebActivityIntentBuilder(getLaunchingUrl());
                        LauncherActivityMetadata.parse(this).configureIntentBuilder(b, this);
                        b.setDisplayMode(getDisplayMode());
                        gestartet = true;
                        b.build(sitzung).launchTrustedWebActivity(this);
                        finish();
                    } catch (Exception e) {
                        Log.w(TAG, "Start über die Brücke fehlgeschlagen – Standardstart", e);
                        gestartet = false;
                        standardStart();
                    }
                });
            });
        } catch (Exception e) {
            Log.w(TAG, "Anbieter nicht bestimmbar – Standardstart", e);
            standardStart();
        }
    }

    private void standardStart() {
        if (gestartet) return;
        gestartet = true;
        super.launchTwa();
    }
}

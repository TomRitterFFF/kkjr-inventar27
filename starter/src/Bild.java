package de.verleih.starter;

import android.content.Context;
import android.graphics.Color;
import android.view.Gravity;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.TextView;

/** Die schlichte Seite des Starters: ein Satz und Knöpfe darunter */
final class Bild extends LinearLayout {
    final TextView text;
    Bild(Context c, String satz) {
        super(c); setOrientation(VERTICAL); setGravity(Gravity.CENTER); setBackgroundColor(Color.parseColor("#131200"));
        text = new TextView(c); text.setTextColor(Color.WHITE); text.setTextSize(22); text.setGravity(Gravity.CENTER); text.setPadding(40, 40, 40, 40); text.setText(satz); addView(text);
    }
    void knopf(String name, Runnable tun) {
        Button k = new Button(getContext()); k.setText(name); k.setAllCaps(false); k.setTextSize(20); k.setPadding(60, 30, 60, 30); k.setOnClickListener(v -> tun.run());
        LayoutParams p = new LayoutParams(-2, -2); p.topMargin = 16; addView(k, p);
    }
}

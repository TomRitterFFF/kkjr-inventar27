// Wandhalterung für Lenovo Tab 10.1 (TB-311FU, ohne Hülle, Querformat)
// mit integrierter Konsole für die Inateck-Ladestation BS04001 (Scanner BCST-72S).
// Ein einziges Druckteil. Das Tablet wird von oben eingeschoben, die Ladestation
// steht rechts daneben in einer Mulde. Beide Kabel laufen nach unten heraus.
// Vor dem Drucken Tablet und Ladestation nachmessen und die Werte unten anpassen!

/* [Tablet] */
tablet_b = 235.7;   // Breite (lange Seite)
tablet_h = 154.5;   // Höhe (kurze Seite)
tablet_t = 7.5;     // Dicke
spiel    = 0.8;     // Luft rundherum

/* [Rahmen] */
wand     = 3;       // Seiten- und Bodenwand
ruecken  = 3;       // Rückwand
lippe    = 2;       // Dicke der vorderen Lippe
lippe_b  = 6;       // wie weit die Lippe über den Displayrand greift
rand     = 18;      // Breite des Rückwand-Rahmens (Mitte bleibt offen)

/* [Anschluss-Fenster an den Tablet-Seiten] */
fenster_h     = 60;   // Höhe der Aussparung (USB-C, Tasten)
fenster_mitte = 0.5;  // Lage: 0 = unten, 1 = oben

/* [Kabelkanal Tablet] */
kabel_rechts = true;  // Kanal an der rechten Tablet-Seite (zwischen Tablet und Scanner)
kabel_links  = false; // Kanal an der linken Seite, falls USB-C dort sitzt
kanal_b      = 14;    // lichte Breite (passt für einen 90°-USB-C-Winkelstecker)
kanal_wand   = 2;

/* [Ladestation BS04001] */
station_l  = 126;   // Länge (zeigt von der Wand weg, LED vorne, USB hinten)
station_b  = 90;    // Breite
station_sp = 1.5;   // Luft in der Mulde
boden      = 5;     // Dicke des Konsolenbodens
mulde_h    = 15;    // Höhe des Rands um den Sockel
wange_h    = 70;    // Höhe der seitlichen Stützwangen an der Wand
wange_t    = 4;     // Dicke der Wangen
usb_spalt  = 40;    // Platz hinter der Station für den USB-B-Stecker
schlitz_b  = 30;    // Breite des Kabelschlitzes im Boden

/* [Schrauben] */
schraube_d = 4.5;   // Durchgang für 4-mm-Schrauben
kopf_d     = 9;     // Senkkopf

$fn = 48;

in_b = tablet_b + 2*spiel;
in_h = tablet_h + spiel;          // oben offen, daher nur einmal Spiel
in_t = tablet_t + spiel;
aus_b = in_b + 2*wand;
aus_h = in_h + wand;
aus_t = ruecken + in_t + lippe;

kanal_aussen = kanal_b + kanal_wand;
x_tablet = kabel_links ? kanal_aussen : 0;              // linke Kante des Tablet-Rahmens
x_station = x_tablet + aus_b + (kabel_rechts ? kanal_aussen : 0);
mulde_b = station_b + 2*station_sp;
st_b = mulde_b + 2*wange_t;                              // Breite der Konsole
st_t = ruecken + usb_spalt + station_l + 2*station_sp + wange_t; // Tiefe ab Wand

fz = wand + (in_h - fenster_h) * fenster_mitte;          // Unterkante Anschluss-Fenster

module senkloch() {
    // Bohrung von vorne durch die Rückwand, Senkung zeigt nach vorn
    rotate([-90,0,0]) {
        translate([0,0,-1]) cylinder(d=schraube_d, h=ruecken+2);
        translate([0,0,ruecken-(kopf_d-schraube_d)/2]) cylinder(d1=schraube_d, d2=kopf_d, h=(kopf_d-schraube_d)/2+0.01);
    }
}

// Koordinaten: x = Breite, z = Höhe, y = Tiefe (0 = Wand)
module rahmen() {
    difference() {
        cube([aus_b, aus_t, aus_h]);

        // Tasche für das Tablet, nach oben offen
        translate([wand, ruecken, wand]) cube([in_b, in_t, aus_h]);

        // Vorderes Fenster (Display), Lippe bleibt stehen
        translate([wand+lippe_b, ruecken+in_t-1, wand+lippe_b]) cube([in_b-2*lippe_b, lippe+2, aus_h]);

        // Rückwand größtenteils offen (spart Material, Luft fürs Tablet)
        translate([rand, -1, rand]) cube([aus_b-2*rand, ruecken+2, aus_h]);

        // Fenster an beiden kurzen Seiten für Kabel und Tasten
        for (x = [-1, aus_b-wand-1])
            translate([x, ruecken, fz]) cube([wand+2, in_t+lippe+1, fenster_h]);

        for (p = [[rand/2+wand/2, rand/2], [aus_b-rand/2-wand/2, rand/2],
                  [rand/2+wand/2, aus_h-12], [aus_b-rand/2-wand/2, aus_h-12],
                  [aus_b/2-30, rand/2], [aus_b/2+30, rand/2]])
            translate([p[0], 0, p[1]]) senkloch();
    }
}

// Senkrechter Kabelkanal neben dem Tablet: vorne offen, unten offen,
// oben in Höhe des Anschluss-Fensters an die Tablet-Tasche angebunden.
module kabelkanal(innen_links) {
    h = fz + fenster_h;
    difference() {
        cube([kanal_aussen, aus_t, h]);
        translate([innen_links ? -1 : kanal_wand, ruecken, -1]) cube([kanal_b+1, aus_t, h+2]);
    }
}

module konsole() {
    difference() {
        union() {
            // Rückwand
            cube([st_b, ruecken, wange_h]);
            // Boden
            cube([st_b, st_t, boden]);
            // Wangen: hinten hoch, nach vorne auf Randhöhe abfallend
            for (x = [0, st_b-wange_t])
                translate([x, 0, 0]) rotate([90,0,90]) linear_extrude(wange_t)
                    polygon([[0,0], [st_t,0], [st_t,boden+mulde_h], [ruecken+usb_spalt+30,boden+mulde_h], [0,wange_h]]);
            // Vorderer Rand der Mulde
            translate([0, st_t-wange_t, 0]) cube([st_b, wange_t, boden+mulde_h]);
        }
        // Kabelschlitz im Boden hinter der Station, nach unten offen
        translate([(st_b-schlitz_b)/2, ruecken, -1]) cube([schlitz_b, usb_spalt, boden+2]);
        // Schraublöcher in der Rückwand (über dem Kabelspalt erreichbar)
        for (x = [st_b/2-25, st_b/2+25])
            translate([x, 0, wange_h-15]) senkloch();
        translate([st_b/2, 0, boden+20]) senkloch();
    }
}

ueberlapp = 0.5;     // Teile greifen leicht ineinander, damit ein einziger Körper entsteht

// Verbindung Rahmen <-> Konsole: Der Rahmen hat rechts eine flache Lasche,
// die wandseitig hinter die Rückwand des Kabelkanals greift. Zwei Passstifte
// richten aus, zwei Schrauben gehen durch beide Teile in die Wand.
lasche_t   = 1.5;   // Dicke der Lasche (halbe Rückwand)
lasche_h   = 100;   // Höhe der Lasche
passung    = 0.25;  // Luft zwischen Lasche und Aussparung
stift_d    = 4;
stift_z    = [35, 75];
lasche_schrauben_z = [15, 92];

lasche_b = 10;      // schmaler als der Kanal, damit der Rahmen unter 256 mm bleibt
x_naht   = x_tablet + aus_b;   // Trennstelle zwischen den beiden Druckteilen

module lasche() {
    translate([x_naht-ueberlapp, 0, 0]) cube([lasche_b+ueberlapp, lasche_t-passung/2, lasche_h]);
    for (z = stift_z)
        translate([x_naht+lasche_b/2, lasche_t-passung/2-0.01, z]) rotate([-90,0,0])
            cylinder(d=stift_d, h=ruecken-lasche_t);
}

module laschen_aussparung() {
    translate([x_naht-1, -1, -1]) cube([lasche_b+passung+1, lasche_t+1, lasche_h+passung+1]);
    for (z = stift_z)
        translate([x_naht+lasche_b/2, -1, z]) rotate([-90,0,0]) cylinder(d=stift_d+2*passung, h=ruecken+2);
}

module laschen_schrauben() {
    for (z = lasche_schrauben_z) translate([x_naht+lasche_b/2, 0, z]) senkloch();
}

module teil_rahmen() {
    difference() {
        union() {
            translate([x_tablet, 0, 0]) rahmen();
            if (kabel_links) translate([ueberlapp, 0, 0]) kabelkanal(false);
            if (kabel_rechts) lasche();
        }
        if (kabel_rechts) laschen_schrauben();
    }
}

module teil_konsole() {
    difference() {
        union() {
            if (kabel_rechts) translate([x_naht, 0, 0]) kabelkanal(true);
            translate([x_station-(kabel_rechts ? ueberlapp : 0), 0, 0]) konsole();
        }
        if (kabel_rechts) { laschen_aussparung(); laschen_schrauben(); }
    }
}

// mirror: y zeigt von der Wand weg, also muss x gespiegelt werden,
// damit "rechts" auch von vorne gesehen rechts ist
module wand() mirror([1,0,0]) children();

teil = "beide";     // ["beide", "rahmen", "konsole", "montiert"]

// Druckausrichtung: Rahmen mit der Rückwand aufs Bett,
// Konsole mit dem Boden aufs Bett (so braucht die Laschen-Aussparung keine Stützen)
module druck_rahmen() rotate([90,0,0]) wand() teil_rahmen();
module druck_konsole() translate([x_naht+st_b+kanal_aussen, 0, 0]) wand() teil_konsole();

if (teil == "montiert") wand() { teil_rahmen(); color("SteelBlue") teil_konsole(); }
else if (teil == "rahmen") druck_rahmen();
else if (teil == "konsole") translate([-x_naht, 0, 0]) druck_konsole();
else { druck_rahmen(); translate([20, 0, 0]) druck_konsole(); }

if (x_naht + lasche_b > 256) echo("WARNUNG: Rahmen ist breiter als 256 mm");

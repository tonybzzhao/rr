# Local line colours: before and after (2026-12-19)

Method (owner 2026-12-19, "fix color holistically"; Tokyo method): the letter identifies a line and colour is the second cue, so
colours must differ only where lines meet. Meeting kinds: **shared track** (at least 0.3 km of the same drawn track), **side by side**
(at least 2 km drawn within 0.6 km of each other), **station** (a shared station only). ΔE is CIEDE2000, the lower of the light
and dark theme values. A pair passes level F when its ΔE is at least F on shared track, 0.8 F side by side and 0.5 F at a station.
Every colour keeps the white-letter rule (light value >= 5.34:1, dark value about 4.7:1).

**National floor: level 15** (lowest level reached: 15.5) (shared track ΔE >= 15, side by side >= 12, station >= 7.5); the site audit fails any meeting pair below it.
Outlined lines (the InterCity / Regio RS badge treatment, only where colour cannot separate two meeting lines): 2 (Peiting E, N). Pairs separated by an outline are left out of the colour counts.
New palette colours: 9 (pass 1 used 21; merged below ΔE 12).

| Network | Lines | Meeting pairs (track/side/station) | Pairs < ΔE 10 | Pairs < ΔE 20 | Lowest ΔE | Level | Outline-separated pairs | Changed lines |
|---|---|---|---|---|---|---|---|---|
| Peiting | 17 | 126 (72/45/9) | 7 → 0 | 28 → 19 | 4.8 → 11.3 | 4.8 → 15.5 | 29 | A #093D86→#9A6A00, B #FFD902→#7A1E3A, C #56A823→#00808C, D #FF3400→#D3141E, F #F39400→#442277, G #AE3535→#C7009F, H #00808C→#5A6B7B, I #5E7F00→#C25500, K #9A6A00→#8822FF, M #D6336C→#882200, O #5A6B7B→#007A5A, Q #8E5BD0→#5E7F00, R #B5651D→#5E7F00, S #2E7D32→#005EA8, T #A61F5C→#00803A; outline +E +N |
| Mapleriver | 16 | 108 (58/41/9) | 13 → 2 | 34 → 22 | 0 → 9.6 | 0 → 16.6 | 0 | A #D3141E→#FFD902, D #005EA8→#442277, E #7E3F98→#2E7D32, G #C2006B→#C7009F, H #00808C→#7A1E3A, J #0079B8→#D50047, K #9A6A00→#C25500, L #4B3F9E→#F39400, M #D6336C→#8822FF, N #7A1E3A→#4E342E, P #3D5A80→#FF3400, Q #8E5BD0→#00808C, R #4B3F9E→#5A6B7B, W #1565C0→#0060F0 |
| Amptonside | 9 | 36 (32/1/3) | 2 → 0 | 7 → 2 | 2.1 → 10 | 2.1 → 20 | 0 | B #C25500→#B5651D, C #00803A→#007C0E, D #005EA8→#4E342E, F #8A4B22→#00695C, H #00808C→#3D5A80, I #5E7F00→#736B29 |
| Hiltsbury | 9 | 36 (35/0/1) | 1 → 0 | 8 → 1 | 9.2 → 10.6 | 9.2 → 21.1 | 0 | A #D3141E→#FF3400, B #C25500→#00695C, E #7E3F98→#8E5BD0, F #8A4B22→#4E342E, G #C2006B→#9A6A00, K #9A6A00→#007C0E, L #4B3F9E→#AD1457 |
| Somerfield | 8 | 28 (28/0/0) | 1 → 0 | 5 → 0 | 9.2 → 21.8 | 9.2 → 21.8 | 0 | B #C25500→#9A6A00, E #7E3F98→#8822FF, F #8A4B22→#4E342E, H #00808C→#00695C |
| Bayarfort | 7 | 21 (18/0/3) | 1 → 0 | 4 → 2 | 9.2 → 13.9 | 9.2 → 23.2 | 0 | A #D3141E→#4E342E, E #7E3F98→#FFD902, F #8A4B22→#00803A |
| Vindelle | 7 | 18 (11/3/4) | 1 → 0 | 4 → 1 | 9.2 → 19.5 | 15.4 → 22.5 | 0 | A #D3141E→#8822FF, B #C25500→#FFD902, E #7E3F98→#0079B8 |
| Prinsburg | 7 | 16 (10/4/2) | 1 → 0 | 3 → 1 | 9.2 → 17.9 | 9.2 → 22.3 | 0 | B #C25500→#00808C, F #8A4B22→#9A6A00 |
| Havenbolme | 6 | 15 (11/4/0) | 1 → 0 | 3 → 2 | 9.2 → 18.1 | 11.5 → 21.8 | 0 | B #C25500→#FFD902 |
| Yenchia | 4 | 4 (1/1/2) | 0 → 0 | 0 → 0 | 35.6 → 35.6 | 47.4 → 47.4 | 0 | none |
| Chungsia | 3 | 3 (1/2/0) | 0 → 0 | 1 → 0 | 15.6 → 43.6 | 19.5 → 51.6 | 0 | A #D3141E→#005EA8 |
| Sianning | 3 | 3 (3/0/0) | 0 → 0 | 1 → 0 | 15.6 → 51.6 | 15.6 → 51.6 | 0 | A #D3141E→#8822FF |
| Victoria | 3 | 3 (3/0/0) | 0 → 0 | 1 → 0 | 15.6 → 47.4 | 15.6 → 47.4 | 0 | A #D3141E→#007C0E |
| Cranford | 2 | 1 (0/0/1) | 0 → 0 | 1 → 1 | 15.6 → 15.6 | 31.2 → 31.2 | 0 | none |
| Fairden | 2 | 1 (0/0/1) | 0 → 0 | 1 → 1 | 15.6 → 15.6 | 31.2 → 31.2 | 0 | none |
| Hengchu | 2 | 1 (1/0/0) | 0 → 0 | 1 → 0 | 15.6 → 69.8 | 15.6 → 69.8 | 0 | B #C25500→#007C0E |
| Chatham | 1 | 0 (0/0/0) | 0 → 0 | 0 → 0 | – → – | – → – | 0 | none |
| Sancerre | 1 | 0 (0/0/0) | 0 → 0 | 0 → 0 | – → – | – → – | 0 | none |
| Touraine | 1 | 0 (0/0/0) | 0 → 0 | 0 → 0 | – → – | – → – | 0 | none |
| Yungang | 1 | 0 (0/0/0) | 0 → 0 | 0 → 0 | – → – | – → – | 0 | none |
| Marden | 1 | 0 (0/0/0) | 0 → 0 | 0 → 0 | – → – | – → – | 0 | none |

New colours: #442277 (dark #8069A3; white 12.06/4.7; 2 lines), #C7009F (dark #CE21AB; white 5.34/4.74; 2 lines), #8822FF (dark #973EFF; white 5.65/4.72; 5 lines), #882200 (dark #A96047; white 9.23/4.72; 1 line), #007A5A (dark #128366; white 5.34/4.7; 1 line), #D50047 (dark #DB2562; white 5.36/4.72; 1 line), #0060F0 (dark #136CF1; white 5.34/4.73; 1 line), #007C0E (dark #148621; white 5.4/4.71; 4 lines), #736B29 (dark #7C7537; white 5.43/4.71; 1 line)

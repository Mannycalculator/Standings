# Standings App (MLB / NFL / NBA) — v3j

A single‑page, static web app that shows **league standings split cleanly by conference and division**, plus a **Wild Card** view (MLB/NFL). Built to run from any static host (e.g., GitHub Pages), pulling live standings from ESPN’s public JSON endpoints.

> This README matches the contents and behavior of build **v3j**.

---

## Features

- **Correct conference → division splits**
  - **MLB**: American / National → East, Central, West
  - **NFL**: AFC / NFC → East, North, South, West
  - **NBA**: Eastern → Atlantic, Central, Southeast; Western → Northwest, Pacific, Southwest
- **Wild Card view (MLB & NFL)**  
  - Excludes division winners, highlights top **3** WC slots, includes **WCGB** (games behind the last WC slot).  
  - **NBA**: wild card doesn’t exist; a Play‑In view can be added on request.
- **Logos, PCT, GB** per division card.
- **Rotation + Manual paging**
  - Auto‑rotate cards every 15s (default).  
  - Toggle **Manual controls** to show **Prev / Next** and switch slides by click.
- **Season selector**, **Fullscreen button**.
- **Auto‑hide header & footer** after 5s idle (reappear on mouse/keyboard/touch).
- **Centered, large format** layout for wall/kiosk screens.

---

## File structure

```
index.html
css/
  styles.css
js/
  standings.js
```

Everything is client‑side. No build step required.

---

## Running locally

- Easiest: double‑click `index.html` to open in your browser.  
- If your browser blocks cross‑origin `file://` fetches, run a tiny static server (examples):
  - Python: `python -m http.server 8080`
  - Node: `npx http-server -p 8080`

Then open `http://localhost:8080`.

---

## Using the app

- **View**: `Divisions` (default) or `Wild Card`.
- **League**: MLB, NFL, NBA.
- **Season**: defaults to current year; change from the top bar.
- **Manual controls**: check the box to show **Prev/Next** and switch cards manually.
- **Fullscreen**: ⛶ button.
- **Idle UI**: header & footer hide after ~5s; move the mouse or press a key to reveal.

---

## Data source & caching

The page fetches ESPN standings **from the viewer’s browser**. On a static host, 1,000 viewers ≈ 1,000 requests (per refresh interval).

To reduce upstream load, consider:
- **Edge caching proxy** (Cloudflare Worker / Vercel / Netlify function) that caches for ~60–120s and serves all users from cache.
- **Increase refresh interval** or disable auto‑refresh for kiosk usage.

> The code is written to allow normal browser caching. If you previously used `cache: 'no-store'`, remove that flag to enable ETag/304 behavior per user.

---

## Wild Card logic (MLB & NFL)

- Build a conference‑level pool of teams.
- Identify **division winners** (best record within each division) and **exclude** them.
- Sort the remaining teams by record and mark the top **3** as wild‑cards.
- **WCGB** is computed relative to the **last** WC slot:
  
\(WCGB = ((W_{slot} - W) + (L - L_{slot}))/2\)


**NBA**: no wild‑card. If you’d like, we can add a **Play‑In** view (seeds 7–10) for East/West.

---

## Division mapping & aliases

The app uses a **static team→division map** and **league‑specific abbreviation aliases** to guarantee correct bucketing even when feed metadata is inconsistent.

Examples handled:
- **MLB**: `CHW→CWS`, `TBR→TB`, `KCR→KC`, `SDP→SD`, `SFG→SF`, `WSN/WAS→WSH` (Nationals)
- **NBA**: `WSH→WAS` (Wizards), `NO→NOP` (Pelicans), `GS→GSW`, `NY→NYK`, `LA→LAL`, `SA→SAS`
- **NFL**: `WSH→WAS` (Commanders)

If you see a team fall into **“Division”** or the wrong bucket, add its alias in `js/standings.js` under:
- `ALT_ABBR_BY_LEAGUE` (normalize abbreviations per league), and/or
- `NAME_TO_ABBR` (fallback from team name text).

---

## Configuration you can tweak

Open `js/standings.js`:

- **Rotation interval** (default 15s): search for `setInterval(()=> showOnly(` and change `15000`.
- **Auto‑refresh** (default 60s): search for `setInterval(()=>{ if(autoEl.checked` and change `60*1000`.
- **Default manual/auto**: set the `#manualToggle` checkbox state in `index.html` if you want manual by default.
- **Card size / center**: see `css/styles.css` — `.card` width/scale and `main#grid` centering.

---

## Deploying to GitHub Pages

1. Commit this folder to a GitHub repo.
2. Enable Pages (Settings → Pages → Source: `main` / `/root`).
3. Visit the Pages URL and test (hard refresh after pushing changes).

*(Optional)* If you add a caching proxy, point `fetchStandings()` to your proxy endpoint instead of ESPN.

---

## Troubleshooting

- **“renderWildcard is not defined”**: update to v3i+ (wild‑card code is included).
- **Teams not in a division**: add an alias under `ALT_ABBR_BY_LEAGUE` or `NAME_TO_ABBR` and reload.
- **Header/footer not hiding**: ensure the CSS has `.topbar.hide` & `.bottombar.hide` rules and your browser isn’t in a mode that prevents fixed/footer transforms.
- **Local file fetch blocked**: run a tiny static server (see above).

---

## Notes

- Live data and logos are property of their respective owners. Verify third‑party terms of use for your deployment.
- This project is intended for personal/demo use. For heavier traffic, use a caching proxy.

---

## Changelog (recent)

- **v3j**: League‑specific aliases; fixed **Washington Nationals** (WSH) to NL East while keeping NBA/Wizards & NFL/Commanders as WAS.  
- **v3i**: Added **Wild Card** view (MLB/NFL).  
- **v3g**: Alias fixes for Wizards, Pelicans, Jazz, Commanders.  
- **v3f**: Footer auto‑hide; Athletics (OAK) bucket fix; centered & scaled layout.  
- **v3d/e**: Centering + larger UI; header+footer auto‑hide.  
- **v3c**: Static team→division maps (guaranteed splits).  
- **v3a/b**: Per‑team bucketing from `team.groups`, rotation & manual controls.

---

## License

MIT (for this app code). Third‑party data/logos may have separate terms.

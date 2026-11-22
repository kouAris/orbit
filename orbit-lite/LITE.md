# Orbit Lite

A copy of Orbit tuned to use less memory. Start it with `desktop\Start Orbit Lite.vbs`.
It keeps its own layouts and settings in `%APPDATA%\orbit-lite`, separate from the original
in `%APPDATA%\orbit-widget`. Run only one of the two at a time, because both draw on the
desktop and share the Spotify helper.

## Measured (same 7-element layout, 3 launches each, median over 30 s)

|                 | Total  | GPU process | 90th percentile |
|-----------------|--------|-------------|-----------------|
| Original        | 454 MB | 276 MB      | 523 MB          |
| Lite            | 400 MB | 217 MB      | 480 MB          |

GPU memory varies a lot from one moment to the next, depending on what else uses the
graphics card. In earlier runs the original reached 800 MB to 1.1 GB, mostly from the
whole-screen capture. Expect Lite to save roughly 10 to 20 % on average, and more on peaks.

## What changed

1. **System sound without screen capture** (the biggest saving, up to about 350 MB while capturing). To get the
   PC's sound, Electron has to start a "display capture". The original captured the whole
   screen and threw the picture away. Lite uses its own page as the picture source, so the
   sound is the same, the picture is tiny, and there is no full-screen capture pipeline in the GPU.
2. **Canvases at 1× pixel density** on scaled screens (125 %, 150 %). Text stays sharp; only
   the drawn effects are rendered at 1×. Start with `ORBIT_SHARP=1` to get full sharpness back.
3. **No spare renderer process** kept waiting in the background.
4. **Smaller cover caches**: the last 8 songs instead of 40, and 24 queue thumbnails instead of 80.

## Switches for testing (environment variables)

- `ORBIT_SHARP=1`: canvases at full pixel density again.
- `ORBIT_CAP=screen`: back to whole-screen capture for the sound.
- `ORBIT_NO_CAPTURE=1`: no system sound at all (visuals pulse on their own).
- `ORBIT_FLAGS=name=value,…`: extra Chromium switches.

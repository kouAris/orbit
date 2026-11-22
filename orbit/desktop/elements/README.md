# Orbit elements

Every `.js` file in this folder is one element type in the editor's palette. Files whose
names start with `_` are skipped, which is why `_template.js` doesn't show up.

## Add your own

1. Copy `_template.js` to a new name, for example `spectrum-bars.js`.
2. Change `type` (unique id) and `name` (shown in the palette).
3. Draw what you want in `frame()`.
4. In the editor, press **Reload elements**. Your element is now in the palette.

If an element throws an error, only that element stops. Open DevTools with
`Ctrl+Shift+I` in the editor window to see the message.

## The element file

```js
Orbit.register({
  type, name, description, defaultSize: {w, h}, keepAspect,
  props: [ /* settings, see below */ ],
  create(root, {engine, util, editor}) {
    return { update(props){}, resize(w, h){}, frame(music, dt){}, destroy(){} };
  },
});
```

The editor builds the settings panel from `props`:

| type | extra fields | value |
|---|---|---|
| `range`, `number` | `min`, `max`, `step` | number |
| `color` | | `"#rrggbb"` |
| `select` | `options: [[value, label], …]` | the value |
| `toggle` | | `true` / `false` |
| `text` | | string |
| `font` | | font name (with suggestions) |

Every prop needs `key`, `label`, `type` and `default`. Add `showIf: {otherKey: value}`
to show a setting only when another one has that value. `showIf` also accepts a
function `props => boolean`.

## What `music` contains (passed to `frame`)

| field | meaning |
|---|---|
| `track` | `{title, artist, album, duration, cover (Image), accent [r,g,b], lyrics}`, or `null` |
| `time` | seconds into the song (smooth, follows Spotify) |
| `playing`, `connected`, `device` | Spotify state |
| `queue` | up next: `[{id, title, artist, cover (Image or null)}]` |
| `spectrum` | 64 bands from low to high, about 0…1.2, smoothed |
| `bass` | 0…1 |
| `beat` | `true` on the frame a beat is detected |
| `sinceBeat` | seconds since the last beat |
| `accent` | colour from the album cover, eased between songs |
| `audio` | `true` when real system audio is being heard |

`engine.lyricsAt(music.time)` returns `{index, line, next}`. `line.words` is
`[{w, t}]`, where `t` is the second that word starts.

Optional flags:
- `keepAspect: true` keeps the shape when resizing.
- `fullScreen: true` adds the element covering the whole screen, behind everything else.
- `dockBottom: true` adds it full width at the bottom of the screen, right above the taskbar.
The Windows wallpaper is available as an image URL in `window.orbitWallpaper`.

## Clickable parts

The overlay lets clicks pass through to the desktop. If part of your element should take
clicks, such as a button, add `data-orbit-click` to it and set `pointer-events:auto` in its
CSS. The overlay catches clicks only while the mouse is over those parts.
`engine.control('play' | 'pause' | 'next' | 'previous')` drives Spotify, and
`engine.control('skipto', {count})` skips forward `count` songs. See `queue.js`.

## Ring styles

`OrbitRings` (from `shared/rings.js`) draws the decorative rings used by Queue and
Cover + rays. To add a ring setting to your own element, use
`{key: 'ringStyle', type: 'select', options: OrbitRings.STYLES, default: 'simple'}`.
Then, in `frame()`, translate the context to the circle's centre and call
`OrbitRings.draw(ctx, P.ringStyle, state, {R, col, k, opacity, react, music, dt, util})`,
creating `state` once with `OrbitRings.state()`. New ring styles go in `shared/rings.js`.

## Helpers (`util`)

- `util.canvas(root, bleed = 0)` returns `{el, ctx, size(w, h)}`. Call `size()` in
  `resize()`; it handles sharpness on high-DPI screens. A `bleed` of `0.5` draws 50%
  beyond the box on every side, which keeps glows from being cut off. `size()` then
  returns `{W, H, ox, oy}`, where the element's box starts at `(ox, oy)`.
- `util.band(spectrum, i, count)` reads band `i` of `count` (resampled from the 64).
- `util.rgba([r,g,b], a)`, `util.mixWhite([r,g,b], k)`, `util.hexToRgb('#ffaa00')`.

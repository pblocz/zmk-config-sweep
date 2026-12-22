# Cradio (Ferris Sweep) ZMK config

ZMK configuration for a 34-key Ferris Sweep with the `cradio` shield and two `nice_nano_v2` boards.
The left half is the central and runs the keymap. The right half is the peripheral and sends key positions to the central.

## Repository structure

| File | Purpose |
| --- | --- |
| `build.yaml` | The build matrix. Two entries: `nice_nano_v2` with shield `cradio_left`, and `nice_nano_v2` with shield `cradio_right`. |
| `config/cradio.keymap` | The keymap. Both halves use it. |
| `config/cradio.conf` | Kconfig for both halves: keyboard name `Cradio Pblocz`, BLE transmit power `+8`, the peripheral battery settings, and deep sleep. |
| `config/west.yml` | The manifest. It pins ZMK to tag `v0.3.0` and imports `app/west.yml`, which brings Zephyr 3.5. It also adds the `zmk-behavior-battery-percentage-printer` module. |
| `.github/workflows/build.yml` | The build and release workflow. |
| `scripts/render-layers.mjs` | A script that renders every layer as an HTML page. |
| `docs/layers/*.png` | The rendered picture of each layer, one file per layer. |

## Build pipeline

A push runs three jobs in `.github/workflows/build.yml`:

1. `matrix` reads `build.yaml` with `yaml2json` and `jq`, and gives the list to the build job.
2. `build` runs one container per matrix entry with image `zmkfirmware/zmk-build-arm:3.5`.
   The steps are `west init -l config`, `west update`, `west zephyr-export`, and `west build -s zmk/app -b nice_nano_v2 -- -DZMK_CONFIG=.../config -DSHIELD=cradio_left` (or `cradio_right`).
   It prints the devicetree and the Kconfig, renames `zmk.uf2` to `<shield>-nice_nano_v2-zmk.uf2`, and uploads it.
3. `release` runs on a push to `master`. It downloads both `.uf2` files and creates a GitHub release with tag `build-<run number>`.

Flash both `.uf2` files from the newest release to the two halves.

## Key positions

The cradio is a 34-key Ferris Sweep layout: three rows of ten keys and four thumb keys.
ZMK numbers the positions from 0:

| Row | Positions | Left five | Right five |
| --- | --- | --- | --- |
| 0 | 0 to 9 | 0 Q, 1 W, 2 E, 3 R, 4 T | 5 Y, 6 U, 7 I, 8 O, 9 P |
| 1 | 10 to 19 | 10 A, 11 S, 12 D, 13 F, 14 G | 15 H, 16 J, 17 K, 18 L, 19 ; |
| 2 | 20 to 29 | 20 Z, 21 X, 22 C, 23 V, 24 B | 25 N, 26 M, 27 ,, 28 ., 29 / |
| Thumbs | 30 to 33 | 30, 31 | 32, 33 |

The `#define` constants in the keymap encode these numbers.
For example `CD` is 12 (D) and `CCOMMA` is 27.

## The four layers

The keymap defines layers 0 to 3.

### `DEFAULT` (0)

![DEFAULT layer](docs/layers/default.png)

| Row | Left five | Right five |
| --- | --- | --- |
| 0 | Q W E R T | Y U I O P |
| 1 | `&hm LGUI A`, `&hm LALT S`, `&hm LCTRL D`, `&hl NUM_MODS F`, G | H, `&hl NUM_MODS J`, `&hm LCTRL K`, `&hm LALT L`, `&mt SQT DQT` |
| 2 | Z X C V B | N M, `&mt LT COMMA`, `&mt GT DOT`, `&mt QMARK FSLH` |
| Thumbs | `&lt BT_CTRL BSPC`, `&mt LSHIFT ESC` | `&tabspace`, `&lt BT_CTRL ENTER` |

### `NUM_MODS` (1)

![NUM_MODS layer](docs/layers/num-mods.png)

Hold `F` or `J` on the default layer to reach it.

- The top row gives `N7` to `N9`, `F11`, `F12`, and then nothing.
- The home row gives `N4` to `N6`, nothing, `CARET` at J, and `SEMI` at ;.
- The bottom row gives `N1` to `N3`, `N0`, nothing, `&enie` at N, `&kp M` at ,, `&key_repeat` at ., and transparent at /.
- The thumbs give `DEL` and `TAB`.

Each number and F-key pair is a hold-tap: hold gives the F-key, tap gives the number.

### `BT_CTRL` (2)

![BT_CTRL layer](docs/layers/bt-ctrl.png)

Hold the `BSPC` or the `ENTER` thumb to reach it.

- The top row gives `&bt BT_SEL 0` to `4`, `HOME` at U, `END` at I, and `PSCRN` at P.
- The home row gives `&bt BT_CLR` and arrow keys at H to K.
- The bottom row gives `&bootloader` at Z, `&sys_reset` at X, `&bapp` at B and N, `&sys_reset` at ., and `&bootloader` at /.
- Thumb 30 is `&to FACTORIO_LAYER`.

### `FACTORIO_LAYER` (3)

![FACTORIO_LAYER layer](docs/layers/factorio.png)

`&to FACTORIO_LAYER` activates it and deactivates all other layers.
It stays active until another layer change.

| Row | Left five | Right five |
| --- | --- | --- |
| 0 | LALT, ENTER, W, E, R | N1, N2, N3, N4, N5 |
| 1 | SPACE, A, S, D, Q | N6, N7, N8, N9, N0 |
| 2 | Z, X, C, F, B | TAB, T, `&none`, PLUS, MINUS |
| Thumbs | LCTRL, LSHIFT | `&none`, `&none` |

The only exit from this layer is the `combo_default_layer` combo at positions 6 to 9.
On this layer those keys hold N2 to N5. The combo runs `&to DEFAULT`.
The two other combos on this layer are D+F for TAB and E+R for ESC.

## Behaviors in the keymap

| Name | Type | What it does |
| --- | --- | --- |
| `hm` | hold-tap, `tapping-term-ms` 250 | Holds a modifier, taps the letter. Used for GUI on A, Alt on S and L, Ctrl on D and K. |
| `hl` | hold-tap, `tapping-term-ms` 150 | Holds `&mo NUM_MODS`, taps the letter. Used on F and J. |
| `&lt` and `&mt` | global overrides | `quick-tap-ms` is 150 for all layer-tap and mod-tap bindings. |
| `tabspace` | mod-morph | With LALT or RALT held it sends TAB. Without a modifier it is `&mt LSHIFT SPACE`. |
| `enie` | mod-morph | Sends Alt plus keypad `0241` for ñ. With Shift held it sends Alt plus keypad `0209` for Ñ. |
| `enie_lower`, `enie_upper` | macros | Press Alt, tap the keypad digits, release Alt. |
| `at_at` | macro | Taps `@` two times. |
| `&bapp` | behavior from the `zmk-behavior-battery-percentage-printer` module | Types the battery level of the half of the pressed key, for example `89% `. Used on `BT_CTRL` at B and N. |

The hold-tap behaviors `hm` and `hl` use `flavor = "tap-preferred"`.
The built-in `&mt` uses `flavor = "hold-preferred"` and `tapping-term-ms` 200.

## Combo settings

Three properties control a combo:

- `timeout-ms` is the time window for the combo. All keys of the combo must be pressed within this time, counted from the first key. A key that belongs to a combo waits for the end of this window before it sends its own character.
- `require-prior-idle-ms` is the idle guard. If a non-modifier key was pressed within this time before a combo key, the combo does not trigger.
- `slow-release` makes the combo wait for the release of all its keys. Without it, the combo ends when the first key is released. It matters only for a combo that holds a modifier or another hold action. This keymap does not use it.

A combo without a `layers` property is active on all layers.
Only `combo_default_layer` has no `layers` property.

## Combos

### On `DEFAULT`: `timeout-ms` 40, `require-prior-idle-ms` 50

| Keys | Binding | Output |
| --- | --- | --- |
| D + F | `&kp AT` | `@` |
| J + K | `&kp TAB` | TAB |
| D + V | `&kp LPAR` | `(` |
| K + M | `&kp RPAR` | `)` |
| E + F | `&mt UNDER MINUS` | hold `_`, tap `-` |
| F + J | `&kp AMPS` | `&` |
| G + H | `&kp EXCL` | `!` |
| I + J | `&mt PLUS EQUAL` | hold `+`, tap `=` |
| E + R | `&kp DLLR` | `$` |
| U + I | `&kp PRCNT` | `%` |
| M + , | `&mt TILDE GRAVE` | hold `~`, tap `` ` `` |
| C + V | `&mt BSLH PIPE` | hold `\`, tap `|` |
| D + G | `&mt LBRC LBKT` | hold `{`, tap `[` |
| H + K | `&mt RBRC RBKT` | hold `}`, tap `]` |
| R + D | `&kp UNDER` | `_` |
| U + K | `&kp PLUS` | `+` |
| R + J | `&kp HASH` | `#` |
| U + F | `&kp STAR` | `*` |
| D + T | `&mt LSHIFT ESC` | hold Shift, tap ESC |

The hold argument of six of the `&mt` combos is a shifted symbol, for example `UNDER` is Shift plus `-`.
A hold on these combos holds Shift and the symbol key.
`combo_pipe` is the exception: `BSLH` is a plain backslash, so the hold holds `\` and not Shift.

### On `NUM_MODS`: `timeout-ms` 40, `require-prior-idle-ms` 50

| Keys | Binding | Output |
| --- | --- | --- |
| D + F | `&at_at` | `@@` |

### On `FACTORIO_LAYER`: `timeout-ms` 40, `require-prior-idle-ms` 50

| Keys | Binding | Output |
| --- | --- | --- |
| D + F | `&kp TAB` | TAB |
| E + R | `&kp ESC` | ESC |

### On all layers: `timeout-ms` 50, `require-prior-idle-ms` 150

| Keys | Binding | Output |
| --- | --- | --- |
| U + I + O + P (positions 6 to 9) | `&to DEFAULT` | Switch to `DEFAULT` |

## How the layers interact

The layer state is in the memory of the central half.
A hold of `&lt` or `&hl` activates a layer while the key is down.
`&to FACTORIO_LAYER` deactivates all other layers and sets the factorio layer until another layer change.
A reset also clears the layer state, because ZMK starts on `DEFAULT`.
Deep sleep (`CONFIG_ZMK_SLEEP=y` in `config/cradio.conf`) clears the layer state too.
The keyboard enters deep sleep after 15 minutes idle and starts on `DEFAULT` after a wake.

## Battery level

`config/cradio.conf` sets `CONFIG_ZMK_SPLIT_BLE_CENTRAL_BATTERY_LEVEL_FETCHING=y` and `CONFIG_ZMK_SPLIT_BLE_CENTRAL_BATTERY_LEVEL_PROXY=y`.
The central half then reports the battery level of the right half in a second Bluetooth Battery Service.
ZMK states that host support for multiple battery levels is undefined, and most hosts show only the central battery.

As a fallback, the `&bapp` behavior types the level as keycodes, for example `89% `.
It reads the `source` of the key press:

- Position 24 (B) is on the left half, the central. `&bapp` there types the central battery level.
- Position 25 (N) is on the right half, the peripheral. `&bapp` there types the right half battery level.

The right half sends its level to the central each 60 s (`CONFIG_ZMK_BATTERY_REPORT_INTERVAL`).
Before the first report after power-on, the central holds the value 0, so `&bapp` types `0% `.

## Render the layers

`scripts/render-layers.mjs` reads `config/cradio.keymap` and writes one HTML page with all layers.
The page draws each layer on the Ferris Sweep physical layout from ZMK.
Each layer page lists the combos of that layer, with the keys, the binding, `timeout-ms` and `require-prior-idle-ms`.

```
node scripts/render-layers.mjs
```

The default output is `/tmp/zmk-layers.html`.
Pass a keymap path and an output path to change them:

```
node scripts/render-layers.mjs config/cradio.keymap /tmp/zmk-layers.html
```

The files in `docs/layers/` are screenshots of this page, one per layer section.
Make them again from the page in a browser after a keymap change.

# vmux design guidelines

The rules every vmux screen follows. Values live in `client/tokens.css`; use the token, never a raw value.

## Character

vmux looks like a terminal from a few years ahead, floating on liquid colour: a black and white interface, one typeface, thin lines, over a canvas that flows slowly behind everything. It is quiet and exact. Faces and words are the content; everything else is a hairline around them. Nothing is decorative, and nothing pretends to be safer than it is.

## Rulings

1. **A black and white interface on a liquid canvas.** Controls, text and lines have no colour at all: no green, no red, no tints. Colour lives in two places only: the canvas behind the app and the video itself.
2. **Inversion is the accent.** At most one control per screen is filled white with black text: the thing to do next (Start video call, Join) or, in the room, the way out (Leave). Everything else is an outline or plain text.
3. **State is shape, weight and motion**, never colour. On is bright with a plain icon; off is dim with a struck icon. Live is a solid square; waiting is a blinking one. Each has a word for screen readers.
4. **One typeface, monospaced.** Geist Mono everywhere, at a few fixed roles. Labels are small uppercase with wide tracking. No second face, no italics. Two weights, 400 and 500: the font files carry no others, so a bolder one would be faked by the browser.
5. **Lines, not boxes.** Structure comes from 1 px hairlines and space. Corners are square: the radius is 0 everywhere. No shadows, no gradients except the canvas and the scrim under labels on video.
6. **Corner ticks are the signature.** Video tiles and dialogs carry small bracket ticks in two opposite corners, like a viewfinder. The logo's zigzag stroke is the only other ornament, and it may draw itself once: when the home screen opens, and each time you hover it in the room.
7. **Faces are the hero.** There is no top bar. Video fills the space. Names and safety codes sit on the video over a scrim. Your own video carries only your name, and you see it mirrored, as in a mirror; everyone else sees you the right way round. Every control lives in the one bar, at the bottom: the logo, the chat ID with its copy link, then microphone, camera, share screen, video quality, chat and leave.
8. **The safety code is always in sight** once two people are connected: labelled, in groups of four, never hidden behind a tap.
9. **Words only where they earn it.** A control that an icon says clearly is an icon with an `aria-label` and a tooltip. The tooltip is ours, not the browser's: the control's name in the label style on a black panel with a hairline, centred above the control, there the moment the pointer or the keyboard focus arrives (`data-tip`). A tooltip that would be cut off by the edge of the screen lines up with its control's edge instead: the logo, the name tag, Leave and Send. A decision (Start video call, Join) keeps its word. No headings that repeat what the screen already shows, no helper paragraphs. The one exception is the panel under the home screen: it is there for people who scroll and for search engines, and it stays below the first screen.
10. **Icons are outline, stroke 1.5, square caps and joins**, drawn on a 24 grid, in `currentColor`. They come from `client/components/Icon.tsx`; add there, never inline.
11. **Motion is quick and physical.** 120 ms for hover and press, 200 ms for things entering, ease-out, opacity and transform only. Hover inverts, except the logo, which draws itself again. Things that arrive slide a few pixels into place. Video tiles are the one exception: when people come and go they glide to their new place and size over 600 ms. Respect `prefers-reduced-motion`.
12. **Mobile first.** Every screen works at 360 px wide with one thumb. The bottom bar is one line. Below 720 px wide it drops the chat ID and keeps its copy link. Up to 480 px wide it also tightens its gaps and gives its one message ("Share the link.", or who just joined) a line of its own above the controls. Tap targets are at least 44 px. Bars respect the safe area.
13. **Focus is always visible:** a 1 px white outline, 2 px off the element.
14. **Text never sits on the canvas.** The canvas runs from near-black to pale ice, so nothing stays readable on it. Every word and control sits on a dark panel (`--panel`) or on video. Panels let a little colour through; they are never blurred.
15. **The canvas moves gently and costs little.** One heat field flows through the six canvas colours in order, dark pools first, each colour holding a little before it gives way to the next, with a fine, light grain on top. The grain adds texture and never washes the colours out. It is painted small and stretched, a few dozen times a second, and stands still for people who ask for reduced motion.

## Flow

```
/            [ Start video call ]  [ Join video call ]
             below the first screen: how it works in three steps, and five questions
/new         makes a room ID ──► lobby (a program gets the link instead)
Start  ──►   makes a room ID ──► room, camera and mic on
Join   ──►   type the ID or paste the link ──► lobby
/room/<id>   opened from a link ──► lobby
lobby        your video (switch camera on phones) · mic level · mic, camera · quality · hide my IP address · [ Join ]
room         tiles · on your tile: your name · switch camera on phones
             bottom bar: logo (about) · chat ID · copy link ······ mic · camera · share screen · quality · chat · leave
```

- **Nothing to fill in before you start.** Nobody is asked for a name: everyone gets a random four character one.
- **Your name is edited in place.** It sits on your own tile with a pencil; a click turns it into a field right there. The name tag is as wide as the name plus its pencil, and the field as wide as what is typed, in the same type as the name it replaces, up to the width of the tile. When the tile is too narrow the name gives way and slides; the pencil never shrinks. A name is at most 24 characters of letters, digits, spaces and `. ' - _`; anything else typed or received is dropped (`shared/personName.ts`).
- **A name that does not fit slides.** On any tile, a name wider than its room glides to its end and back instead of being cut off (`SlidingText`). The safety code keeps its place beside the name and never shrinks.
- **Phones are offered vmux on the home screen**, on the home page only, never on a link to a call. A second panel right under the first, just like it, part of the page rather than over it: an Install button where the browser has an install sheet, the Share then Add to Home Screen steps on iPhone. Nothing closes it; it goes once vmux is installed, and never shows on a computer.
- **Whoever starts goes straight in**, camera and mic on. Whoever joins sees themselves in the lobby first.
- **Chat and video quality are one tap away**, and chat shows how many lines are waiting.
- **A crowd sends low video.** While four or more people are in the room everyone's camera goes at 360p. The quality choices dim, Low is marked and a line says why; your own choice comes back when the room is smaller again.
- **A shared screen gets a tile of its own, next to its owner's camera.** One button in the bottom bar, dim until you share; the browser asks which screen, window or tab. The tile is named after its owner, "Ana (screen)", shows the screen whole, never cropped, and stays until you stop, from the button or from the browser's own bar. You see your own screen tile too. The button is absent where the browser cannot capture a screen (phones).
- **Your tile switches camera on phones.** A switch-camera button sits at the top right of your own tile, in the lobby and in the room, only where the camera says which way it faces and there is another one, so laptops never show it. Tapping it swaps front and back without dropping the call; your preview is mirrored for the front camera only.
- **A tile says when its camera is off**, yours and everybody else's: a struck camera and the words, in place of a black picture.
- **A tile says when its person cannot be reached**: "Can't reach Ana" in place of a frozen picture, when the connection to them fails. The tile stays until they leave or the connection comes back, and their screen tile goes.
- **Hiding your IP address is a switch**, in the lobby and under the video quality in the room. It only shows when there is a relay to hide behind. If you chose it and there is no relay, nobody connects: a note says so, in the lobby and on the tiles, with the switch to turn it off.

## Layout

- **Text screens** (home, lobby, notices) are one panel, at most `--measure` wide, centred on the canvas, with the text left aligned like a terminal.
- **The home screen scrolls.** Its first screen is the one panel, unchanged, with the offer to install right under it on phones that can. A second panel of the same width sits below it, out of sight until you scroll: "How it works" as numbered steps, then the questions, each a line in the brighter ink with its answer dim below.
- **The room** is full bleed. Alone, you fill it. With two people, the other person fills it and you sit in the bottom right corner. A shared screen counts as one more tile. From three tiles on, one of them can take the stage: it gets three quarters of a wide screen with the rest stacked beside it, or the top of a tall screen with the rest two across below it. A screen takes the stage when it is shared, the newest one if there are several; clicking any tile puts that one there instead, and clicking it again goes back to equal tiles. With nothing on the stage, everybody gets an equal tile: two across on a tall screen, up to three across on a wide one, a short last row centred.
- **Tiles are placed, not flowed.** `client/components/tilePlaces.ts` decides each tile's place; the stylesheet only moves it there.
- **Spacing** follows the 4 px scale. No gap inside a group is larger than the padding around it.

## Tokens

| Group | Token | Value | Use |
|---|---|---|---|
| Canvas | `--canvas-base` | `#262521` | dark pools, and the page before the canvas paints |
| | `--canvas-olive` `--canvas-coral` `--canvas-lavender` `--canvas-ice` `--canvas-aqua` | `#6a782e` `#f8715f` `#989cfb` `#cff6fc` `#67cfd6` | the canvas, in this order from dark to light. Never used in the interface |
| | `--grain` / `--grain-strength` | noise image / `16%` | fine grain over the canvas, lightening and darkening evenly |
| Surface | `--panel` | `rgb(16 16 14 / 80%)` | bars, cards and side panels over the canvas |
| | `--bg` | `#000000` | ink on the inverted fill |
| | `--bg-raised` | `#171714` | dialogs, empty video tiles |
| | `--bg-hover` | `rgb(255 255 255 / 9%)` | open and quiet buttons |
| Line | `--line` | `rgb(255 255 255 / 14%)` | hairlines |
| | `--line-strong` | `rgb(255 255 255 / 40%)` | control outlines |
| Ink | `--fg` | `#f4f4f4` | text, icons, the inverted fill |
| | `--fg-dim` | `#bcbcbc` | supporting text, off states |
| | `--fg-faint` | `#a8a8a8` | labels, placeholders |
| Scrim | `--scrim` | `linear-gradient(transparent, rgb(0 0 0 / 85%))` | under labels on video |
| | `--veil` | `rgb(0 0 0 / 72%)` | behind dialogs, under notes on video |
| Space | `--space-1` … `--space-8` | `4 8 12 16 24 32 48 64 px` | all padding and gaps |
| Measure | `--measure` | `34rem` | text column width |
| Size | `--control` / `--bar` / `--tick` | `44px` / `56px` / `10px` | tap targets, tall buttons, corner ticks |
| | `--corner-width` / `--corner-height` | `160–280px` / 3:4 of it, 4:3 on tall screens | your own video when it sits in the corner |
| | `--input-text` | `16px` | text in fields, so phones do not zoom in on focus |
| Motion | `--fast` / `--base` / `--slow` / `--draw` | `120ms` / `200ms` / `600ms` / `1200ms` | hover, enter, tiles gliding and the logo redrawn on hover, the logo drawing itself on the home screen |
| | `--ease` | `cubic-bezier(0.2, 0.8, 0.2, 1)` | everything |

### Type roles

| Role | Size / line height | Weight | Use |
|---|---|---|---|
| `display` | 28–40 / 1.1, fluid | 500 | the landing headline only |
| `title` | 18 / 24 | 500 | names, screen titles |
| `body` | 14 / 22 | 400 | everything you read |
| `label` | 11 / 16, uppercase, +12% tracking | 500 | field labels, section rules, button words |
| `value` | 14 / 20, tabular, +6% tracking | 500 | safety codes, links, room names |

## Copy

- Short and human. Say it the way you would across a table: "Share the link.", "Room's full.".
- Name what a person sees ("Chat ID", "Safety code"), not the technology.
- Buttons say the action in as few words as they can: "Join", "Start video call".
- Sentence case in sentences; labels are uppercase by style, not by typing. No em dashes. A real ellipsis (…).
- Honest about limits. Never claim more privacy than vmux gives.

## Before you ship a screen

- [ ] No colour anywhere in the interface. Every value is a token.
- [ ] No text or control directly on the canvas.
- [ ] At most one inverted control.
- [ ] Every icon-only control has an `aria-label` and a tooltip (`data-tip`).
- [ ] No text that repeats what the screen already shows.
- [ ] Looks right at 360 px and at 1280 px. Screenshot both.
- [ ] Keyboard only: every control reachable, focus outline visible.
- [ ] State is readable without colour: shape, weight or a word.

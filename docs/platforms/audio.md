# Audio, browsers and devices

What the DJ Studio and the practice players need, and what has really been tested. Written on 2 January 2027.

## Browsers

| | Web Audio and AudioWorklet | Recording | State |
|---|---|---|---|
| Chromium on Windows and Linux (Chrome, Edge) | Yes | WebM, Opus | **Tested** automatically: timing, sync, loops, EQ, filter, crossfader, clipping, recording, analysis |
| Firefox | Yes, by its documentation | WebM or Ogg, Opus | Not tested |
| Safari on Mac | Yes, by its documentation | MP4, AAC | Not tested |
| Safari on iPhone and iPad | Yes, by its documentation | MP4, AAC | Not tested. Two decks at most is sensible |
| Chrome on Android | Yes | WebM, Opus | Not tested on a phone |
| Same Set for Windows, macOS, Linux, Android, iOS | Uses the system's own browser engine | Depends on the system | Not tested. On Linux, recording may be missing |

"By its documentation" means the browser's makers say so. We have not heard it.

## Limits everywhere

| Topic | What to expect |
|---|---|
| Starting sound | Browsers block sound until you press something. That is why there is **Open the studio** |
| Delay | The studio asks for the lowest delay. Bluetooth headphones add a delay no app can remove |
| Background tabs | Browsers slow hidden tabs. Keep the studio in front while you mix |
| Phones | A locked screen or a call can stop the sound |
| Headphone cue | One stereo output: cue on the left, mix on the right. Choosing a second output is not supported |
| Controllers and MIDI | Not supported. No controller has been tested, so none is listed |
| Changing tempo | Pitch moves too, like a record. There is no key lock |
| Files | WAV, MP3, FLAC, OGG and M4A, as far as the browser can decode them. Long files need memory: about 20 MB a minute for each deck |
| Streaming services | Spotify and Apple Music cannot be loaded. Their rules forbid mixing |

## Estimates

Tempo and key for your own files are worked out on your device and marked as estimates. On our test tracks, tempo was within 0.3 BPM. Music without steady drums gives worse results, and key is often a related key. You can correct both.

## Accessibility

- Every control works with the keyboard, and each deck has shortcuts
- Levels, phase and position are also given as text
- Reduced motion is respected
- Automated checks (axe, WCAG 2.1 A and AA) pass on the new pages. No one has tried them with a screen reader yet

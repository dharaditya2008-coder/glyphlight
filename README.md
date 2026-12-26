# ASCII Video

Play any video as live ASCII art in your browser. Character and background colours come from the video, and the picture adapts to your screen.

## Features

- Loads your own video by button or drag and drop
- Takes each character's colour from the matching part of the video
- Shifts the background with the frame's average colour
- Fills any screen size or orientation, or shows the whole video
- Draws the characters on the GPU with WebGL
- Makes ripples when you move the mouse or tap
- Keeps your video on your device (nothing is uploaded)

## Getting started

No installation or build step is needed.

1. Download the project and keep these files in one folder:
   - `index.html`
   - `styles.css`
   - `ascii-video.js`
2. Open `index.html` in a modern browser.
3. Click **Choose video**, or drop a video onto the page.

MP4 (H.264) and WebM files are the safest choices. Other formats depend on the browser.

## Controls

| Control | What it does |
| --- | --- |
| Choose video | Loads a video file |
| Pause / Play | Pauses or resumes playback |
| Show whole video / Fill screen | Switches between showing everything and cropping to fill |
| Sound on / Sound off | Turns audio on or off (videos start muted) |
| Move or tap | Creates ripples and brings back hidden controls |

## Customising

All settings are in `ascii-video.js`.

| To change | Edit |
| --- | --- |
| Characters used, darkest to brightest | `RAMP` |
| Character size | `cw` and `ch` in `resize()` |
| Background brightness | `0.28` in `sampleColour()` |
| Character brightness | `c * 1.3 + .06` in the fragment shader |

## How it works

1. A character set is drawn once into a texture.
2. Each video frame is sent to the GPU.
3. A fragment shader splits the screen into cells, reads the video colour in each cell and picks a character by brightness.
4. A tiny 8 × 8 copy of the frame is sampled four times a second to set the background colour.

## Requirements

A browser with JavaScript and WebGL enabled.

# Render Receipt

Check a batch of video exports against one delivery brief before sending it to a client. The report shows the expected value, what ffprobe found and which export setting to review. Shared problems are counted across the batch. Use it for a desk review, a printable handoff or a CI gate.

**[Open the interactive demo](https://manibharathink.github.io/render-receipt/)** · [Example brief](examples/reel25.json) · [Sample result](examples/expected.txt) · [தமிழ்](#tamil)

There are two ways to run the same checks. The browser reads local JSON files. The command line can inspect local videos directly. Both run without an account, a media upload or an API key.

## Try it in a browser

1. Open the demo, or extract the project ZIP and open `index.html` with all neighboring files in place. Start with the three synthetic examples.
2. Pick a brief. Expand a file to see its failed and passed checks. **Only issues** filters the view. Printed and JSON receipts always include the full batch.
3. For a real delivery, install [FFmpeg](https://ffmpeg.org/download.html) with ffprobe. Run the following in PowerShell or a terminal from your export folder. Pick a fresh output name. Repeat for each render.

```powershell
ffprobe -v error -show_streams -show_format -of json -o "clip.json" "clip.mp4"
```

4. Drop these JSON files together on the page. Each selection replaces the previous batch. The browser accepts up to 50 files, 2 MiB per file and 20 MiB total. Use **Hide filenames** for numbered results, then **Print / PDF** or **Save report JSON**.
5. To customize the brief, save a spec, edit it in a text editor, then choose **Load spec**. Loading another brief rechecks the current files.

## Command line

Use Node.js 22 or 24. No npm installation. Direct media checks require `ffprobe` on PATH. The sample JSON flow needs Node alone. Open a terminal inside the extracted folder.

```powershell
node cli.js --from-json --spec examples/reel25.json examples/teaser.json examples/intro.json examples/slate.json
```

This exercise deliberately exits with **1**. The teaser has the wrong dimensions, frame rate, channel count and sample rate. The intro passes. The slate lacks an audio stream. Compare the full [expected console output](examples/expected.txt).

```powershell
node cli.js --preset reel25 --html review.html --json review.json "Reel 01.mp4" "தமிழ்.mp4"
node cli.js --spec examples/reel25.json --anonymous --json - "edit.mov"
node cli.js --help
```

The first command writes a script-free HTML report and a JSON report. Choose new output names each time. `--json -` sends only the report JSON to stdout, with setup errors on stderr. Use `--` before filenames beginning with a dash. Pass the files explicitly. For a whole folder in PowerShell use the following.

```powershell
$clips = @(Get-ChildItem -LiteralPath .\exports -File -Filter *.mp4 | ForEach-Object { $_.FullName })
node cli.js --preset reel25 --anonymous --html batch.html -- @clips
$LASTEXITCODE
```

| Exit | Meaning | Next action |
| --- | --- | --- |
| 0 | Every requested metadata check passed | Proceed to visual and listening review |
| 1 | At least one known mismatch | Check the listed settings and re-export |
| 2 | Incomplete result, unreadable file, invalid arguments or output error | Fix the input or environment and run again |

Exit 2 takes precedence. A file with unknowns and known mismatches counts once as incomplete. Open its row to see both. A failed probe does not suppress other files. For CI, use `node cli.js --preset wide24 --anonymous --json - "export.mp4"` and preserve the process exit status.

## What the brief means

These are editable examples, independent of any platform policy. Each requires **one non-cover video stream**, square pixels, H.264, `yuv420p` and no nonzero rotation. Dimensions are the reported raster before applying a rotation flag. The first three expect one AAC stream with two channels at 48000 Hz.

| Preset | Width × height | Exact average fps | Extra constraint |
| --- | --- | --- | --- |
| `reel25` | 1080 × 1920 | 25 | At most 60 seconds |
| `wide24` | 1920 × 1080 | 24000/1001 | No duration cap |
| `uhd30` | 3840 × 2160 | 30000/1001 | No duration cap |
| `silent` | 1080 × 1080 | 25 | No audio stream, at most 15 seconds |

```json
{
  "width": 1920,
  "height": 1080,
  "fps": "24000/1001",
  "video": "h264",
  "pixels": "yuv420p",
  "audio": { "codec": "aac", "channels": 2, "hz": 48000 },
  "maxSeconds": 30,
  "maxMiB": 45
}
```

Use exact integer or fractional fps strings, lowercase ffprobe codec and pixel names, and integer dimensions. `audio` can be `false` to require zero audio streams, even if a track sounds silent. Omit either cap to skip that check. Caps use the reported container duration and byte size, inclusively. One MiB is 1,048,576 bytes. Unknown keys are rejected to catch mistakes.

## Scope and privacy

- Compare full, current [ffprobe JSON](https://ffmpeg.org/ffprobe.html) with `streams` and `format`. Avoid stream filters. Missing requested metadata, including an unknown pixel aspect ratio or average rate, blocks a pass. A missing rotation flag is treated as zero. No attempt is made to authenticate a supplied JSON file.
- The average frame rate uses exact fractions. 24 differs from 24000/1001. It cannot establish constant cadence, frame accuracy, sync, loudness, channel layout, visual quality, HDR correctness, true bit depth, corruption-free decoding or encoder settings. Inspect the actual delivery separately.
- Direct probing permits local files in common MOV/MP4, Matroska/WebM, AVI and MPEG-TS demuxers with a 30-second timeout and 2 MiB output limit per file. A failed or unsupported probe is incomplete. Use trusted local exports and an updated FFmpeg installation. The CLI invokes ffprobe without a shell and limits protocols to `file`. It does not sandbox media parsers.
- Raw probes can include original paths and tags. Keep them private. Reports omit raw tags and directories. Basenames appear by default. Numbering removes those names, but technical details remain. Match numbered entries to input order. In JSON mode labels come from the selected JSON filenames.
- The page works offline after extraction. It has no analytics, file upload or persistent browser storage. A hosted page still requires an initial website request. Saved reports and browser downloads remain on your computer.

<a id="tamil"></a>
## தமிழ் வழிகாட்டி

1. ZIP கோப்பைப் பிரித்து `index.html` திறக்கவும். மாதிரி வீடியோக்களின் மூன்று அறிக்கைகள் தெரியும்.
2. வாடிக்கையாளர் கேட்ட அளவைத் தேர்வு செய்யவும். உதாரணமாக 1080 × 1920, 25 fps வேண்டுமென்றால் **Vertical · 25 fps** பயன்படுத்தலாம்.
3. மேலே உள்ள `ffprobe` கட்டளையில் உங்கள் வீடியோவின் பெயரைக் கொடுத்து JSON உருவாக்கவும். **Choose JSON files** மூலம் அந்தக் கோப்புகளைத் தேர்வு செய்யவும்.
4. **Fix** என்றால் அந்த வரியைத் திறந்து எந்த அமைப்பை மாற்ற வேண்டும் என்று பார்க்கவும். **Incomplete** என்றால் தேவையான தகவல் கிடைக்கவில்லை. கோப்பை மீண்டும் சரிபார்க்கவும்.
5. **Hide filenames** தேர்வு செய்து **Print / PDF** மூலம் அறிக்கையைச் சேமிக்கலாம். **Pass** வந்தாலும் படத்தையும் ஒலியையும் நேரில் சரிபார்த்த பிறகே அனுப்பவும்.

## Development

`node --test tests/*.test.js` runs unit and integration checks in a shell with glob expansion. For PowerShell use `node --test tests/engine.test.js tests/workflow.test.js`. The suite creates tiny synthetic videos with FFmpeg. See [Contributing](CONTRIBUTING.md) for prerequisites and optional browser checks.

[MIT license](LICENSE) covers this project's code and original examples. FFmpeg and Node.js are separate tools with their own licenses.

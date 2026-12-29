# Contributing

Reproduce problems with a solid-color export and a silent track. Keep original client names, footage, local paths, tags, credentials and raw customer probes out of issues and commits.

- Use Node 22 or 24 and an FFmpeg build with ffprobe, lavfi, libx264, AAC and the `-display_rotation` input option. The initial suite ran on Linux with Node 24 and FFmpeg 7.1.
- Run `node --test tests/engine.test.js tests/workflow.test.js`. The workflow suite generates disposable video in a new temporary directory. No paid services or third-party media are needed.
- For browser tests, use Python 3 with Playwright and Chromium installed. Run `python tests/browser.py`. Set `CHROMIUM_BIN` to an existing Chromium executable if needed. An optional first argument supplies a URL for a deployment you control.
- Put comparisons in `engine.js` so the CLI and static site agree. Keep untrusted text escaped, test valid, invalid and unknown cases, and keep tool output useful without color. Do not add tracking or a file transfer service.
- The sample JSON files came from one-second synthetic H.264 exports with silent AAC or no audio. Only basenames remain. To update samples after editing the JSON fixtures, run `node tests/samples.js` and review the output. Keep the deliberate failures in `examples/expected.txt`.
- Check the CLI receipt and the page on a small screen. Test keyboard navigation, printing and private filenames. Update English and Tamil guidance if the workflow changes.

Contributions are under the project's MIT license.

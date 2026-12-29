/* Shared comparison engine. Runs unchanged in the browser and Node. */
'use strict';
const Receipt = (() => {
  const VERSION = '1.0.0';
  const LIMIT = 2 * 1024 * 1024;
  const base = { width: 1080, height: 1920, fps: '25', video: 'h264', pixels: 'yuv420p',
    audio: { codec: 'aac', channels: 2, hz: 48000 } };
  const presets = {
    reel25: { ...base, maxSeconds: 60 },
    wide24: { ...base, width: 1920, height: 1080, fps: '24000/1001' },
    uhd30: { ...base, width: 3840, height: 2160, fps: '30000/1001' },
    silent: { ...base, width: 1080, height: 1080, audio: false, maxSeconds: 15 }
  };

  function demand(ok, message) {
    if (!ok) throw new Error(message);
  }
  const object = value => value !== null && typeof value === 'object' && !Array.isArray(value);
  const int = (n, max) => Number.isInteger(n) && n > 0 && n <= max;
  const word = v => typeof v === 'string' && /^[a-z0-9_]{1,40}$/.test(v);
  const decimal = v => (typeof v === 'number' || (typeof v === 'string' &&
    /^\d{1,16}(\.\d{1,12})?$/.test(v))) && Number.isFinite(+v) && +v > 0 ? +v : null;

  // Normalize exact ratios so 50/2 equals 25, while 23.976 never silently means 24.
  function rate(v) {
    if (typeof v !== 'string' || !/^[1-9]\d{0,9}(\/[1-9]\d{0,9})?$/.test(v)) return null;
    const [a, b = 1] = v.split('/').map(Number);
    let x = a, y = b;
    while (y) [x, y] = [y, x % y];
    return b === x ? String(a / x) : (a / x) + '/' + (b / x);
  }
  function validate(s) {
    const allowed = ['width','height','fps','video','pixels','audio','maxSeconds','maxMiB'];
    demand(object(s) && Object.keys(s).every(k => allowed.includes(k)),
      'Use a spec object with only width, height, fps, video, pixels, audio, maxSeconds and maxMiB.');
    demand(int(s.width, 65536) && int(s.height, 65536), 'Width and height must be integers from 1 to 65536.');
    demand(rate(s.fps), 'Use an exact fps string such as "25" or "24000/1001".');
    demand(word(s.video) && word(s.pixels), 'Supply lowercase ffprobe names for video and pixels.');
    const a = s.audio;
    demand(a === false || (object(a) && Object.keys(a).length === 3 && word(a.codec)
      && int(a.channels, 64) && int(a.hz, 768000)), 'Use audio false or a codec, channels and hz object.');
    for (const k of ['maxSeconds','maxMiB']) {
      if (Object.hasOwn(s, k)) demand(typeof s[k] === 'number' && decimal(s[k]) && s[k] <= 1e9,
        k + ' must be a positive number up to 1000000000, or omitted.');
    }
    return { ...s, fps: rate(s.fps), audio: a && { ...a } };
  }

  function parse(text) {
    try { return JSON.parse(text.replace(/^\uFEFF/, '')); }
    catch { throw new Error('Invalid JSON. Save the complete ffprobe output as UTF-8 JSON.'); }
  }
  function nameOnly(label) {
    return String(label).split(/[\\/]/).pop()
      .replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, 220) || 'Untitled';
  }

  function rotation(v) {
    const values = [];
    if (v.side_data_list !== undefined && !Array.isArray(v.side_data_list)) return null;
    for (const d of v.side_data_list || []) {
      if (!object(d)) return null;
      if ('rotation' in d || d.side_data_type === 'Display Matrix') values.push(d.rotation);
    }
    if (v.tags && Object.hasOwn(v.tags, 'rotate')) values.push(v.tags.rotate);
    if (values.some(x => !['number','string'].includes(typeof x) ||
      !/^[+-]?\d{1,5}(\.\d+)?$/.test(String(x)))) return null;
    const angles = [...new Set(values.map(n => ((+n % 360) + 360) % 360))];
    if (angles.length > 1) return null;
    return angles[0] || 0;
  }

  function inspect(label, probe, brief) {
    const s = validate(brief);
    demand(object(probe) && Array.isArray(probe.streams) && object(probe.format),
      'Expected streams and format. Run ffprobe with -show_streams -show_format -of json.');
    demand(probe.streams.length <= 512 && probe.streams.every(x =>
      object(x) && ['video','audio','subtitle','data','attachment','unknown'].includes(x.codec_type)),
      'Malformed or oversized stream list. Use an unfiltered probe of a single file.');
    const count = probe.format.nb_streams;
    demand(count === undefined || count === probe.streams.length,
      'Incomplete stream list. Repeat without -select_streams.');
    const videos = probe.streams.filter(x => x.codec_type === 'video' && x.disposition?.attached_pic !== 1);
    const tracks = probe.streams.filter(x => x.codec_type === 'audio');
    const checks = [];
    function check(field, expected, actual, fix, within = false) {
      const state = actual === null ? 'unknown' : (within || actual === expected) ? 'pass' : 'fix';
      checks.push({ field, expected: String(expected), actual: actual === null ? 'Unavailable' : String(actual),
        state, advice: state === 'pass' ? '' : state === 'unknown'
          ? 'Re-probe the original export. Verify this value in the editor if still missing.' : fix });
    }
    check('Video streams', 1, videos.length, 'Deliver one video stream. Remove extra angles or export the intended sequence.');
    if (videos.length === 1) {
      const v = videos[0];
      const size = int(v.width, 1000000) && int(v.height, 1000000) ? v.width + ' × ' + v.height : null;
      check('Frame size', s.width + ' × ' + s.height, size, 'Set the export dimensions and check crop and framing.');
      const angle = rotation(v);
      check('Rotation', '0°', angle === null ? null : angle + '°', 'Bake the intended orientation into the image and clear the rotation flag.');
      const sar = typeof v.sample_aspect_ratio === 'string' ? rate(v.sample_aspect_ratio.replace(':','/')) : null;
      check('Pixel aspect', '1:1', sar && (sar === '1' ? '1:1' : sar.replace('/',':')),
        'Choose square pixels and review proportions.');
      check('Average fps', s.fps, rate(v.avg_frame_rate), 'Set the exact export frame rate. Review cadence before retiming.');
      check('Video codec', s.video, word(v.codec_name) ? v.codec_name : null, 'Select the requested video encoder.');
      check('Pixel format', s.pixels, word(v.pix_fmt) ? v.pix_fmt : null, 'Check bit depth and chroma settings against the brief.');
    }
    check('Audio streams', s.audio ? 1 : 0, tracks.length, s.audio
      ? 'Export one audio stream containing the intended mix.' : 'Turn off audio export. A silent track still counts.');
    if (s.audio && tracks.length === 1) {
      const a = tracks[0];
      check('Audio codec', s.audio.codec, word(a.codec_name) ? a.codec_name : null, 'Select the requested audio encoder.');
      check('Channels', s.audio.channels, int(a.channels, 1024) ? a.channels : null, 'Review output routing and the channel count.');
      const hz = decimal(a.sample_rate);
      check('Sample rate', s.audio.hz + ' Hz', int(hz, 1e8) ? hz + ' Hz' : null, 'Match the audio export sample rate.');
    }
    const duration = decimal(probe.format.duration);
    const size = decimal(probe.format.size);
    if (s.maxSeconds) check('Duration', '≤ ' + s.maxSeconds + ' s',
      duration && duration + ' s', 'Check the export range and end handles.', duration <= s.maxSeconds);
    if (s.maxMiB) check('File size', '≤ ' + s.maxMiB + ' MiB',
      Number.isSafeInteger(size) ? size + ' bytes' : null,
      'Check duration and the bitrate budget before another export.', size <= s.maxMiB * 1048576);
    const state = checks.some(c => c.state === 'unknown') ? 'unknown' :
      checks.some(c => c.state === 'fix') ? 'fix' : 'pass';
    return { name: nameOnly(label), state, checks };
  }

  function failure(label, error) {
    return { name: nameOnly(label), state: 'error', error, checks: [] };
  }
  function batch(spec, entries, anonymous = false) {
    demand(entries.length > 0, 'Add at least one file.');
    const files = entries.map((e, i) => ({ ...e, name: anonymous ?
      'Render ' + String(i + 1).padStart(2, '0') : e.name }));
    const issues = new Map();
    const totals = { pass: 0, fix: 0, unknown: 0, error: 0 };
    for (const f of files) {
      totals[f.state]++;
      for (const c of f.checks) if (c.state !== 'pass') issues.set(c.field, (issues.get(c.field) || 0) + 1);
    }
    const hotspots = Array.from(issues, ([field, count]) => ({field, count})).sort((a,b) => b.count - a.count);
    const exit = totals.unknown || totals.error ? 2 : totals.fix ? 1 : 0;
    return { version: VERSION, spec: validate(spec), totals, hotspots, exit, files };
  }
  return { VERSION, LIMIT, presets, validate, parse, nameOnly, rate, inspect, failure, batch };
})();
if (typeof module !== 'undefined') module.exports = Receipt;

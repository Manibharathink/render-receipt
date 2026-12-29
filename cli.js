#!/usr/bin/env node
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const R = require('./engine.js');
const report = require('./report.js');

const help = `Render Receipt  •  VERSION
Usage: node cli.js [options] FILE [FILE ...]
  --preset NAME   reel25 (default), wide24, uhd30 or silent
  --spec PATH     Use a custom UTF-8 JSON brief instead of a preset
  --from-json     Read complete ffprobe JSON files instead of media
  --json PATH     Save a machine-readable report (- for stdout)
  --html PATH     Save a printable offline report
  --anonymous     Replace file names with numbered labels in all reports
  --              Treat the remaining arguments as file paths
  --help          Show this message
Exit: 0 all pass, 1 known mismatch, 2 incomplete check or input error.
Media mode requires ffprobe on PATH. Output files must be new.`.replace('VERSION', R.VERSION);

function options(argv) {
  const result = { files: [] };
  for (let i=0; i<argv.length; i++) {
    const arg = argv[i];
    if (arg === '--') { result.files.push(...argv.slice(i+1)); break; }
    if (!arg.startsWith('-')) { result.files.push(arg); continue; }
    const key = arg.slice(2);
    if (!['--preset','--spec','--json','--html','--anonymous','--from-json'].includes(arg))
      throw Error('Unknown flag. Check --help or use -- before filenames starting with a dash.');
    if (Object.hasOwn(result,key)) throw Error('Pass '+arg+' once.');
    if (key === 'anonymous' || key === 'from-json') result[key] = true;
    else {
      const v = argv[++i];
      if (!v || v.startsWith('--') || (v === '-' && key !== 'json')) throw Error('Provide a value for '+arg+'.');
      result[key] = v;
    }
  }
  if (result.preset && result.spec) throw Error('Choose either --preset or --spec.');
  if (!result.files.length) throw Error('Supply one or more input files. See --help.');
  const outputs = [result.html, result.json].filter(p => p && p !== '-').map(p=>path.resolve(p));
  if (new Set(outputs).size !== outputs.length || outputs.some(p=>fs.existsSync(p)))
    throw Error('Choose distinct, new output filenames. Existing files are protected.');
  return result;
}
function local(file) {
  if (/^(?:[a-z][a-z0-9+.-]*:\/\/|[\\/]{2})/i.test(file)) throw Error('Use local files only.');
  let stat;
  try { stat = fs.statSync(file); } catch { throw Error('Cannot access file. Check its location and permissions.'); }
  if (!stat.isFile() || !stat.size) throw Error('Choose a nonempty regular file.');
  return stat;
}
function readJSON(file) {
  if (local(file).size > R.LIMIT) throw Error('JSON exceeds 2 MiB. Omit packet and frame dumps.');
  let text;
  try { text = fs.readFileSync(file,'utf8'); } catch { throw Error('Unable to read JSON file.'); }
  return R.parse(text);
}
function probe(file) {
  local(file);
  const run = spawnSync('ffprobe', [
    '-v','error','-protocol_whitelist','file','-format_whitelist','mov,matroska,webm,avi,mpegts',
    '-show_streams','-show_format','-of','json','-i',path.resolve(file)
  ], { encoding:'utf8', windowsHide:true, timeout:30000, maxBuffer:R.LIMIT, killSignal:'SIGKILL' });
  if (run.error?.code === 'ENOENT') throw Error('Install ffprobe on PATH or use --from-json.');
  if (run.error?.code === 'ETIMEDOUT') throw Error('Probe timed out after 30 seconds. Check the local export.');
  if (run.error || run.status !== 0 || run.stderr.trim()) throw Error('Probe failed. Check file integrity or try a supported video container.');
  return R.parse(run.stdout);
}
function save(file, content) {
  try { fs.writeFileSync(file, content, {flag:'wx',mode:0o600}); }
  catch { throw Error('Cannot create report. Use a new filename in a writable folder.'); }
}
function main(argv) {
  if (argv.includes('--help') && (argv.indexOf('--') < 0 || argv.indexOf('--help') < argv.indexOf('--'))) {
    console.log(help); return 0;
  }
  const opt = options(argv);
  const preset = opt.preset || 'reel25';
  if (!Object.hasOwn(R.presets, preset)) throw Error('Unknown preset. See --help.');
  const spec = R.validate(opt.spec ? readJSON(opt.spec) : R.presets[preset]);
  const entries = opt.files.map(file => {
    try { return R.inspect(file, opt['from-json'] ? readJSON(file) : probe(file), spec); }
    catch (e) { return R.failure(file, e.message); }
  });
  const data = R.batch(spec, entries, opt.anonymous);
  if (opt.html) save(opt.html, report.documentHTML(data, fs.readFileSync(path.join(__dirname,'receipt.css'),'utf8')));
  if (opt.json && opt.json !== '-') save(opt.json, JSON.stringify(data,null,2)+'\n');
  console.log(opt.json === '-' ? JSON.stringify(data) : report.text(data));
  return data.exit;
}
try { process.exitCode = main(process.argv.slice(2)); }
catch (e) { console.error('Render Receipt · '+e.message); process.exitCode = 2; }

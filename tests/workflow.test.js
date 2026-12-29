'use strict';
const {test,after} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const {spawnSync}=require('node:child_process');
const tmp=fs.mkdtempSync(path.join(require('node:os').tmpdir(),'receipt space '));
after(()=>fs.rmSync(tmp,{recursive:true,force:true}));
const root=path.resolve(__dirname,'..');
const example=file=>path.join(root,'examples',file);
function cli(code,...args){
  const p=spawnSync(process.execPath,[path.join(root,'cli.js'),...args],{cwd:tmp,encoding:'utf8'});
  assert.equal(p.status,code,p.stderr+p.stdout);
  return p.stdout+p.stderr;
}
function ff(...args){
  const r=spawnSync('ffmpeg',['-nostdin','-v','error',...args],{cwd:tmp,encoding:'utf8'});
  assert.equal(r.status,0,r.stderr || 'FFmpeg with libx264 and AAC required');
}
function create(name,{size='1080x1920',fps='25',hz=48000,layout='stereo'}={}){
  const audio=hz?['-f','lavfi','-i','anullsrc=r='+hz+':cl='+layout,'-c:a','aac']:[];
  ff('-f','lavfi','-i','color=c=0x234c3d:s='+size+':r='+fps+':d=1',...audio,
    '-t','1','-c:v','libx264','-threads','2','-preset','ultrafast',name);
}
test('fixture batch is repeatable with a loaded spec',()=>{
  const result=cli(1,'--spec',example('reel25.json'),'--from-json',...['teaser','intro','slate'].map(x=>example(x+'.json')));
  assert.equal(result,fs.readFileSync(example('expected.txt'),'utf8').replace(/\r\n/g,'\n'));
});
test('valid Tamil path, outputs and no overwrites',()=>{
  const file='தமிழ் அறிமுகம் & review.mp4';
  create(file);
  const text=cli(0,'--html','result.html','--json','result.json',file);
  assert.ok(text.includes('[PASS] '+file));
  assert.match(fs.readFileSync(path.join(tmp,'result.html'),'utf8'),/தமிழ் அறிமுகம் &amp; review/);
  const label=JSON.parse(fs.readFileSync(path.join(tmp,'result.json'),'utf8')).files[0].name;
  assert.equal(label,file);
  assert.match(cli(2,'--json','result.json',file),/protected/);
  assert.doesNotMatch(cli(0,'--anonymous',file),/தமிழ்/);
});
test('real wrong dimensions, fps and mono 44.1 kHz',()=>{
  create('wrong.mp4',{size:'320x180',fps:'24',hz:44100,layout:'mono'});
  const json=JSON.parse(cli(1,'--json','-','wrong.mp4'));
  assert.deepEqual(json.hotspots.map(x=>x.field),['Frame size','Average fps','Channels','Sample rate']);
});
test('a rotated file has a real display matrix',()=>{
  create('base.mp4');
  ff('-display_rotation','90','-i','base.mp4','-c','copy','rotated.mp4');
  const raw=spawnSync('ffprobe',['-v','error','-show_streams','-of','json','rotated.mp4'],{cwd:tmp,encoding:'utf8'});
  assert.equal(JSON.parse(raw.stdout).streams[0].side_data_list.find(s=>s.side_data_type==='Display Matrix').rotation,90);
  assert.match(cli(1,'rotated.mp4'),/Rotation/);
});
test('exact 24000/1001 and true 24 remain distinct',()=>{
  create('ntsc.mp4',{size:'1920x1080',fps:'24000/1001'});
  create('cinema.mp4',{size:'1920x1080',fps:'24'});
  cli(0,'--preset','wide24','ntsc.mp4');
  assert.match(cli(1,'--preset','wide24','cinema.mp4'),/Average fps/);
});
test('missing audio and a deliberate audio-free delivery',()=>{
  create('mute.mp4',{hz:0,size:'1080x1080'});
  assert.match(cli(1,'mute.mp4'),/Audio streams/);
  cli(0,'--preset','silent','mute.mp4');
});
test('mixed unreadable, nonexistent and readable inputs keep all rows',()=>{
  fs.writeFileSync(path.join(tmp,'broken.mp4'),'not a movie');
  create('ok.mp4');
  const r=JSON.parse(cli(2,'--json','-','broken.mp4','missing.mp4','ok.mp4'));
  assert.equal(r.totals.error,2);
  assert.equal(r.totals.pass,1);
});
test('no network inputs, directories, bad args or malformed specs',()=>{
  assert.match(cli(2,'https://example.invalid/film.mp4'),/local files only/);
  assert.match(cli(2,'.'),/regular file/);
  assert.match(cli(2,'--bogus'),/Unknown flag/);
  assert.match(cli(2,'--spec',example('intro.json'),'file.mov'),/spec object/);
  assert.match(cli(2,'--preset','random','video'),/Unknown preset/);
  fs.writeFileSync(path.join(tmp,'partial.json'),'{');
  assert.match(cli(2,'--from-json','partial.json'),/Invalid JSON/);
});

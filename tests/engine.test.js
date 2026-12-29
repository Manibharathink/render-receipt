'use strict';
const {test} = require('node:test');
const assert = require('node:assert/strict');
const R = require('../engine');
const report = require('../report');
const good = require('../examples/intro.json');
const spec = R.presets.reel25;
function check(edit, override = {}) {
  const doc = structuredClone(good);
  edit(doc.streams[0], doc.streams[1], doc);
  return R.inspect('demo',doc,{...spec,...override});
}
const fields = r => r.checks.filter(x=>x.state !== 'pass').map(x=>x.field);
test('a clean probe matches the vertical brief',()=>{
  assert.equal(R.inspect('a',good,spec).state,'pass');
});
test('normalize exact fractions without approximating NTSC',()=>{
  assert.equal(R.rate('50/2'),'25');
  assert.equal(R.rate('48000/2002'),'24000/1001');
  assert.equal(R.rate('23.976'),null);
  assert.deepEqual(fields(check(v=>v.avg_frame_rate='24/1',{fps:'24000/1001'})),['Average fps']);
});
test('unknown average is incomplete even if r_frame_rate matches',()=>{
  for (const rate of [undefined,'0/0','1/0','N/A',25]) {
    assert.equal(check(v=>v.avg_frame_rate=rate).state,'unknown');
  }
});
test('rotated metadata fails even on a vertical raster',()=>{
  assert.deepEqual(fields(check(v=>v.side_data_list=[{rotation:-90}])),['Rotation']);
  assert.equal(check(v=>v.tags.rotate='360').state,'pass');
  assert.equal(check(v=>v.tags.rotate='abc').state,'unknown');
});
test('cover art excluded, ambiguous video rejected',()=>{
  for (const pic of [0,1]) {
    const value=check((v,a,d)=>{d.streams.push({...v,disposition:{attached_pic:pic}});d.format.nb_streams++});
    assert.equal(value.state,pic?'pass':'fix');
  }
});
test('audio presence and channel count are distinct',()=>{
  assert.deepEqual(fields(check((v,a)=>a.channels=1)),['Channels']);
  assert.deepEqual(fields(check(()=>{},{audio:false})),['Audio streams']);
  assert.equal(check((v,a,d)=>{d.streams.pop();d.format.nb_streams=1},{audio:false}).state,'pass');
  assert.deepEqual(fields(check((v,a,d)=>{d.streams.push(a);d.format.nb_streams++})),['Audio streams']);
});
test('pixel shape, sampling, codec and format all matter',()=>{
  assert.deepEqual(fields(check((v,a)=>{
    v.sample_aspect_ratio='4:3';v.codec_name='hevc';v.pix_fmt='yuv422p';a.codec_name='opus';a.sample_rate='44100';
  })),['Pixel aspect','Video codec','Pixel format','Audio codec','Sample rate']);
});
test('caps are inclusive, use exact bytes and seconds',()=>{
  const limit={maxMiB:1,maxSeconds:10};
  const run=(bytes,duration)=>check((v,a,d)=>{d.format.size=bytes;d.format.duration=duration},limit);
  assert.equal(run('1048576','10.000').state,'pass');
  assert.deepEqual(fields(run(1048577,10.001)),['Duration','File size']);
  assert.equal(run(null,0).state,'unknown');
});
test('no selected stream subset or invalid JSON accepted',()=>{
  for (const d of [null,{}, {streams:[null],format:{}},{...good,streams:[good.streams[0]]}])
    assert.throws(()=>R.inspect('f',d,spec));
  assert.throws(()=>R.parse('{"a":'));
  assert.deepEqual(R.parse('\ufeff{}'),{});
});
test('invalid brief and typos fail closed',()=>{
  for (const patch of [{fps:25},{fps:'0/0'},{maxSeconds:0},{width:'1080'},{height:1.5},{audio:true},
    {audio:{...spec.audio,extra:2}},{maxMB:1},{video:'<script>'},{pixels:null},{maxMiB:'5'}])
    assert.throws(()=>R.validate({...spec,...patch}));
});
test('batch code precedence and grouped actions',()=>{
  const fix=check(v=>v.width=500);
  const unknown=check(v=>v.pix_fmt=null);
  assert.equal(R.batch(spec,[fix]).exit,1);
  assert.equal(R.batch(spec,[fix,unknown]).exit,2);
  assert.deepEqual(R.batch(spec,[fix,fix]).hotspots,[{field:'Frame size',count:2}]);
  assert.throws(()=>R.batch(spec,[]));
});
test('reports omit paths, probe tags and optional names, and escape HTML',()=>{
  const doc=structuredClone(good);
  doc.format.tags.private='DO_NOT_INCLUDE';
  doc.format.filename='privatefile';
  const f=R.inspect('C:\\private\\<img onerror=x> தமிழ்.json',doc,spec);
  const result=R.batch(spec,[f]);
  assert.doesNotMatch(JSON.stringify(result),/private|DO_NOT_INCLUDE/);
  assert.match(report.documentHTML(result,''),/&lt;img onerror=x&gt; தமிழ்/);
  assert.doesNotMatch(report.documentHTML(result,''),/<img/);
  assert.doesNotMatch(JSON.stringify(R.batch(spec,[f],true)),/தமிழ்/);
});

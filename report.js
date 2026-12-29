'use strict';
const Report = (() => {
  const escape = value => String(value).replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'
  })[c]);
  const states = { pass:'Pass', fix:'Fix', unknown:'Incomplete', error:'Unreadable' };
  const svg = '<svg width="36" height="36" viewBox="0 0 36 36" aria-hidden="true"><rect width="36" height="36" rx="10" fill="#bbf978"/><path d="M10 10h16v18l-4-2-4 2-4-2-4 2Z" fill="#152d25"/><path d="M14 18l3 3 5-6" fill="none" stroke="#bbf978" stroke-width="2.5" stroke-linecap="round"/></svg>';
  const caution = 'Stream metadata only. Review picture, edits, captions, cadence and sound separately.';
  function describe(s) {
    const parts = [s.width+' × '+s.height, s.fps+' fps', s.video+' · '+s.pixels,
      s.audio ? s.audio.codec+' · '+s.audio.channels+' ch · '+s.audio.hz+' Hz' : 'No audio stream'];
    if (s.maxSeconds) parts.push('≤ '+s.maxSeconds+' s');
    if (s.maxMiB) parts.push('≤ '+s.maxMiB+' MiB');
    return parts.join('  /  ');
  }
  function metrics(data) {
    const t = data.totals;
    const stat = (count, label, cls) => '<div class="stat '+cls+'"><b>'+count+'</b>'+label+'</div>';
    return '<div class="metrics">'+stat(data.files.length,'Checked','all')+stat(t.pass,'Passed','pass')+
      stat(t.fix,'Need fixes','fix')+stat(t.error+t.unknown,'Incomplete','unknown')+'</div>';
  }
  function row(item, expand = false) {
    const problems = item.checks.filter(c => c.state !== 'pass');
    const preview = item.error || (problems.length ? problems.map(c=>c.field).join(' · ') :
      item.checks.length+' checks passed');
    const values = problems.concat(item.checks.filter(c => c.state === 'pass'));
    const cells = values.map(c => '<tr><th scope="row">'+escape(c.field)+'</th><td data-key="Expected">'+
      escape(c.expected)+'</td><td data-key="Found">'+escape(c.actual)+'</td><td><span class="tag '+
      c.state+'">'+states[c.state]+'</span>'+(c.advice ? '<p>'+escape(c.advice)+'</p>' : '')+'</td></tr>').join('');
    const body = item.error ? '<p class="errorcopy">'+escape(item.error)+'</p>' :
      '<table><thead><tr><th>Check</th><th>Expected</th><th>Found</th><th>Result</th></tr></thead><tbody>'+cells+'</tbody></table>';
    return '<details'+(expand ? ' open':'')+'><summary><span class="tag '+item.state+'">'+
      states[item.state]+'</span><span class="file"><strong><bdi>'+escape(item.name)+'</bdi></strong><small>'+
      escape(preview)+'</small></span><span class="arrow" aria-hidden="true">⌄</span></summary>'+body+'</details>';
  }
  function documentHTML(data, css) {
    return '<!doctype html><html lang="en"><head><meta charset="utf-8">'+
      '<meta http-equiv="Content-Security-Policy" content="default-src &apos;none&apos;; style-src &apos;unsafe-inline&apos;; base-uri &apos;none&apos;">'+
      '<meta name="viewport" content="width=device-width,initial-scale=1"><title>Render Receipt · Delivery report</title>'+
      '<style>'+css+'</style></head><body><main class="printout"><div class="brand">'+svg+' Render Receipt</div>'+
      '<h1>Delivery report</h1><p>'+escape(describe(data.spec))+'</p><p>One video stream · Square pixels · No rotation flag</p>'+
      metrics(data)+'<p>'+caution+'</p>'+data.files.map(f=>row(f,true)).join('')+
      '<footer>Render Receipt '+data.version+' · Exit code '+data.exit+'</footer></main></body></html>';
  }
  function text(data) {
    const lines = ['RENDER RECEIPT  /  '+data.version, describe(data.spec), ''];
    for (const f of data.files) {
      lines.push('['+states[f.state].toUpperCase()+'] '+f.name);
      if (f.error) lines.push('  '+f.error);
      for (const c of f.checks.filter(c=>c.state !== 'pass')) {
        lines.push('  '+c.field+' · expected '+c.expected+' · found '+c.actual, '    '+c.advice);
      }
    }
    if (data.hotspots.length) lines.push('', 'Review by check · '+data.hotspots.map(h=>h.field+' ('+h.count+')').join(', '));
    const t = data.totals;
    lines.push('', t.pass+' passed · '+t.fix+' need fixes · '+(t.unknown+t.error)+' incomplete · exit '+data.exit, caution);
    return lines.join('\n');
  }
  return { escape, describe, metrics, row, documentHTML, text };
})();
if (typeof module !== 'undefined') module.exports = Report;

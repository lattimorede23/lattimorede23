import test from 'node:test';
import assert from 'node:assert/strict';
import { parsePublicCalendar, loopArtwork } from './update.mjs';
import { heroSvg } from './vendor/src/templates/pacman/art.mjs';
const now = Date.parse('2026-12-23T20:00:00Z');
function markup() {
  return Array.from({length:365}, (_,i)=>{
    const date = new Date(now-(364-i)*86400000).toISOString().slice(0,10);
    const n = i === 120 ? 13 : i === 121 ? 2 : i === 364 ? 1 : 0;
    const id = 'contribution-day-component-'+i;
    return '<td data-date="'+date+'" id="'+id+'"></td><tool-tip for="'+id+'">'+(n ? n+' contribution'+(n===1?'':'s') : 'No contributions')+' on '+date+'.</tool-tip>';
  }).join('');
}
test('parses complete public calendar, including zeroes and single contributions',()=>{
  const p=parsePublicCalendar(markup(),now);
  assert.equal(p.days.length,365); assert.equal(p.total,16);
  assert.equal(p.days[120].count,13); assert.equal(p.days.at(-1).count,1);
});
test('refuses incomplete data rather than inventing counts',()=>{
  assert.throws(()=>parsePublicCalendar(markup().replace(/<td data-date="[^"]+" id="contribution-day-component-120"><\/td>/,''),now),/Missing contribution count/);
});
test('keeps original renderer and creates synchronized, accessible repeating output',()=>{
  const repos=['one','two','three','four'].map(name=>({name,stars:0}));
  const p={name:'Derrick Lattimore',login:'lattimorede23',headline:'',joinedYear:2026,repos,featured:repos.map(r=>r.name),contributions:parsePublicCalendar(markup(),now)};
  const svg=loopArtwork(heroSvg(p,'dark',{role:''}));
  assert.match(svg,/\.mv,\.st\{animation-iteration-count:infinite\}/);
  assert.match(svg,/prefers-reduced-motion: reduce/);
  assert.match(svg,/@keyframes pm\{/);
  assert.ok(svg.endsWith('</svg>'));
});

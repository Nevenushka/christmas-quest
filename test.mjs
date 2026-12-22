import assert from 'node:assert/strict';
import {QUESTIONS} from './questions.js';
import {GIFTS,giftSVG} from './gifts.js';
assert.equal(QUESTIONS.length,100);
assert.equal(new Set(QUESTIONS.map(q=>q.text)).size,100);
for(const q of QUESTIONS){assert.equal(q.options.length,4);assert(q.correct>=0&&q.correct<4);assert(q.hint)}
assert.equal(GIFTS.length,26);
for(let i=0;i<26;i++){let a=giftSVG(i,'Алекс & <тест>');assert(a.includes('&amp;'));assert(a.includes('<animateTransform'));assert(!giftSVG(i,'',false).includes('<animateTransform'));}
console.log('100 questions and 26 SVG templates: OK');

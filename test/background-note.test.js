import {test} from 'node:test';
import assert from 'node:assert/strict';
import {backgroundNote} from '../dist/branding.js';

const orange={palette:{hue:28,sat:.9,neutral:false}},grey={palette:{hue:0,sat:0,neutral:true}},blank={palette:null},day='Saturday';

test('right logo source: a valid right logo is used and the old "Add a tournament logo" note is gone',()=>{
 const note=backgroundNote({source:'right',left:orange,right:orange,day});
 assert.equal(note,'Background and text colours from the right logo · Saturday variant (changes with the tournament date).');
 assert(!/tournament logo/i.test(note));
});

test('a missing logo names the exact slot to fill',()=>{
 assert.match(backgroundNote({source:'right',left:orange,right:null,day}),/^Add a logo to the RIGHT LOGO slot to use its colours\./);
 assert.match(backgroundNote({source:'left',left:null,right:orange,day}),/^Add a logo to the LEFT LOGO slot to use its colours\./);
 assert.match(backgroundNote({source:'both',left:null,right:null,day}),/^Add logos to the LEFT LOGO and RIGHT LOGO slots/);
 assert.match(backgroundNote({source:'both',left:orange,right:null,day}),/from the left logo.*Add a logo to the RIGHT LOGO slot to match both\.$/);
 assert.match(backgroundNote({source:'manual',manual:null,day}),/^Choose a primary colour under Manual colours\./);
});

test('the note follows the same choice as the background colours',()=>{
 assert.match(backgroundNote({source:'both',left:orange,right:orange,day}),/^Background and text colours from both logos/);
 assert.match(backgroundNote({source:'both',left:grey,right:orange,day}),/from the right logo/);
 assert.match(backgroundNote({source:'both',left:orange,right:grey,day}),/from the left logo/);
 assert.match(backgroundNote({source:'right',left:orange,right:grey,day}),/right logo is black, white or grey/);
 assert.match(backgroundNote({source:'right',left:orange,right:blank,day}),/right logo has no visible colours/);
 assert.match(backgroundNote({source:'manual',manual:orange.palette,day}),/from the manual colours/);
});

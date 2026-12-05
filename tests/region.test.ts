import {test} from 'node:test';import assert from 'node:assert/strict'
import {regionFor,normCountry,money,localPrice,phoneE164,geoCountry} from '../lib/region'
// Country settings: currency, tax wording and phone rules follow the hospital's country.
test('region: India, UAE, US and an unlisted country',()=>{
 assert.equal(regionFor('IN').india,true);assert.equal(regionFor('AE').currency,'AED');assert.equal(regionFor('AE').taxId,'TRN');assert.equal(regionFor('us').currency,'USD')
 const z=regionFor('ZW');assert.equal(z.india,false);assert.equal(z.taxId,'Tax ID');assert.equal(regionFor('').country,'IN')
 assert.equal(normCountry('ae'),'AE');assert.equal(normCountry('XX'),'IN');assert.equal(normCountry(null),'IN')})
test('region: money and default prices',()=>{
 assert.match(money(1250,regionFor('IN')),/₹1,250\.00/);assert.match(money(1250,regionFor('AE')),/AED\s?1,250\.00/);assert.match(money(1250,regionFor('US')),/\$1,250\.00/)
 assert.equal(localPrice(500,regionFor('IN')),500);assert.equal(localPrice(500,regionFor('AE')),150);assert.equal(localPrice(500,regionFor('US')),125)})
test('region: mobile numbers by country',()=>{
 assert.equal(phoneE164('98765 43210','IN'),'+919876543210');assert.equal(phoneE164('050 123 4567','AE'),'+971501234567');assert.equal(phoneE164('(555) 234-5678','US'),'+15552345678')
 assert.equal(phoneE164('12345','AE'),null);assert.equal(phoneE164('+44 7700 900123','AE'),'+447700900123')})
test('region: visitor country from edge headers',()=>{
 const h=(o:Record<string,string>)=>({get:(k:string)=>o[k]??null})
 assert.equal(geoCountry(h({'x-vercel-ip-country':'ae'})),'AE');assert.equal(geoCountry(h({'cf-ipcountry':'XX'})),null);assert.equal(geoCountry(h({})),null)})

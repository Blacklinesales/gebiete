// Test des ALKIS-Gebäudedienstes (INSPIRE-WFS BW Gebäude ALKIS, LGL-BW, Open Data)
const U = 'https://owsproxy.lgl-bw.de/owsproxy/wfs/WFS_INSP_BW_Gebaeude_ALKIS';
const get = async (q) => { const r = await fetch(U + '?' + q, { headers: { 'User-Agent': 'blackline-gebiete/1.0' } }); const t = await r.text(); return [r.status, t]; };
let [s, t] = await get('SERVICE=WFS&REQUEST=GetCapabilities&VERSION=2.0.0');
console.log('Capabilities', s, t.length);
console.log((t.match(/<wfs:FeatureType>[\s\S]*?<\/wfs:FeatureType>/g) || []).map(x => x.replace(/\s+/g, ' ').slice(0, 400)).join('\n'));
console.log((t.match(/<ows:Parameter name="outputFormat">[\s\S]*?<\/ows:Parameter>/) || [''])[0].replace(/\s+/g, ' ').slice(0, 600));
for (const tn of ['bu-core2d:Building', 'bu-core2d:BuildingPart']) {
  [s, t] = await get(`SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=${tn}&COUNT=3&BBOX=49.035,9.095,49.037,9.098,urn:ogc:def:crs:EPSG::4258`);
  console.log('== GetFeature', tn, s, t.length); console.log(t.slice(0, 6000));
}
[s, t] = await get('SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&TYPENAMES=bu-core2d:Building&RESULTTYPE=hits&BBOX=49.02,9.08,49.05,9.13,urn:ogc:def:crs:EPSG::4258');
console.log('== hits Bönnigheim', s, t.slice(0, 600));

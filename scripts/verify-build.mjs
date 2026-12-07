import fs from 'node:fs/promises';import path from 'node:path';import assert from 'node:assert/strict';import crypto from 'node:crypto';import {songs} from '../src/data/songs.ts';import {albums} from '../src/data/albums.ts';
import sharp from 'sharp';
import {videos,videoPath} from '../src/data/videos.ts';
import coverPaths from '../src/data/cover-paths.json' with {type:'json'};
await assert.rejects(fs.access('public/images/optimized'),{code:'ENOENT'});
const root='dist';const sitemap=await fs.readFile(`${root}/sitemap-0.xml`,'utf8');const headers=await fs.readFile(`${root}/_headers`,'utf8');
async function verifySharingImage(html,route,imagePath='/images/og-sry4u.jpg'){
 const image=new URL(imagePath,'https://sry4u.com').href;
 assert.ok(html.includes(`property="og:image" content="${image}"`),`OG image: ${route} should use ${imagePath}`);
 assert.ok(html.includes(`name="twitter:image" content="${image}"`),`Twitter image: ${route} should use ${imagePath}`);
 assert.equal([...html.matchAll(/property="og:image"/g)].length,1,`Single OG image: ${route}`);
 const {mediaType,autoOrient:{width,height}}=await sharp(path.join(root,imagePath)).metadata();
 for(const [property,value] of [['type',mediaType],['width',width],['height',height]])assert.ok(html.includes(`property="og:image:${property}" content="${value}"`),`OG image ${property}: ${route}`);
}
async function verifyPage(route,title,imagePath){
 const file=route==='/'?'index.html':`${route.replace(/^\//,'')}index.html`;const html=await fs.readFile(path.join(root,file),'utf8');
 assert.ok(html.includes('<title>')&&html.includes(title),`Title: ${route}`);
 assert.ok(html.includes(`href="https://sry4u.com${route}"`),`Canonical: ${route}`);
 await verifySharingImage(html,route,imagePath);
 assert.ok(!html.includes('/images/optimized/'),`Obsolete image path: ${route}`);
 assert.ok(html.includes('src="/_astro/'),`Astro image output: ${route}`);
 for(const [_,attrs,body]of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)){
  if(attrs.includes('application/ld+json')){const graph=JSON.parse(body);assert.equal(graph['@context'],'https://schema.org');}
  else if(!/src=|application\/json/.test(attrs)&&body){assert.ok(headers.includes(crypto.createHash('sha256').update(body).digest('base64')),`Inline script CSP: ${route}`);}
 }
 for(const [_,src]of html.matchAll(/(?:\bsrc|data-full)="([^"]+)"/g)){if(src.startsWith('/'))await fs.access(path.join(root,decodeURIComponent(src)));}
 for(const [_,set]of html.matchAll(/\bsrcset="([^"]+)"/g))for(const candidate of set.split(',')){const src=candidate.trim().split(/\s+/)[0];if(src.startsWith('/'))await fs.access(path.join(root,decodeURIComponent(src)));}
 assert.ok(sitemap.includes(`https://sry4u.com${route}`),`Sitemap: ${route}`);
 return html;
}
await verifyPage('/','SRY4U');await verifyPage('/music/','Music');await verifyPage('/epk/','Electronic Press Kit');
const collectionHtml=await verifyPage('/videos/','Videos');
const parseGraph=html=>JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1])['@graph'];
const collection=parseGraph(collectionHtml).find(node=>node['@type']==='CollectionPage');
assert.equal(collection.mainEntity.numberOfItems,videos.length);
assert.deepEqual(collection.mainEntity.itemListElement.map(entry=>new URL(entry.url).pathname),videos.map(videoPath));
assert.ok(headers.includes('frame-src https://www.youtube-nocookie.com;'),'YouTube embeds allowed by production CSP');
for(const entry of collection.mainEntity.itemListElement){
 const route=new URL(entry.url).pathname;const html=await verifyPage(route,'SRY4U');const graph=parseGraph(html);
 const video=graph.find(node=>node['@type']==='VideoObject');
 assert.equal(graph.filter(node=>node['@id']===entry.url+'#page').length,1);
 assert.equal(graph.find(node=>node['@id']===entry.url+'#page').mainEntity['@id'],video['@id']);
 assert.ok(html.includes(`src="${video.embedUrl}"`));
 assert.ok(video.name&&video.description&&video.uploadDate&&video.duration);
 await fs.access(path.join(root,new URL(video.thumbnailUrl).pathname));
 await fs.access(path.join(root,route.replace(/\/$/,'.md')));
}
for(const song of songs){const html=await verifyPage(`/music/${song.id}/`,'SRY4U',coverPaths[song.id]);assert.ok(html.includes(song.title.replace(/&/g,'&amp;'))||html.includes(song.title));const md=await fs.readFile(`${root}/music/${song.id}.md`,'utf8');assert.ok(md.includes(song.title));for(const link of song.streamingLinks||[])assert.ok(md.includes(link.url));}
for(const album of albums){await verifyPage(`/music/albums/${album.id}/`,'SRY4U',coverPaths[album.id]);await fs.access(`${root}/music/albums/${album.id}.md`);for(const id of album.songIds)assert.ok(songs.some(s=>s.id===id));}
for(const name of ['index.md','music.md','videos.md','epk.md','robots.txt','llms.txt','404.html'])await fs.access(`${root}/${name}`);
assert.ok(!(await fs.readFile(`${root}/404.html`,'utf8')).includes('name="robots" content="index'));
await verifySharingImage(await fs.readFile(`${root}/404.html`,'utf8'),'/404/');
assert.ok(!sitemap.includes('404'));assert.ok(!sitemap.includes('/api/'));assert.ok(!sitemap.includes('.md'));
// Match secret values without ever printing them or the matching file contents.
try{
 const env=await fs.readFile('.env','utf8');const match=env.match(/^BANDSINTOWN_API_KEY\s*=\s*["']?([^\s"']+)/m);
 if(match){const key=match[1];async function scan(dir){for(const e of await fs.readdir(dir,{withFileTypes:true})){const f=path.join(dir,e.name);if(e.isDirectory())await scan(f);else if(/\.(html|js|mjs|json|txt|md|xml)$/.test(f))assert.ok(!(await fs.readFile(f,'utf8')).includes(key),`Secret found in public output: ${f}`);}}await scan(root);}
}catch(e){if(e.code!=='ENOENT')throw e;}
console.log(`Verified ${songs.length} song routes, ${albums.length} EP routes, core pages, images, canonicals, JSON-LD, Markdown, sitemap, CSP and secret isolation.`);

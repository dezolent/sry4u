import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp, mkdir, readFile, rm, writeFile} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import sharp from 'sharp';
import {syncUploads} from '../scripts/sync-youtube.mjs';

test('imports only new watch URLs, verifies previews, and preserves archived uploads on retry', async t => {
  const channel = 'UC34r4XEBHOyB1AR79yEdg8g';
  const id = 'abcdefghijk';
  const root = await mkdtemp(join(tmpdir(), 'sry4u-youtube-'));
  t.after(() => rm(root, {recursive: true, force: true}));
  const archive = join(root, 'src/data/youtube-uploads.json');
  const thumbs = join(root, 'public/images/video-thumbnails');
  await mkdir(join(root, 'src/data'), {recursive: true});
  await mkdir(thumbs, {recursive: true});
  await writeFile(archive, '[]\n');

  const image = await sharp({create: {width: 8, height: 8, channels: 3, background: 'blue'}}).jpeg().toBuffer();
  const xml = `<feed><yt:channelId>${channel.slice(2)}</yt:channelId>
    <entry><yt:channelId>${channel}</yt:channelId><yt:videoId>${id}</yt:videoId><link rel="alternate" href="https://www.youtube.com/watch?v=${id}"/></entry>
    <entry><yt:channelId>${channel}</yt:channelId><yt:videoId>01234567890</yt:videoId><link rel="alternate" href="https://www.youtube.com/shorts/01234567890"/></entry>
  </feed>`;
  let apiCalls = 0;
  let imageAvailable = false;
  const request = async (input: URL | string) => {
    const url = new URL(input);
    if (url.pathname === '/feeds/videos.xml') return new Response(xml);
    if (url.hostname === 'i.ytimg.com') {
      if (!imageAvailable) throw new Error('thumbnail unavailable');
      return new Response(new Uint8Array(image));
    }
    assert.equal(url.searchParams.get('id'), id);
    apiCalls++;
    return Response.json({items: [{
      id, status: {embeddable: true, privacyStatus: 'public'}, contentDetails: {duration: 'PT1H2M3S'},
      snippet: {channelId: channel, title: 'New set', description: 'Live in Denver. More details.',
        thumbnails: {high: {url: `https://i.ytimg.com/vi/${id}/hqdefault.jpg`}},
        publishedAt: '2026-12-07T23:00:00Z', liveBroadcastContent: 'none'},
    }]});
  };
  const options = {root, knownIds: [] as string[], request, apiKey: 'test'};
  await assert.rejects(syncUploads(options), /thumbnail unavailable/);
  assert.equal(await readFile(archive, 'utf8'), '[]\n');
  imageAvailable = true;
  assert.equal(await syncUploads({...options, knownIds: [id], verifyAccess: true}), 0);
  assert.equal(await readFile(archive, 'utf8'), '[]\n');
  assert.equal(await syncUploads(options), 1);
  const saved = await readFile(archive, 'utf8');
  const [video] = JSON.parse(saved);
  assert.equal(video.description, 'Live in Denver.');
  assert.equal(video.duration, '62:03');
  assert.equal(video.youtubeId, id);
  assert.equal((await sharp(join(thumbs, video.id + '.jpg')).metadata()).format, 'jpeg');
  assert.equal(await syncUploads(options), 0);
  assert.equal(await readFile(archive, 'utf8'), saved);
  assert.equal(apiCalls, 3);
});

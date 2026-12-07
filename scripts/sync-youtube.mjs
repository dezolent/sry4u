import fs from 'node:fs/promises';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {XMLParser} from 'fast-xml-parser';
import sharp from 'sharp';
import {videos} from '../src/data/videos.ts';

const channel = 'UC34r4XEBHOyB1AR79yEdg8g';
const feedUrl = 'https://www.youtube.com/feeds/videos.xml?channel_id=' + channel;
const archiveFile = 'src/data/youtube-uploads.json';
const thumbnailDir = 'public/images/video-thumbnails';

async function readUrl(url, options = {}) {
  const response = await fetch(url, {...options, signal: AbortSignal.timeout(30000)});
  if (!response.ok) throw new Error(`YouTube request to ${new URL(url).pathname} returned HTTP ${response.status}`);
  return response;
}

function watchIds(xml) {
  const parser = new XMLParser({
    ignoreAttributes: false,
    parseTagValue: false,
    isArray: name => name === 'entry' || name === 'link',
  });
  const {feed} = parser.parse(xml);
  // YouTube sometimes omits the UC prefix on the feed itself. Entries retain it.
  if (![channel, channel.slice(2)].includes(feed?.['yt:channelId'])) throw new Error('Expected the SRY4U upload feed.');
  const ids = new Set();
  for (const entry of feed.entry ?? []) {
    const id = entry['yt:videoId'];
    const url = entry.link?.find(link => link['@_rel'] === 'alternate')?.['@_href'];
    if (entry['yt:channelId'] !== channel || !/^[A-Za-z0-9_-]{11}$/.test(id)) {
      throw new Error('Invalid channel or video ID in upload feed.');
    }
    if (url === 'https://www.youtube.com/watch?v=' + id) ids.add(id);
  }
  return [...ids];
}

function catalogRecord(item) {
  const {snippet, contentDetails} = item;
  const match = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(contentDetails.duration);
  if (!match) throw new Error('Invalid duration for ' + item.id);
  const seconds = Number(match[1] || 0) * 3600 + Number(match[2] || 0) * 60 + Number(match[3] || 0);
  if (!seconds || !snippet.title?.trim() || !Number.isFinite(Date.parse(snippet.publishedAt))) {
    throw new Error('Incomplete video metadata for ' + item.id);
  }
  const line = snippet.description?.split(/\r?\n/).map(text => text.trim())
    .find(text => text && !/^(?:#|@|https?:\/\/)/i.test(text));
  const sentence = line && [...new Intl.Segmenter('en', {granularity: 'sentence'}).segment(line)][0]?.segment.trim();
  return {
    id: 'youtube-' + item.id,
    youtubeId: item.id,
    title: snippet.title.trim(),
    description: sentence || `Watch ${snippet.title.trim()} on SRY4U’s official YouTube channel.`,
    uploadDate: snippet.publishedAt,
    duration: `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`,
  };
}

async function readThumbnail(item, request) {
  const thumbnails = item.snippet.thumbnails;
  const thumb = thumbnails.maxres ?? thumbnails.standard ?? thumbnails.high ?? thumbnails.medium ?? thumbnails.default;
  const url = new URL(thumb.url);
  if (url.protocol !== 'https:' || !url.hostname.endsWith('.ytimg.com')) {
    throw new Error('Unexpected YouTube thumbnail host for ' + item.id);
  }
  const bytes = await (await request(url)).arrayBuffer();
  return sharp(Buffer.from(bytes)).jpeg({quality: 92}).toBuffer();
}

export async function syncUploads({
  root = '.', verifyAccess = false, knownIds = videos.map(video => video.youtubeId),
  apiKey = process.env.YOUTUBE_DATA_API_KEY, request = readUrl,
} = {}) {
  const file = path.join(root, archiveFile);
  const archive = JSON.parse(await fs.readFile(file, 'utf8'));
  const known = new Set([...knownIds, ...archive.map(video => video.youtubeId)]);
  const feedIds = watchIds(await (await request(feedUrl)).text());
  const ids = feedIds.filter(id => !known.has(id));
  // A first manual run can test the API and a real thumbnail on a known video.
  const probe = verifyAccess && !ids.length && feedIds.length > 0;
  const lookupIds = probe ? feedIds.slice(0, 1) : ids;
  if (!lookupIds.length) {
    console.log('No new regular uploads in the SRY4U feed.');
    return 0;
  }
  if (!apiKey) throw new Error('Set YOUTUBE_DATA_API_KEY to look up new uploads.');
  const api = new URL('https://www.googleapis.com/youtube/v3/videos');
  api.search = new URLSearchParams({id: lookupIds.join(','), part: 'snippet,contentDetails,status'});
  const {items} = await (await request(api, {headers: {'X-Goog-Api-Key': apiKey}})).json();
  if (!Array.isArray(items)) throw new Error('YouTube returned no video list.');
  const additions = [];
  for (const item of items) {
    if (!lookupIds.includes(item.id) || item.snippet.channelId !== channel) throw new Error('Unexpected video in API response.');
    if (item.status.privacyStatus !== 'public' || !item.status.embeddable || item.snippet.liveBroadcastContent !== 'none') continue;
    additions.push({record: catalogRecord(item), image: await readThumbnail(item, request)});
  }
  if (probe) {
    if (!additions.length) throw new Error('The verification video is currently unavailable.');
    console.log('Verified YouTube metadata and thumbnail access. No new regular uploads.');
    return 0;
  }
  if (!additions.length) {
    console.log('New IDs have no public, embeddable recordings ready to import. Will check again.');
    return 0;
  }
  for (const {record, image} of additions) {
    await fs.writeFile(path.join(root, thumbnailDir, record.id + '.jpg'), image);
    archive.push(record);
  }
  archive.sort((a, b) => Date.parse(b.uploadDate) - Date.parse(a.uploadDate));
  await fs.writeFile(file + '.tmp', JSON.stringify(archive, null, 2) + '\n');
  await fs.rename(file + '.tmp', file);
  console.log('Imported YouTube IDs: ' + additions.map(({record}) => record.youtubeId).join(', '));
  return additions.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  await syncUploads({verifyAccess: process.argv.includes('--verify-access')});
}

# Video sources

The first four uploads were checked against the official [SRY4U Videos tab](https://www.youtube.com/@SRY4U_MUSIC/videos) on October 20, 2026. The Kansas City vlog was checked against its watch page on December 7, 2026. That page exposed no caption tracks or public transcript.

| Video | Source | Upload date | Duration |
| --- | --- | --- | --- |
| They Let Us Leave the State Unsupervised &#124; SRY4U Kansas City Vlog | https://www.youtube.com/watch?v=8FM0FhSXSDI | 2026-12-06 | 7:56 |
| SRY4U — Atonement Session At The Fox Theatre | https://www.youtube.com/watch?v=Rm4InMsAwu8 | 2026-09-07 | 55:40 |
| Atonement Session 1.1 | https://www.youtube.com/watch?v=j-G--DZSBrA | 2026-08-25 | 53:51 |
| SRY4U & CHOMP TAKE LA | https://www.youtube.com/watch?v=qQVPS3raHG0 | 2026-08-13 | 5:03 |
| They Let ME Play with SANZU in Minnesota… | https://www.youtube.com/watch?v=CgM4x53cGAc | 2025-04-12 | 4:41 |

Titles, upload timestamps with timezone, embed availability, and durations come from public YouTube player metadata (`videoDetails`, `playerMicroformatRenderer`). Durations use `videoDetails.lengthSeconds`; YouTube's UI may round up a second. Brief site descriptions are summaries of each upload's own description, not generated claims about unseen footage. Thumbnails are the original `maxresdefault.jpg` images from YouTube's `i.ytimg.com` host, stored locally for stable crawlable URLs.

The user supplied all 49 Session 1.1 tracklist entries in the task request. Preserve their spelling and sequence, including the first two entries as supplied. Do not infer timestamps or resolve IDs. The Fox Theatre upload description does not publish a tracklist, and no full verified list was discovered; the watch page says it is unavailable.

The LA and Minnesota transcripts were read from YouTube's public **Show transcript** panels (English, auto-generated). The timed-text API returned empty responses. These are spoken excerpts covering the dialogue; music and lyric passages are omitted, source uncertainty/censored speech is preserved, and the public pages explicitly label their automatic-caption origin. Timestamps link to the corresponding YouTube moment. On December 7, 2026, YouTube’s public transcript panels were rechecked. Session 1.1 also has automatic English captions. Its watch page now includes timestamped excerpts of the stage banter and crowd responses. The Fox Theatre set and Kansas City vlog had neither a public caption track nor a Show transcript control.

Schema follows [Google's VideoObject documentation](https://developers.google.com/search/docs/appearance/structured-data/video): name, thumbnailUrl, uploadDate, description, duration, and embedUrl. Watch URLs are `sameAs`, never `contentUrl` (which is for an actual media file). Each watch page connects its canonical page node to the video via `mainEntity` and `mainEntityOfPage`. No fabricated clip timestamps, audience counts, or live-broadcast status are emitted. Production CSP permits only `www.youtube-nocookie.com` as the external frame host.

Playback follow-up: the numeric local origin `http://127.0.0.1:4321/` produced YouTube's `UNPLAYABLE` / “This video is unavailable” response, despite a correct HTTP Referer and `playableInEmbed: true` watch-page metadata. The exact same embed loaded and played at `http://localhost:4321/`, verified in the browser with elapsed playback time. Switching embed hosts or adding an origin parameter did not resolve the numeric-host failure. Use the hostname-based local preview; do not spoof a production Referer or change video IDs to mask this external rejection.

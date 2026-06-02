# YouTube Shorts and Fake Comment Hider

Chrome extension that runs on YouTube and:

- Hides Shorts shelves, Shorts video teasers, and Shorts navigation links.
- Hides videos shorter than 15 minutes.
- Hides comments from handles ending in four digits, such as `@ringo8875`.
- Shows a counter below the video metadata with the number of hidden fake-profile comments.
- Shows all-time and today stats from the pinned extension icon.
- Tracks video watch time for today, this week, this month, and all time, split into active and passive viewing.

## Install

1. Open `chrome://extensions`.
2. Enable `Developer mode`.
3. Click `Load unpacked`.
4. Select this folder.
5. Open or refresh YouTube.
6. Pin the extension and click its icon to see stats.

## Notes

YouTube changes its markup often, so the content script watches page updates and re-applies the cleanup as new videos, navigation entries, and comments load.
Watch time counts while a video is playing on a YouTube watch page. Active time means the tab is visible; passive time means the tab is hidden or in the background.

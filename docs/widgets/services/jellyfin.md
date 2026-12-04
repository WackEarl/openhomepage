---
title: Jellyfin
description: Jellyfin Widget Configuration
---

Learn more about [Jellyfin](https://github.com/jellyfin/jellyfin).

You can create an API key from inside the Jellyfin Administration Dashboard under `Advanced > API Keys`.

By default blocks are disabled and 'Now Playing' is enabled. You can toggle these settings using the enableBlocks and enableNowPlaying options.

Allowed fields: `["movies", "series", "episodes", "songs", "albums"]`.

| Jellyfin Version | Homepage Widget Version |
| ---------------- | ----------------------- |
| < 12 (10.12)     | 1                       |
| >= 12 (10.12)    | 2 (default)             |

```yaml
widget:
  type: jellyfin
  url: http://jellyfin.host.or.ip:port
  key: apikeyapikeyapikeyapikeyapikey
  version: 2 # optional, default is 2
  enableBlocks: true # optional, defaults to false
  enableNowPlaying: true # optional, defaults to true
  enableUser: true # optional, defaults to false
  enableMediaControl: false # optional, defaults to true
  showEpisodeNumber: true # optional, defaults to false
  expandOneStreamToTwoRows: false # optional, defaults to true
```

> **Note (openhomepage):** the default widget version changed from `1` to `2`, because Jellyfin 12 removed the legacy `/emby/` endpoints and `api_key` query authentication. If you still run Jellyfin 10.x (below 12), set `version: 1` explicitly.

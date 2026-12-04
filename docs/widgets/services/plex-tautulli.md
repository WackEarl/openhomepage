---
title: Tautulli (Plex)
description: Tautulli Widget Configuration
---

Learn more about [Tautulli](https://github.com/Tautulli/Tautulli).

Provides detailed information about currently active streams. You can find the API key from inside Tautulli at `Settings > Web Interface > API`.

Allowed fields: no configurable fields for this widget.

```yaml
widget:
  type: tautulli
  url: http://tautulli.host.or.ip:port
  key: apikeyapikeyapikeyapikeyapikey
  enableUser: true # optional, defaults to false
  showEpisodeNumber: true # optional, defaults to false
  expandOneStreamToTwoRows: false # optional, defaults to true
```

> **Note (openhomepage):** the API key is sent in the `X-Api-Key` request header instead of the `apikey` query parameter, because Tautulli v2.19.0 only accepts the header. Tautulli v2.18.0 and later accept the header as well; no configuration change is needed. Tautulli versions older than v2.18.0 are no longer supported, because they do not accept the API key in the header.

---
title: Homebox
description: Homebox Widget Configuration
---

Learn more about [Homebox](https://github.com/hay-kot/homebox).

Uses the same username and password used to login from the web.

The `totalValue` field will attempt to format using the currency you have configured in Homebox.

Allowed fields: `["items", "totalWithWarranty", "locations", "labels", "users", "totalValue"]`.

If more than 4 fields are provided, only the first 4 are displayed.

```yaml
widget:
  type: homebox
  url: http://homebox.host.or.ip:port
  username: username
  password: password
  fields: ["items", "locations", "totalValue"] # optional - default fields shown
```

> **Note (openhomepage):** the `labels` block reads the tag count from `totalTags`, which replaced `totalLabels` in Homebox v0.23.0. Older Homebox versions that still return `totalLabels` keep working through a fallback.

> **Note (openhomepage):** instead of `username` and `password`, you can set `key` to a static Homebox API key (Homebox >= v0.26.0, prefix `hb_`). It is sent as `Authorization: Bearer <key>` and no login is performed.

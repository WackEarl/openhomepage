---
title: Wiki-Go
description: Wiki-Go Widget Configuration
---

Learn more about [Wiki-Go](https://github.com/leomoon-studios/wiki-go).

This widget is a [declarative widget](../../configs/declarative-widgets.md). Copy the definition
[`docs/widgets/declarative/wikigo.yaml`](../declarative/wikigo.yaml) to `config/widgets/wikigo.yaml`. No rebuild is
needed, the file is read on every widget refresh.

The widget shows the number of pages in the wiki.

Wiki-Go has no API keys. The widget signs in with `POST /api/login` (JSON body with `username` and `password`) and
takes the session cookie `session_token` from the login response. It then calls `GET /api/documents/list` with
`Cookie: session_token=...` and counts the entries in `documents`. The session is cached on the server for one hour and
is never sent to the browser.

`GET /api/documents/list` requires an account with the **editor** or **admin** role. A viewer account gets HTTP 401.
Use a dedicated account for the widget and put its credentials in environment variables, never in the definition.

Allowed fields: `["pages"]`.

`services.yaml`:

```yaml
- Wiki-Go:
    href: https://wiki.example.com
    widget:
      type: wikigo
      url: https://wiki.example.com
      username: "{{HOMEPAGE_VAR_WIKIGO_USER}}"
      password: "{{HOMEPAGE_VAR_WIKIGO_PASSWORD}}"
```

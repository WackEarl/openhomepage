---
title: Declarative Widgets
description: Define simple service widgets in YAML without writing code or rebuilding the image.
---

A declarative widget is a service widget described in a YAML file instead of JavaScript. Homepage makes the
requests on the server, picks values out of the JSON responses and renders them like any other service widget.
No rebuild or restart is needed: the definition file is read on every widget refresh.

!!! note "Not the same as `widgets.yaml`"

    `config/widgets.yaml` configures the [information widgets](info-widgets.md) at the top of the page.
    Declarative definitions live in the **folder** `config/widgets/`, one file per widget type:
    `config/widgets/<type>.yaml`. The two do not affect each other.

## Using a declarative widget

1. Put the definition in `config/widgets/<type>.yaml`. The file name must match the definition's `id`
   (lowercase letters, digits, `-` and `_`).
2. Use the same name as the widget `type` in `services.yaml` and provide the options the definition needs:

```yaml
- Wiki:
    icon: bookstack.svg
    href: https://wiki.example.com
    widget:
      type: wiki-stats # config/widgets/wiki-stats.yaml
      url: https://wiki.example.com
      tokenId: "{{HOMEPAGE_VAR_BOOKSTACK_TOKEN_ID}}"
      tokenSecret: "{{HOMEPAGE_VAR_BOOKSTACK_TOKEN_SECRET}}"
      fields: ["books", "pages"]
```

If a built-in (code) widget with the same type exists, the built-in widget is used and the definition is ignored.

Secrets belong in `services.yaml` (where `{{HOMEPAGE_VAR_*}}` and `{{HOMEPAGE_FILE_*}}` work as usual), never in
the definition. Definitions do not support environment substitution.

## Definition format

```yaml
schemaVersion: 1 # required, currently 1
id: wiki-stats # required, must match the file name
auth: # optional, default none
  type: header # none | basic | bearer | header
  name: Authorization
  value: "Token {tokenId}:{tokenSecret}"
headers: # optional extra request headers
  X-Client: homepage
requests: # 1 to 8 requests, run in parallel
  books: { path: /api/books, query: { count: 1 } }
  pages: { path: /api/pages, query: { count: 1 } }
fields: # values shown by the widget
  books: { label: Books, source: books, path: $.total, format: number }
  pages: { label: Pages, source: pages, path: $.total, format: number }
defaultFields: [books, pages] # optional, default: the first four fields
refreshInterval: 10000 # optional, milliseconds, at least 1000
```

### Templates

`{name}` inserts the widget option `name` from `services.yaml`. It works in `auth`, `headers`, request `path` and
`query` values, and string values of a request `body`. A missing option is an error. Values are encoded for where they
are used (path segments are URL-encoded, header values may not contain line breaks), so an option can never change
the request target. `{url}` cannot be used in templates.

### Options

`options` declares the widget options a definition reads, with optional defaults and allowed values. Without a
declaration, `{name}` is an error when the option is missing.

```yaml
options:
  version: { default: 1, values: [1, 2] } # any other value is rejected
  node: {} # no default, "{node}" is empty in expressions when it is not set
```

### Conditions

A `when` condition on a request or an auth block maps option names to a value. `true` means the option is set,
`false` that it is not set, anything else is compared as text. All entries must match. Requests whose condition does
not match are not sent, and their source is empty in expressions.

```yaml
requests:
  status: { path: /api/status, when: { version: 1 } }
  status_v2: { path: /api/v2/status, when: { version: 2 } }
```

`auth` may be a list of blocks with a `when` each. The first block that matches is used.

```yaml
auth:
  - when: { key: true }
    type: bearer
  - when: { username: true, password: true }
    type: basic
```

`defaultFieldsWhen` replaces `defaultFields` for widgets whose default fields depend on an option:

```yaml
defaultFields: [queue, processing, processed, time]
defaultFieldsWhen:
  - when: { version: 2 }
    fields: [queue, processing, processed, failed]
```

### Expressions

A field can have `value:` (instead of `path:`) with an expression. It covers what the built-in widgets calculate in
their components: counting and summing lists, simple arithmetic, percentages and fallbacks. There is no scripting and
no access to anything but the JSON responses.

```yaml
fields:
  up: { source: nodes, value: 'count($.items, @.status == "up")' }
  uptime: { value: "round(sum($.checks, @.ok) / count($.checks) * 100, 1)", format: percent }
  disk: { value: "$stats.used / $stats.total * 100", format: percent }
  state: { value: 'if($.online == true, "online", "offline")' }
```

| Syntax                                                  | Meaning                                                                                                 |
| ------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| `$.a.b`, `$["a-b"]`, `$.list[0]`                        | A JSON path in the field's `source`.                                                                    |
| `$name.a.b`                                             | A JSON path in another request.                                                                         |
| `@.a`                                                   | The current list item, only inside the item arguments of `count`, `sum`, `avg`, `min` and `max`.        |
| `{name}`                                                | A widget option (see [Options](#options)), empty when it is not set.                                    |
| `count(list)`, `count(list, condition)`                 | Number of items, or of items for which the condition holds. Objects count their values.                 |
| `sum(list)`, `sum(list, expression, filter)`            | Sum of the numbers. Also `avg`, `min` and `max`. Items without a number are skipped.                    |
| `round(x, digits)`, `number(x)`, `lower(x)`, `upper(x)` | Rounding, text to number, upper and lower case.                                                         |
| `coalesce(a, b, ...)`, `if(condition, a, b)`            | First value that is not empty, and a condition.                                                         |
| `+ - * / %`, `== != < <= > >=`, `&& \|\| !`             | Operators. `+` joins as soon as one side is text. Literals: numbers, `"text"`, `true`, `false`, `null`. |

A missing value makes a calculation empty (shown as `-`), and so does a division by zero. A list that is missing
counts as empty only when you say so, for example `coalesce(count($.items), 0)`. The result of an expression is always
a number, text or boolean, never part of the response.

`showIf` takes an expression too. While it is false or empty, the field is left out of the widget.

```yaml
fields:
  inbox: { path: $.documents_inbox, showIf: 'coalesce($.documents_inbox, "") != ""' }
```

### Auth

| `type`   | Header sent                                  | Defaults                                           |
| -------- | -------------------------------------------- | -------------------------------------------------- |
| `none`   | nothing                                      |                                                    |
| `basic`  | `Authorization: Basic base64(user:password)` | `username: "{username}"`, `password: "{password}"` |
| `bearer` | `Authorization: Bearer <token>`              | `token: "{key}"`                                   |
| `header` | `<name>: <value>`                            | `name` and `value` are required                    |
| `login`  | `<header>: <value>` with a fetched token     | see below                                          |

#### Token login

For APIs that hand out a token after a login request (for example PocketBase):

```yaml
auth:
  type: login
  request: # sent to the service url like any other request, POST by default
    path: /api/collections/_superusers/auth-with-password
    body: { identity: "{username}", password: "{password}" }
  token: $.token # where the token is in the login response (default $.token)
  header: Authorization # default Authorization
  value: "Bearer {token}" # default "Bearer {token}", {token} is the fetched token
  ttl: 3600 # optional, seconds to keep the token (default 3600)
  retryStatus: [401, 403] # optional, statuses that mean "token rejected" (default [401, 403])
  retryIfEmpty: { source: systems, path: $.items } # optional, an empty list there also means "token rejected"
```

- The login happens on the server. The token is cached in memory per widget type, service url and credentials, and
  is never sent to the browser.
- When a request answers with one of `retryStatus` (or `retryIfEmpty` finds an empty list), Homepage logs in again
  **once** and repeats the requests. If that fails too, the error is shown.
- A failed login shows `Login failed with HTTP <status>`; the login response itself is not passed on.

### Requests

| Key      | Description                                                                                     |
| -------- | ----------------------------------------------------------------------------------------------- |
| `path`   | Required. Appended to the service `url`. Must start with a single `/`, no `?`, `#`, `@` or `\`. |
| `method` | `GET` (default) or `POST`.                                                                      |
| `query`  | Query parameters as a map.                                                                      |
| `body`   | JSON body (only with `POST`).                                                                   |

Every request goes to the origin (scheme, host and port) of the service `url`; a request that would leave it is
rejected. Redirects are not followed. Responses must be JSON with a 2xx status.

### Fields

| Key                                                                                                    | Description                                                                                                                       |
| ------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------- |
| `label`                                                                                                | Text or translation key, for example `bookstack.books` or `plugins:mywidget.books`. Defaults to the field id.                     |
| `source`                                                                                               | Name of the request to read from. Optional if there is only one request.                                                          |
| `path`                                                                                                 | Where the value is in the JSON response, default `$`. Supported: `$.a.b`, `$["a b"]`, `$.list[0]`, `$.list[-1]`, `$.list.length`. |
| `value`                                                                                                | An [expression](#expressions) instead of `path`.                                                                                  |
| `showIf`                                                                                               | An [expression](#expressions): the field is only shown while it holds.                                                            |
| `format`, `scale`, `remap`, `prefix`, `suffix`, `locale`, `dateStyle`, `timeStyle`, `style`, `numeric` | Same as the [Custom API widget](../widgets/services/customapi.md) mappings.                                                       |
| `decimals`, `maximumFractionDigits`, `binary`                                                          | Digits and binary units for the byte, rate and number formats. `decimals` can be an option in braces: `"{precision}"`.            |
| `translateRemap`                                                                                       | `true`: the `to` of a matching `remap` rule is a translation key, for example `slskd.connected`.                                  |

Missing values are shown as `-`.

## Security

- The browser only receives the field labels, formats and the extracted values. Request details, auth, options and
  raw responses stay on the server.
- Definitions are trusted configuration like `services.yaml`. Review definitions from other people before using
  them: they decide which paths of your service are called with your credentials.

## Examples

| File                                                              | Reproduces                                                  | Options                                     |
| ----------------------------------------------------------------- | ----------------------------------------------------------- | ------------------------------------------- |
| [`beszel.yaml`](../widgets/declarative/beszel.yaml)               | the built-in Beszel widget, overview (systems, up)          | `url`, `username`, `password`               |
| [`beszel-system.yaml`](../widgets/declarative/beszel-system.yaml) | the built-in Beszel widget for one system, selected by name | `url`, `username`, `password`, `systemName` |

While a built-in widget with the same type exists, the built-in one is used. To try an example side by side, rename
the file and its `id` (for example `beszel-overview.yaml` with `id: beszel-overview`).

### Built-in widgets as YAML

These built-in widgets also exist as definitions in [`docs/widgets/declarative/`](../widgets/declarative/). Each file
is a copy of the code widget: same requests (paths, query, body, auth headers), same fields, same formatting. The
test `src/utils/declarative/builtin-parity.test.jsx` runs the code widget (through the real proxy route and the real
component) and the definition against the same fake service and compares the HTTP requests and the rendered blocks.

[`adguard`](../widgets/declarative/adguard.yaml), [`arcane`](../widgets/declarative/arcane.yaml), [`argocd`](../widgets/declarative/argocd.yaml), [`atsumeru`](../widgets/declarative/atsumeru.yaml), [`autobrr`](../widgets/declarative/autobrr.yaml), [`backrest`](../widgets/declarative/backrest.yaml), [`bazarr`](../widgets/declarative/bazarr.yaml), [`booklore`](../widgets/declarative/booklore.yaml), [`bookstack`](../widgets/declarative/bookstack.yaml), [`caddy`](../widgets/declarative/caddy.yaml), [`calibreweb`](../widgets/declarative/calibreweb.yaml), [`changedetectionio`](../widgets/declarative/changedetectionio.yaml), [`channelsdvrserver`](../widgets/declarative/channelsdvrserver.yaml), [`checkmk`](../widgets/declarative/checkmk.yaml), [`crowdsec`](../widgets/declarative/crowdsec.yaml), [`develancacheui`](../widgets/declarative/develancacheui.yaml), [`esphome`](../widgets/declarative/esphome.yaml), [`fileflows`](../widgets/declarative/fileflows.yaml), [`gatus`](../widgets/declarative/gatus.yaml), [`gitlab`](../widgets/declarative/gitlab.yaml), [`gotify`](../widgets/declarative/gotify.yaml), [`headscale`](../widgets/declarative/headscale.yaml), [`jellystat`](../widgets/declarative/jellystat.yaml), [`karakeep`](../widgets/declarative/karakeep.yaml), [`kavita`](../widgets/declarative/kavita.yaml), [`komga`](../widgets/declarative/komga.yaml), [`lidarr`](../widgets/declarative/lidarr.yaml), [`linkwarden`](../widgets/declarative/linkwarden.yaml), [`mailcow`](../widgets/declarative/mailcow.yaml), [`maintainerr`](../widgets/declarative/maintainerr.yaml), [`mastodon`](../widgets/declarative/mastodon.yaml), [`mealie`](../widgets/declarative/mealie.yaml), [`medusa`](../widgets/declarative/medusa.yaml), [`mikrotik`](../widgets/declarative/mikrotik.yaml), [`miniflux`](../widgets/declarative/miniflux.yaml), [`moonraker`](../widgets/declarative/moonraker.yaml), [`mylar`](../widgets/declarative/mylar.yaml), [`myspeed`](../widgets/declarative/myspeed.yaml), [`netalertx`](../widgets/declarative/netalertx.yaml), [`netbird`](../widgets/declarative/netbird.yaml), [`netdata`](../widgets/declarative/netdata.yaml), [`npm`](../widgets/declarative/npm.yaml), [`nzbget`](../widgets/declarative/nzbget.yaml), [`ombi`](../widgets/declarative/ombi.yaml), [`overseerr`](../widgets/declarative/overseerr.yaml), [`pangolin`](../widgets/declarative/pangolin.yaml), [`paperlessngx`](../widgets/declarative/paperlessngx.yaml), [`peanut`](../widgets/declarative/peanut.yaml), [`photoprism`](../widgets/declarative/photoprism.yaml), [`plantit`](../widgets/declarative/plantit.yaml), [`portainer`](../widgets/declarative/portainer.yaml), [`prometheus`](../widgets/declarative/prometheus.yaml), [`prowlarr`](../widgets/declarative/prowlarr.yaml), [`proxmox`](../widgets/declarative/proxmox.yaml), [`pterodactyl`](../widgets/declarative/pterodactyl.yaml), [`qui`](../widgets/declarative/qui.yaml), [`readarr`](../widgets/declarative/readarr.yaml), [`romm`](../widgets/declarative/romm.yaml), [`slskd`](../widgets/declarative/slskd.yaml), [`sparkyfitness`](../widgets/declarative/sparkyfitness.yaml), [`speedtest`](../widgets/declarative/speedtest.yaml), [`sportarr`](../widgets/declarative/sportarr.yaml), [`strelaysrv`](../widgets/declarative/strelaysrv.yaml), [`swagdashboard`](../widgets/declarative/swagdashboard.yaml), [`syncthing`](../widgets/declarative/syncthing.yaml), [`tandoor`](../widgets/declarative/tandoor.yaml), [`tdarr`](../widgets/declarative/tdarr.yaml), [`traefik`](../widgets/declarative/traefik.yaml), [`trilium`](../widgets/declarative/trilium.yaml), [`tubearchivist`](../widgets/declarative/tubearchivist.yaml), [`whatsupdocker`](../widgets/declarative/whatsupdocker.yaml), [`zabbix`](../widgets/declarative/zabbix.yaml).

Known differences to the code widgets:

- Error handling is generic. A code widget may turn an odd response into a specific message or hide a block for it;
  a definition shows the engine's error or `-`.
- Highlight thresholds (`highlight`) see the raw number of every numeric field.
- Fields that the code widget only shows for some option combinations are always defined. Select them with `fields`.
- `proxmox`: the code widget's CPU and memory blocks are called `resources.cpu` and `resources.mem`, in the definition
  they are `cpu` and `mem`.
- `photoprism`: with a user name and a key but no password, the code widget uses the key; the definition needs
  `username` to be unset for the key.
- `npm` and `crowdsec`: the login token is cached for 50 minutes instead of until the expiry time from the login
  response.
- `mailcow`: an empty domain list shows zeros instead of the error "No domains found".

Widgets that stay code widgets, for example those with dynamic blocks or lists (`radarr`, `sonarr`, `spoolman`, `vikunja`),
custom proxies with several dependent requests (`immich`, `pihole`, `bookorbit`, `komodo`), calculations on dates and
times (`wgeasy`, `healthchecks`, `firefly`), a fixed host (`azuredevops`, `cloudflared`), text parsing (`sabnzbd`,
`watchtower`) and widgets whose fields drive the requests (`ghostfolio`, `gluetun`, `nextcloud`, `pfsense`).

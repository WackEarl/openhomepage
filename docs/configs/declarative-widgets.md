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

| Syntax                                                  | Meaning                                                                                                              |
| ------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------- |
| `$.a.b`, `$["a-b"]`, `$.list[0]`                        | A JSON path in the field's `source`.                                                                                 |
| `$.list[{option}]`                                      | An array index taken from a widget option, `0` when the option is not set.                                           |
| `$name.a.b`                                             | A JSON path in another request.                                                                                      |
| `@.a`                                                   | The current list item, only inside the item arguments of `count`, `sum`, `avg`, `min` and `max`.                     |
| `{name}`                                                | A widget option (see [Options](#options)), empty when it is not set.                                                 |
| `count(list)`, `count(list, condition)`                 | Number of items, or of items for which the condition holds. Objects count their values.                              |
| `sum(list)`, `sum(list, expression, filter)`            | Sum of the numbers. Also `avg`, `min` and `max`. Items without a number are skipped.                                 |
| `round(x, digits)`, `number(x)`, `lower(x)`, `upper(x)` | Rounding, text to number, upper and lower case.                                                                      |
| `coalesce(a, b, ...)`, `if(condition, a, b)`            | First value that is not empty, and a condition.                                                                      |
| `now()`                                                 | The current time in milliseconds since the epoch.                                                                    |
| `timestamp(x)`                                          | A date text as milliseconds since the epoch, a number stays as it is.                                                |
| `contains(text, part)`                                  | `true` when the text contains the part.                                                                              |
| `pick(list, condition, value)`                          | The value expression of the first list item for which the condition holds.                                           |
| `collect(list, @.nested)`                               | The nested lists of all items joined into one list.                                                                  |
| `join(list, ", ")`                                      | The items of a list as text, separated by the given string.                                                          |
| `capitalize(text)`                                      | The text with an upper case first letter.                                                                            |
| `unitBytes(text)`                                       | A size text with a binary unit (`B`, `K`, `M`, `G`, `T`, `P`), such as `"2.5 M"`, as bytes. `0` for an unknown unit. |
| `header("request", "x-total-count")`                    | A response header of a named request (both arguments are fixed texts).                                               |
| `+ - * / %`, `== != < <= > >=`, `&& \|\| !`             | Operators. `+` joins as soon as one side is text. Literals: numbers, `"text"`, `true`, `false`, `null`.              |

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

##### Session cookie instead of a token in the body

Some APIs (for example Wiki-Go) do not return a token in the login response body, but set a session cookie. With
`tokenFrom: cookie` the token is read from the `Set-Cookie` header of the login response:

```yaml
auth:
  type: login
  request:
    path: /api/login
    body: { username: "{username}", password: "{password}" }
  tokenFrom: cookie # body (default) | cookie
  cookie: session_token # name of the cookie, required with tokenFrom: cookie
  # defaults with tokenFrom: cookie: header Cookie, value "<cookie>={token}"
```

- `auth.token` (a JSON path in the body) cannot be combined with `tokenFrom: cookie`.
- Cookie values that are empty or contain whitespace, `;`, `,` or control characters are rejected, so a cookie can
  never add other cookies or headers. A missing cookie shows `Login response did not set the cookie "<name>"`.
- The shared cookie jar of the proxy may also attach cookies of the same host. An explicitly set `Cookie` header of
  the definition is kept.

### Requests

| Key      | Description                                                                                           |
| -------- | ----------------------------------------------------------------------------------------------------- |
| `path`   | Required. Appended to the service `url`. Must start with a single `/`, no `?`, `#`, `@` or `\`.       |
| `method` | `GET` (default) or `POST`.                                                                            |
| `query`  | Query parameters as a map. A list of values repeats the parameter (`actions: [login, login_failed]`). |
| `host`   | Optional fixed https origin instead of the service `url`, see [Fixed hosts](#fixed-hosts).            |
| `body`   | JSON body (only with `POST`).                                                                         |

Every request goes to the origin (scheme, host and port) of the service `url`, unless it names a fixed host from
`allowedHosts`; a request that would leave its origin is rejected. Redirects are not followed. Responses must be JSON
with a 2xx status.

### Fixed hosts

Some built-in widgets always call a fixed API host instead of the service `url`. A definition can do the same, but only
with hosts that it lists itself:

```yaml
allowedHosts: [https://api.tailscale.com]
requests:
  device: { host: https://api.tailscale.com, path: "/api/v2/device/{deviceid}" }
```

- `allowedHosts` is a list of https origins written out in the definition: `https://host` with an optional port, no
  path, no credentials, no query and no placeholders.
- A request (or a login request) with `host` goes to that origin. The `host` must be listed in `allowedHosts`, both
  when the definition is loaded and again before the request is sent.
- The host never comes from widget options or from responses. A path that would change the origin is still rejected.
- The service `url` is only optional when every request and the login request has a `host`.
- The origin lock to the service `url` stays the default for every definition without `allowedHosts`.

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
| `suffixKey`                                                                                            | A translation key that is appended to the value after a space, for a translated unit such as `evcc.kilowatt`.                     |
| `relativePrefix`, `relativeAgo`                                                                        | For `format: relativeTime`, see below.                                                                                            |

Missing values are shown as `-`.

A value that matches a `remap` rule is shown as the rule's `to` and is not formatted afterwards, so a remapped
text such as "none" is not turned into a date.

Formats for values that built-in widgets build themselves:

| `format`        | Value                                | Shown as                                                                                                                                                                                                                                                                 |
| --------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `todayTime`     | a date text or timestamp             | The short time when it is today (local time), otherwise month, day and time, like the healthchecks widget.                                                                                                                                                               |
| `relativeTime`  | a date text or timestamp             | A distance in the largest unit above 1, rounded up (`<relativePrefix>.years`, `.weeks`, `.days`, `.hours`, `.minutes`, `.seconds`, like the tailscale widget). With `relativeAgo: true` the distance in the past with `<relativePrefix>.ago`, or `<relativePrefix>.now`. |
| `numberPercent` | two numbers as text, `"count/total"` | `count (percent)`, both formatted by the translation functions, like the technitium widget. A total of 0 gives 0 %.                                                                                                                                                      |

`todayTime` uses the language of the page unless the field sets `locale`.

## Security

- The browser only receives the field labels, formats and the extracted values. Request details, auth, options and
  raw responses stay on the server.
- Definitions are trusted configuration like `services.yaml`. Review definitions from other people before using
  them: they decide which paths of your service are called with your credentials.
- Requests only go to the origin of the service `url`. A fixed host is only used when the definition lists it in
  `allowedHosts`, it must be https and written out in the definition, see [Fixed hosts](#fixed-hosts).

## Examples

| File                                                              | Reproduces                                                                                          | Options                                     |
| ----------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | ------------------------------------------- |
| [`beszel.yaml`](../widgets/declarative/beszel.yaml)               | the built-in Beszel widget, overview (systems, up)                                                  | `url`, `username`, `password`               |
| [`beszel-system.yaml`](../widgets/declarative/beszel-system.yaml) | the built-in Beszel widget for one system, selected by name                                         | `url`, `username`, `password`, `systemName` |
| [`wikigo.yaml`](../widgets/declarative/wikigo.yaml)               | Wiki-Go: number of pages (`GET /api/documents/list`, session cookie login, editor or admin account) | `url`, `username`, `password`               |

While a built-in widget with the same type exists, the built-in one is used. To try an example side by side, rename
the file and its `id` (for example `beszel-overview.yaml` with `id: beszel-overview`).

### Built-in widgets as YAML

These 112 built-in widgets also exist as definitions in [`docs/widgets/declarative/`](../widgets/declarative/).
Each file reproduces the code widget: same requests (paths, query, body, auth headers), same fields, same formatting,
except for the declared deviations listed in [Declared deviations](#declared-deviations). The test
`src/utils/declarative/builtin-parity.test.jsx` runs the code widget (through the real proxy route and the real
component) and the definition against the same fake service and compares the HTTP requests and the rendered blocks.

[`adguard`](../widgets/declarative/adguard.yaml), [`arcane`](../widgets/declarative/arcane.yaml), [`argocd`](../widgets/declarative/argocd.yaml), [`atsumeru`](../widgets/declarative/atsumeru.yaml), [`audiobookshelf`](../widgets/declarative/audiobookshelf.yaml), [`authentik`](../widgets/declarative/authentik.yaml), [`autobrr`](../widgets/declarative/autobrr.yaml), [`azuredevops`](../widgets/declarative/azuredevops.yaml), [`backrest`](../widgets/declarative/backrest.yaml), [`bazarr`](../widgets/declarative/bazarr.yaml), [`booklore`](../widgets/declarative/booklore.yaml), [`bookorbit`](../widgets/declarative/bookorbit.yaml), [`bookstack`](../widgets/declarative/bookstack.yaml), [`caddy`](../widgets/declarative/caddy.yaml), [`calibreweb`](../widgets/declarative/calibreweb.yaml), [`changedetectionio`](../widgets/declarative/changedetectionio.yaml), [`channelsdvrserver`](../widgets/declarative/channelsdvrserver.yaml), [`checkmk`](../widgets/declarative/checkmk.yaml), [`cloudflared`](../widgets/declarative/cloudflared.yaml), [`crowdsec`](../widgets/declarative/crowdsec.yaml), [`develancacheui`](../widgets/declarative/develancacheui.yaml), [`dispatcharr`](../widgets/declarative/dispatcharr.yaml), [`dockhand`](../widgets/declarative/dockhand.yaml), [`esphome`](../widgets/declarative/esphome.yaml), [`evcc`](../widgets/declarative/evcc.yaml), [`fileflows`](../widgets/declarative/fileflows.yaml), [`gatus`](../widgets/declarative/gatus.yaml), [`ghostfolio`](../widgets/declarative/ghostfolio.yaml), [`gitea`](../widgets/declarative/gitea.yaml), [`gitlab`](../widgets/declarative/gitlab.yaml), [`gluetun`](../widgets/declarative/gluetun.yaml), [`gotify`](../widgets/declarative/gotify.yaml), [`grafana`](../widgets/declarative/grafana.yaml), [`hdhomerun`](../widgets/declarative/hdhomerun.yaml), [`headscale`](../widgets/declarative/headscale.yaml), [`healthchecks`](../widgets/declarative/healthchecks.yaml), [`homebox`](../widgets/declarative/homebox.yaml), [`homebridge`](../widgets/declarative/homebridge.yaml), [`immich`](../widgets/declarative/immich.yaml), [`jellystat`](../widgets/declarative/jellystat.yaml), [`karakeep`](../widgets/declarative/karakeep.yaml), [`kavita`](../widgets/declarative/kavita.yaml), [`komga`](../widgets/declarative/komga.yaml), [`komodo`](../widgets/declarative/komodo.yaml), [`lidarr`](../widgets/declarative/lidarr.yaml), [`linkwarden`](../widgets/declarative/linkwarden.yaml), [`lubelogger`](../widgets/declarative/lubelogger.yaml), [`mailcow`](../widgets/declarative/mailcow.yaml), [`maintainerr`](../widgets/declarative/maintainerr.yaml), [`mastodon`](../widgets/declarative/mastodon.yaml), [`mealie`](../widgets/declarative/mealie.yaml), [`medusa`](../widgets/declarative/medusa.yaml), [`mikrotik`](../widgets/declarative/mikrotik.yaml), [`miniflux`](../widgets/declarative/miniflux.yaml), [`moonraker`](../widgets/declarative/moonraker.yaml), [`mylar`](../widgets/declarative/mylar.yaml), [`myspeed`](../widgets/declarative/myspeed.yaml), [`netalertx`](../widgets/declarative/netalertx.yaml), [`netbird`](../widgets/declarative/netbird.yaml), [`netdata`](../widgets/declarative/netdata.yaml), [`nextcloud`](../widgets/declarative/nextcloud.yaml), [`npm`](../widgets/declarative/npm.yaml), [`nzbget`](../widgets/declarative/nzbget.yaml), [`octoprint`](../widgets/declarative/octoprint.yaml), [`ombi`](../widgets/declarative/ombi.yaml), [`opendtu`](../widgets/declarative/opendtu.yaml), [`overseerr`](../widgets/declarative/overseerr.yaml), [`pangolin`](../widgets/declarative/pangolin.yaml), [`paperlessngx`](../widgets/declarative/paperlessngx.yaml), [`peanut`](../widgets/declarative/peanut.yaml), [`pfsense`](../widgets/declarative/pfsense.yaml), [`photoprism`](../widgets/declarative/photoprism.yaml), [`pihole`](../widgets/declarative/pihole.yaml), [`plantit`](../widgets/declarative/plantit.yaml), [`portainer`](../widgets/declarative/portainer.yaml), [`prometheus`](../widgets/declarative/prometheus.yaml), [`prowlarr`](../widgets/declarative/prowlarr.yaml), [`proxmox`](../widgets/declarative/proxmox.yaml), [`pterodactyl`](../widgets/declarative/pterodactyl.yaml), [`pulse`](../widgets/declarative/pulse.yaml), [`pyload`](../widgets/declarative/pyload.yaml), [`qbittorrent`](../widgets/declarative/qbittorrent.yaml), [`qui`](../widgets/declarative/qui.yaml), [`radarr`](../widgets/declarative/radarr.yaml), [`readarr`](../widgets/declarative/readarr.yaml), [`romm`](../widgets/declarative/romm.yaml), [`sabnzbd`](../widgets/declarative/sabnzbd.yaml), [`scrutiny`](../widgets/declarative/scrutiny.yaml), [`seerr`](../widgets/declarative/seerr.yaml), [`slskd`](../widgets/declarative/slskd.yaml), [`sonarr`](../widgets/declarative/sonarr.yaml), [`sparkyfitness`](../widgets/declarative/sparkyfitness.yaml), [`speedtest`](../widgets/declarative/speedtest.yaml), [`sportarr`](../widgets/declarative/sportarr.yaml), [`stash`](../widgets/declarative/stash.yaml), [`strelaysrv`](../widgets/declarative/strelaysrv.yaml), [`swagdashboard`](../widgets/declarative/swagdashboard.yaml), [`syncthing`](../widgets/declarative/syncthing.yaml), [`tailscale`](../widgets/declarative/tailscale.yaml), [`tandoor`](../widgets/declarative/tandoor.yaml), [`tdarr`](../widgets/declarative/tdarr.yaml), [`technitium`](../widgets/declarative/technitium.yaml), [`traefik`](../widgets/declarative/traefik.yaml), [`trilium`](../widgets/declarative/trilium.yaml), [`tubearchivist`](../widgets/declarative/tubearchivist.yaml), [`unifi_drive`](../widgets/declarative/unifi_drive.yaml), [`unmanic`](../widgets/declarative/unmanic.yaml), [`unraid`](../widgets/declarative/unraid.yaml), [`vikunja`](../widgets/declarative/vikunja.yaml), [`wgeasy`](../widgets/declarative/wgeasy.yaml), [`whatsupdocker`](../widgets/declarative/whatsupdocker.yaml), [`zabbix`](../widgets/declarative/zabbix.yaml).

### Declared deviations

The parity test is strict by default: the definition must send the same requests as the code widget and render the same
blocks. A parity case in `src/utils/declarative/parity-cases/` can declare deviations, each with a reason. The test
checks that every declared deviation has a reason. Deviations only relax the comparison in the test, they do not change
how a widget runs.

| Deviation                  | Meaning                                                                                                          |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `deviations.extraRequests` | The definition may send more requests than the code widget. Every request of the code widget must still be sent. |
| `deviations.blocks[label]` | A block whose value is compared after `normalize`, or not compared at all with `ignoreValue: true`.              |

Declared deviations:

| Widget       | Deviation                                                   | Reason                                                                                                                                                                                                                                           |
| ------------ | ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `ghostfolio` | extra requests; plus sign of `gross_percent_today`          | The user info is always requested, the code widget only requests it for `net_worth`. The plus sign is part of the value text instead of being put in front of it.                                                                                |
| `gluetun`    | extra requests                                              | The forwarded port is always requested, the code widget only requests it for `port_forwarded`.                                                                                                                                                   |
| `seerr`      | extra requests                                              | `issue/count` is always requested, the code widget only requests it for `issues`.                                                                                                                                                                |
| `immich`     | extra requests                                              | For version 1 both statistics endpoints are requested, the code widget picks one after it has seen the server version.                                                                                                                           |
| `evcc`       | formatting of `pv_power` for 0                              | The code widget prints a plain 0 for a power of 0 or less, the definition formats it as a number. Both show 0.                                                                                                                                   |
| `lubelogger` | date style of `nextReminder`                                | The code widget formats the date without a date style, the definition uses the default long date style.                                                                                                                                          |
| `pfsense`    | unit style of `temp`; trailing zeros of `memory` and `disk` | The code widget uses a celsius unit style and passes percentages as strings with two decimals.                                                                                                                                                   |
| `opendtu`    | unit style of all four blocks                               | The code widget formats numbers with a unit style and appends a unit from the data, the definition appends the unit to the rounded number.                                                                                                       |
| `homebox`    | value of `totalValue` (not compared)                        | The code widget formats `totalValue` as a currency with the currency code from `/api/v1/groups`. The engine cannot take a currency from a response, so the definition shows the plain number. **This is visible on screen:** no currency symbol. |
| `homebridge` | value of `child_bridges` (compared after normalize)         | The code widget renders the translation `homebridge.child_bridges_status` with ok and total. The definition builds the same text `ok/total` directly. Both show the same on screen.                                                              |
| `pihole`     | value of `blocked` and `blocked_percent` (not compared)     | The code widget applies `toPrecision(3)` (3 significant digits) to the percentage, the engine has no `toPrecision`. The rounded display can differ in the last digit.                                                                            |

Most declared deviations above are differences in formatting options or in the number of requests and do not
change what is shown on screen. Exceptions: `homebox` (`totalValue` without the currency symbol) and `pihole`
(rounding of the blocked percentage can differ in the last digit).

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
- `radarr` and `sonarr`: the definitions show the counts. The list of queue entries that the code widget can show
  below the blocks (`enableQueue`) is not part of the definition.
- `azuredevops`: `status` is a field of the definition, but it is not one of the default fields, so it only appears
  when it is selected with `fields`.
- `dockhand`: the definition only covers the API key. The cookie login with user name and password is not supported.
- `audiobookshelf`: the definition uses `/api/libraries?include=stats`. The code widget now asks for the inline stats
  too and falls back to one stats request per library for older servers that ignore the parameter.
- `homebox`: the definition only covers static API keys (Homebox >= v0.26.0, `Authorization: Bearer`). The code widget
  supports both the API key and the form login with user name and password.
- `pyload`: the definition only covers pyLoad-ng with an API key (`X-API-Key`, `/api/status_server`).
- `pihole`: the definition only covers Pi-hole v6 (`version: 6`).
- `qbittorrent`: the definition only covers the API key. The optional list of leeching torrents
  (`enableLeechProgress`) is a list below the blocks and not part of the definition.
- `unifi_drive`: the definition and the code widget support an API key option (`X-API-KEY`). That UniFi Drive accepts
  this header is based on community reports and has not been verified against a device.
- `unraid`: the definitions have the fixed blocks. The cache pool blocks, whose labels are built from pool names, are
  not part of the definition.

Widgets that stay code widgets, for example those with dynamic blocks or lists (`spoolman`, `nextdns`, `homeassistant`,
`tracearr`), custom proxies that combine several requests or use cookies (`pihole`, `frigate`,
`flood`, `jackett`, `pyload`, `homebox`, `qbittorrent`), calculations on dates and times (`firefly`, `wallos`,
`yourspotify`, `proxmoxbackupserver`), text parsing (`watchtower`, `opnsense`), a translated text with parameters
(`homebridge`) and widgets with interactive elements (`coinmarketcap`, `stocks`).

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

### Auth

| `type`   | Header sent                                  | Defaults                                           |
| -------- | -------------------------------------------- | -------------------------------------------------- |
| `none`   | nothing                                      |                                                    |
| `basic`  | `Authorization: Basic base64(user:password)` | `username: "{username}"`, `password: "{password}"` |
| `bearer` | `Authorization: Bearer <token>`              | `token: "{key}"`                                   |
| `header` | `<name>: <value>`                            | `name` and `value` are required                    |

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
| `format`, `scale`, `remap`, `prefix`, `suffix`, `locale`, `dateStyle`, `timeStyle`, `style`, `numeric` | Same as the [Custom API widget](../widgets/services/customapi.md) mappings.                                                       |

Missing values are shown as `-`.

## Security

- The browser only receives the field labels, formats and the extracted values. Request details, auth, options and
  raw responses stay on the server.
- Definitions are trusted configuration like `services.yaml`. Review definitions from other people before using
  them: they decide which paths of your service are called with your credentials.

## Example: BookStack

[`bookstack.yaml`](../widgets/declarative/bookstack.yaml)
reproduces the built-in BookStack widget.

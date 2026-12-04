<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="images/banner_light@2x.png">
    <img src="images/banner_dark@2x.png" width="65%">
  </picture>
</p>

# openhomepage

**openhomepage** is an open fork of [gethomepage/homepage](https://github.com/gethomepage/homepage). It stays close to upstream, is synced weekly, and welcomes contributions — including AI-assisted pull requests — when they are tested and reviewed.

The application is the same highly customizable, fully proxied dashboard as upstream homepage, with a small set of additional fixes and widgets listed below. Configuration and the official documentation remain those of upstream: [gethomepage.dev](https://gethomepage.dev/).

<p align="center">
  <a href="https://github.com/WackEarl/openhomepage/actions/workflows/docker-publish-fork.yml"><img alt="Publish fork image" src="https://img.shields.io/github/actions/workflow/status/WackEarl/openhomepage/docker-publish-fork.yml?label=fork%20image"></a>
  &nbsp;
  <a href="https://github.com/gethomepage/homepage"><img alt="Upstream homepage" src="https://img.shields.io/badge/upstream-gethomepage%2Fhomepage-blue"></a>
  &nbsp;
  <a href="LICENSE"><img alt="License: GPL-3.0" src="https://img.shields.io/badge/license-GPL--3.0-green"></a>
</p>

## Changes vs upstream

This fork currently includes the following changes on top of upstream `dev`:

- **[Beszel authentication](https://github.com/WackEarl/openhomepage/compare/dev...feat/beszel-user-auth)** — optional `authCollection` so the Beszel widget can log in as a normal Beszel user, not only as the PocketBase superuser.
- **[Kopia CSRF handshake](https://github.com/WackEarl/openhomepage/compare/dev...fix/kopia-csrf)** — the Kopia widget obtains a session cookie and CSRF token before calling `/api/v1/sources`, so Basic Auth works when the Kopia server has CSRF checks enabled.
- **[BookStack widget](https://github.com/WackEarl/openhomepage/compare/dev...feat/bookstack-widget)** — new `bookstack` service widget that shows shelf, book, chapter, and page totals.
- **Declarative widget engine** — service widgets can be defined in YAML (`config/widgets/<type>.yaml`) instead of code: requests, authentication (none, basic, bearer, header, JSON token login), fields, expressions and formatting. See [Declarative widgets](docs/configs/declarative-widgets.md).
  - 112 of the 168 built-in widgets also exist as YAML definitions in [`docs/widgets/declarative/`](docs/widgets/declarative/) (67 %). Each one has a parity test (`src/utils/declarative/builtin-parity.test.jsx`) that runs the code widget and the definition against the same fake service and compares the requests and the rendered blocks. Declared deviations are listed in the docs.
  - A built-in code widget always wins over a definition with the same type, so existing configurations keep using the code widgets.
- **Updated defaults for newer service versions:**
  - **Jellyfin** — default widget version is `2` (Jellyfin 12 removed the legacy `/emby/` endpoints). Set `version: 1` for Jellyfin 10.x.
  - **Tautulli** — the API key is sent in the `X-Api-Key` header instead of the `apikey` query parameter (Tautulli v2.19.0 only accepts the header).
  - **Homebox** — the `labels` block reads `totalTags` (renamed from `totalLabels` in Homebox v0.23.0, with a fallback), and a static API key (`key`, Homebox >= v0.26.0) can be used instead of username and password.
  - **Glances** — default API version is `4` for the service widget and the info widget (Glances 4 removed `/api/3`). Set `version: 3` for Glances 3.
  - **TrueNAS** — default widget version is `2` (WebSocket API; the REST API is deprecated since 25.10 and removed in 27). Set `version: 1` for the legacy REST API.
- **Audiobookshelf** — requests `/api/libraries?include=stats` (one request instead of one per library) and falls back to the per-library requests for older servers.
- **UniFi Drive** (`type: unifi_drive`) — optional API key (`key`, sent as `X-API-KEY`) instead of the cookie login. That UniFi Drive accepts this header is based on community reports and has not been verified against a device. The UniFi Controller widget (`type: unifi`) is unchanged.
- **Homebridge** — `fields: ["status"]` now selects the status block.
- **Other fixes and features** — Home Assistant widget no longer crashes on non-array data, Open-Meteo night icon for clear sky, `data-*` attributes and CSS classes on groups and services, multiple related links on a service card, proxy timeout for hung requests.

## Container image

The image built from this repository is published to GHCR:

```text
ghcr.io/wackearl/openhomepage:latest
ghcr.io/wackearl/openhomepage:v2.8.1
```

A compatibility tag is still published for existing Unraid deployments that have not switched the image name:

```text
ghcr.io/wackearl/homepage:v2-beszel
```

The fork image is currently published for `linux/amd64` only.

<p align="center">
  A modern, <em>fast</em>, secure <em>fully proxied</em>, highly customizable application dashboard with integrations for over 100 services and translations into multiple languages. Easily configured via YAML files or through docker label discovery.
</p>

<p align="center">
  <img src="images/1.png?v=2" />
</p>

<p align="center">
  <a href="https://github.com/gethomepage/homepage/actions/workflows/docker-publish.yml"><img alt="GitHub Workflow Status (with event)" src="https://img.shields.io/github/actions/workflow/status/gethomepage/homepage/docker-publish.yml"></a>
  &nbsp;
  <a href="https://codecov.io/gh/gethomepage/homepage"><img src="https://codecov.io/gh/gethomepage/homepage/graph/badge.svg?token=7SKFL4D9K7"/></a>
  &nbsp;
  <a href="https://crowdin.com/project/gethomepage" target="_blank"><img src="https://badges.crowdin.net/gethomepage/localized.svg"></a>
  &nbsp;
  <a href="https://discord.gg/k4ruYNrudu"><img alt="Discord" src="https://img.shields.io/discord/1019316731635834932"></a>
  &nbsp;
  <a href="https://gethomepage.dev/" title="Docs"><img title="Docs" src="https://github.com/gethomepage/homepage/actions/workflows/docs-publish.yml/badge.svg"/></a>
  &nbsp;
  <a href="https://paypal.me/phelpsben" title="Donate"><img alt="GitHub Sponsors" src="https://img.shields.io/github/sponsors/benphelps"></a>
</p>

# Features

With features like quick search, bookmarks, weather support, a wide range of integrations and widgets, an elegant and modern design, and a focus on performance, Homepage is your ideal start to the day and a handy companion throughout it.

- **Fast** - Cached dashboard data and optimized assets keep page loads quick.
- **Secure** - All API requests to backend services are proxied, keeping your API keys hidden. Constantly reviewed for security by the community.
- **For Everyone** - Images built for AMD64, ARM64.
- **Full i18n** - Support for over 40 languages.
- **Service & Web Bookmarks** - Add custom links to the homepage.
- **Docker Integration** - Container status and stats. Automatic service discovery via labels.
- **Service Integration** - Over 100 service integrations, including popular starr and self-hosted apps.
- **Information & Utility Widgets** - Weather, time, date, search, and more.
- **And much more...**

## Docker Integration

Homepage has built-in support for Docker, and can automatically discover and add services to the homepage based on labels. See the [Docker Service Discovery](https://gethomepage.dev/configs/docker/#automatic-service-discovery) page for more information.

## Service Widgets

Homepage also has support for hundreds of 3rd-party services, including all popular \*arr apps, and most popular self-hosted apps. Some examples include: Radarr, Sonarr, Lidarr, Bazarr, Ombi, Tautulli, Plex, Jellyfin, Emby, Transmission, qBittorrent, Deluge, Jackett, NZBGet, SABnzbd, etc. As well as service integrations, Homepage also has a number of information providers, sourcing information from a variety of external 3rd-party APIs. See the [Service](https://gethomepage.dev/widgets/) page for more information.

## Information Widgets

Homepage has built-in support for a number of information providers, including weather, time, date, search, glances and more. System and status information presented at the top of the page. See the [Information Providers](https://gethomepage.dev/widgets/) page for more information.

## Customization

Homepage is highly customizable, with support for custom themes, custom CSS & JS, custom layouts, formatting, localization and more. See the [Settings](https://gethomepage.dev/configs/settings/) page for more information.

# Getting Started

For configuration options, examples and more, [please check out the homepage documentation](http://gethomepage.dev).

## Security Notice 🔒

Please note that when using features such as widgets, Homepage can access personal information (for example from your home automation system). To keep your information private, if Homepage is reachable from any untrusted network, it:

1. **must** sit behind a reverse proxy (and/or VPN) that enforces authentication, TLS, and strictly validates Host headers.
2. An optional built-in OIDC login flow or simple password login is available (opt-in) offering a simple “authenticated or not” guard.

## With Docker

Using docker compose:

```yaml
services:
  homepage:
    image: ghcr.io/wackearl/openhomepage:latest
    container_name: homepage
    environment:
      HOMEPAGE_ALLOWED_HOSTS: gethomepage.dev # required, may need port. See gethomepage.dev/installation/#homepage_allowed_hosts
      PUID: 1000 # optional, your user id
      PGID: 1000 # optional, your group id
    ports:
      - 3000:3000
    volumes:
      - /path/to/config:/app/config # Make sure your local config directory exists
      - /var/run/docker.sock:/var/run/docker.sock:ro # optional, for docker integrations
    restart: unless-stopped
```

or docker run:

```bash
docker run --name homepage \
  -e HOMEPAGE_ALLOWED_HOSTS=gethomepage.dev \
  -e PUID=1000 \
  -e PGID=1000 \
  -p 3000:3000 \
  -v /path/to/config:/app/config \
  -v /var/run/docker.sock:/var/run/docker.sock:ro \
  --restart unless-stopped \
  ghcr.io/wackearl/openhomepage:latest
```

## From Source

First, clone the repository:

```bash
git clone https://github.com/WackEarl/openhomepage.git
```

Then install dependencies and build the production bundle:

```bash
pnpm install
pnpm build
```

If this is your first time starting, copy the `src/skeleton` directory to `config/` to populate initial example config files.

Finally, run the server in production mode:

```bash
HOMEPAGE_ALLOWED_HOSTS=gethomepage.dev:1234 pnpm start
```

# Configuration

Please refer to the [homepage documentation website](https://gethomepage.dev/) for more information. Everything you need to know about configuring Homepage is there. Please read everything carefully before asking for help, as most questions are answered there or are simple YAML configuration issues.

# Development

Install NPM packages, this project uses [pnpm](https://pnpm.io/) (and so should you!):

```bash
pnpm install
```

Start the development server:

```bash
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000) to start.

This is a [Next.js](https://nextjs.org/) application, see their documentation for more information.

# Documentation

The homepage documentation is available at [https://gethomepage.dev/](https://gethomepage.dev/).

Homepage uses Zensical for documentation. To run the documentation locally, first install the dependencies:

```bash
uv sync
```

Then run the development server:

```bash
uv run zensical serve # or build, to build the static site
```

# Support & Suggestions

For this fork, please [open an issue](https://github.com/WackEarl/openhomepage/issues) or a pull request on [WackEarl/openhomepage](https://github.com/WackEarl/openhomepage). Upstream discussions and documentation remain at [gethomepage/homepage](https://github.com/gethomepage/homepage/discussions) and [gethomepage.dev](https://gethomepage.dev/).

## Troubleshooting

In addition to the docs, the [troubleshooting guide](https://gethomepage.dev/troubleshooting/) can help reveal many basic config or network issues. If you're having a problem, it's a good place to start.

## Contributing & Contributors

Contributions are welcome, including AI-assisted pull requests, as long as they are tested and reviewed. Please see [CONTRIBUTING.md](CONTRIBUTING.md) for details.

This project is a fork of [gethomepage/homepage](https://github.com/gethomepage/homepage). Thanks to the upstream maintainers and the over 200 contributors who built the original project.

# License

openhomepage is licensed under the [GNU General Public License v3.0](LICENSE), the same license as upstream [gethomepage/homepage](https://github.com/gethomepage/homepage). The upstream copyright and attribution are retained.

---
title: Custom CSS & JS
description: Adding Custom CSS or JS
---

As of version v0.6.30 homepage supports adding your own custom css & javascript. Please do so **at your own risk**.

To add custom css simply edit the `custom.css` file under your config directory, similarly for javascript you would edit `custom.js`. You can then target elements in homepage with various classes / ids to customize things to your liking.

!!! warning

    When Homepage authentication is enabled, `custom.css` remains publicly accessible so it can style the sign-in page. Do not include secrets or sensitive internal URLs in this file. `custom.js` remains protected and is only loaded after authentication.

You can also set a specific `id` for a service or bookmark to target with your custom css or javascript, e.g.

```yaml
Service:
    id: myserviceid
    icon: icon.png
    ...
```

## Targeting Service Groups by Name

Each service group wrapper `<div>` contains a `data-group` attribute set to the group's name,
allowing you to target specific groups in custom CSS:

```css
/* Target a specific service group by name */
div[data-group="My Services"] {
  background: rgba(255, 255, 255, 0.05);
  border-radius: 8px;
}

div[data-group="My Services"] .service-group-name {
  color: #f0c040;
}
```

## Custom Data Attributes and CSS Classes

### On Service Groups (`settings.yaml` layout)

Group-level `data` and `class` belong in the `layout` block of `settings.yaml`, not in `services.yaml`. See [Layout](settings.md#layout).

```yaml
layout:
  My Group:
    icon: mdi:folder
    data:
      environment: production
      region: us-west
    class: bordered highlight
```

This renders `<div data-group="My Group" data-environment="production" data-region="us-west" class="... bordered highlight">`.

The built-in `data-group` attribute always uses the group's name. A `group` key under `data:` is ignored and cannot override it.

### On Services (`services.yaml`)

Service-level `data` and `class` are set on the service itself in `services.yaml`:

```yaml
- My App:
    href: https://example.com
    icon: mdi:web
    data:
      tier: critical
      team: platform
    class: pulse-animation
```

The `data` values become `data-*` attributes on the service `<li>`. The `class` value is added alongside the default `service` class.

### CSS Examples

```css
/* Target services tagged as critical with a red left border */
.service[data-tier="critical"] {
  border-left: 4px solid #e74c3c;
}

/* Apply animation to a specific service */
.pulse-animation {
  animation: pulse 2s infinite;
}

@keyframes pulse {
  0%,
  100% {
    opacity: 1;
  }
  50% {
    opacity: 0.7;
  }
}
```

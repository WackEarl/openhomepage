// Tautulli >= v2.19.0 only accepts the API key in the X-Api-Key header.
// Older versions accept the header as well (added in v2.18.0).
export default async function tautulliProxyHandler(req, res, map) {
  // Imported lazily: widgets.js imports this widget's widget.js, which imports this proxy.
  const { default: getServiceWidget } = await import("utils/config/service-helpers");
  const { group, service, index } = req.query;
  if (group && service) {
    const widget = await getServiceWidget(group, service, index);
    if (widget?.key) {
      req.extraHeaders = { ...(req.extraHeaders ?? {}), "X-Api-Key": `${widget.key}` };
    }
  }
  // Imported lazily too: generic.js imports widgets.js, which imports this widget's widget.js.
  const { default: genericProxyHandler } = await import("utils/proxy/handlers/generic");
  return genericProxyHandler(req, res, map);
}

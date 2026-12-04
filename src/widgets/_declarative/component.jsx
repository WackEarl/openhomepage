import Block from "components/services/widget/block";
import Container from "components/services/widget/container";
import { useTranslation } from "next-i18next/pages";

import useWidgetAPI from "utils/proxy/use-widget-api";
import withWidgetFields from "utils/widget-fields";
import { formatValue } from "widgets/customapi/utils";

const DEFAULT_REFRESH_INTERVAL = 10_000;

// Formats that build a date text with Intl need the active language.
function withLanguage(field, language) {
  return field.format === "todayTime" && !field.locale ? { ...field, language } : field;
}

// Generic renderer for declarative widgets (CONF_DIR/widgets/<type>.yaml). The server evaluates the
// definition and only returns { spec, values }; raw API responses never reach the browser.
export default function DeclarativeWidget({ service: configuredService }) {
  const { t, i18n } = useTranslation();
  const { widget } = configuredService;

  const { data, error } = useWidgetAPI(widget, null, undefined, {
    refreshInterval: (latest) => latest?.spec?.refreshInterval ?? DEFAULT_REFRESH_INTERVAL,
  });

  if (error) {
    return <Container service={configuredService} error={error} />;
  }

  if (!data?.spec) {
    const placeholders = withWidgetFields(configuredService, []);
    return (
      <Container service={placeholders}>
        {placeholders.widget.fields.map((id) => (
          <Block key={id} field={`${widget.type}.${id}`} label={id} />
        ))}
      </Container>
    );
  }

  const service = withWidgetFields(configuredService, data.spec.defaultFields);
  const fieldIds = service.widget.fields.filter((id) => data.spec.fields[id] && !data.hidden?.includes(id));

  return (
    <Container service={service}>
      {fieldIds.map((id) => {
        const field = data.spec.fields[id];
        const raw = data.values?.[id];
        return (
          <Block
            key={id}
            // Container filters children by "<type>.<field>", so the field prop is required.
            field={`${widget.type}.${id}`}
            label={field.label ?? id}
            highlightValue={typeof raw === "number" ? raw : undefined}
            value={raw === null || raw === undefined ? "-" : formatValue(t, withLanguage(field, i18n?.language), raw)}
          />
        );
      })}
    </Container>
  );
}

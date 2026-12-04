import * as shvl from "utils/config/shvl";

export function getValue(field, data) {
  let value = data;
  let lastField = field;
  let key = "";

  // Support APIs that return arrays or scalars directly.
  if (typeof field === "undefined") {
    return value;
  }

  // shvl is easier, everything else is kept for backwards compatibility.
  if (typeof field === "string") {
    return shvl.get(data, field, null) ?? data[field] ?? null;
  }

  while (typeof lastField === "object") {
    key = Object.keys(lastField)[0] ?? null;

    if (key === null) {
      break;
    }

    value = value[key];
    lastField = lastField[key];
  }

  if (typeof value === "undefined") {
    return null;
  }

  return value[lastField] ?? null;
}

export function getSize(data) {
  if (Array.isArray(data) || typeof data === "string") {
    return data.length;
  } else if (typeof data === "object" && data !== null) {
    return Object.keys(data).length;
  }

  return NaN;
}

export function formatValue(t, mapping, rawValue) {
  let value = rawValue;

  // Remap the value.
  const remaps = mapping?.remap ?? [];
  let remapped = false;
  for (let i = 0; i < remaps.length; i += 1) {
    const remap = remaps[i];
    if (remap?.any || remap?.value === value) {
      // translateRemap turns the target of a matching rule into a translated text, so "to" is a language key
      value = mapping.translateRemap === true && typeof remap.to === "string" ? t(remap.to) : remap.to;
      remapped = true;
      break;
    }
  }

  // Scale the value. Accepts either a number to multiply by or a string
  // like "12/345".
  const scale = mapping?.scale;
  if (typeof scale === "number") {
    value *= scale;
  } else if (typeof scale === "string") {
    const parts = scale.split("/");
    const numerator = parts[0] ? parseFloat(parts[0]) : 1;
    const denominator = parts[1] ? parseFloat(parts[1]) : 1;
    value = (value * numerator) / denominator;
  }

  // Optional number of digits, passed to the formatters that support it.
  const digits = {};
  if (Number.isInteger(mapping?.decimals)) digits.decimals = mapping.decimals;
  if (Number.isInteger(mapping?.maximumFractionDigits)) digits.maximumFractionDigits = mapping.maximumFractionDigits;
  if (mapping?.binary === true) digits.binary = true;

  // Tailscale style relative time: the largest unit above 1, rounded up, translated with "<prefix>.<unit>".
  const relativeTimeText = (later, earlier) => {
    const prefix = mapping?.relativePrefix;
    const diff = later - earlier;
    const units = [
      ["years", 1000 * 60 * 60 * 24 * 365, 1],
      ["weeks", 1000 * 60 * 60 * 24 * 7, 1],
      ["days", 1000 * 60 * 60 * 24, 1],
      ["hours", 1000 * 60 * 60, 1],
      ["minutes", 1000 * 60, 1],
      ["seconds", 1000, 10],
    ];
    for (const [unit, length, threshold] of units) {
      const amount = Math.ceil(diff / length);
      if (amount > threshold) return t(`${prefix}.${unit}`, { number: amount });
    }
    return "Now";
  };

  // Format the value using a known type. After a translated remap the value is already the text to show.
  const skipFormat = remapped && mapping.translateRemap === true;
  switch (skipFormat ? undefined : mapping?.format) {
    case "number":
      value = t("common.number", { value: parseInt(value, 10) });
      break;
    case "float":
      value = t("common.number", { value, ...digits });
      break;
    case "percent":
      value = t("common.percent", { value, ...digits });
      break;
    case "numberPercent": {
      // Two numbers written as "12/345" are shown as "12 (3.46 %)", the number and its share of the total.
      const [part, total] = String(value).split("/").map(Number);
      if (Number.isFinite(part) && Number.isFinite(total)) {
        const percent = !Number.isNaN(part / total) ? (100 * part) / total : 0;
        value = `${t("common.number", { value: part })} (${t("common.percent", { value: percent, maximumFractionDigits: 2 })})`;
      }
      break;
    }
    case "fraction": {
      // Two numbers written as "12/345" are shown as "12 / 345", each formatted as a number.
      const parts = String(value).split("/");
      if (parts.length === 2 && parts.every((part) => part.trim() !== "" && Number.isFinite(Number(part)))) {
        value = parts.map((part) => t("common.number", { value: Number(part) })).join(" / ");
      }
      break;
    }
    case "duration":
      value = t("common.duration", { value });
      break;
    case "bytes":
      value = t("common.bytes", { value, ...digits });
      break;
    case "bbytes":
      value = t("common.bbytes", { value, ...digits });
      break;
    case "byterate":
      value = t("common.byterate", { value, ...digits });
      break;
    case "bibyterate":
      value = t("common.bibyterate", { value, ...digits });
      break;
    case "ms":
      value = t("common.ms", { value, style: "unit", unit: "millisecond" });
      break;
    case "bitrate":
      value = t("common.bitrate", { value, ...digits });
      break;
    case "date":
      value = t("common.date", {
        value,
        lng: mapping?.locale,
        dateStyle: mapping?.dateStyle ?? "long",
        timeStyle: mapping?.timeStyle,
      });
      break;
    case "relativeTime": {
      // relativeTime with relativeAgo: "<text> ago" for the past, otherwise the text itself (like tailscale).
      const timestamp = typeof value === "number" ? value : Date.parse(value);
      if (Number.isNaN(timestamp)) break;
      const now = Date.now();
      if (mapping?.relativeAgo === true) {
        const text = relativeTimeText(now, timestamp);
        value =
          text === "Now" ? t(`${mapping.relativePrefix}.now`) : t(`${mapping.relativePrefix}.ago`, { value: text });
      } else {
        value = relativeTimeText(timestamp, now);
      }
      break;
    }
    case "todayTime": {
      // Like the healthchecks widget: the time for today, otherwise month, day and time.
      const date = new Date(value);
      if (Number.isNaN(date.getTime())) break;
      const now = new Date();
      const isToday =
        date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth() &&
        date.getDate() === now.getDate();
      const dateOptions = isToday
        ? { timeStyle: "short" }
        : { month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" };
      value = new Intl.DateTimeFormat(mapping?.locale ?? mapping?.language, dateOptions).format(date);
      break;
    }
    case "relativeDate":
      value = t("common.relativeDate", {
        value,
        lng: mapping?.locale,
        style: mapping?.style,
        numeric: mapping?.numeric,
      });
      break;
    case "size":
      value = t("common.number", { value: getSize(value) });
      break;
    case "text":
    default:
    // nothing
  }

  // Apply fixed prefix.
  const prefix = mapping?.prefix;
  if (prefix) {
    value = `${prefix} ${value}`;
  }

  // A translated suffix, for widgets that append a translated unit such as "kW".
  const suffixKey = mapping?.suffixKey;
  if (suffixKey) {
    value = `${value} ${t(suffixKey)}`;
  }

  // Apply fixed suffix.
  const suffix = mapping?.suffix;
  if (suffix) {
    value = `${value} ${suffix}`;
  }

  return value;
}

export function getColor(mapping, customData) {
  const value = getValue(mapping.additionalField.field, customData);
  const { color } = mapping.additionalField;

  switch (color) {
    case "adaptive":
      try {
        const number = parseFloat(value);
        return number > 0 ? "text-emerald-300" : "text-rose-300";
      } catch (e) {
        return "";
      }
    case "black":
      return `text-black`;
    case "white":
      return `text-white`;
    case "theme":
      return `text-theme-500`;
    default:
      return "";
  }
}

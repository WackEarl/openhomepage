import ResolvedIcon from "components/resolvedicon";

import Container from "../widget/container";
import Raw from "../widget/raw";

export default function Logo({ options }) {
  return (
    <Container
      options={options}
      additionalClassNames={`information-widget-logo ${options.icon ? "resolved" : "fallback"}`}
    >
      <Raw>
        {options.icon ? (
          <div className="resolved mr-3">
            <ResolvedIcon icon={options.icon} width={48} height={48} />
          </div>
        ) : (
          // fallback to the openhomepage mark, colored with the theme logo variables
          <div className="fallback w-12 h-12">
            <svg
              xmlns="http://www.w3.org/2000/svg"
              viewBox="0 0 512 512"
              className="w-full h-full"
              role="img"
              aria-label="openhomepage"
            >
              <title>openhomepage</title>
              <path d="M256 86 L446 248 H66 Z" style={{ fill: "rgb(var(--color-logo-start))" }} />
              <rect
                x="122"
                y="232"
                width="268"
                height="236"
                rx="22"
                style={{ fill: "rgb(var(--color-logo-start))" }}
              />
              <rect
                x="148"
                y="258"
                width="104"
                height="88"
                rx="14"
                style={{ fill: "rgb(var(--color-logo-stop))" }}
              />
              <rect
                x="260"
                y="258"
                width="104"
                height="88"
                rx="14"
                style={{ fill: "rgb(var(--color-logo-stop) / 0.55)" }}
              />
              <rect
                x="148"
                y="356"
                width="104"
                height="88"
                rx="14"
                style={{ fill: "rgb(var(--color-logo-stop) / 0.55)" }}
              />
              <rect
                x="260"
                y="356"
                width="104"
                height="88"
                rx="14"
                style={{ fill: "rgb(var(--color-logo-stop))" }}
              />
            </svg>
          </div>
        )}
      </Raw>
    </Container>
  );
}

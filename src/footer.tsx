import { Link } from "preact-router/match";
import { t, rich } from "./locales/common";
export function Footer() {
  return (
    <footer>
      <p>
        <Link href="/terms">{t("Terms of service")}</Link> ·{" "}
        <a href="mailto:help@xmit.dev">{t("GDPR requests")}</a> ·{" "}
        <a href="https://xmit.dev/abuse/">{t("Report abuse")}</a>
      </p>
      <p>{t("Running in the European Union on renewable energy.")}</p>
      <p>
        {rich("Sponsored by {sponsor}.", {
          sponsor: <a href="https://ipsomachina.com">Ipso Machina</a>,
        })}
      </p>
      <p>
        <a href="https://xmit.instatus.com/" target="_blank">
          {t("Status")}
        </a>{" "}
        |{" "}
        <a href="https://xmit.dev" target="_blank">
          {t("Blog")}
        </a>
      </p>
    </footer>
  );
}

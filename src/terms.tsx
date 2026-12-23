import { Footer } from "./footer";
import { Header } from "./header";
import { t } from "./locales/common";

export function Terms() {
  return (
    <div class="with-header">
      <Header />
      <main class="terms">
        <h1>{t("Terms of service")}</h1>
        <p>
          {t(
            "10 GB of storage and 1 TB of monthly traffic leave a wide safety margin. Neither figure is a limit.",
          )}
        </p>
        <p>
          {t(
            "Publish only what you have the right to share. We may suspend sites that expose us to legal risk.",
          )}
        </p>
      </main>
      <Footer />
    </div>
  );
}

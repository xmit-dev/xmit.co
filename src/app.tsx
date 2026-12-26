import { errorMessage } from "./serverError";
import { t } from "./locales/common";
import { signal } from "@preact/signals";
import Router, { Route } from "preact-router";
import { NewSite } from "./newSite";
import { PublishSite } from "./publish";
import { Home } from "./home";
import { Docs } from "./docs";
import { Terms } from "./terms";
import { Analytics } from "./analytics";
import { IndieAuthConsent } from "./indieauth";
import { NativeAdmin, NativePreview } from "./nativeAdmin";
import { NativeProfile, NativeProvideKey } from "./nativeIdentity";
import {
  FeaturedDomains,
  NativeSiteSettings,
  NativeTeamSettings,
} from "./nativeSettings";
import { NativeSupport } from "./nativeSupport";
import { SiteFiles } from "./siteFiles";
import "./app.css";

const errors = signal<(string | Error)[]>([]);
export function logError(error: string | Error) {
  errors.value = [...errors.value, error];
}

export function App() {
  return (
    <>
      <div class="errors">
        {errors.value.map((message, index) => (
          <button
            key={index}
            title={t("Dismiss error")}
            onClick={() => {
              errors.value = errors.value.filter((_, i) => i !== index);
            }}
          >
            {errorMessage(message)} ⨉
          </button>
        ))}
      </div>
      <Router>
        <Route path="/" component={Home} />
        <Route path="/signin/:url" component={NativePreview} />
        <Route path="/docs" component={Docs} />
        <Route path="/terms" component={Terms} />
        <Route path="/admin" component={NativeAdmin} />
        <Route path="/admin/featured-domains" component={FeaturedDomains} />
        <Route path="/admin/new" component={NewSite} />
        <Route path="/admin/user" component={NativeProfile} />
        <Route path="/admin/team/:id" component={NativeTeamSettings} />
        <Route path="/admin/site/:id" component={NativeSiteSettings} />
        <Route path="/admin/site/:id/publish" component={PublishSite} />
        <Route path="/admin/site/:id/files" component={SiteFiles} />
        <Route path="/analytics" component={Analytics} />
        <Route path="/support" component={NativeSupport} />
        <Route path="/support/:id" component={NativeSupport} />
        <Route path="/helpdesk" component={NativeSupport} />
        <Route path="/helpdesk/:id" component={NativeSupport} />
        <Route path="/provide-key/:id" component={NativeProvideKey} />
        <Route path="/indieauth" component={IndieAuthConsent} />
      </Router>
    </>
  );
}

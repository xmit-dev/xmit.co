import { LocalizedError, serverError } from "./serverError";
import { t } from "./locales/admin";
import { locale } from "./i18n";
import { encoder } from "./utils.ts";

export const accountChanges = new BroadcastChannel("xmit-account-change");
function accountChanged() {
  accountChanges.postMessage(null);
  window.dispatchEvent(new Event("xmit-account-change"));
}

export async function enroll() {
  const created = new Date();
  const userName = t("From {date}", {
    date: created.toLocaleString(locale.value),
  });
  // The opaque WebAuthn handle keeps its existing locale-independent format.
  const userID = new TextEncoder().encode(
    `From ${created.toISOString().replace(/\....Z$/, "Z")}`,
  );

  const challengeResponse = await fetch("/api/web/authn/challenge");
  if (!challengeResponse.ok)
    throw new LocalizedError(() => t("Could not get enrollment challenge"));
  const challenge = await challengeResponse.arrayBuffer();

  const creds = (await navigator.credentials.create({
    publicKey: {
      challenge,
      rp: {
        name: window.location.hostname,
        id: window.location.hostname,
      },
      user: {
        id: userID,
        name: userName,
        displayName: userName,
      },
      pubKeyCredParams: [
        { alg: -7, type: "public-key" },
        { alg: -257, type: "public-key" },
      ],
      authenticatorSelection: {
        residentKey: "preferred",
        userVerification: "preferred",
      },
    },
  })) as PublicKeyCredential | null;
  if (creds === null) {
    window.alert(t("Could not create credentials"));
    return;
  }
  const id = creds.id;
  const response = creds.response as AuthenticatorAttestationResponse;
  const attestationObject = response.attestationObject;
  const resp = await fetch("/api/web/authn/enroll", {
    method: "POST",
    body: encoder.encode(
      new Map<number, any>([
        [1, id],
        [2, new Uint8Array(attestationObject)],
        [3, new Uint8Array(response.clientDataJSON)],
      ]),
    ),
  });
  if (resp.status != 200) {
    const body = await resp.text();
    throw new LocalizedError(() =>
      t("Could not enroll: {reason}", { reason: serverError(body) }),
    );
  }
  accountChanged();
}

export async function signin() {
  const challengeResp = await fetch("/api/web/authn/challenge");
  if (challengeResp.status != 200) {
    window.alert(
      t("Could not get challenge: {reason}", {
        reason: serverError(challengeResp.statusText) || challengeResp.status,
      }),
    );
    return;
  }
  const challenge = await challengeResp.arrayBuffer();
  const creds = (await navigator.credentials.get({
    publicKey: {
      rpId: window.location.hostname,
      challenge,
      userVerification: "preferred",
    },
  })) as PublicKeyCredential | null;
  if (creds == null) {
    throw new LocalizedError(() => t("Could not get credentials"));
  }
  const id = creds.id;
  const response = creds.response as AuthenticatorAssertionResponse;
  const clientDataJSON = response.clientDataJSON;
  const authenticatorData = response.authenticatorData;
  const signature = response.signature;
  const resp = await fetch("/api/web/authn/signin", {
    method: "POST",
    body: encoder.encode(
      new Map<number, any>([
        [1, id],
        [2, new Uint8Array(clientDataJSON)],
        [3, new Uint8Array(authenticatorData)],
        [4, new Uint8Array(signature)],
      ]),
    ),
  });
  if (resp.status != 200) {
    const body = await resp.text();
    throw new LocalizedError(() =>
      t("Could not sign in: {reason}", { reason: serverError(body) }),
    );
  }
  accountChanged();
}

export async function signout() {
  const resp = await fetch("/api/web/authn/signout", { method: "POST" });
  if (resp.status != 200) {
    const body = await resp.text();
    throw new LocalizedError(() =>
      t("Could not sign out: {reason}", { reason: serverError(body) }),
    );
  }
  accountChanged();
}

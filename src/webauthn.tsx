export const accountChanges = new BroadcastChannel("xmit-account-change");
function accountChanged() {
  accountChanges.postMessage(null);
  window.dispatchEvent(new Event("xmit-account-change"));
}
import { encoder } from "./utils.ts";

export async function enroll() {
  const userName = `From ${new Date().toISOString().replace(/\....Z$/, "Z")}`;
  const userID = new TextEncoder().encode(userName);

  const challengeResponse = await fetch("/api/web/authn/challenge");
  if (!challengeResponse.ok) throw new Error("Could not get enrollment challenge");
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
    window.alert("could not create credentials");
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
    throw new Error(`Could not enroll: ${body}`);
  }
  accountChanged();
}

export async function signin() {
  const challengeResp = await fetch("/api/web/authn/challenge");
  if (challengeResp.status != 200) {
    window.alert(`Could not get challenge: ${challengeResp.statusText}`);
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
    throw new Error("Could not get credentials");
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
    throw new Error(`Could not sign in: ${body}`);
  }
  accountChanged();
}

export async function signout() {
  const resp = await fetch("/api/web/authn/signout", { method: "POST" });
  if (resp.status != 200) {
    const body = await resp.text();
    throw new Error(`Could not sign out: ${body}`);
  }
  accountChanged();
}

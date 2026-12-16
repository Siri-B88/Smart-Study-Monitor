
const API_URL = "http://127.0.0.1:8000";

const TRUSTED_ORIGIN = "http://localhost:5173";

let connecting = false;


// ==========================================
// CONNECT EXTENSION ACCOUNT
// ==========================================

chrome.runtime.onMessageExternal.addListener(

  (message, sender, sendResponse) => {

    let senderOrigin;

    try {

      senderOrigin = new URL(sender.url).origin;

    } catch {

      sendResponse({
        success: false,
        error: "Invalid sender."
      });

      return false;

    }

    if (senderOrigin !== TRUSTED_ORIGIN) {

      sendResponse({
        success: false,
        error: "Unauthorized website."
      });

      return false;

    }

    if (message?.type !== "CONNECT_FOCUS") {

      sendResponse({
        success: false,
        error: "Unsupported request."
      });

      return false;

    }

    if (connecting) {

      sendResponse({
        success: false,
        error: "Connection already in progress."
      });

      return false;

    }

    connecting = true;

    connectAccount(message.code)

      .then(result => sendResponse(result))

      .catch(error => sendResponse({

        success: false,

        error: error.message

      }))

      .finally(() => {

        connecting = false;

      });

    return true;

  }

);


// ==========================================
// EXCHANGE INTERNAL AUTHORIZATION CODE
// ==========================================

async function connectAccount(code) {

  if (typeof code !== "string" || code.length < 32) {

    throw new Error("Invalid authorization request.");

  }

  const response = await fetch(

    `${API_URL}/website/extension/connect`,

    {

      method: "POST",

      headers: {
        "Content-Type": "application/json"
      },

      body: JSON.stringify({ code }),

      cache: "no-store"

    }

  );

  const data = await response.json();

  if (!response.ok || !data.extension_token) {

    throw new Error(

      typeof data.detail === "string"

        ? data.detail

        : "Extension connection failed."

    );

  }


  // Store restricted authorization only.

  await chrome.storage.session.set({

    extensionToken: data.extension_token,

    studentName: data.student_name,

    expiresAt: data.expires_at

  });


  // Remove old unrestricted login token.

  await chrome.storage.session.remove("token");


  // Open extension interface.

  try {

    await chrome.action.openPopup();

  } catch {

    await chrome.windows.create({

      url: chrome.runtime.getURL("popup.html"),

      type: "popup",

      width: 420,

      height: 600

    });

  }

  return {

    success: true,

    connected: true

  };

}

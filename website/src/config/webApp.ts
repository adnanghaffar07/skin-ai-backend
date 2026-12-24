/** Whether this build has the web app (see web-app-switch.mjs). Parts of the public pages that belong to it show only then. */
export const webApp = !!process.env.NEXT_PUBLIC_WEB_APP && process.env.NEXT_PUBLIC_WEB_APP !== "0";

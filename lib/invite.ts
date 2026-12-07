import { APP_NAME } from "./constants";

/** The WhatsApp invite message for a league — a punchy, low-friction hook with
 * a bit of FOMO. The link below it renders a rich preview (see the join page's
 * generateMetadata + opengraph-image). Client-safe (APP_NAME is a plain string). */
export function inviteMessage(leagueName: string, url: string): string {
  return [
    `🏆 הוזמנת לליגה "${leagueName}" ב"${APP_NAME}"`,
    ``,
    `מנחשים מה יקרה במציאות — ספורט, חדשות, כלכלה ובידור — צוברים נקודות, ומגלים מי הכי חד בחבר'ה.`,
    ``,
    `👇 הצטרפו עכשיו (חינם, בכניסה מהירה עם גוגל):`,
    url,
  ].join("\n");
}

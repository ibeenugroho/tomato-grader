/* Tomato Grader — deployment settings.
 *
 * The app works fully without these: gradings stay on the phone and can be downloaded as CSV.
 * To also send them to a Google Sheet, deploy google-apps-script/Code.gs (see README) and fill in:
 * SHEET_ENDPOINT: the Web app URL from Google Apps Script (ends in /exec).
 * FARMER_KEY:     the FARMER_KEY you set in the Apps Script project properties. Anyone with the app link
 *                 can read this file, so treat the key as public: the receiver only lets it ADD rows.
 */
window.TG_CONFIG = {
  SHEET_ENDPOINT: "",
  FARMER_KEY: "",
  APP_VERSION: "1.3.0"
};

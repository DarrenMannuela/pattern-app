// The app's look: light (the default) or dark, remembered on this device.
const KEY = "konveksi-theme";
const BAR = { light: "#131a32", dark: "#0a0f1e" }; // the phone's status bar, matching the top bar

export function readTheme() {
  try {
    return localStorage.getItem(KEY) === "dark" ? "dark" : "light";
  } catch {
    return "light"; // storage blocked: the default, for this visit
  }
}

export function applyTheme(theme) {
  document.documentElement.dataset.theme = theme;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", BAR[theme]);
}

export function saveTheme(theme) {
  applyTheme(theme);
  try {
    localStorage.setItem(KEY, theme);
  } catch {
    // not remembered; it still holds until the page is closed
  }
}

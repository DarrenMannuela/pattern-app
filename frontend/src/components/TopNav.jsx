import { useState } from "react";
import Icon from "./Icon.jsx";
import { readTheme, saveTheme } from "../lib/theme.js";

function ThemeSwitch() {
  const [theme, setTheme] = useState(readTheme);
  const next = theme === "dark" ? "light" : "dark";
  return (
    <button
      type="button"
      className="icon-btn topnav-theme"
      onClick={() => {
        saveTheme(next);
        setTheme(next);
      }}
      aria-label={`Switch to ${next} mode`}
      title={`Switch to ${next} mode`}
    >
      <Icon name={theme === "dark" ? "sun" : "moon"} />
    </button>
  );
}

export default function TopNav({ tab, setTab }) {
  return (
    <nav className="topnav" aria-label="Main">
      <div className="brand">
        <img src="/favicon.svg" alt="" width="28" height="28" />
        <span>Konveksi<span className="phone-hide"> Studio</span></span>
      </div>
      <div className="topnav-tabs">
        {[["orders", "Orders"], ["layout", "Cutting layout"]].map(([key, label]) => (
          <button type="button" key={key} className={tab === key ? "tab active" : "tab"} aria-current={tab === key ? "page" : undefined} onClick={() => setTab(key)}>
            {label}
          </button>
        ))}
      </div>
      <ThemeSwitch />
    </nav>
  );
}

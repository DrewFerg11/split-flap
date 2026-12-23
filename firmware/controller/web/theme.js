// Black page or light page, remembered by this browser. Loaded before the page is drawn, so a light page
// never starts black (the content security policy allows no inline scripts).
try { document.documentElement.dataset.theme = localStorage.getItem("theme") === "light" ? "light" : "dark"; }
catch { document.documentElement.dataset.theme = "dark"; }

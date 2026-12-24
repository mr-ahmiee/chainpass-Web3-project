// Runs before the page is drawn, so dark mode does not start with a white flash
try { if (localStorage.getItem("chainpass-mode") === "dark") document.documentElement.dataset.theme = "dark"; } catch (_) {}

// Apply the saved theme and text size before the first paint (no flash).
try {
  var t = localStorage.getItem("f93-quiz-theme");
  if (t === "light") document.documentElement.classList.add("light");
  else document.documentElement.classList.add("dark");
  var s = Number(localStorage.getItem("f93-quiz-text-scale"));
  if (s >= 0.85 && s <= 1.4) document.documentElement.style.setProperty("--text-scale", String(s));
} catch (e) { document.documentElement.classList.add("dark"); }

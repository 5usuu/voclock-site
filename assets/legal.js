(() => {
  "use strict";

  const root = document.documentElement;
  const darkQuery = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)");
  const motionQuery = window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)");

  // Sync html[data-theme] so assets/sea.js follows the system color scheme
  // (or an explicit theme preference saved on the marketing pages).
  function readSavedTheme() {
    try {
      const saved = localStorage.getItem("voclock-theme");
      return saved === "light" || saved === "dark" ? saved : null;
    } catch (e) {
      return null;
    }
  }

  function applyTheme() {
    const saved = readSavedTheme();
    const theme = saved || (darkQuery && darkQuery.matches ? "dark" : "light");
    root.setAttribute("data-theme", theme);
  }

  applyTheme();
  if (darkQuery) {
    const onSchemeChange = () => {
      if (!readSavedTheme()) {
        root.setAttribute("data-theme", darkQuery.matches ? "dark" : "light");
      }
    };
    if (darkQuery.addEventListener) darkQuery.addEventListener("change", onSchemeChange);
    else if (darkQuery.addListener) darkQuery.addListener(onSchemeChange);
  }

  // Pause CSS animations while the tab is hidden.
  function syncVisibility() {
    root.classList.toggle("tab-hidden", document.hidden);
  }
  document.addEventListener("visibilitychange", syncVisibility);
  syncVisibility();

  // Purely visual top reading-progress bar.
  const beam = document.querySelector(".scroll-beam");
  if (beam) {
    let scheduled = false;
    function updateBeam() {
      scheduled = false;
      if (motionQuery && motionQuery.matches) {
        beam.style.setProperty("--scroll-progress", "0");
        return;
      }
      const scrollable = Math.max(1, root.scrollHeight - window.innerHeight);
      const progress = Math.max(0, Math.min(1, window.scrollY / scrollable));
      beam.style.setProperty("--scroll-progress", String(progress));
    }
    function requestUpdate() {
      if (scheduled) return;
      scheduled = true;
      requestAnimationFrame(updateBeam);
    }
    window.addEventListener("scroll", requestUpdate, { passive: true });
    window.addEventListener("resize", requestUpdate, { passive: true });
    document.addEventListener("toggle", requestUpdate, true);
    document.addEventListener("click", (event) => {
      if (event.target && event.target.closest && event.target.closest(".langs button")) {
        requestUpdate();
      }
    });
    if (motionQuery) {
      if (motionQuery.addEventListener) motionQuery.addEventListener("change", updateBeam);
      else if (motionQuery.addListener) motionQuery.addListener(updateBeam);
    }
    updateBeam();
  }
})();

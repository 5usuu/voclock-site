(() => {
  "use strict";
  const root = document.documentElement;
  const calm = document.currentScript?.dataset.intensity === "calm";
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const small = matchMedia("(max-width: 700px), (pointer: coarse)");
  const frames = new Set(), glRipples = [], clickRings = [], burstParticles = [];
  const MAX_WEBGL_RIPPLES = 6;
  let canvas = document.getElementById("sea-canvas");
  let effects, fx, width = 1, height = 1, time = 0, previous = 0, pending = 0, lastFrame = 0, renderer, acquiredWebGL = false;
  const pointer = { x: -2, y: -2 };

  if (!(canvas instanceof HTMLCanvasElement)) { canvas = document.createElement("canvas"); canvas.id = "sea-canvas"; }
  if (canvas.parentElement !== document.body) document.body.prepend(canvas);
  function styleCanvas(element, zIndex) {
    element.setAttribute("aria-hidden", "true");
    Object.assign(element.style, { position: "fixed", inset: "0", width: "100%", height: "100%", display: "block", maxWidth: "none", pointerEvents: "none", zIndex });
  }
  document.body.style.isolation = "isolate";
  styleCanvas(canvas, "-1");
  canvas.style.background = "#0b1a2c";
  if (calm) canvas.style.opacity = ".55";
  if (!calm) {
    effects = document.createElement("canvas");
    effects.id = "sea-effects";
    styleCanvas(effects, "90");
    document.body.append(effects);
    fx = effects.getContext("2d");
  }

  const vertex = `attribute vec2 a_pos; void main() { gl_Position = vec4(a_pos, 0.0, 1.0); }`;
  // flex.html's fragment shader, retained as the single scene for both themes.
  const fsSrc = `
    precision mediump float;
    uniform vec2 u_res;
    uniform float u_time;
    uniform vec2 u_mouse;
    uniform vec4 u_ripples[6];
    uniform float u_day;

    float wave(vec2 p, float t) {
      float v = 0.0;
      v += sin(p.x * 3.1 + t * 0.72 + cos(p.y * 2.2 - t * 0.45));
      v += sin(p.y * 4.4 - t * 0.58 + sin(p.x * 2.7 + t * 0.36)) * 0.75;
      v += sin((p.x + p.y) * 3.7 + t * 0.48) * 0.5;
      v += cos((p.x - p.y * 1.3) * 5.2 - t * 0.84) * 0.35;
      return v;
    }

    void main() {
      vec2 uv = gl_FragCoord.xy / u_res;
      vec2 aspect = vec2(u_res.x / max(u_res.y, 1.0), 1.0);
      vec2 p = uv * aspect;

      // Interactive click ripples
      float rSum = 0.0;
      vec2 rOffset = vec2(0.0);
      for (int i = 0; i < 6; i++) {
        vec4 rp = u_ripples[i];
        if (rp.w > 0.01) {
          float age = u_time - rp.z;
          if (age >= 0.0 && age < 3.4) {
            vec2 d = (uv - rp.xy) * aspect;
            float dist = length(d);
            float radius = age * 0.42;
            float ring = exp(-pow((dist - radius) * 14.0, 2.0)) * exp(-age * 1.15) * rp.w;
            float osc = sin((dist - radius) * 52.0);
            rSum += ring * (0.6 + 0.4 * osc);
            rOffset += normalize(d + 0.0001) * ring * osc * 0.018;
          }
        }
      }

      vec2 q = (p + rOffset) * 2.3;
      float w1 = wave(q, u_time);
      float w2 = wave(q * 1.65 + vec2(w1 * 0.25, -w1 * 0.2), u_time * 1.15);
      float caustic = pow(clamp(0.5 + 0.26 * (w1 + w2), 0.0, 1.0), 3.6);

      // Dusk sea palette
      vec3 night = vec3(0.043, 0.102, 0.173);
      vec3 prussian = vec3(0.122, 0.306, 0.475);
      vec3 waveBlue = vec3(0.498, 0.659, 0.820);
      vec3 coral = vec3(0.878, 0.463, 0.310);
      vec3 gold = vec3(1.000, 0.831, 0.604);

      // Vertical dusk gradient
      float skyGrad = smoothstep(0.0, 1.0, uv.y);
      vec3 col = mix(night * 0.82, prussian * 0.88, smoothstep(0.08, 0.88, uv.y));

      // Dusk horizon coral/gold glow
      float horizon = exp(-pow((uv.y - 0.56) * 3.1, 2.0));
      float horizDrift = 0.5 + 0.5 * sin(uv.x * 2.6 + u_time * 0.22);
      col += coral * horizon * (0.14 + 0.08 * horizDrift);
      col += gold * exp(-pow((uv.y - 0.64) * 4.5, 2.0)) * 0.08 * (1.0 - abs(uv.x - 0.65));

      // Aurora ribbons in upper half
      float auroraWave = sin(uv.x * 5.2 + u_time * 0.35 + sin(uv.x * 2.1 - u_time * 0.2)) * 0.08;
      float auroraBand = exp(-pow((uv.y - (0.78 + auroraWave)) * 9.5, 2.0));
      float auroraBand2 = exp(-pow((uv.y - (0.86 - auroraWave * 0.8)) * 11.0, 2.0));
      col += mix(waveBlue, gold, 0.32) * auroraBand * 0.26;
      col += mix(coral, waveBlue, 0.6) * auroraBand2 * 0.18;

      // Underwater caustics stronger in lower sea
      float seaMask = smoothstep(0.95, 0.05, uv.y);
      col += mix(waveBlue, gold, 0.22) * caustic * 0.36 * seaMask;

      // Neon caustic veins
      vec3 teal = vec3(0.10, 0.85, 0.80);
      vec3 violet = vec3(0.42, 0.30, 0.95);
      float vein = pow(1.0 - abs(sin(w1 * 1.7 + w2 * 0.9)), 9.0);
      col += mix(teal, violet, 0.5 + 0.5 * sin(uv.x * 3.0 + u_time * 0.3)) * vein * 0.42 * seaMask;
      col += teal * auroraBand * 0.30 + violet * auroraBand2 * 0.42;
      // Golden light path on the water
      float path = exp(-pow((uv.x - 0.72 + 0.03 * sin(uv.y * 30.0 + u_time * 2.0)) * 7.0, 2.0));
      col += gold * path * pow(caustic, 0.6) * 0.30 * smoothstep(0.6, 0.0, uv.y);
      col = mix(vec3(dot(col, vec3(0.299, 0.587, 0.114))), col, 1.3);

      // Pointer bioluminescence glow
      float mDist = length((uv - u_mouse) * aspect);
      col += mix(waveBlue, gold, 0.45) * exp(-mDist * 4.8) * 0.16;

      // Click ripple highlights
      col += mix(gold, waveBlue, 0.45) * clamp(rSum, 0.0, 1.2) * 0.52;

      // Subtle vignette
      float vig = 1.0 - 0.32 * dot(uv - 0.5, uv - 0.5) * 2.2;
      col *= clamp(vig, 0.65, 1.05);

      // Light theme: the same water and veins on a cream sky and a clear blue sea.
      vec3 day = mix(vec3(0.38, 0.67, 0.82), vec3(0.99, 0.95, 0.86), smoothstep(0.0, 0.9, uv.y));
      day = mix(day, vec3(1.0, 0.78, 0.58), exp(-pow((uv.y - 0.55) * 3.4, 2.0)) * 0.6);
      float lum = dot(col, vec3(0.299, 0.587, 0.114));
      day += (col - vec3(lum)) * 0.5 + vec3(smoothstep(0.17, 0.66, lum)) * 0.24;
      col = mix(col, clamp(day, 0.0, 1.0), u_day);

      gl_FragColor = vec4(col, 1.0);
    }
  `;

  function webglRenderer(element) {
    const gl = element.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
    if (!gl) return null;
    acquiredWebGL = true;
    function compile(type, source) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      if (gl.getShaderParameter(shader, gl.COMPILE_STATUS)) return shader;
      gl.deleteShader(shader);
      return null;
    }
    const vs = compile(gl.VERTEX_SHADER, vertex), fs = compile(gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    const program = gl.createProgram();
    gl.attachShader(program, vs); gl.attachShader(program, fs); gl.linkProgram(program);
    gl.deleteShader(vs); gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
    const position = gl.getAttribLocation(program, "a_pos");
    gl.enableVertexAttribArray(position);
    gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);
    gl.useProgram(program);
    const locations = {
      res: gl.getUniformLocation(program, "u_res"), time: gl.getUniformLocation(program, "u_time"),
      mouse: gl.getUniformLocation(program, "u_mouse"), ripples: gl.getUniformLocation(program, "u_ripples"), day: gl.getUniformLocation(program, "u_day")
    };
    const uniforms = new Float32Array(MAX_WEBGL_RIPPLES * 4);
    return () => {
      uniforms.fill(0);
      glRipples.forEach((ripple, index) => uniforms.set([ripple.x, ripple.y, ripple.t, ripple.s], index * 4));
      gl.viewport(0, 0, element.width, element.height);
      gl.uniform2f(locations.res, element.width, element.height);
      gl.uniform1f(locations.time, time);
      gl.uniform2f(locations.mouse, pointer.x, 1 - pointer.y);
      gl.uniform4fv(locations.ripples, uniforms);
      gl.uniform1f(locations.day, root.dataset.theme === "light" ? 1 : 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };
  }

  // flex.html's Canvas 2D fallback: the same dusk-water composition.
  function paintFallback(context) {
    const w = canvas.width, h = canvas.height;
    const gradient = context.createLinearGradient(0, 0, 0, h);
    gradient.addColorStop(0, "#0f2740"); gradient.addColorStop(.45, "#1F4E79");
    gradient.addColorStop(.75, "#0f2339"); gradient.addColorStop(1, "#07111e");
    context.fillStyle = gradient; context.fillRect(0, 0, w, h);
    context.save();
    for (let k = 0; k < 4; k++) {
      context.beginPath();
      const baseY = h * (.24 + k * .2);
      context.moveTo(0, baseY);
      for (let x = 0; x <= w; x += Math.max(24, w / 28)) {
        context.lineTo(x, baseY + Math.sin(x * .004 + time * (.7 + k * .2) + k) * 26);
      }
      context.lineTo(w, h); context.lineTo(0, h); context.closePath();
      context.fillStyle = k === 0 ? "rgba(224,118,79,0.09)" : "rgba(127,168,209,0.07)";
      context.fill();
    }
    context.restore();
  }
  function useFallback(replace) {
    if (replace) {
      const next = canvas.cloneNode(false);
      canvas.replaceWith(next); canvas = next; styleCanvas(canvas, "-1");
    }
    let context;
    try { context = canvas.getContext("2d"); } catch { context = null; }
    canvas.dataset.renderer = context ? "2d" : "static";
    renderer = context ? () => paintFallback(context) : null;
  }
  try { renderer = webglRenderer(canvas); } catch { renderer = null; }
  if (renderer) {
    canvas.dataset.renderer = "webgl";
    canvas.addEventListener("webglcontextlost", event => { event.preventDefault(); useFallback(true); resize(); }, { once: true });
  } else useFallback(acquiredWebGL);

  const ambientParticles = Array.from({ length: small.matches ? 24 : 44 }, () => ({
    x: Math.random() * innerWidth, y: Math.random() * innerHeight, r: 1.1 + Math.random() * 2.4,
    vx: (Math.random() - .5) * 14, vy: -6 - Math.random() * 14, phase: Math.random() * Math.PI * 2,
    hue: Math.random() < .45 ? "#FFD49A" : (Math.random() < .7 ? "#7FA8D1" : "#E0764F")
  }));
  function resize() {
    width = Math.max(1, innerWidth); height = Math.max(1, innerHeight);
    const dpr = Math.min(devicePixelRatio || 1, small.matches ? 1 : 1.5);
    const seaRatio = Math.min(dpr * (calm ? .55 : .8), Math.sqrt(1000000 / (width * height)));
    canvas.width = Math.max(1, Math.round(width * seaRatio));
    canvas.height = Math.max(1, Math.round(height * seaRatio));
    if (fx && effects) {
      effects.width = Math.max(1, Math.round(width * dpr));
      effects.height = Math.max(1, Math.round(height * dpr));
      fx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    drawStatic();
  }
  function drawStatic() {
    canvas.style.filter = root.dataset.theme === "light" && canvas.dataset.renderer !== "webgl" ? "brightness(2.4) saturate(.7)" : "none";
    if (motion.matches || document.hidden) renderer?.();
  }
  function spawnRipple(x, y, strength = 1, color = "#FFD49A") {
    if (calm || motion.matches) return;
    glRipples.push({ x: x / width, y: 1 - y / height, t: time, s: strength });
    if (glRipples.length > MAX_WEBGL_RIPPLES) glRipples.shift();
    clickRings.push({ x, y, r: 8, maxR: 92 * strength, alpha: .78, color });
    if (clickRings.length > 10) clickRings.shift();
  }
  function spawnFireworks(x, y, count = 42, colors = ["#FFD49A", "#F59E0B", "#E0764F", "#7FA8D1", "#EFE6D2"]) {
    if (calm || motion.matches) return;
    for (let i = 0; i < count; i++) {
      const angle = (Math.PI * 2 * i) / count + (Math.random() - .5) * .35, speed = 75 + Math.random() * 240;
      burstParticles.push({ x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed - 65, size: 2.2 + Math.random() * 4.2, rot: Math.random() * Math.PI * 2, vrot: (Math.random() - .5) * 8, life: 1, decay: .65 + Math.random() * .55, color: colors[i % colors.length], rect: Math.random() > .45 });
    }
    while (burstParticles.length > 150) burstParticles.shift();
  }
  function paintEffects(dt) {
    if (!fx) return;
    fx.clearRect(0, 0, width, height);
    for (const particle of ambientParticles) {
      particle.phase += dt * 1.4;
      particle.x += (particle.vx + Math.sin(particle.phase) * 9) * dt; particle.y += particle.vy * dt;
      if (particle.y < -12) { particle.y = height + 12; particle.x = Math.random() * width; }
      if (particle.x < -12) particle.x = width + 12; if (particle.x > width + 12) particle.x = -12;
      fx.globalAlpha = .22 + .34 * (.5 + .5 * Math.sin(particle.phase * 1.3));
      fx.fillStyle = particle.hue; fx.beginPath(); fx.arc(particle.x, particle.y, particle.r, 0, Math.PI * 2); fx.fill();
    }
    for (let i = clickRings.length - 1; i >= 0; i--) {
      const ring = clickRings[i]; ring.r += (ring.maxR - ring.r) * Math.min(1, dt * 4.5) + dt * 32; ring.alpha -= dt * 1.05;
      if (ring.alpha <= .01) { clickRings.splice(i, 1); continue; }
      fx.globalAlpha = ring.alpha; fx.strokeStyle = ring.color; fx.lineWidth = 1.6;
      fx.beginPath(); fx.arc(ring.x, ring.y, ring.r, 0, Math.PI * 2); fx.stroke();
      if (ring.r > 22) { fx.globalAlpha = ring.alpha * .45; fx.strokeStyle = "#7FA8D1"; fx.beginPath(); fx.arc(ring.x, ring.y, ring.r * .65, 0, Math.PI * 2); fx.stroke(); }
    }
    for (let i = burstParticles.length - 1; i >= 0; i--) {
      const burst = burstParticles[i];
      burst.vy += 320 * dt; burst.vx *= Math.pow(.96, dt * 60); burst.x += burst.vx * dt; burst.y += burst.vy * dt; burst.rot += burst.vrot * dt; burst.life -= burst.decay * dt;
      if (burst.life <= 0) { burstParticles.splice(i, 1); continue; }
      fx.save(); fx.globalAlpha = Math.max(0, burst.life); fx.translate(burst.x, burst.y); fx.rotate(burst.rot); fx.fillStyle = burst.color;
      if (burst.rect) fx.fillRect(-burst.size, -burst.size * .55, burst.size * 2, burst.size * 1.1);
      else { fx.beginPath(); fx.arc(0, 0, burst.size * .75, 0, Math.PI * 2); fx.fill(); }
      fx.restore();
    }
    fx.globalAlpha = 1;
  }
  function tick(now) {
    pending = 0;
    if (motion.matches || document.hidden) return;
    const dt = previous ? Math.min((now - previous) / 1000, .045) : 1 / 60;
    previous = now; time += dt;
    while (glRipples.length && time - glRipples[0].t > 3.4) glRipples.shift();
    const interval = calm ? 1000 / 20 : small.matches ? 1000 / 30 : 1000 / 48;
    if (now - lastFrame >= interval - 1) { renderer?.(); lastFrame = now - (now - lastFrame) % interval; }
    paintEffects(dt); frames.forEach(frame => frame(dt)); schedule();
  }
  function schedule() { if (!pending && !motion.matches && !document.hidden) pending = requestAnimationFrame(tick); }
  function updateMotion() {
    cancelAnimationFrame(pending); pending = previous = 0;
    if (motion.matches) { glRipples.length = clickRings.length = burstParticles.length = 0; pointer.x = pointer.y = -2; fx?.clearRect(0, 0, width, height); time = 0; }
    drawStatic(); schedule();
  }
  if (!calm) {
    window.addEventListener("pointermove", event => { pointer.x = event.clientX / width; pointer.y = event.clientY / height; }, { passive: true });
    window.addEventListener("pointerdown", event => { if (event.button === 0 && event.isPrimary) spawnRipple(event.clientX, event.clientY, small.matches ? .7 : 1); }, { passive: true });
    document.addEventListener("voclock:unlock", event => {
      if (document.hidden) return;
      const { x, y } = event.detail || {};
      if (!Number.isFinite(x) || !Number.isFinite(y)) return;
      spawnRipple(x, y, 1.65); spawnFireworks(x, y, small.matches ? 36 : 84);
    });
  }
  window.VocLockSea = { onFrame(callback) { frames.add(callback); return () => frames.delete(callback); } };
  new MutationObserver(drawStatic).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  window.addEventListener("resize", resize, { passive: true });
  motion.addEventListener("change", updateMotion);
  document.addEventListener("visibilitychange", updateMotion);
  resize(); schedule();
})();

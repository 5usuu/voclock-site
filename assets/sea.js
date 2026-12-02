
(() => {
  "use strict";

  const root = document.documentElement;
  const calm = document.currentScript?.dataset.intensity === "calm";
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const small = matchMedia("(max-width: 700px), (pointer: coarse)");
  const frames = new Set();
  const rings = [];
  const home = document.body.classList.contains("page-home");
  const sparks = [];
  let canvas = document.getElementById("sea-canvas");
  if (!(canvas instanceof HTMLCanvasElement)) {
    canvas = document.createElement("canvas");
    canvas.id = "sea-canvas";
  }
  if (canvas.parentElement !== document.body) document.body.prepend(canvas);

  function styleCanvas(element, zIndex) {
    element.setAttribute("aria-hidden", "true");
    Object.assign(element.style, {
      position: "fixed", inset: "0", width: "100%", height: "100%",
      display: "block", maxWidth: "none", pointerEvents: "none", zIndex
    });
  }

  // A body-level stacking context keeps the sea above the body background and
  // behind its content, including when a page supplies its own canvas.
  document.body.style.isolation = "isolate";
  styleCanvas(canvas, "-1");
  if (calm) canvas.style.opacity = ".42";
  canvas.style.background = "#101e33";

  const effects = calm ? null : document.createElement("canvas");
  const fx = effects?.getContext("2d");
  if (fx) {
    effects.id = "sea-effects";
    styleCanvas(effects, "90");
    document.body.append(effects);
  }

  const vertex = 'attribute vec2 point; void main(){ gl_Position = vec4(point, 0., 1.); }';
  const fragment = [
    'precision mediump float;',
    'uniform vec2 size, pointer;',
    'uniform float time, day, home;',
    'uniform vec4 rings[6];',
    'float sq(float x) { return x * x; }',
    'float hash(vec2 p) { return fract(sin(dot(mod(p, 127.), vec2(41.73, 113.41))) * 437.1); }',
    'float chop(vec2 p, float t) {',
    '  return sin(p.x + sin(p.y * .72 - t) * 1.2 + t) * .54',
    '       + sin(p.x * 1.63 - p.y * 1.28 - t * 1.27) * .29',
    '       + cos(p.x * .58 + p.y * 2.15 + t * 1.66) * .17;',
    '}',
    'void main() {',
    '  vec2 uv = gl_FragCoord.xy / size;',
    '  float aspect = size.x / size.y;',
    '  vec2 p = vec2((uv.x - .5) * aspect, uv.y);',
    '  float sunX = mix(.76, mix(.68, .87, home), step(1., aspect));',
    '  vec2 sun = vec2((sunX - .5) * aspect, .52);',
    '  vec2 toSun = p - sun;',
    '  float horizon = .405;',
    '  float ripple = 0.;',
    '  vec2 distort = vec2(0.);',
    '  for (int i = 0; i < 6; i++) {',
    '    vec4 r = rings[i];',
    '    if (r.w > 0.) {',
    '      vec2 d = (uv - r.xy) * vec2(aspect, 1.);',
    '      float band = length(d) - r.z * .37;',
    '      float ring = exp(-sq(band * 23.)) * exp(-r.z * 1.55) * r.w;',
    '      float crest = cos(band * 105.);',
    '      ripple += ring * (.55 + .45 * crest);',
    '      distort += d * ring * crest * .18;',
    '    }',
    '  }',
    '  vec3 warm = mix(vec3(1., .48, .43), vec3(.91, .51, .19), day);',
    '  vec3 gold = mix(vec3(1., .74, .44), vec3(1., .92, .64), day);',
    '  vec3 skyTop = mix(vec3(.035, .066, .18), vec3(.53, .78, .84), day);',
    '  vec3 skyLow = mix(vec3(.19, .13, .32), vec3(.97, .73, .49), day);',
    '  vec3 sky = mix(skyLow, skyTop, smoothstep(horizon, 1., uv.y));',
    '  sky += warm * exp(-length(toSun * vec2(2.2, 4.7))) * mix(.35, .19, day);',
    '  float discY = floor(p.y * 145.) / 145.;',
    '  float disk = 1. - smoothstep(.076, .079, length(vec2(toSun.x, discY - sun.y)));',
    '  float slices = mix(.46, 1., smoothstep(.13, .42, fract(p.y * 110.))) * (1. - day) + day;',
    '  sky = mix(sky, mix(warm, gold, clamp(.6 + toSun.y * 6., 0., 1.)), disk * slices * .92);',
    '  float aurora = exp(-sq((p.y - .76 - sin(p.x * 3.4 + time * .24) * .064) * 19.));',
    '  float veil = exp(-sq((p.y - .86 + sin(p.x * 4. + time * .19) * .044) * 29.));',
    '  sky += (aurora * vec3(.18, .54, .62) + veil * vec3(.57, .22, .58)) * mix(.22, .10, day);',
    '  vec2 starGrid = p * 110.;',
    '  float seed = hash(floor(starGrid));',
    '  float star = 1. - smoothstep(.025, .17, length(fract(starGrid) - .5));',
    '  sky += vec3(.7, .82, 1.) * star * step(.972, seed) * smoothstep(.58, .92, p.y)',
    '       * (.65 + .35 * sin(time * 1.1 + seed * 270.)) * (1. - day);',
    '  float depth = max(.005, horizon - p.y);',
    '  float distance = 1. / (depth + .065);',
    '  vec2 water = vec2((p.x + distort.x) * distance * 10., (distance + distort.y) * 5.);',
    '  float swell = chop(water, time * 1.1);',
    '  float fine = chop(water * 1.67 + swell, -time * .62);',
    '  vec3 sea = mix(mix(vec3(.074, .12, .26), vec3(.30, .58, .60), day),',
    '                 mix(vec3(.018, .046, .11), vec3(.18, .43, .47), day), smoothstep(0., .41, depth));',
    '  vec3 foam = mix(vec3(.23, .57, .69), vec3(.62, .83, .77), day);',
    '  sea += foam * smoothstep(.28, .82, swell * .8 + fine * .32) * .32;',
    '  float caustic = 1. - smoothstep(.018, .15, abs(swell + fine * .35 - .36));',
    '  sea += foam * caustic * smoothstep(.01, .17, depth) * .14;',
    '  float path = exp(-sq((toSun.x + swell * (.017 + depth * .21)) / (.052 + depth * .48)));',
    '  sea += mix(warm, gold, .57) * path * (.08 + .52 * smoothstep(.16, .86, swell + fine * .24));',
    '  sea += warm * exp(-depth * 39.) * (.08 + path * .17);',
    '  vec3 color = mix(sea, sky, smoothstep(horizon - .004, horizon + .002, p.y));',
    '  color += mix(foam, gold, .45) * min(ripple, 1.3) * .29;',
    '  color += foam * exp(-length((uv - pointer) * vec2(aspect, 1.)) * 7.) * .105;',
    '  color *= 1. - (1. - day * .64) * dot(uv - .5, uv - .5) * .37;',
    '  gl_FragColor = vec4(color, 1.);',
    '}'
  ].join("\n");

  let render;
  let acquiredWebGL = false;
  let width = 1;
  let height = 1;
  let time = 0;
  let lastFrame = 0;
  let previous = 0;
  let pending = 0;
  let day = root.dataset.theme === "light" ? 1 : 0;
  const pointer = { x: -2, y: -2 };
  const lastSpark = { x: -100, y: -100 };
  const uniforms = new Float32Array(24);

  function webglRenderer(element) {
    const gl = element.getContext("webgl", {
      alpha: false, antialias: false, depth: false, powerPreference: "low-power"
    });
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

    const vs = compile(gl.VERTEX_SHADER, vertex);
    const fs = compile(gl.FRAGMENT_SHADER, fragment);
    if (!vs || !fs) return null;
    const program = gl.createProgram();
    gl.attachShader(program, vs);
    gl.attachShader(program, fs);
    gl.linkProgram(program);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;

    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const point = gl.getAttribLocation(program, "point");
    gl.enableVertexAttribArray(point);
    gl.vertexAttribPointer(point, 2, gl.FLOAT, false, 0, 0);
    gl.useProgram(program);
    const location = Object.fromEntries(["size", "pointer", "time", "day", "home", "rings[0]"]
      .map((name) => [name, gl.getUniformLocation(program, name)]));
    return () => {
      uniforms.fill(0);
      rings.forEach((ring, index) => {
        uniforms.set([ring.x, 1 - ring.y, time - ring.start, ring.strength], index * 4);
      });
      gl.viewport(0, 0, element.width, element.height);
      gl.uniform2f(location.size, element.width, element.height);
      gl.uniform2f(location.pointer, pointer.x, 1 - pointer.y);
      gl.uniform1f(location.time, calm ? time * .38 : time);
      gl.uniform1f(location.day, day);
      gl.uniform1f(location.home, home ? 1 : 0);
      gl.uniform4fv(location["rings[0]"], uniforms);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
  }

  function paintFallback(context) {
    const w = canvas.width;
    const h = canvas.height;
    const horizon = h * .595;
    const sun = w * (w > h ? (home ? .87 : .68) : .76);
    const t = calm ? time * .38 : time;
    const light = day > .5;
    const colors = light
      ? ["#91c7d7", "#f7c596", "#6a9da0", "#306f78", "#fff1bd"]
      : ["#101b38", "#66405d", "#293655", "#08152c", "#ffd2a1"];
    const sky = context.createLinearGradient(0, 0, 0, horizon);
    sky.addColorStop(0, colors[0]);
    sky.addColorStop(1, colors[1]);
    context.fillStyle = sky;
    context.fillRect(0, 0, w, horizon + 1);
    const radius = h * .079;
    const glow = context.createRadialGradient(sun, h * .48, radius, sun, h * .48, radius * 4);
    glow.addColorStop(0, light ? "#fff0bd9e" : "#fc88645e");
    glow.addColorStop(1, "#ffa86b00");
    context.fillStyle = glow;
    context.fillRect(0, 0, w, horizon);
    context.fillStyle = colors[4];
    context.beginPath();
    context.arc(sun, h * .48, radius, 0, Math.PI * 2);
    context.fill();

    const sea = context.createLinearGradient(0, horizon, 0, h);
    sea.addColorStop(0, colors[2]);
    sea.addColorStop(1, colors[3]);
    context.fillStyle = sea;
    context.fillRect(0, horizon, w, h - horizon);
    const bands = small.matches ? 24 : 38;
    for (let i = 1; i < bands; i++) {
      const depth = (i / bands) ** 2;
      const base = horizon + depth * (h - horizon);
      context.beginPath();
      for (let x = 0; x <= w + 12; x += 12) {
        const y = base + Math.sin(x / (16 + depth * 65) + i * 1.7 + t * 1.3) * (1 + depth * 5);
        if (x === 0) context.moveTo(x, y);
        else context.lineTo(x, y);
      }
      const reflection = context.createLinearGradient(0, 0, w, 0);
      reflection.addColorStop(0, light ? "#c9efeb36" : "#83d1f022");
      reflection.addColorStop((sun / w) - .18, "#dcac8020");
      reflection.addColorStop(sun / w, light ? "#fff0afcb" : "#ffbc7b9b");
      reflection.addColorStop(Math.min(1, sun / w + .1), "#d8c99824");
      reflection.addColorStop(1, "#8bd5e534");
      context.strokeStyle = reflection;
      context.lineWidth = .6 + depth * 1.4;
      context.stroke();
    }
  }

  function useFallback(replace) {
    if (replace) {
      const next = canvas.cloneNode(false);
      canvas.replaceWith(next);
      canvas = next;
    }
    let context = null;
    try {
      context = canvas.getContext("2d");
    } catch { /* The CSS palette still provides a static backdrop. */ }
    canvas.dataset.renderer = context ? "2d" : "static";
    render = context ? () => paintFallback(context) : null;
  }

  try {
    render = webglRenderer(canvas);
  } catch {
    render = null;
  }
  if (render) {
    canvas.dataset.renderer = "webgl";
    canvas.addEventListener("webglcontextlost", (event) => {
      event.preventDefault();
      useFallback(true);
      resize();
    }, { once: true });
  } else {
    // A canvas that has already acquired a WebGL context cannot switch to 2D.
    useFallback(acquiredWebGL);
  }

  function resize() {
    width = Math.max(1, innerWidth);
    height = Math.max(1, innerHeight);
    const dpr = Math.min(devicePixelRatio || 1, small.matches ? 1 : 1.5);
    const seaRatio = Math.min(dpr * (calm ? .55 : .8), Math.sqrt(1000000 / (width * height)));
    canvas.width = Math.max(1, Math.round(width * seaRatio));
    canvas.height = Math.max(1, Math.round(height * seaRatio));
    if (fx) {
      effects.width = Math.round(width * dpr);
      effects.height = Math.round(height * dpr);
      fx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }
    drawStatic();
  }

  function drawStatic() {
    canvas.style.background = root.dataset.theme === "light" ? "#a4c8cb" : "#101e33";
    if (motion.matches || document.hidden) {
      day = root.dataset.theme === "light" ? 1 : 0;
      render?.();
    }
  }

  function addRing(x, y, strength = 1) {
    rings.push({ x: x / width, y: y / height, start: time, strength });
    if (rings.length > 6) rings.shift();
  }

  function addSparks(x, y, count, burst) {
    if (!fx) return;
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = burst ? 50 + Math.random() * 370 : 12 + Math.random() * 29;
      sparks.push({
        x, y, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed,
        size: burst ? 1 + Math.random() * 2.1 : .9 + Math.random() * 1.5,
        life: (burst ? .55 : .34) + Math.random() * (burst ? .85 : .40),
        delay: burst ? Math.random() * .23 : 0,
        age: 0, burst, color: i % 4
      });
    }
    if (sparks.length > 240) sparks.splice(0, sparks.length - 240);
  }

  const nightSparks = ["#fff1c8", "#ffae85", "#91f5fd", "#edabf9"];
  const daySparks = ["#a86512", "#a84230", "#12616e", "#633f8c"];
  let fxWasActive = false;

  function paintEffects(dt) {
    if (!fx) return;
    const active = sparks.length > 0 || rings.length > 0;
    if (active || fxWasActive) fx.clearRect(0, 0, width, height);
    fxWasActive = active;
    if (!active) return;

    const colors = day > .5 ? daySparks : nightSparks;
    for (const ring of rings) {
      const age = time - ring.start;
      fx.strokeStyle = colors[0];
      fx.lineWidth = 1.1;
      for (let i = 0; i < 3; i++) {
        const radius = age * height * .37 - i * 11;
        if (radius <= 0) continue;
        fx.globalAlpha = Math.max(0, .51 - age * .43 - i * .062);
        fx.beginPath();
        fx.arc(ring.x * width, ring.y * height, radius, 0, Math.PI * 2);
        fx.stroke();
      }
    }

    for (let i = sparks.length - 1; i >= 0; i--) {
      const spark = sparks[i];
      spark.age += dt;
      const age = spark.age - spark.delay;
      if (age < 0) continue;
      if (age >= spark.life) {
        sparks.splice(i, 1);
        continue;
      }
      spark.x += spark.vx * dt;
      spark.y += spark.vy * dt;
      spark.vx *= Math.exp(-dt * 1.28);
      spark.vy += (spark.burst ? 135 : -16) * dt;
      fx.globalAlpha = (1 - age / spark.life) ** 1.5;
      fx.strokeStyle = fx.fillStyle = colors[spark.color];
      fx.lineWidth = spark.size;
      fx.beginPath();
      fx.moveTo(spark.x - spark.vx * .032, spark.y - spark.vy * .032);
      fx.lineTo(spark.x, spark.y);
      fx.stroke();
      fx.fillRect(spark.x - .9, spark.y - .9, 1.8, 1.8);
    }
    fx.globalAlpha = 1;
  }

  function tick(now) {
    pending = 0;
    if (motion.matches || document.hidden) return;
    const dt = previous ? Math.min((now - previous) / 1000, .045) : 1 / 60;
    previous = now;
    time += dt;
    day += ((root.dataset.theme === "light" ? 1 : 0) - day) * (1 - Math.exp(-dt * 9));
    while (rings.length && time - rings[0].start > 2.4) rings.shift();
    const interval = calm ? 1000 / 20 : small.matches ? 1000 / 30 : 1000 / 48;
    if (now - lastFrame >= interval - 1) {
      render?.();
      lastFrame = now - (now - lastFrame) % interval;
    }
    paintEffects(dt);
    frames.forEach((frame) => frame(dt));
    schedule();
  }

  function schedule() {
    if (!pending && !motion.matches && !document.hidden) pending = requestAnimationFrame(tick);
  }

  function updateMotion() {
    cancelAnimationFrame(pending);
    pending = previous = 0;
    if (motion.matches) {
      rings.length = sparks.length = 0;
      pointer.x = pointer.y = -2;
      fx?.clearRect(0, 0, width, height);
      time = 0;
    }
    drawStatic();
    schedule();
  }

  if (!calm) {
    window.addEventListener("pointermove", (event) => {
      if (motion.matches) return;
      pointer.x = event.clientX / width;
      pointer.y = event.clientY / height;
      if (small.matches || event.pointerType !== "mouse") return;
      if (Math.hypot(event.clientX - lastSpark.x, event.clientY - lastSpark.y) < 17) return;
      Object.assign(lastSpark, { x: event.clientX, y: event.clientY });
      addSparks(event.clientX, event.clientY, 2, false);
    }, { passive: true });
    window.addEventListener("pointerdown", (event) => {
      if (motion.matches || event.button !== 0 || !event.isPrimary) return;
      addRing(event.clientX, event.clientY, small.matches ? .7 : 1);
    }, { passive: true });
    document.addEventListener("voclock:unlock", (event) => {
      if (motion.matches || document.hidden) return;
      const { x, y } = event.detail;
      addRing(x, y, 1.65);
      addSparks(x, y, small.matches ? 44 : 104, true);
      if (!small.matches) {
        addSparks(x - 100, y - 45, 28, true);
        addSparks(x + 110, y - 35, 28, true);
      }
    });
  }

  // The marketing interactions use the same clock as the sea.
  window.VocLockSea = {
    onFrame(callback) {
      frames.add(callback);
      return () => frames.delete(callback);
    }
  };
  new MutationObserver(drawStatic).observe(root, { attributes: true, attributeFilter: ["data-theme"] });
  window.addEventListener("resize", resize, { passive: true });
  motion.addEventListener("change", updateMotion);
  document.addEventListener("visibilitychange", updateMotion);
  resize();
  schedule();
})();

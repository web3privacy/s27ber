/* Experimental "soap bubble" effect on the theme description.
   To switch it off, remove the bubble.js <script> line in index.html.
   The outline is a path redrawn every frame; it swells where the pointer is,
   and the words under the pointer are magnified. Edges stay anti-aliased. */
(function () {
  if (!window.CSS || !CSS.supports("clip-path", 'path("M0 0Z")')) return;

  var css = document.createElement("link");
  css.rel = "stylesheet";
  css.href = "./scripts/bubble.css?v=7";
  document.head.appendChild(css);

  [".theme-lead", ".hero-bubble-layout .hero-tagline"].forEach(function (selector, index) {
    var box = document.querySelector(selector);
    if (box) bubble(box, index);
  });

  function bubble(box, index) {
  var words = [];
  var blocks = box.querySelectorAll("p");
  (blocks.length ? Array.prototype.slice.call(blocks) : [box]).forEach(function (p, line) {
    var list = p.textContent.trim().split(/\s+/);
    p.textContent = "";
    list.forEach(function (text, i) {
      var span = document.createElement("span");
      span.className = "bubble-word";
      span.textContent = text;
      p.appendChild(span);
      p.appendChild(document.createTextNode(" "));
      words.push({ el: span, phase: i * 0.45 + line * 1.8, x: 0, y: 0 });
    });
  });

  var PAD = 40; // room around the box for the swelling
  var NS = "http://www.w3.org/2000/svg";
  var skin = document.createElement("div");
  skin.className = "bubble-skin";
  skin.setAttribute("aria-hidden", "true");
  var svg = document.createElementNS(NS, "svg");
  svg.setAttribute("class", "bubble-rim");
  svg.setAttribute("aria-hidden", "true");
  svg.innerHTML =
    '<defs><linearGradient id="bubble-tint-' + index + '" x1="0" y1="0" x2="0" y2="1">' +
    '<stop offset="0" stop-color="#fff" stop-opacity=".9"/>' +
    '<stop offset=".5" stop-color="#fff" stop-opacity=".25"/>' +
    '<stop offset="1" stop-color="#ff3dac" stop-opacity=".75"/></linearGradient>' +
    '<clipPath id="bubble-clip-' + index + '"><path/></clipPath></defs>' +
    '<path class="bubble-glow"/>' +
    '<g clip-path="url(#bubble-clip-' + index + ')"><path class="bubble-inner"/></g>' +
    '<path class="bubble-edge"/>';
  box.insertBefore(svg, box.firstChild);
  box.insertBefore(skin, box.firstChild);
  box.classList.add("bubble-fx");
  var paths = svg.querySelectorAll("path");
  svg.querySelector(".bubble-inner").style.stroke = "url(#bubble-tint-" + index + ")";
  svg.querySelector(".bubble-edge").style.stroke = "url(#bubble-tint-" + index + ")";

  var points = [], width = 0, height = 0;

  // sample a rounded rectangle: position and outward normal of each point
  function measure() {
    width = box.offsetWidth;
    height = box.offsetHeight;
    var r = Math.min(64, height / 2, width / 2);
    var sx = width - 2 * r, sy = height - 2 * r, arc = Math.PI * r / 2;
    var total = 2 * sx + 2 * sy + 4 * arc;
    var count = Math.max(90, Math.round(total / 12));
    var parts = [];
    function line(x, y, dx, dy, len, nx, ny) {
      parts.push([len, function (s) { return [x + dx * s, y + dy * s, nx, ny]; }]);
    }
    function corner(cx, cy, from) {
      parts.push([arc, function (s) {
        var a = from + s / r;
        return [cx + r * Math.cos(a), cy + r * Math.sin(a), Math.cos(a), Math.sin(a)];
      }]);
    }
    line(r, 0, 1, 0, sx, 0, -1);
    corner(width - r, r, -Math.PI / 2);
    line(width, r, 0, 1, sy, 1, 0);
    corner(width - r, height - r, 0);
    line(width - r, height, -1, 0, sx, 0, 1);
    corner(r, height - r, Math.PI / 2);
    line(0, height - r, 0, -1, sy, -1, 0);
    corner(r, r, Math.PI);

    points = [];
    for (var i = 0; i < count; i++) {
      var s = total * i / count, k = 0;
      while (k < parts.length - 1 && s > parts[k][0]) s -= parts[k++][0];
      points.push(parts[k][1](s));
    }
    svg.setAttribute("viewBox", -PAD + " " + -PAD + " " + (width + 2 * PAD) + " " + (height + 2 * PAD));
    words.forEach(function (w) {
      var x = w.el.offsetWidth / 2, y = w.el.offsetHeight / 2, node = w.el;
      while (node && node !== box) {
        x += node.offsetLeft;
        y += node.offsetTop;
        node = node.offsetParent;
      }
      w.x = x;
      w.y = y;
    });
  }

  var pointer = { x: 0, y: 0, tx: 0, ty: 0, power: 0, target: 0 };
  function move(e) {
    var rect = box.getBoundingClientRect();
    pointer.tx = e.clientX - rect.left;
    pointer.ty = e.clientY - rect.top;
    if (!pointer.target && pointer.power < 0.02) {
      pointer.x = pointer.tx;
      pointer.y = pointer.ty;
    }
    pointer.target = 1;
  }
  function leave() { pointer.target = 0; }
  box.addEventListener("pointermove", move);
  box.addEventListener("pointerdown", move);
  box.addEventListener("pointerleave", leave);
  box.addEventListener("pointercancel", leave);

  function swell(x, y, radius) {
    var dx = x - pointer.x, dy = y - pointer.y;
    return pointer.power * Math.exp(-(dx * dx + dy * dy) / (radius * radius));
  }

  // smooth closed curve through the points
  function toPath(list, shift) {
    var n = list.length, d = "";
    for (var i = 0; i <= n; i++) {
      var a = list[i % n], b = list[(i + 1) % n];
      var mx = ((a[0] + b[0]) / 2 + shift).toFixed(1), my = ((a[1] + b[1]) / 2 + shift).toFixed(1);
      if (i === 0) d += "M" + mx + " " + my;
      else d += "Q" + (a[0] + shift).toFixed(1) + " " + (a[1] + shift).toFixed(1) + " " + mx + " " + my;
    }
    return d + "Z";
  }

  var still = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  function draw(time) {
    var t = still ? 0 : time / 1000;
    pointer.x += (pointer.tx - pointer.x) * 0.18;
    pointer.y += (pointer.ty - pointer.y) * 0.18;
    pointer.power += ((still ? 0 : pointer.target) - pointer.power) * 0.1;

    var n = points.length;
    var scale = Math.max(0.45, Math.min(1, height / 140));
    var shape = points.map(function (p, i) {
      var a = i / n * Math.PI * 2;
      var offset = still ? 0 : scale * (3.5 * Math.sin(3 * a + t * 1.1) + 2.5 * Math.sin(5 * a - t * 1.5));
      offset += 28 * scale * swell(p[0], p[1], 40 + 60 * scale);
      return [p[0] + p[2] * offset, p[1] + p[3] * offset];
    });

    var local = toPath(shape, 0);
    for (var i = 0; i < paths.length; i++) paths[i].setAttribute("d", local);
    skin.style.clipPath = 'path("' + toPath(shape, PAD) + '")';

    // magnify word by word; each line makes room so words never touch
    var lines = {};
    words.forEach(function (w) {
      (lines[Math.round(w.y)] = lines[Math.round(w.y)] || []).push(w);
    });
    Object.keys(lines).forEach(function (key) {
      var before = 0, anchor = 0;
      var items = lines[key].map(function (w) {
        var s = swell(w.x, w.y, 80);
        var extra = w.el.offsetWidth * 0.22 * s + 4 * s;
        var item = { w: w, s: s, shift: before + extra / 2 };
        // how much of the added width lies left of the pointer
        var part = (pointer.x - w.x) / Math.max(1, w.el.offsetWidth) + 0.5;
        anchor += extra * Math.max(0, Math.min(1, part));
        before += extra;
        return item;
      });
      items.forEach(function (item) {
        var wave = still ? 0 : Math.sin(t * 1.15 + item.w.phase);
        var x = item.shift - anchor;
        var y = wave * 2 + (item.w.y - pointer.y) * 0.18 * item.s;
        item.w.el.style.transform = "translate(" + x.toFixed(2) + "px," + y.toFixed(2) + "px) scale(" + (1 + 0.22 * item.s).toFixed(3) + ")";
      });
    });
  }

  var frame = 0, visible = true;
  function loop(time) {
    draw(time);
    frame = visible && !still ? requestAnimationFrame(loop) : 0;
  }
  function start() {
    if (!frame) frame = requestAnimationFrame(loop);
  }

  function reset() { measure(); draw(performance.now()); }
  css.addEventListener("load", function () {
    reset();
    start();
    if (document.fonts) document.fonts.ready.then(reset);
    if ("ResizeObserver" in window) new ResizeObserver(reset).observe(box);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver(function (entries) {
        visible = entries[0].isIntersecting;
        if (visible) start();
      }).observe(box);
    }
  });
  }
})();

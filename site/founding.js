/**
 * Founding-list bridge and challenge countdown.
 * Reads AROGYM_CONFIG.foundingFormAction, calendlyUrl, challengeStartAt.
 * Countdown numbers are aria-hidden so they never tick a screen reader.
 */
(function () {
  "use strict";

  var FALLBACK_START = "2027-01-05T01:00:00Z";
  var STARTED_TEXT = "The first Monday intake has started. New groups start every Monday. Live classes run weeknights at 8 PM ET.";
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  var C = window.AROGYM_CONFIG || {};
  var root = document.querySelector("[data-bridge]");
  if (!root) return;

  mountCountdown(root, C);
  mountForm(C);

  function mountCountdown(section, config) {
    var when = section.querySelector("[data-countdown-static]");
    var count = section.querySelector("[data-countdown]");
    if (!count) return;

    var parsed = Date.parse(config.challengeStartAt || FALLBACK_START);
    var target = isFinite(parsed) ? parsed : Date.parse(FALLBACK_START);
    var nodes = {
      d: count.querySelector("[data-cd='d']"),
      h: count.querySelector("[data-cd='h']"),
      m: count.querySelector("[data-cd='m']")
    };

    function pad(n) {
      return n < 10 ? "0" + n : String(n);
    }

    function render(now) {
      var diff = target - now;
      if (diff <= 0) {
        section.classList.remove("is-counting");
        section.classList.add("is-started");
        count.hidden = true;
        if (when) when.textContent = STARTED_TEXT;
        return true;
      }
      var sec = Math.floor(diff / 1000);
      var days = Math.floor(sec / 86400);
      var hours = Math.floor((sec % 86400) / 3600);
      var minutes = Math.floor((sec % 3600) / 60);
      if (nodes.d) nodes.d.textContent = String(days);
      if (nodes.h) nodes.h.textContent = pad(hours);
      if (nodes.m) nodes.m.textContent = pad(minutes);
      section.classList.add("is-counting");
      count.hidden = false;
      return false;
    }

    if (render(Date.now())) return;
    var timer = setInterval(function () {
      if (render(Date.now())) clearInterval(timer);
    }, 1000);
  }

  function embedSrc(url) {
    if (/tally\.so\/embed\//i.test(url)) return url;
    var share = String(url).match(/tally\.so\/r\/([A-Za-z0-9]+)/i);
    // The published form theme is light (dark text). transparentBackground=1
    // puts that text on the #18181c card at about 1.4:1, which fails contrast.
    // Keep an opaque embed until the form theme is Dark in Tally Customize.
    if (share) return "https://tally.so/embed/" + share[1] + "?alignLeft=1&hideTitle=1&dynamicHeight=1";
    if (/\/embed\//i.test(url) || /[?&]embedded=true/i.test(url)) return url;
    return "";
  }

  function mountForm(config) {
    var form = document.getElementById("founding-form");
    if (!form) return;
    form.noValidate = true;

    var action = String(config.foundingFormAction || "").trim();
    var calendly = String(config.calendlyUrl || form.getAttribute("action") || "").trim();
    var embed = /^https?:\/\//i.test(action) ? embedSrc(action) : "";
    var posting = /^https?:\/\//i.test(action) && !embed;
    var slot = form.closest("[data-slot='foundingList']");
    if (slot && slot.hidden) return;

    if (embed) {
      var frame = document.createElement("iframe");
      frame.className = "bridge__embed";
      frame.src = embed;
      frame.title = "Founding list signup";
      var inset = document.createElement("div");
      inset.className = "bridge__inset";
      inset.appendChild(frame);
      if (/tally\.so\/embed\//i.test(embed) && !document.querySelector("script[data-tally-embed]")) {
        var widget = document.createElement("script");
        widget.src = "https://tally.so/widgets/embed.js";
        widget.async = true;
        widget.setAttribute("data-tally-embed", "true");
        document.body.appendChild(widget);
      }
      var fields = form.querySelector("[data-founding-fields]");
      if (fields) {
        fields.hidden = true;
        form.insertBefore(inset, fields);
      } else {
        form.appendChild(inset);
      }
    } else if (posting) {
      form.method = "post";
      form.action = action;
      form.removeAttribute("target");
    } else if (/^https?:\/\//i.test(calendly)) {
      form.method = "get";
      form.action = calendly;
    }

    var emailInput = document.getElementById("founding-email");
    var nameInput = document.getElementById("founding-name");
    var error = document.getElementById("founding-email-error");
    var status = document.getElementById("founding-status");

    function setError(msg) {
      if (!error || !emailInput) return;
      error.textContent = msg || "";
      if (msg) emailInput.setAttribute("aria-invalid", "true");
      else emailInput.removeAttribute("aria-invalid");
    }

    emailInput && emailInput.addEventListener("input", function () {
      if (emailInput.getAttribute("aria-invalid") === "true" && EMAIL_RE.test(emailInput.value.trim())) {
        setError("");
      }
    });

    form.addEventListener("submit", function (e) {
      if (embed) {
        e.preventDefault();
        return;
      }
      var email = emailInput ? emailInput.value.trim() : "";
      var name = nameInput ? nameInput.value.trim() : "";
      if (!EMAIL_RE.test(email)) {
        e.preventDefault();
        setError("Enter an email address like name@example.com.");
        if (emailInput) emailInput.focus();
        return;
      }
      setError("");
      if (nameInput) nameInput.value = name;
      if (emailInput) emailInput.value = email;

      if (posting) return;

      e.preventDefault();
      var dest;
      try {
        dest = new URL(calendly || form.action, window.location.href);
      } catch (err) {
        return;
      }
      if (name) dest.searchParams.set("name", name);
      else dest.searchParams.delete("name");
      dest.searchParams.set("email", email);
      var href = dest.toString();
      var opened = null;
      try {
        opened = window.open(href, "_blank", "noopener,noreferrer");
      } catch (err) {
        opened = null;
      }
      if (status) {
        status.textContent = opened
          ? "Opening the free 30-minute consultation with your email filled in."
          : "The consultation link is opening with your email filled in.";
      }
      if (!opened) window.location.href = href;
    });
  }
})();

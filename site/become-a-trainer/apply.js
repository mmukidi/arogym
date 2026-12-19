/* Trainer application. Uses trainerApplyFormUrl when it is an https link.
   Otherwise the form opens a prefilled mailto to contactEmail. No network POST. */
(function () {
  "use strict";

  var mount = document.getElementById("trainer-apply-app");
  if (!mount) return;

  var cfg = window.AROGYM_CONFIG || {};
  var contact = String(cfg.contactEmail || "arogym.us@gmail.com").trim() || "arogym.us@gmail.com";
  var configured = String(cfg.trainerApplyFormUrl || "").trim();
  var formUrl = /^https:\/\/\S+$/i.test(configured) ? configured : "";

  function el(tag, attrs) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (key) {
        var value = attrs[key];
        if (value == null || value === false) return;
        if (key === "text") node.textContent = value;
        else node.setAttribute(key, value === true ? "" : String(value));
      });
    }
    return node;
  }

  function tallyEmbed(url) {
    var match = url.match(/^https:\/\/tally\.so\/(?:embed|r)\/([A-Za-z0-9]+)\/?(?:[?#].*)?$/i);
    return match
      ? "https://tally.so/embed/" + match[1] + "?alignLeft=1&hideTitle=1&transparentBackground=1&dynamicHeight=1"
      : "";
  }

  if (formUrl) {
    var remote = el("div", { class: "apply-remote" });
    remote.appendChild(el("p", {
      class: "apply-note",
      text: "The trainer application form is ready. It opens on the form host. This page does not send those answers to AROGYM itself."
    }));
    var open = el("a", {
      class: "btn btn--primary",
      href: formUrl,
      target: "_blank",
      rel: "noopener noreferrer",
      text: "Open the trainer application"
    });
    remote.appendChild(open);
    var embed = tallyEmbed(formUrl);
    if (embed) {
      remote.appendChild(el("iframe", {
        class: "bridge__embed",
        title: "AROGYM trainer application",
        src: embed,
        loading: "lazy"
      }));
    }
    mount.appendChild(remote);
  }

  var card = el("div", { class: "apply-card" });
  card.appendChild(el("h2", {
    text: formUrl ? "Or email your application" : "Apply by email"
  }));
  card.appendChild(el("p", {
    class: "apply-note",
    text: "This opens your email app with the note filled in, addressed to " + contact + ". Nothing is stored on this website. Leave out health details, identity documents, and certificates."
  }));

  var form = el("form", {
    id: "trainer-form",
    method: "post",
    enctype: "text/plain",
    action: "mailto:" + contact + "?subject=AROGYM%20trainer%20application"
  });

  var fields = [
    { id: "trainer-name", name: "name", label: "Name", required: true, max: "120", autocomplete: "name" },
    { id: "trainer-email", name: "email", label: "Email", required: true, max: "254", type: "email", autocomplete: "email", inputmode: "email" },
    { id: "trainer-city", name: "city", label: "City and time zone", required: true, max: "120", autocomplete: "address-level2" },
    { id: "trainer-languages", name: "languages", label: "Languages you coach in", required: true, max: "160", placeholder: "Telugu, English" },
    { id: "trainer-practice", name: "practice", label: "How you coach today", required: true, max: "800", multiline: true },
    { id: "trainer-link", name: "link", label: "Website or social link (optional)", max: "300", type: "url", placeholder: "https://" },
    { id: "trainer-note", name: "note", label: "Anything else (optional)", max: "800", multiline: true }
  ];

  fields.forEach(function (spec) {
    var wrap = el("div", { class: "picker__field" });
    var label = el("label", { for: spec.id, text: spec.label });
    wrap.appendChild(label);
    var control = el(spec.multiline ? "textarea" : "input", {
      id: spec.id,
      name: spec.name,
      maxlength: spec.max,
      autocomplete: spec.autocomplete || null,
      inputmode: spec.inputmode || null,
      placeholder: spec.placeholder || null,
      type: spec.multiline ? null : (spec.type || "text"),
      required: spec.required ? "required" : null
    });
    if (spec.multiline) control.setAttribute("rows", "4");
    wrap.appendChild(control);
    form.appendChild(wrap);
  });

  var status = el("p", { id: "trainer-status", class: "apply-status", role: "status" });
  var actions = el("div", { class: "btn-row" });
  var send = el("button", { class: "btn btn--primary", type: "submit", text: "Email this application" });
  var copy = el("button", { class: "btn btn--ghost", type: "button", text: "Copy application" });
  actions.appendChild(send);
  actions.appendChild(copy);
  form.appendChild(status);
  form.appendChild(actions);
  card.appendChild(form);
  mount.appendChild(card);

  function value(id) {
    var node = document.getElementById(id);
    return node ? node.value.trim() : "";
  }

  function message() {
    var lines = [
      "Name: " + value("trainer-name"),
      "Email: " + value("trainer-email"),
      "City and time zone: " + value("trainer-city"),
      "Languages: " + value("trainer-languages"),
      "How you coach today: " + value("trainer-practice"),
      "Link: " + (value("trainer-link") || "—"),
      "Note: " + (value("trainer-note") || "—"),
      "",
      "Sent from the AROGYM trainer application page."
    ];
    return lines.join("\n");
  }

  function valid() {
    var emailOk = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value("trainer-email"));
    return value("trainer-name") && emailOk && value("trainer-city") && value("trainer-languages") && value("trainer-practice");
  }

  function mailto() {
    return "mailto:" + contact + "?subject=" + encodeURIComponent("AROGYM trainer application") + "&body=" + encodeURIComponent(message());
  }

  form.addEventListener("submit", function (event) {
    event.preventDefault();
    if (!valid()) {
      status.textContent = "Add your name, a valid email, city and time zone, languages, and how you coach today.";
      var first = form.querySelector(":invalid");
      if (first && first.focus) first.focus();
      return;
    }
    status.textContent = "Opening your email app…";
    window.location.href = mailto();
  });

  copy.addEventListener("click", function () {
    if (!valid()) {
      status.textContent = "Fill in the required fields, then copy the application.";
      return;
    }
    var text = "To: " + contact + "\nSubject: AROGYM trainer application\n\n" + message();
    var done = function () { status.textContent = "Copied. Paste it into an email to " + contact + "."; };
    var fallback = function () {
      var box = document.getElementById("trainer-copy-box");
      if (!box) {
        box = el("textarea", { id: "trainer-copy-box", readonly: "readonly", rows: "8" });
        box.className = "apply-copy-box";
        card.appendChild(box);
      }
      box.value = text;
      box.hidden = false;
      box.focus();
      box.select();
      status.textContent = "Select the message below and copy it, then email " + contact + ".";
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done).catch(fallback);
    } else {
      fallback();
    }
  });
})();

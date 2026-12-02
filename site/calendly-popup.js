/**
 * Free Calendly popup for consultation links, plus a Meta Schedule event
 * when Calendly confirms a booking. No custom parameters are sent.
 * If the widget script is blocked or still loading, the link's href is used.
 */
(function () {
  "use strict";

  var CONSULT_URL = "https://calendly.com/mmukidi/arogym-consultation";
  var seenBookings = Object.create(null);

  function isConsultLink(link) {
    var href = link && (link.href || link.getAttribute("href") || "");
    if (!href) return false;
    try {
      var url = new URL(href, window.location.href);
      var path = url.pathname.replace(/\/+$/, "");
      return url.protocol === "https:" &&
        url.hostname === "calendly.com" &&
        path === "/mmukidi/arogym-consultation";
    } catch (err) {
      return href.indexOf(CONSULT_URL) === 0;
    }
  }

  document.addEventListener("click", function (e) {
    if (e.defaultPrevented) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var link = e.target && e.target.closest ? e.target.closest("a") : null;
    if (!link || !isConsultLink(link)) return;
    if (window.Calendly && typeof window.Calendly.initPopupWidget === "function") {
      e.preventDefault();
      window.Calendly.initPopupWidget({ url: 'https://calendly.com/mmukidi/arogym-consultation' });
    }
  });

  window.addEventListener("message", function (e) {
    if (e.origin !== "https://calendly.com") return;
    if (!e.data || e.data.event !== "calendly.event_scheduled") return;
    var key = "calendly.event_scheduled";
    var payload = e.data.payload;
    if (payload) {
      var invitee = payload.invitee && payload.invitee.uri;
      var eventUri = payload.event && (typeof payload.event === "string" ? payload.event : payload.event.uri);
      if (invitee || eventUri) key = invitee || eventUri;
    }
    if (seenBookings[key]) return;
    seenBookings[key] = true;
    if (typeof window.fbq === "function") {
      window.fbq('track', 'Schedule');
    }
  });
})();

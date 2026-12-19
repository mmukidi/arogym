/**
 * Free Calendly popup for consultation links, plus a Meta Schedule event
 * when Calendly confirms a booking. No custom parameters are sent.
 * If the widget script is blocked or still loading, the link's href is used.
 */
(function () {
  "use strict";

  var CONSULT_URL = "https://calendly.com/arogym/arogym-consultation";
  var seenBookings = Object.create(null);

  function linkHref(link) {
    try {
      if (link && link.href) return link.href;
    } catch (err) {}
    return (link && link.getAttribute && link.getAttribute("href")) || "";
  }

  function parsedConsult(link) {
    var href = linkHref(link);
    if (!href) return null;
    try {
      var url = new URL(href, window.location.href);
      var path = url.pathname.replace(/\/+$/, "");
      if (url.protocol === "https:" &&
          url.hostname === "calendly.com" &&
          path === "/arogym/arogym-consultation") {
        return url;
      }
    } catch (err) {}
    return null;
  }

  function isConsultLink(link) {
    return !!parsedConsult(link);
  }

  function consultPopupUrl(link) {
    var url = parsedConsult(link);
    return url ? url.toString() : CONSULT_URL;
  }

  document.addEventListener("click", function (e) {
    if (e.defaultPrevented) return;
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    var link = e.target && e.target.closest ? e.target.closest("a") : null;
    if (!link || !isConsultLink(link)) return;
    if (window.Calendly && typeof window.Calendly.initPopupWidget === "function") {
      e.preventDefault();
      window.Calendly.initPopupWidget({ url: consultPopupUrl(link) });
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

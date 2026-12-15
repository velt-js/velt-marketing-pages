"use client";

// Site-wide analytics tag pile. Ported 1:1 from the legacy Framer site's
// "End of <head>" custom-code block. Each tool keeps its original
// snippet shape so any analytics dashboards keep working without
// re-instrumentation.
//
// CONSENT: nothing non-essential renders until the visitor allows it.
// components/consent/ConsentManager.tsx reads the consent cookie
// (lib/consent.ts) and passes the granted categories in as props:
//
//   analytics — Google Analytics 4 (Amplitude is gated in
//               ConsentManager, since it is an npm SDK, not a tag)
//   marketing — Google Ads, Reddit, X, Apollo, reb2b, Common Room
//   always    — Intercom (support chat) and the Calendly listener, which
//               only forwards bookings to trackers that already loaded
//
// Google runs in Consent Mode v2: everything defaults to denied, and each
// granted category sends its own `consent update` right before its config.
//
// All use next/script `afterInteractive`, so a script mounted later (after
// the visitor accepts) is injected straight away without a reload. Script
// execution order is preserved within the same strategy bucket, which
// matters for the gtag group (external load → init → configs).
//
// Mixpanel was removed from the site entirely (pageview and event coverage
// now rests on Amplitude and gtag).
//
// The Termly resource blocker that used to sit here was removed: it ran
// with autoBlock=off, so its banner recorded choices but every tracker
// below loaded regardless.

import Script from "next/script";

type AnalyticsProps = {
  /** Visitor allowed analytics cookies. */
  analytics: boolean;
  /** Visitor allowed marketing / advertising cookies. */
  marketing: boolean;
};

export function Analytics({ analytics, marketing }: AnalyticsProps) {
  return (
    <>
      {(analytics || marketing) && (
        <GoogleTags analytics={analytics} marketing={marketing} />
      )}
      {marketing && <MarketingTags />}
      <AlwaysOnTags />
    </>
  );
}

function GoogleTags({ analytics, marketing }: AnalyticsProps) {
  return (
    <>
      {/* 3. Amplitude — MIGRATED. Amplitude + Session Replay now load via the
          official npm SDK (@amplitude/analytics-browser +
          @amplitude/plugin-session-replay-browser), initialized once, after
          analytics consent, by components/consent/ConsentManager.tsx →
          lib/analytics/amplitude.ts.
          The former hosted-script + inline-init approach was removed because
          the inline init raced the async SDK load and its manual Session
          Replay registration (window.sessionReplay.plugin) hit a stub that
          never exposed .plugin, so it silently failed. Do NOT re-add an
          Amplitude script here — that would double-initialize the SDK. */}

      {/* 4. Google gtag — single SDK load services both Google Ads
          (conversion ID AW-16764728482) and GA4 (measurement ID
          G-6D523BSLHR). Per Google's docs, gtag.js only needs to be
          loaded once with any valid ID; additional properties are
          activated via subsequent gtag('config', ID) calls. */}
      <Script
        id="gtag-sdk"
        src="https://www.googletagmanager.com/gtag/js?id=G-6D523BSLHR"
        strategy="afterInteractive"
      />
      <Script id="gtag-init" strategy="afterInteractive">
        {`
          window.dataLayer = window.dataLayer || [];
          function gtag(){ dataLayer.push(arguments); }
          gtag('consent', 'default', {
            analytics_storage: 'denied',
            ad_storage: 'denied',
            ad_user_data: 'denied',
            ad_personalization: 'denied'
          });
          gtag('js', new Date());
        `}
      </Script>
      {analytics && (
        <Script id="gtag-ga4" strategy="afterInteractive">
          {`
            gtag('consent', 'update', { analytics_storage: 'granted' });
            gtag('config', 'G-6D523BSLHR');
          `}
        </Script>
      )}
      {marketing && (
        <Script id="gtag-ads" strategy="afterInteractive">
          {`
            gtag('consent', 'update', {
              ad_storage: 'granted',
              ad_user_data: 'granted',
              ad_personalization: 'granted'
            });
            gtag('config', 'AW-16764728482');
          `}
        </Script>
      )}
    </>
  );
}

function MarketingTags() {
  return (
    <>

      {/* 5. Reddit Pixel — async loader + init + PageVisit track. */}
      <Script id="reddit-pixel" strategy="afterInteractive">
        {`
          !function(w,d){if(!w.rdt){var p=w.rdt=function(){p.sendEvent?p.sendEvent.apply(p,arguments):p.callQueue.push(arguments)};p.callQueue=[];var t=d.createElement("script");t.src="https://www.redditstatic.com/ads/pixel.js",t.async=!0;var s=d.getElementsByTagName("script")[0];s.parentNode.insertBefore(t,s)}}(window,document);
          rdt('init','a2_g76ztnxffwu2');
          rdt('track', 'PageVisit');
        `}
      </Script>

      {/* 6. Twitter / X Pixel — config-only (no track call). */}
      <Script id="x-pixel" strategy="afterInteractive">
        {`
          !function(e,t,n,s,u,a){e.twq||(s=e.twq=function(){s.exe?s.exe.apply(s,arguments):s.queue.push(arguments);},s.version='1.1',s.queue=[],u=t.createElement(n),u.async=!0,u.src='https://static.ads-twitter.com/uwt.js',a=t.getElementsByTagName(n)[0],a.parentNode.insertBefore(u,a))}(window,document,'script');
          twq('config','ootae');
        `}
      </Script>

      {/* 7. Apollo — async loader + tracking onLoad. */}
      <Script id="apollo" strategy="afterInteractive">
        {`
          function initApollo(){var n=Math.random().toString(36).substring(7),o=document.createElement("script");o.src="https://assets.apollo.io/micro/website-tracker/tracker.iife.js?nocache="+n,o.async=!0,o.defer=!0,o.onload=function(){window.trackingFunctions.onLoad({appId:"65e19e14dc524f01c61d1357"})},document.head.appendChild(o)}
          initApollo();
        `}
      </Script>

      {/* 8. reb2b — async loader for visitor identification.
          NOTE: the Script id must NOT be "reb2b". next/script renders an
          element with that id, and the browser exposes any element id as a
          window global (window.reb2b), which is truthy. The snippet's guard
          `if (window.reb2b) return;` would then short-circuit and the loader
          would never run. Keep this id distinct from the window global. */}
      <Script id="reb2b-loader" strategy="afterInteractive">
        {`
          !function(key) { if (window.reb2b) return; window.reb2b = { loaded: true }; var s = document.createElement("script"); s.async = true; s.src = "https://b2bjsstore.s3.us-west-2.amazonaws.com/b/" + key + "/" + key + ".js.gz"; document.getElementsByTagName("script")[0].parentNode.insertBefore(s, document.getElementsByTagName("script")[0]); }("Q6J2RHMPWQ6D");
        `}
      </Script>

      {/* 9. Common Room (cr-relay) — signals stub + async loader. */}
      <Script id="common-room" strategy="afterInteractive">
        {`
          (function() {
            if (typeof window === 'undefined') return;
            if (typeof window.signals !== 'undefined') return;
            var script = document.createElement('script');
            script.src = 'https://cdn.cr-relay.com/v1/site/08f69d8a-754c-4c96-a7de-bef17fb066e1/signals.js';
            script.async = true;
            window.signals = Object.assign([], ['page', 'identify', 'form'].reduce(function (acc, method){ acc[method] = function () { signals.push([method, arguments]); return signals; }; return acc; }, {}));
            document.head.appendChild(script);
          })();
        `}
      </Script>

    </>
  );
}

function AlwaysOnTags() {
  return (
    <>
      {/* 10. Intercom chat widget — settings + bootstrap stub combined
          so window.intercomSettings is populated before the stub runs
          (otherwise the widget loads with empty config and the
          app_id never reaches Intercom). */}
      <Script id="intercom" strategy="afterInteractive">
        {`
          window.intercomSettings = {
            api_base: "https://api-iam.intercom.io",
            app_id: "fxx14qnk"
          };
          (function(){var w=window;var ic=w.Intercom;if(typeof ic==="function"){ic('reattach_activator');ic('update',w.intercomSettings);}else{var d=document;var i=function(){i.c(arguments);};i.q=[];i.c=function(args){i.q.push(args);};w.Intercom=i;var l=function(){var s=d.createElement('script');s.type='text/javascript';s.async=true;s.src='https://widget.intercom.io/widget/fxx14qnk';var x=d.getElementsByTagName('script')[0];x.parentNode.insertBefore(s,x);};if(document.readyState==='complete'){l();}else if(w.attachEvent){w.attachEvent('onload',l);}else{w.addEventListener('load',l,false);}}})();
        `}
      </Script>

      {/* 11. Calendly listener — fires `demoBooked` on Koala
          (window.ko if present) whenever the embedded Calendly widget
          reports a successful booking.
          Wrapped in an IIFE so the helper fns don't pollute window. */}
      <Script id="calendly-listener" strategy="afterInteractive">
        {`
          (function() {
            function getAllQueryParams() {
              var search = window.location.search;
              if (!search) return {};
              var params = new URLSearchParams(search);
              var queryParams = {};
              if (params) {
                for (var pair of params) {
                  queryParams[pair[0]] = pair[1];
                }
              }
              return queryParams;
            }
            function isCalendlyEvent(e) {
              return e.data && e.data.event && e.data.event.indexOf('calendly') === 0;
            }
            window.addEventListener('message', function(e) {
              if (!isCalendlyEvent(e)) return;
              if (e.data.event !== 'calendly.event_scheduled') return;
              var queryParams = getAllQueryParams();
              if (window.ko) window.ko.track('demoBooked', queryParams);
            });
          })();
        `}
      </Script>
    </>
  );
}

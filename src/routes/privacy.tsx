import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/privacy")({
  component: PrivacyPage,
  head: () => ({
    meta: [
      { title: "Privacy Policy – Pulse Speed" },
      {
        name: "description",
        content:
          "How Pulse Speed handles tool requests, browser-only monitoring history and IPAM account data.",
      },
      { property: "og:title", content: "Privacy Policy – Pulse Speed" },
      { property: "og:description", content: "How Pulse Speed handles tool requests, browser-only monitoring history and IPAM account data." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { property: "og:url", content: "https://pulse-speed.com/privacy" },
    ],
    links: [{ rel: "canonical", href: "https://pulse-speed.com/privacy" }],
  }),
});

function PrivacyPage() {
  return (
    <article style={{ maxWidth: 760, margin: "0 auto", padding: "60px 24px 80px", color: "#c8d0e0", lineHeight: 1.7 }}>
      <h1 style={{ fontSize: 36, fontWeight: 800, color: "#fff", margin: 0 }}>Privacy Policy</h1>
      <p>Last updated: {new Date().getFullYear()}</p>
      <h2 style={{ color: "#fff", marginTop: 28 }}>Data we collect</h2>
      <p>Pulse Speed combines browser measurements with server-side network checks. Speed test results are computed in your browser. Network tools send the target you enter to the checker so it can perform the requested test. Your public IP and ISP are looked up from a third-party API (ipapi.co) for display only.</p>
      <h2 style={{ color: "#fff", marginTop: 28 }}>Browser-session App Monitoring</h2>
      <p>App Monitoring requires no account or email address. Monitor labels, targets and result history are saved in this browser’s local storage, not in a server-side monitoring account. Each check sends the host and port to our checker; operational logs may record failed requests. Checks stop when you close the page or your computer sleeps, and email alerts are not provided. Clear all on the monitoring page removes its saved monitors and history. Earlier signed-in WAN monitoring records are separate and may remain stored on our servers; they are not created by this browser-session tool.</p>
      <h2 style={{ color: "#fff", marginTop: 28 }}>IPAM accounts</h2>
      <p>IPAM is separate from the public tools. Account details, access permissions, licences, subnets and address allocations are stored in Lovable Cloud to provide your private workspace.</p>
      <h2 style={{ color: "#fff", marginTop: 28 }}>Cookies & analytics</h2>
      <p>We may use lightweight, privacy-respecting analytics (such as Cloudflare Web Analytics) to understand aggregate usage. No personal profiles are built.</p>
      <h2 style={{ color: "#fff", marginTop: 28 }}>Third parties</h2>
      <p>Network info lookups call ipapi.co. Their privacy terms apply to that request.</p>
      <h2 style={{ color: "#fff", marginTop: 28 }}>Contact</h2>
      <p>Questions about privacy? Email pulse.speeed@gmail.com.</p>
    </article>
  );
}
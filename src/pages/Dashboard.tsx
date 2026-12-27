import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../supabase";

const WHATSAPP = "https://wa.me/2348108385033";

const I = ({ d, c }: { d: string; c?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
    <path d={d} />{c && <circle cx="12" cy={c} r="2.6" />}
  </svg>
);
const icons = {
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0",
  chevD: "m6 9 6 6 6-6",
  chevR: "m9 18 6-6-6-6",
  tee: "M20.4 3.6 16 2a4 4 0 0 1-8 0L3.6 3.6a2 2 0 0 0-1.2 2.3L4 11l3-1v10h10V10l3 1 1.6-5.1a2 2 0 0 0-1.2-2.3z",
  upload: "M12 16V4m0 0L7 9m5-5 5 5M4 20h16",
  sparkle: "m12 3 1.9 4.6 4.6 1.9-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z",
  search: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.3-4.3",
  reorder: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5",
  cart: "M2 3h3l2.6 12.4a2 2 0 0 0 2 1.6h8.7a2 2 0 0 0 2-1.6L22 7H6M9 21a1 1 0 1 0 0-.01M18 21a1 1 0 1 0 0-.01",
  card: "M2 5h20v14H2zM2 10h20M6 15h4",
  receipt: "M6 2h12v20l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  headset: "M3 12a9 9 0 0 1 18 0v5a2 2 0 0 1-2 2h-1v-7h2v2M3 12v5a2 2 0 0 0 2 2h1v-7H4v2",
  pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0z",
  checkC: "M22 11.1V12a10 10 0 1 1-5.9-9.1M22 4 12 14l-3-3",
  sync: "M21 4v6h-6M3 20v-6h6M3.5 9a9 9 0 0 1 14.9-3.4L21 10M3 14l2.6 4.4A9 9 0 0 0 20.5 15",
  truck: "M1 8h13v8H1zM14 11h4l4 4v1h-8z",
  dots: "M5 12h.01M12 12h.01M19 12h.01",
  cal: "M8 2v4M16 2v4M3 9h18M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z",
  doc: "M6 2h9l5 5v15H6zM14 2v6h6M9 13h7M9 17h5",
};

/* ------------------------------------------------------------------ */
/* SAMPLE DATA — mirrors the approved dashboard design.                 */
/* Replace with the orders/designs/activity APIs once they exist.       */
/* ------------------------------------------------------------------ */
type OrderStatus = "production" | "payment" | "delivered";
interface OrderRow {
  id: string; title: string; company: string;
  delivery: string; city: string; printed: string;
  price: string; status: OrderStatus;
}
const STATUS: Record<OrderStatus, [string, string]> = {
  production: ["prod", "In production"],
  payment: ["pay", "Awaiting payment"],
  delivered: ["done", "Delivered"],
};
const ORDERS: OrderRow[] = [
  { id: "#RP-2481", title: "50 × Premium cotton tees", company: "Studio Angle Ltd", delivery: "Fri, 6 Dec", city: "Lagos", printed: "28 Nov", price: "₦212,500", status: "production" },
  { id: "#RP-2481", title: "50 × Premium cotton tees", company: "Studio Angle Ltd", delivery: "Fri, 6 Dec", city: "Lagos", printed: "28 Nov", price: "₦212,500", status: "payment" },
  { id: "#RP-2481", title: "50 × Premium cotton tees", company: "Studio Angle Ltd", delivery: "Fri, 6 Dec", city: "Lagos", printed: "28 Nov", price: "₦212,500", status: "delivered" },
  { id: "#RP-2481", title: "50 × Premium cotton tees", company: "Studio Angle Ltd", delivery: "Fri, 6 Dec", city: "Lagos", printed: "28 Nov", price: "₦212,500", status: "payment" },
  { id: "#RP-2481", title: "50 × Premium cotton tees", company: "Studio Angle Ltd", delivery: "Fri, 6 Dec", city: "Lagos", printed: "28 Nov", price: "₦212,500", status: "delivered" },
];
const DESIGNS = [
  { name: "Dream bigger", age: "2 days" },
  { name: "Dream bigger", age: "2 days" },
  { name: "Dream bigger", age: "2 days" },
];
const ACTIVITIES = [
  { icon: "checkC", tint: "green", text: "Artwork proof ready for your tote bag order #RP-2476.", time: "Today, 9:42 AM" },
  { icon: "truck", tint: "blue", text: "Order #RP-2459 was out for delivery to Port Harcourt.", time: "Yesterday, 4:18 PM" },
];
const TABS = ["Overview", "Orders", "Quotes", "Designs", "Template", "Help"];

export default function Dashboard() {
  const nav = useNavigate();
  const [user, setUser] = useState<{ name: string; email: string } | null>(null);
  const [toast, setToast] = useState("");
  const [tab, setTab] = useState<"all" | "active" | "done">("all");
  const [brief, setBrief] = useState("200 hoodies, front and back print, delivered to Lagos");
  const [menu, setMenu] = useState(false);
  const toastT = useRef<ReturnType<typeof setTimeout>>(undefined);
  const fileRef = useRef<HTMLInputElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) return nav("/login", { replace: true });
      if (!data.user.user_metadata?.onboarded) return nav("/onboarding", { replace: true });
      const meta = data.user.user_metadata;
      const name = meta?.full_name || meta?.name || data.user.email?.split("@")[0] || "there";
      setUser({ name: name.replace(/(^|\s)\w/g, (m: string) => m.toUpperCase()), email: data.user.email || "" });
    });
  }, [nav]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent) => { if (!menuRef.current?.contains(e.target as Node)) setMenu(false); };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [menu]);

  const say = (msg: string) => {
    setToast(msg);
    clearTimeout(toastT.current);
    toastT.current = setTimeout(() => setToast(""), 3200);
  };

  if (!user) return null;
  const first = user.name.split(" ")[0];
  const initials = user.name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
  const hour = new Date().getHours();
  const greet = hour < 12 ? "Good morning" : hour < 17 ? "Good afternoon" : "Good evening";

  const active = ORDERS.filter((o) => o.status !== "delivered");
  const awaiting = ORDERS.filter((o) => o.status === "payment");
  const done = ORDERS.filter((o) => o.status === "delivered");
  const shown = ORDERS.filter((o) => tab === "all" || (tab === "active" ? o.status !== "delivered" : o.status === "delivered"));
  const lastOrder = ORDERS[0];

  const stats = [
    { icon: icons.sync, tint: "", label: "Active orders", val: String(active.length).padStart(2, "0"), foot: "2 in production · 2 in transit" },
    { icon: icons.card, tint: "", label: "Awaiting Payment", val: String(awaiting.length).padStart(2, "0"), foot: awaiting.length ? "Artwork proof needs your OK" : "Nothing needs your OK" },
    { icon: icons.checkC, tint: "", label: "Completed orders", val: String(done.length).padStart(2, "0"), foot: done.length ? `Due on order ${done[0].id}` : "No completed orders yet" },
    { icon: icons.truck, tint: "green", label: "Delivered this year", val: "17", foot: <><span className="up">↑12%</span> vs. last year</> },
  ];

  const quickActions: [string, string, () => void][] = [
    ["New Order", icons.cart, () => nav("/studio")],
    ["Upload Design", icons.upload, () => fileRef.current?.click()],
    ["Make Payment", icons.card, () => say("Payments are coming once orders go live")],
    ["View Receipts", icons.receipt, () => say("Receipts are coming soon")],
    ["Contact Support", icons.headset, () => window.open(WHATSAPP, "_blank")],
    ["Manage address", icons.pin, () => say("Address book is coming soon")],
  ];

  return (
    <div className="portal">
      {/* ---------- header ---------- */}
      <header className="p-head">
        <div className="p-head-row">
          <Link className="wordmark" to="/dashboard">
            <img src="/photos/logo-mark.svg" alt="" className="rmark" />
            <span>eal Printing.ng</span>
          </Link>
          <div className="p-head-right" ref={menuRef}>
            <button className="p-icon-btn" onClick={() => say("No new notifications")} aria-label="Notifications"><I d={icons.bell} /></button>
            <button className="p-user-chip" onClick={() => setMenu((m) => !m)}>
              <span className="p-avatar">{initials}</span>
              <span className="p-user-name">{user.name}</span>
              <I d={icons.chevD} />
            </button>
            {menu && (
              <div className="p-menu">
                <a onClick={() => { supabase.auth.signOut(); nav("/login"); }}>Sign out</a>
              </div>
            )}
          </div>
        </div>
        <nav className="p-nav">
          {TABS.map((t, i) =>
            t === "Designs" ? (
              <Link key={t} to="/studio">{t}</Link>
            ) : (
              <a key={t} className={i === 0 ? "active" : ""} onClick={i === 0 ? undefined : () => say(`${t} is coming soon`)}>{t}</a>
            )
          )}
        </nav>
      </header>

      <main className="p-body">
        <div className="p-greet">
          <h1>{greet}, {first}</h1>
          <p>Track your orders, manage your designs, and reorder in seconds.</p>
        </div>

        {/* ---------- action cards ---------- */}
        <section className="p-actions">
          <div className="p-act p-act-hi">
            <div className="p-act-head"><h3>Start designing</h3><I d={icons.chevR} /></div>
            <p>Pick a product and design it on our canvas.</p>
            <div className="p-act-in">
              <div className="p-act-row">
                <span className="p-tee-ico"><I d={icons.tee} /></span>
                <div><b>Premium cotton tee</b><span>Add your logo, text or artwork</span></div>
              </div>
              <div className="p-act-btns">
                <Link className="p-btn p-btn-primary" to="/studio">Start designing</Link>
                <button className="p-btn p-btn-white" onClick={() => fileRef.current?.click()}>Upload design</button>
              </div>
            </div>
          </div>

          <div className="p-act">
            <div className="p-act-head"><h3>Reorder in seconds</h3><I d={icons.chevR} /></div>
            <p>Repeat a past batch with the same design.</p>
            <div className="p-act-in">
              {lastOrder ? (
                <>
                  <div className="p-act-row">
                    <span className="p-tee-ico"><I d={icons.tee} /></span>
                    <div><b>{lastOrder.title}</b><span>{lastOrder.company} - Delivered</span></div>
                  </div>
                  <div className="p-act-btns p-act-split">
                    <b className="p-act-price">{lastOrder.price}</b>
                    <a className="p-btn p-btn-white" target="_blank" rel="noreferrer"
                      href={`${WHATSAPP}?text=${encodeURIComponent(`Hi! I'd like to reorder ${lastOrder.title} (${lastOrder.id})`)}`}>
                      <I d={icons.reorder} />Reorder
                    </a>
                  </div>
                </>
              ) : (
                <div className="p-act-empty">Your last order will appear here for one-click reorder.</div>
              )}
            </div>
          </div>

          <div className="p-act">
            <div className="p-act-head"><h3>Get an instant quote</h3><I d={icons.chevR} /></div>
            <p>Describe your job and see a price in naira.</p>
            <div className="p-act-in">
              <label className="p-act-label">Describe your job</label>
              <textarea value={brief} onChange={(e) => setBrief(e.target.value)} rows={2} />
              <div className="p-act-btns p-act-right">
                <a className="p-btn p-btn-dark" target="_blank" rel="noreferrer"
                  href={`${WHATSAPP}?text=${encodeURIComponent(`Quote request: ${brief}`)}`}>
                  <I d={icons.sparkle} />Get quote
                </a>
              </div>
            </div>
          </div>
        </section>

        {/* ---------- stats ---------- */}
        <section className="p-stats">
          {stats.map((s) => (
            <div className="p-stat" key={s.label}>
              <div className="p-stat-top">
                <span className={`p-stat-ico ${s.tint}`}><I d={s.icon} c={s.icon === icons.pin ? "10" : undefined} /></span>
                <span className="p-stat-label">{s.label}</span>
              </div>
              <b>{s.val}</b>
              <span className="p-stat-foot">{s.foot}</span>
            </div>
          ))}
        </section>

        {/* ---------- main columns ---------- */}
        <div className="p-cols">
          <div>
            <section className="p-card">
              <div className="p-card-head">
                <h3>Active Orders</h3>
                <div className="p-tabs">
                  {([["all", "All"], ["active", "In progress"], ["done", "Completed"]] as const).map(([k, l]) => (
                    <button key={k} className={tab === k ? "active" : ""} onClick={() => setTab(k)}>{l}</button>
                  ))}
                </div>
              </div>
              {shown.map((o, i) => (
                <div className="p-orow" key={i}>
                  <span className="p-othumb">DREAM<br />BIGGER</span>
                  <div className="p-ometa">
                    <div className="p-orow-top">
                      <b>{o.title}</b>
                      <span className={`p-pill ${STATUS[o.status][0]}`}>{STATUS[o.status][1]}</span>
                    </div>
                    <span className="p-osub">Order {o.id} · {o.company}</span>
                    <div className="p-orow-foot">
                      <span><I d={icons.truck} />Delivery {o.delivery} · {o.city}</span>
                      <span><I d={icons.doc} />Printed {o.printed}</span>
                    </div>
                  </div>
                  <div className="p-orow-right">
                    <b>{o.price}</b>
                    <button className="p-ellipsis" onClick={() => say("Order actions are coming soon")}><I d={icons.dots} /></button>
                  </div>
                </div>
              ))}
              {!shown.length && <div className="p-empty">{ORDERS.length ? "No orders match this filter" : "No orders yet — your print jobs will appear here."}</div>}
              <button className="p-viewall" onClick={() => say("Full orders page is coming soon")}>View all orders</button>
            </section>

            <section className="p-card">
              <div className="p-card-head">
                <h3>Recent Activities</h3>
                <div className="p-search"><I d={icons.search} /><input placeholder="Search" /></div>
              </div>
              {ACTIVITIES.map((a, i) => (
                <div className="p-acts-row" key={i}>
                  <span className={`p-acts-ico ${a.tint}`}><I d={icons[a.icon as keyof typeof icons]} /></span>
                  <div><p>{a.text}</p><span>{a.time}</span></div>
                </div>
              ))}
            </section>
          </div>

          <div>
            <section className="p-card">
              <div className="p-card-head"><h3>Recent designs</h3><a onClick={() => say("Designs library is coming soon")}>View all →</a></div>
              <div className="p-designs">
                {DESIGNS.map((d, i) => (
                  <div className="p-design" key={i}>
                    <span className="p-dthumb">DREAM<br />BIGGER</span>
                    <div className="p-dmeta"><b>{d.name}</b><span>{d.age}</span></div>
                    <button onClick={() => nav("/studio")}>Reuse</button>
                  </div>
                ))}
              </div>
            </section>

            <section className="p-card">
              <div className="p-card-head"><h3>Quick actions</h3></div>
              <div className="p-quick">
                {quickActions.map(([label, ic, fn]) => (
                  <button key={label} onClick={fn}><I d={ic} c={ic === icons.pin ? "10" : undefined} />{label}</button>
                ))}
              </div>
            </section>

            <section className="p-tip">
              <h4>Pro Tip</h4>
              <p>Reorder your order with one click.</p>
              <a className="p-btn p-btn-white" target="_blank" rel="noreferrer"
                href={`${WHATSAPP}?text=${encodeURIComponent(`Hi! I'd like to reorder my last order${lastOrder ? ` (${lastOrder.id})` : ""}`)}`}>
                Reorder Now
              </a>
            </section>
          </div>
        </div>
      </main>

      <input ref={fileRef} type="file" hidden multiple accept="image/*,.pdf,.svg,.ai,.zip" onChange={(e) => {
        const n = e.target.files?.length || 0;
        if (n) say(`${n} file${n > 1 ? "s" : ""} added to artwork files`);
        e.target.value = "";
      }} />

      {/* toast */}
      <div className={`p-toast ${toast ? "show" : ""}`}><I d={icons.checkC} /><span>{toast}</span></div>
    </div>
  );
}

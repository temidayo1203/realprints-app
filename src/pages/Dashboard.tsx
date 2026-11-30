import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../supabase";

const WHATSAPP = "https://wa.me/2348108385033";

/* ------------------------------------------------------------------ */
/* Icons — inline SVG, stroke style matches the design system          */
/* ------------------------------------------------------------------ */
const I = ({ d, c }: { d: string; c?: string }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"><path d={d} />{c && <circle cx="12" cy={c} r="3" />}</svg>
);
const icons = {
  grid: "M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z",
  sparkle: "m12 3 1.9 4.6 4.6 1.9-4.6 1.9L12 16l-1.9-4.6L5.5 9.5l4.6-1.9z M19 16.5 20 19l-2.5 1-1-2.5z",
  doc: "M6 2h9l5 5v15H6zM14 2v6h6M9 13h7M9 17h5",
  chat: "M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z",
  upload: "M12 16V4m0 0L7 9m5-5 5 5M4 17v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2",
  pin: "M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 1 1 16 0z",
  invoice: "M6 2h12v20l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6",
  msg: "M4 4h16v12H8l-4 4z",
  gear: "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1-2.8 2.8-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21h-4v-.2a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1L4.2 17l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3v-4h.2a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8L4.2 7 7 4.2l.1.1a1.6 1.6 0 0 0 1.8.3 1.6 1.6 0 0 0 1-1.5V3h4v.2a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1.1L19.8 7l-.1.1a1.6 1.6 0 0 0 1.5 1H21v4h-.2a1.6 1.6 0 0 0-1.4 1z",
  clock: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 7v5l3 2",
  truck: "M3 7h11v10H3zM14 10h4l3 3v4h-7zM7 18a2 2 0 1 0 0 .1zM17.5 18a2 2 0 1 0 0 .1z",
  card: "M2 5h20v14H2zM2 10h20M6 15h4",
  check: "m5 12 5 5L20 7",
  link: "M10 13a5 5 0 0 0 7 .5l3-3a5 5 0 0 0-7-7l-2 2M14 11a5 5 0 0 0-7-.5l-3 3a5 5 0 0 0 7 7l2-2",
  dl: "M12 3v12m0 0 4-4m-4 4-4-4M4 19h16",
  eye: "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z",
  redo: "M3 12a9 9 0 1 0 3-6.7L3 8M3 3v5h5",
  shield: "M12 3 4 6v6c0 5 3.4 8.5 8 9 4.6-.5 8-4 8-9V6zM9 12l2 2 4-4",
};

/* ------------------------------------------------------------------ */
/* Types + placeholder order data — real orders feed in here later     */
/* ------------------------------------------------------------------ */
interface Order {
  id: string; title: string; status: "active" | "done"; pill: [string, string];
  meta: string; details: string[]; price: string; eta: string;
  steps: { label: string; state: "done" | "current" | "todo" }[];
  actions: { label: string; icon: keyof typeof icons }[];
}
const ORDERS: Order[] = []; // populated from the orders API once it exists

export default function Dashboard() {
  const nav = useNavigate();
  const [user, setUser] = useState<{ name: string; email: string } | null>(null);
  const [toast, setToast] = useState("");
  const [quoteOpen, setQuoteOpen] = useState(false);
  const [files, setFiles] = useState<{ name: string; size: string }[]>([]);
  const [tab, setTab] = useState<"all" | "active" | "done">("all");
  const toastT = useRef<ReturnType<typeof setTimeout>>(undefined);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) return nav("/login", { replace: true });
      if (!data.user.user_metadata?.onboarded) return nav("/onboarding", { replace: true });
      const meta = data.user.user_metadata;
      const name = meta?.full_name || meta?.name || data.user.email?.split("@")[0] || "there";
      setUser({ name: name.replace(/(^|\s)\w/g, (m: string) => m.toUpperCase()), email: data.user.email || "" });
    });
  }, [nav]);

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
  const hasOrders = ORDERS.length > 0;
  const active = ORDERS.filter((o) => o.status === "active");
  const shown = ORDERS.filter((o) => tab === "all" || (tab === "active" ? o.status === "active" : o.status === "done"));

  const NavItem = ({ icon, label, to, count, on }: { icon: string; label: string; to?: string; count?: string; on?: boolean }) => (
    to ? (
      <Link className={on ? "active" : ""} to={to}><I d={icon} />{label}{count && <span className="count">{count}</span>}</Link>
    ) : (
      <a onClick={() => say(`${label} is coming soon`)}><I d={icon} />{label}{count && <span className="count">{count}</span>}</a>
    )
  );

  return (
    <div className="portal">
      {/* ---------- sidebar ---------- */}
      <aside className="p-side">
        <Link className="p-brand" to="/dashboard">
          <span className="p-mark">R</span>
          <span>Real Printing<small>customer portal</small></span>
        </Link>
        <div className="p-nav-label">{hasOrders ? "Workspace" : "Getting started"}</div>
        <nav className="p-nav">
          <NavItem icon={icons.grid} label="Overview" to="/dashboard" on />
          <NavItem icon={icons.sparkle} label="Design studio" to="/studio" count="NEW" />
          <NavItem icon={icons.doc} label="My orders" count={String(ORDERS.length)} />
          <NavItem icon={icons.chat} label="Quotes" count="0" />
          <NavItem icon={icons.upload} label="Artwork files" />
          {hasOrders && <NavItem icon={icons.pin} label="Addresses" />}
          {hasOrders && <NavItem icon={icons.invoice} label="Invoices" />}
        </nav>
        <div className="p-nav-label" style={{ marginTop: 24 }}>{hasOrders ? "Account" : "Support"}</div>
        <nav className="p-nav">
          {hasOrders && <NavItem icon={icons.msg} label="Messages" />}
          {hasOrders && <NavItem icon={icons.gear} label="Settings" />}
          {!hasOrders && (
            <>
              <a href={WHATSAPP} target="_blank" rel="noreferrer"><I d={icons.chat} />Contact us</a>
              <a onClick={() => { supabase.auth.signOut(); nav("/login"); }}><I d={icons.gear} />Sign out</a>
            </>
          )}
        </nav>
        <div className="p-side-foot">
          <div className="p-help">
            <strong>{hasOrders ? "Need a hand with an order?" : "New here?"}</strong>
            <p>{hasOrders ? "Our print team replies in minutes, Mon–Sat." : "A real person answers every chat, Mon–Sat."}</p>
            <a href={WHATSAPP} target="_blank" rel="noreferrer">Chat with us →</a>
          </div>
          <div className="p-user">
            <div className="p-avatar">{initials}</div>
            <div><strong>{user.name}</strong><span>{user.email}</span></div>
          </div>
        </div>
      </aside>

      {/* ---------- main ---------- */}
      <div className="p-main">
        <header className="p-top">
          <div>
            <h1>{hasOrders ? "Overview" : "Welcome"}</h1>
            <div className="p-crumb">{hasOrders ? `${greet}, ${first}` : "Your print desk is ready 👋"}</div>
          </div>
          {!hasOrders && <span className="p-badge">New account</span>}
          <div className="p-avatar p-top-avatar">{initials}</div>
        </header>

        <div className="p-content">
          {/* hero */}
          <section className="p-hero">
            <div>
              <div className="p-kicker"><i />{hasOrders ? "Your print desk" : "Let's get your first print live"}</div>
              <h2>You dream it.<br />We print it.</h2>
              <p>Design your item right in the browser, or just describe your idea and our designers will make it print-ready. We'll handle the printing, packing and delivery.</p>
            </div>
            <div className="p-hero-actions">
              <Link className="p-btn p-btn-primary" to="/studio"><I d={icons.sparkle} />{hasOrders ? "Design it yourself" : "Start designing"}</Link>
              <button className="p-btn p-btn-white" onClick={() => setQuoteOpen(true)}><I d={icons.chat} />Let us design it</button>
            </div>
          </section>

          {!hasOrders && (
            <>
              {/* setup checklist */}
              <section className="p-card">
                <div className="p-card-head">
                  <div><h3>Your setup checklist</h3><p>Four small steps to your first delivery</p></div>
                  <span className="p-soft">1 of 4 done</span>
                </div>
                <div className="p-checklist">
                  <div className="p-prog-top"><span>Getting started</span><b>25%</b></div>
                  <div className="p-prog"><i /></div>
                  <div className="p-step done"><div className="p-step-num">✓</div><div className="p-step-body"><h4>Create your account <span className="p-tag">Done</span></h4><p>You're in. Your orders, artwork and invoices now live here.</p></div></div>
                  <div className="p-step current"><div className="p-step-num">2</div><div className="p-step-body"><h4>Make or upload your design</h4><p>Use the design studio, pick a template, or send us your artwork.</p><Link to="/studio">Open design studio →</Link></div></div>
                  <div className="p-step"><div className="p-step-num">3</div><div className="p-step-body"><h4>Get your quote</h4><p>Tell us quantity, size and delivery city. We reply in minutes.</p></div></div>
                  <div className="p-step"><div className="p-step-num">4</div><div className="p-step-body"><h4>Approve &amp; track your order</h4><p>Approve the proof, then watch it move from press to doorstep.</p></div></div>
                </div>
              </section>

              <div className="p-grid">
                <div className="p-stack">
                  <section className="p-card">
                    <div className="p-card-head"><div><h3>Start from a template</h3><p>Pick a product — then make it yours in the studio</p></div><Link className="p-link" to="/studio">See all →</Link></div>
                    <div className="p-templates">
                      {[
                        ["👕", "T-shirt", "From ₦4,250", "#eef7c9"],
                        ["👜", "Tote bag", "From ₦1,800", "#fff3dd"],
                        ["🧥", "Hoodie", "From ₦8,000", "#e9f1ff"],
                        ["🧢", "Cap", "From ₦3,700", "#f0f0ec"],
                      ].map(([e, n, p, bg]) => (
                        <div className="p-template" key={n}>
                          <div className="p-template-art" style={{ background: bg }}>{e}</div>
                          <strong>{n}</strong><span>{p}</span>
                          <button onClick={() => nav("/studio")}>Use template</button>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="p-card">
                    <div className="p-card-head"><div><h3>My orders</h3><p>Your print jobs will appear here</p></div></div>
                    <div className="p-empty">
                      <div className="p-empty-art"><I d={icons.doc} /></div>
                      <h4>Nothing here yet</h4>
                      <p>Once you place your first order, you can track printing, delivery and invoices from this page.</p>
                      <Link className="p-btn p-btn-ghost" to="/studio">Create your first design</Link>
                    </div>
                  </section>

                  <section className="p-card">
                    <div className="p-card-head"><div><h3>How it works</h3><p>From upload to doorstep</p></div></div>
                    <div className="p-how">
                      <div className="p-how-row"><div className="p-how-num">1</div><div><p><b>Design or upload</b><span>Create in the studio, or send us a PDF/PNG.</span></p></div></div>
                      <div className="p-how-row"><div className="p-how-num">2</div><div><p><b>Approve your proof</b><span>We check the file and show you a preview.</span></p></div></div>
                      <div className="p-how-row"><div className="p-how-num">3</div><div><p><b>We print &amp; deliver</b><span>Quality checked, packed and shipped with tracking.</span></p></div></div>
                    </div>
                  </section>
                </div>

                <div className="p-stack">
                  <section className="p-card p-promo">
                    <div className="p-kicker2">Design service</div>
                    <h3>Not a designer?</h3>
                    <p>Neither are most of our best customers. Describe the idea — we'll mock it up and make it print-ready.</p>
                    <button className="p-btn p-btn-primary" onClick={() => setQuoteOpen(true)}>Let us design it →</button>
                  </section>

                  <section className="p-card">
                    <div className="p-card-head"><div><h3>Artwork files</h3><p>Upload or manage your print files</p></div></div>
                    <div className="p-card-body">
                      <div className="p-drop" onClick={() => fileRef.current?.click()}>
                        <div className="p-drop-ico"><I d={icons.upload} /></div>
                        <strong>Drop your artwork here</strong><span>PDF, PNG, AI or ZIP · max 20 MB</span>
                        <input ref={fileRef} type="file" hidden multiple onChange={(e) => {
                          const fs = [...(e.target.files || [])].map((f) => ({ name: f.name, size: (f.size / 1048576).toFixed(1) + " MB" }));
                          setFiles((x) => [...x, ...fs]); say(`${fs.length} file${fs.length > 1 ? "s" : ""} added to artwork files`);
                          e.target.value = "";
                        }} />
                      </div>
                      <div className="p-file-list">
                        {files.map((f, i) => <div className="p-file" key={i}><I d={icons.doc} /><b>{f.name}</b><span>{f.size}</span></div>)}
                      </div>
                    </div>
                  </section>

                  <section className="p-card">
                    <div className="p-card-head"><div><h3>Good to know</h3></div></div>
                    <div className="p-info"><div className="p-info-ico"><I d={icons.check} /></div><div><strong>No minimum orders</strong><span>Print one item or a thousand — same care.</span></div></div>
                    <div className="p-info"><div className="p-info-ico"><I d={icons.truck} /></div><div><strong>3–5 business days</strong><span>Most orders arrive within the week, nationwide.</span></div></div>
                    <div className="p-info"><div className="p-info-ico"><I d={icons.shield} /></div><div><strong>Print-ready check</strong><span>We catch resolution and bleed issues for free.</span></div></div>
                  </section>
                </div>
              </div>
            </>
          )}

          {hasOrders && (
            <>
              {/* stats */}
              <section className="p-stats">
                <div className="p-stat"><div className="p-stat-top"><span className="p-stat-label">Active orders</span><span className="p-stat-ico lime"><I d={icons.doc} /></span></div><div className="p-stat-val">{String(active.length).padStart(2, "0")}</div><div className="p-stat-foot">in progress now</div></div>
                <div className="p-stat"><div className="p-stat-top"><span className="p-stat-label">Awaiting approval</span><span className="p-stat-ico amber"><I d={icons.clock} /></span></div><div className="p-stat-val">00</div><div className="p-stat-foot">Nothing needs your OK</div></div>
                <div className="p-stat"><div className="p-stat-top"><span className="p-stat-label">Delivered this year</span><span className="p-stat-ico blue"><I d={icons.truck} /></span></div><div className="p-stat-val">{String(ORDERS.filter((o) => o.status === "done").length).padStart(2, "0")}</div><div className="p-stat-foot">completed orders</div></div>
                <div className="p-stat"><div className="p-stat-top"><span className="p-stat-label">Outstanding balance</span><span className="p-stat-ico green"><I d={icons.card} /></span></div><div className="p-stat-val">₦0</div><div className="p-stat-foot">Nothing due</div></div>
              </section>

              <div className="p-grid">
                <div className="p-stack">
                  <section className="p-card">
                    <div className="p-card-head">
                      <div><h3>My orders</h3><p>Live status of your recent print jobs</p></div>
                      <div className="p-tabs">
                        {(["all", "active", "done"] as const).map((t) => (
                          <button key={t} className={tab === t ? "active" : ""} onClick={() => setTab(t)}>
                            {t === "all" ? "All" : t === "active" ? "In progress" : "Completed"}
                          </button>
                        ))}
                      </div>
                    </div>
                    <div className="p-orders">
                      {shown.map((o) => (
                        <article className="p-order" key={o.id}>
                          <div className="p-order-head">
                            <div className="p-order-meta">
                              <h4>{o.title} <span className={`p-pill ${o.pill[0]}`}>{o.pill[1]}</span></h4>
                              <div className="p-order-id">{o.id} · {o.meta}</div>
                              <div className="p-order-detail">{o.details.map((d, i) => <span key={i}>{d}</span>)}</div>
                            </div>
                            <div className="p-order-right"><div className="p-price">{o.price}</div><div className="p-eta">{o.eta}</div></div>
                          </div>
                          <div className="p-progress">
                            {o.steps.map((s, i) => (
                              <div className="p-pstep" key={i}>
                                <div className="p-pstep-wrap"><div className={`p-dot ${s.state}`} /><span>{s.label}</span></div>
                                {i < o.steps.length - 1 && <div className={`p-line ${o.steps[i + 1].state !== "todo" ? "done" : ""}`} />}
                              </div>
                            ))}
                          </div>
                          <div className="p-order-actions">
                            {o.actions.map((a, i) => <button className="p-mini" key={i} onClick={() => say(`${a.label} — coming once orders are live`)}><I d={icons[a.icon]} />{a.label}</button>)}
                          </div>
                        </article>
                      ))}
                      {!shown.length && <div className="p-empty"><h4>No orders match</h4></div>}
                    </div>
                  </section>
                </div>

                <div className="p-stack">
                  <section className="p-card p-promo">
                    <div className="p-kicker2">Design service</div>
                    <h3>No design? No problem.</h3>
                    <p>Tell us the idea — our designers will mock it up, refine it and get it print-ready in minutes.</p>
                    <button className="p-btn p-btn-primary" onClick={() => setQuoteOpen(true)}>Let us design it →</button>
                  </section>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* ---------- quote modal ---------- */}
      {quoteOpen && (
        <div className="p-overlay" onClick={(e) => e.target === e.currentTarget && setQuoteOpen(false)}>
          <div className="p-modal">
            <div className="p-modal-head"><h3>Let us design it — tell us your idea</h3><button className="p-close" onClick={() => setQuoteOpen(false)}>✕</button></div>
            <div className="p-modal-body">
              <p style={{ fontSize: 12.5, color: "#77776f", lineHeight: 1.6 }}>Describe what you want — product, quantity, colours, deadline — and our designers will take it from there.</p>
              <a className="p-btn p-btn-primary" style={{ width: "100%", justifyContent: "center", marginTop: 16 }}
                href={`${WHATSAPP}?text=${encodeURIComponent("Hi Real Printing! I'd like your designers to help me with a print idea: ")}`}
                target="_blank" rel="noreferrer">
                Continue on WhatsApp →
              </a>
              <p style={{ fontSize: 11, color: "#9a9a92", marginTop: 10, textAlign: "center" }}>Replies in minutes, Mon–Sat.</p>
            </div>
          </div>
        </div>
      )}

      {/* toast */}
      <div className={`p-toast ${toast ? "show" : ""}`}><I d={icons.check} /><span>{toast}</span></div>
    </div>
  );
}

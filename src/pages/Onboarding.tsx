import React, { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../supabase";

const WA = "https://wa.me/2348108385033";
const TOTAL = 5;

const purposes = [
  { icon: "gift", title: "A gift or personal use", sub: "One-off items for you or someone else" },
  { icon: "biz", title: "My business or team", sub: "Uniforms, staff wear, branded items" },
  { icon: "event", title: "An event or occasion", sub: "Aso ebi, wedding, church, school, party" },
  { icon: "browse", title: "Just browsing", sub: "Look around and see what's possible" },
];

const productChips = ["T-shirts", "Hoodies", "Caps", "Mugs", "Tote bags", "Journals", "Polos", "Stickers"];

const picks = [
  {
    name: "Unisex Classic Tee", sub: "Everyday classic", img: "/photos/prod-tshirts.jpg",
    bg: "#8a8fc0", price: "₦8,500", days: "3–5 days", swatches: ["#d9d9de", "#3b5bdb", "#22b8a6", "#f2f2f2", "#0f9d58"],
  },
  {
    name: "Premium T-shirt", sub: "Warm and heavyweight", img: "/photos/prod-sweat.jpg",
    bg: "#a5cbaa", price: "₦16,000", days: "4–6 days", swatches: ["#d9d9de", "#1b1b1f", "#3b5bdb", "#f4a940", "#f2f2f2"],
  },
  {
    name: "Face Caps", sub: "Great for gifts", img: "/photos/hero-cap.jpg",
    bg: "#2563eb", price: "₦6,500", days: "5–7 days", swatches: ["#d92323", "#1b1b1f", "#2563eb", "#f4a940"],
  },
];

const icons: Record<string, React.ReactElement> = {
  gift: <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M3 8h14v9H3V8zm7-5s-3.5 0-3.5 2S10 7 10 7s3.5 0 3.5-2S10 3 10 3zm0 4v10M2 8h16" stroke="#2563eb" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>,
  biz: <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M4 17V5l5-2v14M9 17V7l7 2v8M4 17h13M6 8h1M6 11h1M6 14h1M12 11h1M12 14h1" stroke="#2563eb" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>,
  event: <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><path d="M4 5h12v12H4V5zm0 4h12M7 3v3m6-3v3" stroke="#2563eb" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>,
  browse: <svg width="20" height="20" viewBox="0 0 20 20" fill="none"><circle cx="10" cy="10" r="7" stroke="#2563eb" strokeWidth="1.5"/><path d="M12.5 7.5 11 11l-3.5 1.5L9 9l3.5-1.5z" stroke="#2563eb" strokeWidth="1.5" strokeLinejoin="round"/></svg>,
};

export default function Onboarding() {
  const nav = useNavigate();
  const [ready, setReady] = useState(false);
  const [step, setStep] = useState(1);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [purpose, setPurpose] = useState<string | null>(null);
  const [interests, setInterests] = useState<string[]>([]);
  const [pick, setPick] = useState<number | null>(null);
  const [err, setErr] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) nav("/login", { replace: true });
      else {
        const m = data.user.user_metadata || {};
        if (m.onboarded) nav("/dashboard", { replace: true });
        if (data.user.email) setEmail(data.user.email);
        if (m.full_name || m.name) setName(m.full_name || m.name);
        setReady(true);
      }
    });
  }, [nav]);

  const next = () => {
    if (step === 1) {
      if (!name.trim()) return setErr("Tell us your name to continue.");
      if (!/^\d{7,11}$/.test(phone.replace(/\s/g, ""))) return setErr("Enter a valid WhatsApp number after +234.");
      if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setErr("That email doesn't look right.");
    }
    if (step === 2 && !purpose) return setErr("Pick the option closest to what you need.");
    if (step === 4 && pick === null) return setErr("Choose a product to start with — you can add more later.");
    setErr("");
    setStep(step + 1);
  };

  const finish = async () => {
    setSaving(true);
    await supabase.auth.updateUser({
      data: {
        name: name.trim(),
        phone: "+234 " + phone.trim(),
        contact_email: email.trim() || null,
        purpose,
        interests,
        first_product: pick !== null ? picks[pick].name : null,
        onboarded: true,
      },
    });
    nav("/dashboard", { replace: true });
  };

  if (!ready) return null;
  const progress = (step / TOTAL) * 100;

  return (
    <div className="ob">
      <Link className="wordmark" to="/">
        <img src="/photos/logo-mark.svg" alt="" className="rmark" />
        <span>eal Printing.ng</span>
      </Link>

      <div className="ob-wrap">
        <p className="ob-step">Step {step} of {TOTAL}</p>
        <div className="ob-bar"><i style={{ width: `${progress}%` }} /></div>

        <div className="ob-card">
          {step === 1 && (
            <>
              <h1>Let&rsquo;s get your print order started</h1>
              <p className="ob-sub">Create your account in a minute. We&rsquo;ll use it to save your designs and keep you updated on your order.</p>
              <label className="ob-label">Your name</label>
              <input className="ob-input" placeholder="e.g. Tolu Adeyemi" value={name} onChange={(e) => setName(e.target.value)} />
              <label className="ob-label">WhatsApp number</label>
              <div className="ob-phone">
                <span className="ob-prefix"><img src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 18 12'%3E%3Crect width='18' height='12' fill='%23008751'/%3E%3Crect x='6' width='6' height='12' fill='%23fff'/%3E%3C/svg%3E" alt="" />+234</span>
                <input className="ob-input" placeholder="810 000 0000" inputMode="tel" value={phone} onChange={(e) => setPhone(e.target.value.replace(/[^\d\s]/g, ""))} />
              </div>
              <p className="ob-hint">We send your design proof and delivery updates here.</p>
              <label className="ob-label">Email (optional)</label>
              <input className="ob-input" type="email" placeholder="you@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
            </>
          )}

          {step === 2 && (
            <>
              <h1>What are you printing for?</h1>
              <p className="ob-sub">This helps us suggest the right products and quantities.</p>
              <div className="ob-opts">
                {purposes.map((p) => (
                  <button key={p.title} type="button" className={`ob-opt ${purpose === p.title ? "on" : ""}`} onClick={() => { setPurpose(p.title); setErr(""); }}>
                    <span className="ob-opt-icon">{icons[p.icon]}</span>
                    <span><b>{p.title}</b><em>{p.sub}</em></span>
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h1>What would you like to print?</h1>
              <p className="ob-sub">Choose all that apply. We&rsquo;ll show the best matches first.</p>
              <div className="ob-chips">
                {productChips.map((c) => (
                  <button
                    key={c} type="button"
                    className={`ob-chip ${interests.includes(c) ? "on" : ""}`}
                    onClick={() => setInterests(interests.includes(c) ? interests.filter((x) => x !== c) : [...interests, c])}
                  >
                    {c}
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 4 && (
            <>
              <h1>Pick what to design first</h1>
              <p className="ob-sub">You can add more items to the same order later.</p>
              <div className="ob-prods">
                {picks.map((p, i) => (
                  <button key={p.name} type="button" className={`ob-prod ${pick === i ? "on" : ""}`} onClick={() => { setPick(i); setErr(""); }}>
                    <span className="ob-prod-img" style={{ background: p.bg }}>
                      <img src={p.img} alt={p.name} />
                    </span>
                    <span className="ob-prod-sub">{p.sub}</span>
                    <b>{p.name}</b>
                    <span className="ob-swatches">
                      {p.swatches.map((c) => <i key={c} style={{ background: c }} />)}
                      <em>+5</em>
                    </span>
                    <span className="ob-prod-price">From <b>{p.price}</b></span>
                    <span className="ob-prod-days">Ready in {p.days}</span>
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 5 && (
            <div className="ob-done">
              <span className="ob-done-check">
                <svg width="30" height="30" viewBox="0 0 30 30" fill="none"><path d="M7 16l5 5 11-11" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
              </span>
              <h1>You&rsquo;re all set{name.trim() ? `, ${name.trim().split(" ")[0]}` : ""}!</h1>
              <p className="ob-sub">Your account is ready. Let&rsquo;s get your first design started — we&rsquo;ll send proofs and updates to your WhatsApp.</p>
            </div>
          )}

          {err && <p className="ob-err">{err}</p>}

          <div className="ob-actions">
            {step > 1 && step < 5 && <button type="button" className="ob-back" onClick={() => { setErr(""); setStep(step - 1); }}>Back</button>}
            {step < 5 ? (
              <button type="button" className="ob-next" onClick={next}>Continue</button>
            ) : (
              <button type="button" className="ob-next" onClick={finish} disabled={saving}>{saving ? "Saving…" : "Go to my dashboard →"}</button>
            )}
          </div>
        </div>

        {step > 1 && (
          <p className="ob-help">Need help? <a href={WA} target="_blank" rel="noopener noreferrer">Chat with us on WhatsApp</a></p>
        )}
      </div>
    </div>
  );
}

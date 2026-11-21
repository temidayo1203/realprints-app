import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../supabase";

export default function Dashboard() {
  const nav = useNavigate();
  const [email, setEmail] = useState<string | null>(null);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) nav("/login", { replace: true });
      else if (!data.user.user_metadata?.onboarded) nav("/onboarding", { replace: true });
      else setEmail(data.user.email ?? "");
    });
  }, [nav]);

  if (email === null) return null;
  return (
    <div className="dash">
      <aside className="dash-side">
        <Link className="wordmark" to="/">
          <img src="/photos/logo-mark.svg" alt="" className="rmark" />
          <span>eal Printing.ng</span>
        </Link>
        <nav>
          <Link to="/dashboard" className="on">Overview</Link>
          <span className="soon">Orders <em>soon</em></span>
          <span className="soon">Quotes <em>soon</em></span>
        </nav>
        <button onClick={async () => { await supabase.auth.signOut(); nav("/login"); }}>
          Sign out
        </button>
      </aside>
      <main className="dash-main">
        <h1>Welcome{email ? `, ${email}` : ""}</h1>
        <p>Your Real Printing dashboard is taking shape — orders and quotes land here soon.</p>
      </main>
    </div>
  );
}

import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { supabase } from "../supabase";
import DesignCanvas, { type Mock } from "../canvas/DesignCanvas";

const MOCKS: Record<string, Mock> = {
  "Unisex Classic Tee": { name: "Unisex Classic Tee", img: "/photos/prod-tshirts.jpg" },
  "Premium T-shirt": { name: "Premium T-shirt", img: "/photos/prod-sweat.jpg" },
  "Face Caps": { name: "Face Caps", img: "/photos/hero-cap.jpg" },
};
const FALLBACK = MOCKS["Unisex Classic Tee"];

export default function Studio() {
  const nav = useNavigate();
  const [mock, setMock] = useState<Mock>(FALLBACK);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) return nav("/login", { replace: true });
      const name = data.user.user_metadata?.first_product;
      if (name && MOCKS[name]) setMock(MOCKS[name]);
      setReady(true);
    });
  }, [nav]);

  if (!ready) return null;

  return (
    <div className="studio studio-v2">
      <header className="studio-top">
        <Link className="wordmark" to="/">
          <img src="/photos/logo-mark.svg" alt="" className="rmark" />
          <span>eal Printing.ng</span>
        </Link>
        <span className="studio-top-tag">Design studio</span>
      </header>
      <DesignCanvas product={mock} />
    </div>
  );
}

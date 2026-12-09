import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabase";
import DesignCanvas, { type Mock } from "../canvas/DesignCanvas";

const PRODUCTS: Mock[] = [
  { name: "Unisex Classic Tee", img: "/photos/prod-tshirts.jpg", emoji: "👕" },
  { name: "Premium T-shirt", img: "/photos/prod-sweat.jpg", emoji: "🧥" },
  { name: "Face Caps", img: "/photos/hero-cap.jpg", emoji: "🧢" },
];

export default function Studio() {
  const nav = useNavigate();
  const [initial, setInitial] = useState<string | undefined>();
  const [ready, setReady] = useState(false);

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      if (!data.user) return nav("/login", { replace: true });
      const name = data.user.user_metadata?.first_product;
      if (name && PRODUCTS.some((p) => p.name === name)) setInitial(name);
      setReady(true);
    });
  }, [nav]);

  if (!ready) return null;

  return (
    <div className="studio studio-v2">
      <DesignCanvas products={PRODUCTS} initialName={initial} />
    </div>
  );
}

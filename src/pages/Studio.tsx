import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { supabase } from "../supabase";
import DesignCanvas, { type Mock } from "../canvas/DesignCanvas";

const PRODUCTS: Mock[] = [
  {
    name: "Unisex Classic Tee", view: "tee", emoji: "👕",
    photos: { front: "/mockups/tee-front.png", back: "/mockups/tee-back.png", sleeve: "/mockups/tee-sleeve.png" },
  },
  { name: "Premium T-shirt", view: "longtee", emoji: "🧥" },
  { name: "Face Caps", view: "cap", emoji: "🧢" },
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

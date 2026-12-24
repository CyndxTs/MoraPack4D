import { useEffect, useRef, useState } from "react";

// [ref, enVista]: verdadero mientras el elemento está en pantalla (o desde la primera vez, con 'unaVez')
export function useEnVista({ unaVez = false, margen = "0px 0px -20% 0px" } = {}) {
  const ref = useRef(null);
  const [enVista, setEnVista] = useState(false);
  useEffect(() => {
    if (!ref.current || !("IntersectionObserver" in window)) { setEnVista(true); return undefined; }
    const o = new IntersectionObserver(([e]) => {
      if (e.isIntersecting) { setEnVista(true); if (unaVez) o.disconnect(); }
      else if (!unaVez) setEnVista(false);
    }, { rootMargin: margen });
    o.observe(ref.current);
    return () => o.disconnect();
  }, [unaVez, margen]);
  return [ref, enVista];
}

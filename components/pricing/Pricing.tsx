"use client";

import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { useRouter } from "next/navigation";
const headingVariants = {
  hidden: { y: 40, opacity: 0, scale: 1.02 },
  visible: {
    y: 0, opacity: 1, scale: 1,
    transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const },
  },
};

const cardsContainerVariants = {
  hidden: {},
  visible: {
    transition: { staggerChildren: 0.12, delayChildren: 0.1 },
  },
};

const cardVariants = {
  hidden: { opacity: 0, y: 48 },
  visible: {
    opacity: 1, y: 0,
    transition: { duration: 0.6, ease: [0.22, 1, 0.36, 1] as const },
  },
};

const viewportOpts = { once: true, amount: 0.2 };
type Plan = {
  id: string;
  title: string;
  description: string;
  price: number;
  suffix: string;
  features: string[];
  popular: boolean;
};

type PriceData = {
  embroidery: Plan[];
  vector: Plan[];
};

type PortfolioItem = {
  id: number;
  src: string;
  alt: string;
};

type PortfolioData = {
  embroidery: PortfolioItem[];
  vector: PortfolioItem[];
};

const accents = [
  {
    chip: "bg-gradient-to-b from-blue-400 to-blue-800",
    button: "bg-blue-500 hover:bg-blue-600",
  },
  {
    chip: "bg-gradient-to-b from-sky-400 to-blue-500",
    button: "bg-sky-500 hover:bg-sky-600",
  },
  {
    chip: "bg-gradient-to-b from-primary to-secondary",
    button: "bg-primary hover:bg-secondary",
  },
];

type PricingProps = {
  slug: string;
  plans: Plan[];
  portfolioItems: PortfolioItem[];
  loading: boolean;
};

export default function Pricing({ slug, plans, portfolioItems, loading }: PricingProps) {
  const category = slug === "vector" ? "vector" : "embroidery";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(false);
  const [activePlanId, setActivePlanId] = useState<string | null>(null);
  const [maxPreviewItems, setMaxPreviewItems] = useState(10);
  // Desktop (lg+) slides the chosen card to the side of the popup; smaller screens just show the popup.
  const isDesktop = maxPreviewItems === 10;

  const previewItems = portfolioItems.slice(0, maxPreviewItems);

  const openPopup = (planId: string) => {
    setActivePlanId(planId);
    setOpen(true);
    requestAnimationFrame(() => setActive(true));
  };

  const closePopup = () => {
    setActive(false);
    setTimeout(() => {
      setOpen(false);
      setActivePlanId(null);
    }, 300);
  };

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        closePopup();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open]);

  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const updateMaxItems = () => {
      setMaxPreviewItems(media.matches ? 10 : 4);
    };
    updateMaxItems();
    if (typeof media.addEventListener === "function") {
      media.addEventListener("change", updateMaxItems);
      return () => media.removeEventListener("change", updateMaxItems);
    }
    media.addListener(updateMaxItems);
    return () => media.removeListener(updateMaxItems);
  }, []);

  useEffect(() => {
    if (!open) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = previousOverflow;
    };
  }, [open]);


  return (
    <section className="relative flex justify-center px-4 py-16 sm:py-24 bg-slate-100 overflow-hidden">
      <motion.div
        key={category}
        initial="hidden"
        animate="visible"
        variants={cardsContainerVariants}
        className="grid grid-cols-1 justify-items-center gap-10 md:grid-cols-2 md:gap-12 xl:grid-cols-3 xl:gap-12 2xl:gap-16 md:[&>*:last-child:nth-child(odd)]:col-span-2 xl:[&>*:last-child:nth-child(odd)]:col-span-1"
      >
        {plans.map((plan, index) => {
          const accent = accents[index % accents.length];
          const isActive = activePlanId === plan.id;
          return (
            <motion.div
              key={`${category}-${plan.id}`}
              initial="hidden"
              animate="visible"
              variants={cardVariants}
            >
              <div
                key={plan.id}
                className={`relative flex h-full w-[min(21rem,calc(100vw-2.5rem))] 2xl:w-96 min-h-103 flex-col rounded-4xl bg-white px-4 pb-10 pt-12 text-center shadow-xl transition-opacity duration-300
                  ${open && !isActive && isDesktop ? "opacity-0" : "opacity-100"}
                `}
                style={
                  isActive && open && isDesktop
                    ? {
                      position: "fixed",
                      right: "0",
                      top: "50%",
                      width: "min(22rem, 24vw)",
                      transform: active
                        ? "translateY(-50%) translateX(0)"
                        : "translateY(-50%) translateX(-40px)",
                      transition: "transform 300ms ease",
                      zIndex: 50,
                      marginRight: 40,
                    }
                    : undefined}
              >
                {/* Side Label */}
                <button
                  type="button"
                  onClick={() => openPopup(plan.id)}
                  className={`absolute left-0 cursor-pointer hidden -translate-x-3/5 -rotate-90 px-5 py-2 text-[10px] tracking-[0.35em] text-white rounded-t-md w-36 text-center sm:inline-flex ${category === "vector" ? "bottom-20" : "top-20"} ${accent.chip}`}
                >
                  VIEW SAMPLE
                </button>

                {/* Price */}
                <div className="mb-4 text-[14px] uppercase font-semibold tracking-[0.45em] text-slate-400">
                  {plan.title.toUpperCase()}<br />
                  {category}
                </div>

                <h2 className="text-4xl font-semibold text-slate-800">
                  ${plan.price.toFixed(2)}
                  <span className="ml-1 text-xs text-slate-500">
                    /{plan.suffix || "month"}
                  </span>
                </h2>

                <p className="mx-auto mt-2 max-w-[16rem] text-sm text-slate-500">
                  {plan.description}
                </p>

                <ul className="my-7 space-y-3 text-sm text-slate-500">
                  {plan.features.map((f, i) =>
                    f.startsWith("✕") ? (
                      <li key={i} className="text-slate-400">{f}</li>
                    ) : (
                      <li key={i}>✓ {f}</li>
                    )
                  )}
                </ul>

                <button
                  onClick={() => router.push(`/get-quote?orderType=${slug}`)}
                  className={`mx-auto w-40 rounded-full py-2.5 text-xs font-semibold uppercase cursor-pointer text-white ${accent.button}`}
                >
                  Buy Now
                </button>

                {/* Side label is hidden on phones, so offer samples here instead */}
                <button
                  type="button"
                  onClick={() => openPopup(plan.id)}
                  className="mx-auto mt-3 cursor-pointer text-[11px] font-semibold uppercase tracking-[0.25em] text-primary sm:hidden"
                >
                  View Sample
                </button>
              </div>

            </motion.div>
          )
        })}
      </motion.div>

      {/* POPUP */}
      {open && (
        <div className="fixed inset-0 z-40">

          <div
            className="fixed inset-0 bg-slate-900/50"
            onClick={closePopup}
          />

          <div
            className={`fixed left-1/2 top-1/2 max-h-[85vh] w-[92%] -translate-x-1/2 -translate-y-1/2 overflow-auto bg-white p-5 shadow-2xl rounded-xl transition-opacity duration-300 sm:p-6
              lg:left-10 lg:right-[calc(min(22rem,24vw)+4rem)] lg:w-auto lg:translate-x-0 lg:max-h-[90vh]
              ${active ? "opacity-100" : "opacity-0"}
            `}
          >
            <button
              onClick={closePopup}
              className="absolute right-4 top-4 rounded-full bg-slate-100 cursor-pointer px-3 py-1 text-xs"
            >
              Close
            </button>

            <div className="mb-4 text-xs uppercase tracking-[0.3em] text-slate-400">
              {category} portfolio
            </div>

            <div className="grid grid-cols-2 gap-3 overflow-auto px-2 sm:gap-4 md:grid-cols-3 lg:h-[min(70vh,40rem)] lg:grid-cols-5 lg:grid-rows-2">
              {previewItems.map((item, index) => (
                <div
                  key={`${item.id}-${index}`}
                  className="h-28 sm:h-32 md:h-36 lg:h-full overflow-hidden rounded-lg"
                >
                  <img
                    src={item.src}
                    alt={item.alt}
                    className="h-full w-full rounded-lg object-contain border border-slate-200 transition-transform duration-200 ease-out hover:scale-105"
                  />
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}

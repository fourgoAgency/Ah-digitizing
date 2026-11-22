"use client";

import { motion } from "framer-motion";
import { useRouter } from "next/navigation";

const ease = [0.22, 1, 0.36, 1] as const;

const containerVariants = {
  hidden: { opacity: 0, y: 48 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.6, ease, staggerChildren: 0.12, delayChildren: 0.15 },
  },
};

const itemVariants = {
  hidden: { opacity: 0, y: 24 },
  visible: { opacity: 1, y: 0, transition: { duration: 0.5, ease } },
};

const content = {
  embroidery: {
    title: "Custom Complex Designs",
    tags: ["Complex Designs", "Pet Portraits", "Photorealistic Embroidery"],
    description:
      "These designs are priced individually based on their complexity. A custom quote will be provided before starting the project. Work will begin only after the price has been confirmed and approved by the customer.",
  },
  vector: {
    title: "Custom Vector Designs",
    tags: ["Complex Artwork", "Detailed Illustrations", "Custom Vector Graphics"],
    description:
      "These designs are priced individually based on their complexity and level of detail. A custom quote will be provided before starting the project. Work will begin only after the price has been confirmed and approved by the customer.",
  },
};

export default function CustomComplexDesigns({
  category = "embroidery",
}: {
  category?: "embroidery" | "vector";
}) {
  const { title, tags, description } = content[category];
  const router = useRouter();

  return (
    <section className="relative overflow-hidden bg-slate-100 px-4 pb-24">
      <motion.div
        initial="hidden"
        whileInView="visible"
        viewport={{ once: true, amount: 0.3 }}
        variants={containerVariants}
        whileHover={{ y: -4 }}
        className="group relative mx-auto max-w-6xl overflow-hidden rounded-4xl bg-white px-6 py-8 shadow-xl shadow-slate-900/10 transition-shadow duration-300 hover:shadow-2xl sm:px-10 md:px-14"
      >
        

        <div className="relative flex flex-col gap-8 md:flex-row md:items-center md:justify-between">
          <div className="max-w-2xl">

            <motion.h2
              variants={itemVariants}
              className="bg-linear-to-br from-primary to-blue-400 bg-clip-text pb-1 text-3xl font-bold text-transparent sm:text-4xl"
            >
              {title}
            </motion.h2>

            <motion.h4
              variants={itemVariants}
              className="text-md font-semibold leading-relaxed text-secondary-500 sm:text-base"
            >
              {tags.join(" , ")}
            </motion.h4>
            <motion.p
              variants={itemVariants}
              className="mt-5 text-sm leading-relaxed text-slate-500 sm:text-base"
            >
              {description}
            </motion.p>
          </div>

          <motion.div variants={itemVariants} className="shrink-0 text-center">
            <button
              onClick={() => router.push(`/get-free-quote?orderType=${category}`)}
              className="w-44 cursor-pointer rounded-full bg-primary py-2.5 text-xs font-semibold uppercase text-white transition-colors duration-200 hover:bg-secondary"
            >
              Get a Quote
            </button>
          </motion.div>
        </div>
      </motion.div>
    </section>
  );
}

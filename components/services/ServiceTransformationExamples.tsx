"use client";

import { Button } from "@/components/ui/button";
import Image from "next/image";
import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import AnimatedSectionHeading from "../home/AnimatedSectionHeading";
import { useRouter } from "next/navigation";

type TransformationExample = {
  id: number;
  title: string;
  description: string;
  beforeImage: string;
  afterImage: string;
  placementArea?: string;
  outputFormat?: string;
};
const leftVariants = {
  hidden: { opacity: 0, x: -72 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.65, ease: [0.22, 1, 0.36, 1] as const },
  },
};

const rightVariants = {
  hidden: { opacity: 0, x: 72 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.65, ease: [0.22, 1, 0.36, 1] as const },
  },
};
type ServiceTransformationExamplesProps = {
  title: string;
  description: string;
  examples: TransformationExample[];
  quoteParam: string;
};

export default function ServiceTransformationExamples({
  title,
  description,
  examples,
  quoteParam,
}: ServiceTransformationExamplesProps) {
  const [activeImage, setActiveImage] = useState<string | null>(null);
  const router = useRouter();

  useEffect(() => {
    if (!activeImage) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setActiveImage(null);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [activeImage]);

  return (
    <section className="bg-gray-200 px-4 py-12 flex justify-between items-center overflow-hidden">
      <div className="max-w-full mx-auto">
        {/* Header */}
        <div className="text-center mb-12 md:mb-16">
          <AnimatedSectionHeading className="text-3xl sm:text-4xl md:text-5xl font-bold text-gray-900 mb-4">
            {title}
          </AnimatedSectionHeading>
          <p className="text-base sm:text-lg text-gray-600 max-w-2xl mx-auto">
            {description}
          </p>
        </div>

        {/* Grid of Examples */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 md:gap-12">
          {examples.map((example) => (
            <div
              className="bg-white px-5 pb-6 pt-3 sm:pl-7 sm:pr-0 sm:py-3 rounded-lg grid grid-cols-1 md:grid-cols-2 gap-6 md:gap-8 items-center justify-center "
              key={example.id}
            >
              {/* Left: Title and Description */}
              <div>
                <AnimatedSectionHeading className="text-xl sm:text-2xl font-bold text-gray-900 mb-3">
                  {example.title}
                </AnimatedSectionHeading>
                <p className="text-sm sm:text-base text-gray-600 mb-6">
                  {example.description}
                </p>

                <motion.div
                  variants={leftVariants}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true, amount: 0.3 }}
                  className="text-center mt-4"
                >
                  <div className="bg-white rounded-lg h-40 sm:h-48 flex items-center justify-center mb-3 overflow-hidden shadow-md shadow-gray-700">
                    <img
                      src={example.beforeImage}
                      className="w-full h-full object-contain"
                      alt="Before"
                    />
                  </div>
                </motion.div>

                <div className="flex justify-center mt-6">
                  <Button
                    onClick={() => {
                      const params = new URLSearchParams({ orderType: quoteParam });
                      if (example.placementArea) params.set("placementArea", example.placementArea);
                      if (example.outputFormat) params.set("outputFormat", example.outputFormat);
                      router.push(`/get-quote?${params.toString()}`);
                    }}
                    className="rounded-full px-8 py-2 text-sm sm:text-base hover:bg-transparent hover:border-primary hover:text-primary hover:border cursor-pointer"
                  >
                    Order Now
                  </Button>
                </div>
              </div>

              {/* After */}
              <div className="text-center sm:mr-6">
                <motion.div
                  variants={rightVariants}
                  initial="hidden"
                  whileInView="visible"
                  viewport={{ once: true, amount: 0.3 }}
                  className="text-center mt-4"
                >
                  <div
                    className="bg-white rounded-lg w-full h-56 sm:h-64 md:h-72 lg:h-80 
             flex items-center justify-center overflow-hidden 
             shadow-md shadow-gray-700 cursor-pointer hover:shadow-lg hover:shadow-gray-600 transition-shadow duration-300"
                    onClick={() => setActiveImage(example.afterImage)}
                  >
                    <Image
                      src={example.afterImage}
                      alt="After"
                      className="w-full h-full hover:scale-105 transition-transform duration-300 object-contain"
                      width={900}
                      height={900}
                    />
                  </div>
                </motion.div>
              </div>
            </div>
          ))}
        </div>
      </div>
      {activeImage && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70"
          onClick={() => setActiveImage(null)}
        >
          <button
            className="absolute top-3 right-3 text-white hover:text-black text-2xl cursor-pointer"
            onClick={() => setActiveImage(null)}
          >
            &times;
          </button>
          <div
            className="relative rounded-lg w-[85%] sm:w-[80%] lg:w-[45%] h-auto lg:h-[90%] flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Image */}
            <Image
              src={activeImage}
              width={500}
              height={500}
              className="w-full h-full hover:scale-105 transition-transform duration-300 object-contain bg-white"
              alt="Preview"
            />
          </div>
        </div>
      )}
    </section>
  );
}

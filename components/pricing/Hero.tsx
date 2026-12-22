"use client";

import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/button";
import AnimatedSectionHeading from "../home/AnimatedSectionHeading";
export default function Hero() {
  const router = useRouter();
  const [hoveredButton, setHoveredButton] = useState<'contact' | 'pricing' | null>(null);
  return (
    <section className="w-full bg-white px-4 py-20 sm:px-6 sm:py-28 lg:py-32">
      <div className="max-w-7xl mx-auto text-center">
        <AnimatedSectionHeading className="text-4xl pb-2 sm:text-5xl md:text-6xl font-bold mb-6 bg-linear-to-br from-primary to-blue-400 text-transparent bg-clip-text">
          Transparent Pricing for Every Project
        </AnimatedSectionHeading>
        
        <p className="text-base sm:text-lg md:text-xl text-gray-400 mb-8 sm:mb-12 max-w-3xl mx-auto">
          Choose the perfect plan for your embroidery digitizing and vector art needs, from individual designs to enterprise solutions.
        </p>

         <div className="flex gap-4 justify-center items-center">
            <Button
              className={`border shadow-xl rounded-2xl py-5 px-8 transition-all cursor-pointer duration-200 bg-primary text-lg text-white border-primary`}
              onMouseEnter={() => setHoveredButton('contact')}
              onMouseLeave={() => setHoveredButton(null)}
              onClick={() => router.push(`/contact-us`)}
            >
              Contact us
            </Button>
          </div>
      </div>
    </section>
  );
}


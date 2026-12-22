import { useRef } from "react";
import { motion, useInView } from "framer-motion";

import BlogCard from "./BlogCard";
type BlogPost = {
  id: string | number;
  slug: string;
  title: string;
  description: string;
  content: string[];
  date: string;
  image: string;
  category: "Embroidery" | "Vector" | "Reviews";
  isPublished?: boolean;
};
type BlogGridProps = {
  posts?: BlogPost[];
};
const cardVariants = {
  hidden: { opacity: 0, y: 24 },
  visible: (row: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: row * 0.15, duration: 0.4, ease: "easeOut" as const },
  }),
};


export default function BlogGrid({ posts = [] }: BlogGridProps) {
  // Render the posts passed in (already filtered, sorted and paginated by BlogSection).

  const chunk = <T,>(arr: T[], size: number): T[][] =>
    Array.from({ length: Math.ceil(arr.length / size) }, (_, i) => arr.slice(i * size, i * size + size));

  const cols = 2; // match your grid cols, or detect dynamically
  const rows = chunk(posts, cols); // lodash or write your own

  return (
    <div className="mt-8 grid gap-5 sm:grid-cols-2 2xl:grid-cols-3">
      {rows.map((rowPosts: BlogPost[], rowIndex:number) => (
        <AnimatedRow key={rowIndex} cards={rowPosts} rowIndex={rowIndex} />
      ))}
    </div>
  );
};
function AnimatedRow({ cards, rowIndex }: { cards: BlogPost[]; rowIndex: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const isInView = useInView(ref, { once: true, margin: "-80px" });

  return (
    <>
      {cards.map((post, i) => (
        <motion.div
          key={post.id}
          ref={i === 0 ? ref : undefined} // attach to first card in row
          variants={cardVariants}
          custom={rowIndex}
          initial="hidden"
          animate={isInView ? "visible" : "hidden"}
        >
          <BlogCard post={post} />
        </motion.div>
      ))}
    </>
  );
}
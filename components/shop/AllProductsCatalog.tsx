"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AllProductsFilter from "@/components/shop/AllProductsFilter";
import AllProductsGrid, { SortOption } from "@/components/shop/AllProductsGrid";
import BestSellingProducts from "@/components/shop/BestSellingProducts";
import BulkProducts from "@/components/shop/BulkProducts";
import FreeProducts from "@/components/shop/FreeProducts";
import { getDocuments } from "@/lib/firebase";
import {
  ProductCategory,
  Product,
  ShopCategoryDefinition,
  ShopSubcategoryDefinition,
  ProductType
} from "@/data/products";

type FilterSubcategoryOption = {
  label: string;
  /** Unique key "<category>::<subcategory-slug>" (the filter component calls it href). */
  href: string;
  count: number;
};

function slugify(value: string) {
  return value.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

const subcategoryKey = (category: string, subcategorySlug: string) => `${category}::${subcategorySlug}`;
const categoryOfKey = (key: string) => key.split("::")[0];


export default function AllProductsCatalog() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<ShopCategoryDefinition[]>([]);

  const urlCategories = useMemo(() => {
    return searchParams.getAll("category") as ProductCategory[];
  }, [searchParams]);

  const [searchQuery, setSearchQuery] = useState("");
  const [sortOption, setSortOption] = useState<SortOption>("relevance");
  // Categories live in the URL (?category=), so footer/home links and back/forward update the filter.
  const selectedCategories = urlCategories;
  const [subcategorySelection, setSubcategorySelection] = useState<string[]>([]);
  // Ignore picked subcategories whose category is no longer selected.
  const selectedSubcategories = useMemo(
    () => subcategorySelection.filter((key) => selectedCategories.includes(categoryOfKey(key) as ProductCategory)),
    [subcategorySelection, selectedCategories]
  );
  const allProductsGridRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    let isMounted = true;

    async function loadProducts() {
      try {
        const [fetchedProducts, fetchedCategories] = await Promise.all([
          getDocuments<Product>("products"),
          getDocuments<ShopCategoryDefinition>("category"),
        ]);
        if (!isMounted) return;
        if (fetchedProducts && fetchedProducts.length > 0) {
          setProducts(fetchedProducts as Product[]);
        }
        if (fetchedCategories && fetchedCategories.length > 0) {
          setCategories(
            fetchedCategories
              .map((category) => ({
                ...category,
                subcategories: category.subcategories ?? [],
              }))
              .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
          );
        }
      } catch (error) {
        if (!isMounted) return;
        console.error("Failed to load products or categories from Firestore:", error);
      }
    }

    loadProducts();
    return () => {
      isMounted = false;
    };
  }, []);
  const bestSellingProducts = products.filter(
    (product) => product.productType === "top-selling"
  );

  const bulkProducts = products.filter(
    (product) => product.productType === "bulk"
  );

  const freeProducts = products.filter(
    (product) => product.productType === "free"
  );
  const updateCategoriesInURL = (categories: ProductCategory[]) => {
    const params = new URLSearchParams(searchParams.toString());
    params.delete("category");
    categories.forEach((cat) => params.append("category", cat));
    const query = params.toString();
    router.replace(query ? `?${query}` : "?", { scroll: false });
  };

  const categoryOptions = useMemo(() => {
    return categories.map(({ slug, label }) => ({
      slug,
      label,
      count: products.filter((product) => product.category === slug).length,
    }));
  }, [categories, products]);

  const activeSubcategoryDefinitions = useMemo<ShopSubcategoryDefinition[]>(() => {
    return categories.flatMap((category) =>
      (category.subcategories ?? [])
        .map((subcategory) => ({
          ...subcategory,
          slug: subcategory.slug || slugify(subcategory.label),
          category: category.slug,
        }))
        .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    );
  }, [categories]);

  const subcategoryOptions = useMemo<FilterSubcategoryOption[]>(() => {
    const baseOptions =
      selectedCategories.length === 0
        ? []
        : activeSubcategoryDefinitions.filter((option) =>
          selectedCategories.includes(option.category)
        );
    return baseOptions.map((option) => ({
      href: subcategoryKey(option.category, option.slug ?? ""),
      label: option.label,
      count: products.filter((product) => product.category === option.category && product.subcategory === option.slug).length,
    }));
  }, [activeSubcategoryDefinitions, selectedCategories, products]);

  const filteredProducts = useMemo(() => {
    const normalizedSearch = searchQuery.trim().toLowerCase();
    let nextProducts = products.filter((product) => {
      const categoryMatch =
        selectedCategories.length === 0 || selectedCategories.includes(product.category);
      // Subcategories narrow only their own category: with "Caps" picked under Embroidery,
      // other selected categories still show all their products.
      const pickedForCategory = selectedSubcategories.filter((key) => categoryOfKey(key) === product.category);
      const subcategoryMatch =
        pickedForCategory.length === 0 ||
        pickedForCategory.includes(subcategoryKey(product.category, product.subcategory ?? ""));
      const searchMatch =
        normalizedSearch.length === 0 ||
        (product.title ?? "").toLowerCase().includes(normalizedSearch) ||
        (product.categoryLabel ?? "").toLowerCase().includes(normalizedSearch) ||
        (product.category ?? "").toLowerCase().includes(normalizedSearch) ||
        (product.tags ?? []).some((tag) => tag.toLowerCase().includes(normalizedSearch));
      return categoryMatch && subcategoryMatch && searchMatch;
    });

    if (sortOption === "price-low-to-high") {
      nextProducts = [...nextProducts].sort((a, b) => Number(a.price) - Number(b.price));
    }
    if (sortOption === "price-high-to-low") {
      nextProducts = [...nextProducts].sort((a, b) => Number(b.price) - Number(a.price));
    }
    return nextProducts;
  }, [searchQuery, selectedCategories, selectedSubcategories, sortOption, products]);

  const activeFilterCount =
    selectedCategories.length +
    selectedSubcategories.length +
    (searchQuery.trim() ? 1 : 0);

  const shouldShowFeaturedSections = selectedCategories.length === 0 && !searchQuery.trim();

  useEffect(() => {
    if (selectedCategories.length === 0) return;
    allProductsGridRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [selectedCategories]);

  const clearAllFilters = () => {
    setSearchQuery("");
    setSubcategorySelection([]);
    setSortOption("relevance");
    updateCategoriesInURL([]);
  };

  const toggleCategory = (slug: ProductCategory) => {
    const nextCategories = selectedCategories.includes(slug)
      ? selectedCategories.filter((item) => item !== slug)
      : [...selectedCategories, slug];

    setSubcategorySelection((previous) => previous.filter((key) => nextCategories.includes(categoryOfKey(key) as ProductCategory)));
    updateCategoriesInURL(nextCategories);
  };

  const toggleSubcategory = (slug: string) => {
    setSubcategorySelection((previous) =>
      previous.includes(slug) ? previous.filter((item) => item !== slug) : [...previous, slug]
    );
  };

  return (
    <>
      <section className="mt-8 grid lg:grid-cols-[220px_1fr] xl:grid-cols-[240px_1fr]">
        <AllProductsFilter
          activeFilterCount={activeFilterCount}
          searchQuery={searchQuery}
          categoryOptions={categoryOptions}
          selectedCategories={selectedCategories}
          selectedSubcategories={selectedSubcategories}
          subcategoryOptions={subcategoryOptions}
          onSearchChange={setSearchQuery}
          onClearAll={clearAllFilters}
          onToggleCategory={toggleCategory}
          onToggleSubcategory={toggleSubcategory}
        />
        <section className="mb-6 flex flex-col gap-6">
          {/* ShopProductSection handles all per-card animations internally , no wrapper needed */}
          {shouldShowFeaturedSections && (
            <>
              <BestSellingProducts products={bestSellingProducts} />
              <BulkProducts products={bulkProducts} />
              <FreeProducts products={freeProducts} />
            </>
          )}
          <section ref={allProductsGridRef} className="scroll-mt-24">
            <AllProductsGrid
              filteredProducts={filteredProducts}
              onClearAllAction={clearAllFilters}
              sortOption={sortOption}
              onSortChange={setSortOption}
            />
          </section>
        </section>
      </section>
    </>
  );
}

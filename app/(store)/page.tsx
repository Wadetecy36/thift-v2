import { CategoryTiles } from '@/components/store/category-tiles'
import { FeaturedCollection } from '@/components/store/featured-collection'
import { Hero } from '@/components/store/hero'
import { HomeArrivals } from '@/components/store/home-arrivals'
import { HowItWorks } from '@/components/store/how-it-works'
import { PopularProducts } from '@/components/store/popular-products'
import { SellBand } from '@/components/store/sell-band'

export default function HomePage() {
  return (
    <>
      <Hero />
      <CategoryTiles />
      <HomeArrivals />
      <FeaturedCollection />
      <PopularProducts />
      <HowItWorks />
      <SellBand />
    </>
  )
}

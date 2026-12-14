import Seo from '../components/common/Seo';
import Hero from '../components/home/Hero';
import PopularCategories from '../components/home/PopularCategories';
import ComponentSection from '../components/home/ComponentSection';
import HowItWorks from '../components/home/HowItWorks';
import { exploreHref } from '../utils/queryParams';

const FEATURED_QUERY = { featured: true, sort: 'popular', limit: 6 };
const RECENT_QUERY = { sort: 'newest', limit: 6 };

export default function Home() {
  return (
    <>
      <Seo path="/" />
      <Hero />
      <PopularCategories />
      <ComponentSection
        id="featured"
        subtle
        eyebrow="Featured"
        title="Featured components"
        description="Hand-picked, well-documented components to start with."
        action={{ label: 'View all components', to: '/explore' }}
        query={FEATURED_QUERY}
      />
      <ComponentSection
        id="recent"
        eyebrow="New"
        title="Recently added"
        description="The newest additions to the library."
        action={{ label: 'See newest first', to: exploreHref({ sort: 'newest' }) }}
        query={RECENT_QUERY}
      />
      <HowItWorks />
    </>
  );
}

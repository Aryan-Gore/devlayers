import Hero from '../components/home/Hero';
import ComponentSection from '../components/home/ComponentSection';
import CategoriesSection from '../components/home/CategoriesSection';
import BenefitsSection from '../components/home/BenefitsSection';
import TestimonialsSection from '../components/home/TestimonialsSection';
import CtaSection from '../components/home/CtaSection';
import useDocumentTitle from '../hooks/useDocumentTitle';
import { getFeaturedComponents, getPopularComponents, getRecentComponents } from '../services/catalogService';

// The catalog is static in the MVP, so compute the lists once at module load.
const featured = getFeaturedComponents(3);
const recent = getRecentComponents(4);
const popular = getPopularComponents(4);

export default function Home() {
  useDocumentTitle();

  return (
    <>
      <Hero />

      <ComponentSection
        id="featured"
        eyebrow="Featured"
        title="Hand-picked components"
        description="Polished, accessible and ready to drop into your next project."
        components={featured}
        linkLabel="Browse all components"
      />

      <CategoriesSection />

      <ComponentSection
        id="recent"
        eyebrow="Just added"
        title="Recently added"
        description="Fresh from the community and the DevLayers team."
        components={recent}
        columns={4}
        linkLabel="See what’s new"
      />

      <ComponentSection
        id="popular"
        eyebrow="Most loved"
        title="Popular components"
        description="The components developers copy the most."
        components={popular}
        columns={4}
        linkLabel="View popular"
        subtle
      />

      <BenefitsSection />
      <TestimonialsSection />
      <CtaSection />
    </>
  );
}

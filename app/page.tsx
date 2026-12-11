import { Footer } from "@/components/layout/footer";
import { Navbar } from "@/components/layout/navbar";
import { FeaturesSection } from "@/components/sections/features-section";
import { HeroSection } from "@/components/sections/hero-section";
import { HowItWorksSection } from "@/components/sections/how-it-works-section";
import { ProblemSection } from "@/components/sections/problem-section";
import { RolesSection } from "@/components/sections/roles-section";

export default function Home() {
  return (
    <div className="flex min-h-screen flex-col bg-ivory text-charcoal">
      <Navbar />
      <main className="flex-1">
        <HeroSection />
        <ProblemSection />
        <HowItWorksSection />
        <FeaturesSection />
        <RolesSection />
      </main>
      <Footer />
    </div>
  );
}

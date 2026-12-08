import { notFound } from "next/navigation";
import { PublicWebsiteFooter } from "@/components/organisms/PublicWebsiteFooter";
import { PublicWebsiteHeader } from "@/components/organisms/PublicWebsiteHeader";
import {
  isLaunchPage,
  LAUNCH_PAGE_KEYS,
  LAUNCH_PAGES,
} from "@/features/marketing/launchContent";
import { publicPageMetadata } from "@/features/marketing/seo";

type Props = { params: Promise<{ launchPage: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return LAUNCH_PAGE_KEYS.map((launchPage) => ({ launchPage }));
}

export async function generateMetadata({ params }: Props) {
  const { launchPage } = await params;
  if (!isLaunchPage(launchPage)) notFound();
  const page = LAUNCH_PAGES[launchPage];
  return publicPageMetadata(`/${launchPage}`, `${page.title} | SAT Studio`, page.description);
}

export default async function Page({ params }: Props) {
  const { launchPage } = await params;
  if (!isLaunchPage(launchPage)) notFound();
  const page = LAUNCH_PAGES[launchPage];

  return (
    <div className="public-landing public-information-page">
      <a className="public-skip" href="#public-main">Skip to main content</a>
      <PublicWebsiteHeader activePath={`/${launchPage}`} />
      <main id="public-main" className="public-main" tabIndex={-1}>
        <section className="public-detail-hero public-detail-hero--editorial">
          <div className="public-detail-hero__copy">
            <h1>{page.title}</h1>
            <p>{page.intro}</p>
          </div>
        </section>
        {page.sections.map(({ title, body }) => (
          <section className="public-detail-section" key={title}>
            <h2>{title}</h2>
            <p>{body}</p>
          </section>
        ))}
        <nav className="public-related" aria-label="Support">
          <a className="public-button public-button--outline" href="/help#contact-support">
            Help and support
          </a>
        </nav>
      </main>
      <PublicWebsiteFooter />
    </div>
  );
}

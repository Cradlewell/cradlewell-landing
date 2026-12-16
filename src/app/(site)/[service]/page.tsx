import type { Metadata } from "next";
import { notFound } from "next/navigation";
import ServicePage from "@/components/ServicePage";
import { SERVICE_PAGES } from "@/content/service-pages";
import { BASE_URL, pageOpenGraph } from "@/lib/seo";

type Props = { params: Promise<{ service: string }> };

// Every page is built ahead of time from src/content/service-pages.tsx; any
// other address is a 404.
export const dynamicParams = false;

export function generateStaticParams() {
  return SERVICE_PAGES.map((p) => ({ service: p.path.slice(1) }));
}

const findPage = async (params: Props["params"]) => {
  const { service } = await params;
  return SERVICE_PAGES.find((p) => p.path === `/${service}`);
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const page = await findPage(params);
  if (!page) return {};
  const { path, title, description } = page;
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: `${BASE_URL}${path}` },
    openGraph: pageOpenGraph(path, { title, description }),
  };
}

export default async function Service({ params }: Props) {
  const page = await findPage(params);
  if (!page) notFound();
  return (
    <ServicePage path={page.path} h1={page.h1} answer={page.answer} faqTitle="Common questions" faqs={page.faqs}>
      {page.body}
    </ServicePage>
  );
}

import { MobileMenu } from "@/components/mobile-menu";
import { DomainError, getMenuWithRestaurant } from "@/core/orders";
import { notFound } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function PublicMenuPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ table?: string }>;
}) {
  const { slug } = await params;
  const { table } = await searchParams;
  const normalizedTable =
    table && /^\d{1,2}$/.test(table.trim()) ? table.trim() : null;

  try {
    const { restaurant, items } = getMenuWithRestaurant(slug);
    return (
      <MobileMenu
        restaurant={restaurant}
        initialItems={items}
        initialTable={normalizedTable}
      />
    );
  } catch (error) {
    if (error instanceof DomainError && error.status === 404) {
      notFound();
    }
    throw error;
  }
}
